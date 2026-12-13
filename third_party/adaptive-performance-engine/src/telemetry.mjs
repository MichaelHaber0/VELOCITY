export const SCHEMA_VERSION = 1;
export const FRAME_PHASES = Object.freeze(['play', 'menu', 'loading', 'paused', 'cutscene']);
const CHANNELS = ['mainMs', 'renderMs', 'gpuMs', 'drawCalls', 'triangles', 'displayMs', 'generated', 'inputEstimateMs'];
export const STAGE_CHANNELS = Object.freeze(['physicsMs', 'gcPauseMs', 'shaderCompileMs', 'streamingWaitMs', 'syncWaitMs']);
export const SLOW_FRAME_RATIO = 1.06;
const optional = value => Number.isFinite(value) && value >= 0 ? value : NaN;

export function summarize(values, budgetMs) {
  if (!values.length) return null;
  let total = 0;
  let mean = 0;
  let squares = 0;
  let overBudget = 0;
  let stutters = 0;
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    total += value;
    const delta = value - mean;
    mean += delta / (i + 1);
    squares += delta * (value - mean);
    if (value > budgetMs * 1.05) overBudget++;
    if (value >= Math.max(50, budgetMs * 2)) stutters++;
  }
  const sorted = values.slice().sort((a, b) => a - b);
  const percentile = q => sorted[Math.ceil(sorted.length * q) - 1];
  const tailFps = fraction => {
    const count = Math.ceil(sorted.length * fraction);
    let tail = 0;
    for (let i = sorted.length - count; i < sorted.length; i++) tail += sorted[i];
    return 1000 * count / tail;
  };
  return {
    samples: values.length, durationMs: total, fps: 1000 * values.length / total,
    averageMs: mean, p50Ms: percentile(0.5), p75Ms: percentile(0.75),
    p95Ms: percentile(0.95), p99Ms: percentile(0.99),
    low1Fps: sorted.length >= 100 ? tailFps(0.01) : null,
    low01Fps: sorted.length >= 1000 ? tailFps(0.001) : null,
    varianceMs2: squares / values.length, overBudget, stutters,
  };
}

export class FrameWindow {
  #frames;
  #channels = Object.create(null);
  #stages = new Map();
  #serial = 0;
  #count = 0;

  constructor(capacity = 360) {
    if (!Number.isInteger(capacity) || capacity < 12 || capacity > 12000) throw new RangeError('Invalid frame window capacity');
    this.#frames = new Float64Array(capacity);
    for (const channel of CHANNELS) this.#channels[channel] = new Float64Array(capacity);
  }

  clear() { this.#count = 0; }
  get size() { return this.#count; }

  push(frame) {
    if (!Number.isFinite(frame.frameMs) || frame.frameMs <= 0 || frame.frameMs > 60000) return null;
    const index = this.#serial % this.#frames.length;
    this.#frames[index] = frame.frameMs;
    for (const channel of CHANNELS) this.#channels[channel][index] = optional(frame[channel]);
    for (const channel of STAGE_CHANNELS) {
      const duration = optional(frame[channel]);
      let series = this.#stages.get(channel);
      if (!series && duration <= frame.frameMs) {
        series = new Float64Array(this.#frames.length).fill(NaN);
        this.#stages.set(channel, series);
      }
      if (series) series[index] = duration <= frame.frameMs ? duration : NaN;
    }
    this.#count = Math.min(this.#count + 1, this.#frames.length);
    return ++this.#serial;
  }

  setGpuTime(id, ms) {
    if (!Number.isInteger(id) || id > this.#serial || id <= this.#serial - this.#count ||
        !Number.isFinite(ms) || ms < 0) return false;
    this.#channels.gpuMs[(id - 1) % this.#frames.length] = ms;
    return true;
  }

  #values(data, horizon = Infinity) {
    const values = [];
    let elapsed = 0;
    for (let i = this.#serial - 1; i >= this.#serial - this.#count && elapsed < horizon; i--) {
      const index = i % this.#frames.length;
      if (Number.isFinite(data[index])) values.push(data[index]);
      elapsed += this.#frames[index];
    }
    return values;
  }

  series(limit = 120) {
    if (!Number.isInteger(limit) || limit < 0) throw new RangeError('Invalid series length');
    return this.#values(this.#frames).slice(0, limit).reverse();
  }

  #stageMetrics(series, frames, budgetMs) {
    if (!series || !frames.length) return null;
    const normal = [];
    const values = [];
    const slow = [];
    let total = 0;
    let slowFrames = 0;
    for (let offset = 0; offset < frames.length; offset++) {
      const index = (this.#serial - 1 - offset) % this.#frames.length;
      const frameMs = frames[offset];
      const slowFrame = frameMs > budgetMs * SLOW_FRAME_RATIO;
      if (slowFrame) slowFrames++;
      const duration = series[index];
      if (!Number.isFinite(duration)) continue;
      total += duration;
      values.push(duration);
      if (slowFrame) slow.push({ duration, frameMs, gpuMs: this.#channels.gpuMs[index] });
      else normal.push(duration);
    }
    if (!values.length) return null;
    // A reference needs representative observations from frames that met the budget.
    const hasReference = normal.length >= Math.max(3, (frames.length - slowFrames) * 0.6);
    const referenceMs = hasReference ? normal.sort((a, b) => a - b)[Math.floor((normal.length - 1) / 2)] : null;
    let significant = 0;
    let overlappingGpu = 0;
    for (const { duration, frameMs, gpuMs } of slow) {
      // Without a baseline, require the stage to occupy at least half the slow frame.
      const threshold = referenceMs === null ? frameMs * 0.5 :
        referenceMs + Math.max(budgetMs * 0.2, (frameMs - budgetMs) * 0.65);
      if (duration < threshold) continue;
      significant++;
      if (gpuMs > budgetMs && gpuMs >= frameMs * 0.85) overlappingGpu++;
    }
    values.sort((a, b) => a - b);
    return {
      samples: values.length, p75: values[Math.ceil(values.length * 0.75) - 1], average: total / values.length,
      slowFrameEvidence: { slowFrames, observed: slow.length, significant, overlappingGpu, referenceMs },
    };
  }

  metrics(budgetMs, horizon = Infinity) {
    const frames = this.#values(this.#frames, horizon);
    const frame = summarize(frames, budgetMs);
    const workload = {};
    for (const [name, channel] of Object.entries(this.#channels)) {
      const values = this.#values(channel, horizon);
      if (!values.length) {
        workload[name] = null;
        continue;
      }
      values.sort((a, b) => a - b);
      workload[name] = {
        samples: values.length,
        p75: values[Math.ceil(values.length * 0.75) - 1],
        average: values.reduce((total, value) => total + value, 0) / values.length,
      };
    }
    for (const name of STAGE_CHANNELS) workload[name] = this.#stageMetrics(this.#stages.get(name), frames, budgetMs);
    return { frame, workload };
  }
}
