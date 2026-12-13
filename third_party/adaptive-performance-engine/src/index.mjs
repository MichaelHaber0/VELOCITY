import { detectBottleneck, observed } from './diagnose.mjs';
import { FrameWindow, FRAME_PHASES, SCHEMA_VERSION } from './telemetry.mjs';

export { detectBottleneck, FrameWindow, SCHEMA_VERSION };
export { calibrate, makeProfileKey, selectCalibration } from './calibration.mjs';

export const FRAME_TARGETS = Object.freeze([30, 40, 60, 90, 120, 144, 165, 240]);
const MODES = Object.freeze({
  auto: { slow: 3, fast: 8 },
  quality: { slow: 4, fast: 6 },
  balanced: { slow: 3, fast: 10 },
  performance: { slow: 2, fast: 12 },
  'ultra-performance': { slow: 2, fast: 18 },
});
const CAUSE = { gpu: 'gpu', 'main-thread': 'cpu', 'render-thread': 'cpu', vram: 'vram', ram: 'ram' };
const INTERVAL_MS = 1000;
const SETTLE_MS = 600;
const COOLDOWN_MS = 3500;
const LEARNED_LIMIT = 128;

function normalizeSetting(input) {
  const { id, levels, cause, impact = 1, adaptive = false } = input;
  if (typeof id !== 'string' || !/^[a-zA-Z][a-zA-Z0-9-]{0,39}$/.test(id) ||
      !Array.isArray(levels) || levels.length < 2 || levels.length > 20 ||
      levels.some(value => typeof value !== 'number' || !Number.isFinite(value)) ||
      new Set(levels).size !== levels.length ||
      !['gpu', 'cpu', 'vram', 'ram'].includes(cause) ||
      !Number.isFinite(impact) || impact < 0) throw new TypeError('Invalid setting descriptor');
  const { initial = levels.length - 1, minimum = 0, maximum = levels.length - 1 } = input;
  if (![initial, minimum, maximum].every(Number.isInteger) ||
      minimum < 0 || maximum >= levels.length || minimum > initial || initial > maximum) {
    throw new RangeError('Invalid setting limits');
  }
  return { id, levels: [...levels], cause, impact, initial, minimum, maximum, adaptive: adaptive === true };
}

export class AdaptiveEngine {
  #window = new FrameWindow();
  #settings = new Map();
  #locked = new Set();
  #history = [];
  #learning = new Map();
  #blocked = new Map();
  #phase = 'menu';
  #scene = '';
  #changed = false;
  #checkAfter = 0;
  #collectAfter = 0;
  #nextChange = 0;
  #lastNow = 0;
  #slow = 0;
  #fast = 0;
  #lastCause;
  #trial = null;
  #failure = null;
  #stopped = false;
  #apply;
  #target = 60;
  #mode = 'auto';
  #diagnosis = { kind: 'unknown', confidence: 0, evidence: 'Collecting gameplay samples' };

  constructor({ adapter, targetFps = 60, mode = 'auto' }) {
    if (!Array.isArray(adapter?.settings) || typeof adapter.applySetting !== 'function') {
      throw new TypeError('An adapter must declare settings and applySetting');
    }
    this.#apply = adapter.applySetting.bind(adapter);
    for (const entry of adapter.settings) {
      const descriptor = normalizeSetting(entry);
      if (this.#settings.has(descriptor.id)) throw new TypeError('Duplicate setting ID');
      this.#settings.set(descriptor.id, { ...descriptor, index: descriptor.initial });
    }
    this.setTargetFps(targetFps);
    this.setQualityMode(mode);
  }

  get targetFps() { return this.#target; }
  get mode() { return this.#mode; }
  get budgetMs() { return 1000 / this.#target; }
  get settings() {
    return Object.fromEntries([...this.#settings.values()].map(item => [item.id, {
      value: item.levels[item.index], locked: this.#locked.has(item.id),
      allowedValues: item.levels.slice(item.minimum, item.maximum + 1), adaptive: item.adaptive,
    }]));
  }

  #clearEvidence(now, settle = 0) {
    this.#window.clear();
    this.#slow = 0;
    this.#fast = 0;
    this.#lastCause = undefined;
    this.#collectAfter = now + settle;
    this.#checkAfter = this.#collectAfter + INTERVAL_MS;
  }

  #log(event) {
    if (this.#history.length === 96) this.#history.shift();
    this.#history.push({ atMs: this.#lastNow, scene: this.#scene, ...event });
  }

  #write(setting, index, reason) {
    if (setting.index === index) return true;
    const from = setting.levels[setting.index];
    const to = setting.levels[index];
    try {
      if (this.#apply(setting.id, to, from) !== true) throw new Error('Adapter rejected the setting');
    } catch {
      this.#failure = setting.id;
      this.#log({ action: 'adapter-error', id: setting.id, from, to });
      return false;
    }
    setting.index = index;
    this.#log({ action: reason, id: setting.id, from, to });
    this.#clearEvidence(this.#lastNow, SETTLE_MS);
    this.#nextChange = this.#lastNow + COOLDOWN_MS;
    return true;
  }

  #abort(reason) {
    if (!this.#trial) return;
    const { setting, before } = this.#trial;
    this.#trial = null;
    this.#write(setting, before, reason);
  }

  setTargetFps(fps) {
    if (!FRAME_TARGETS.includes(fps)) throw new RangeError('Unsupported frame-rate target');
    this.#abort('target-changed');
    this.#target = fps;
    this.#clearEvidence(this.#lastNow);
  }

  setQualityMode(mode) {
    if (mode !== 'custom' && !Object.hasOwn(MODES, mode)) throw new RangeError('Unknown quality mode');
    this.#abort('mode-changed');
    this.#mode = mode;
    this.#clearEvidence(this.#lastNow);
  }

  lockSetting(id, locked = true) {
    if (!this.#settings.has(id)) throw new RangeError('Unknown setting ID');
    if (locked) {
      if (this.#trial?.setting.id === id) this.#abort('setting-locked');
      this.#locked.add(id);
    } else this.#locked.delete(id);
  }

  setSetting(id, value) {
    const setting = this.#settings.get(id);
    if (!setting || !setting.levels.slice(setting.minimum, setting.maximum + 1).includes(value)) {
      throw new RangeError('Unknown or out-of-range setting value');
    }
    if (this.#stopped || this.#failure) return false;
    this.#abort('manual-override');
    return !this.#failure && this.#write(setting, setting.levels.indexOf(value), 'manual');
  }

  restoreDefaults() {
    if (this.#stopped || this.#failure) return false;
    this.#trial = null;
    for (const setting of this.#settings.values()) {
      if (!this.#write(setting, setting.initial, 'restore-default')) return false;
    }
    return true;
  }

  shutdown() {
    if (this.#stopped) return;
    this.restoreDefaults();
    this.#stopped = true;
    this.#window.clear();
  }

  submitFrame(frame) {
    if (this.#stopped || !Number.isFinite(frame.nowMs) || frame.nowMs < this.#lastNow ||
        !FRAME_PHASES.includes(frame.phase)) return null;
    this.#lastNow = frame.nowMs;
    const scene = typeof frame.scene === 'string' ? frame.scene.slice(0, 80) : '';
    if (frame.phase !== this.#phase || scene !== this.#scene) {
      this.#phase = frame.phase;
      this.#scene = scene;
      this.#changed = true;
      this.#diagnosis = { kind: 'unknown', confidence: 0, evidence: 'Workload changed' };
      this.#clearEvidence(frame.nowMs, SETTLE_MS);
      return null; // A phase-crossing interval cannot be assigned to one workload.
    }
    return frame.nowMs >= this.#collectAfter ? this.#window.push(frame) : null;
  }

  submitGpuTime(id, ms) { return this.#window.setGpuTime(id, ms); }

  getPerformanceMetrics() { return this.#window.metrics(this.budgetMs); }
  getFrameSeries(limit) { return this.#window.series(limit); }
  getDiagnosis() { return { ...this.#diagnosis }; }
  getHistory() { return this.#history.map(event => ({ ...event })); }
  getStatus() {
    return { phase: this.#phase, scene: this.#scene, trial: this.#trial?.setting.id ?? null,
      unavailableSetting: this.#failure, stopped: this.#stopped };
  }

  exportLearning() {
    return { version: SCHEMA_VERSION, entries: [...this.#learning] };
  }

  importLearning(data) {
    if (data?.version !== SCHEMA_VERSION || !Array.isArray(data.entries) || data.entries.length > LEARNED_LIMIT) return false;
    const next = new Map();
    for (const entry of data.entries) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || entry[0].length > 180 ||
          !Number.isFinite(entry[1]) || Math.abs(entry[1]) > 60000) return false;
      next.set(entry[0], entry[1]);
    }
    this.#learning = next;
    return true;
  }

  resetLearning() { this.#learning.clear(); this.#blocked.clear(); }

  #key(setting, direction) { return JSON.stringify([this.#scene, setting.id, setting.index, direction]); }

  #choose(cause, direction, metrics) {
    const available = [];
    for (const setting of this.#settings.values()) {
      const index = setting.index + direction;
      if (!setting.adaptive || this.#locked.has(setting.id) || index < setting.minimum || index > setting.maximum ||
          (direction < 0 && setting.cause !== cause) ||
          (direction > 0 && this.#work(metrics, setting.cause) === null)) continue;
      const key = this.#key(setting, direction);
      if ((this.#blocked.get(key) ?? 0) > this.#lastNow) continue;
      const gain = Math.max(0, this.#learning.get(key) ?? 0);
      const score = direction < 0 ? setting.impact / (1 + gain / this.budgetMs) : -setting.impact + gain / this.budgetMs;
      available.push({ setting, index, key, score });
    }
    available.sort((a, b) => a.score - b.score);
    return available[0];
  }

  #work(metrics, cause, system = {}) {
    if (cause === 'gpu') return observed(metrics, 'gpuMs');
    if (cause === 'cpu') {
      const main = observed(metrics, 'mainMs');
      const render = observed(metrics, 'renderMs');
      return main === null && render === null ? null : Math.max(main ?? 0, render ?? 0);
    }
    const value = cause === 'vram' ? system.vramUsedBytes : system.ramTotalBytes - system.ramAvailableBytes;
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  #verify(metrics, system) {
    const trial = this.#trial;
    const p95 = metrics.frame.p95Ms;
    const work = this.#work(metrics, trial.setting.cause, system);
    const gain = trial.work === null || work === null ? 0 : trial.work - work;
    const withinBudget = p95 <= this.budgetMs * 1.06;
    const minimumGain = Math.max(0.4, (trial.work ?? 0) * 0.04);
    const stable = p95 <= trial.p95 + this.budgetMs * 0.06;
    const improved = gain >= minimumGain || p95 <= trial.p95 - this.budgetMs * 0.06;
    trial.accepted += Number(trial.direction < 0 ? stable && improved : withinBudget && work !== null);
    if (++trial.windows < 2) return;
    this.#trial = null;
    if (trial.accepted === trial.windows) {
      if (this.#learning.size >= LEARNED_LIMIT) this.#learning.delete(this.#learning.keys().next().value);
      this.#learning.set(trial.key, Math.max(-60000, Math.min(60000, gain)));
      this.#log({ action: 'verified', id: trial.setting.id,
        previousP95Ms: trial.p95, p95Ms: p95, workChange: gain });
      this.#clearEvidence(this.#lastNow);
    } else {
      if (this.#blocked.size >= LEARNED_LIMIT) this.#blocked.delete(this.#blocked.keys().next().value);
      this.#blocked.set(trial.key, this.#lastNow + 30000);
      this.#write(trial.setting, trial.before, 'rolled-back');
    }
  }

  // Call at the renderer's safe reconfiguration boundary, after submitting the frame.
  update(system = {}) {
    if (this.#stopped) return;
    if (this.#changed) {
      this.#changed = false;
      this.#abort('workload-changed');
    }
    if (this.#phase !== 'play') return;
    if (this.#trial && this.#lastNow > this.#trial.expiresAt) this.#abort('verification-timed-out');
    if (this.#lastNow < this.#checkAfter) return;
    this.#checkAfter = this.#lastNow + INTERVAL_MS;
    const metrics = this.#window.metrics(this.budgetMs, INTERVAL_MS);
    this.#diagnosis = detectBottleneck(metrics, this.budgetMs, system);
    if (!metrics.frame || metrics.frame.durationMs < 700 || metrics.frame.samples < 12 ||
        this.#failure || this.#mode === 'custom') return;
    if (this.#trial) {
      this.#verify(metrics, system);
      return;
    }
    const cause = CAUSE[this.#diagnosis.kind];
    const mode = MODES[this.#mode];
    this.#slow = cause && this.#diagnosis.confidence >= 0.75 ? (cause === this.#lastCause ? this.#slow + 1 : 1) : 0;
    this.#lastCause = cause;
    const cpu = this.#work(metrics, 'cpu');
    const gpu = this.#work(metrics, 'gpu');
    const headroom = this.#diagnosis.kind === 'within-budget' && (cpu !== null || gpu !== null) &&
      Math.max(cpu ?? 0, gpu ?? 0) < this.budgetMs * 0.76;
    this.#fast = headroom ? this.#fast + 1 : 0;
    if (this.#lastNow < this.#nextChange || (this.#slow < mode.slow && this.#fast < mode.fast)) return;
    const direction = this.#slow >= mode.slow ? -1 : 1;
    const candidate = this.#choose(cause, direction, metrics);
    if (!candidate) return;
    const { setting, index, key } = candidate;
    const trial = { setting, key, before: setting.index, direction, p95: metrics.frame.p95Ms,
      work: this.#work(metrics, setting.cause, system), windows: 0, accepted: 0, expiresAt: this.#lastNow + 6000 };
    if (this.#write(setting, index, direction < 0 ? 'reduce' : 'recover')) this.#trial = trial;
  }
}
