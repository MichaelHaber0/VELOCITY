import { FrameWindow, SCHEMA_VERSION } from './telemetry.mjs';

function validateTargets(targets, displayHz) {
  if (!Array.isArray(targets) || !targets.length ||
      targets.some(target => !Number.isFinite(target) || target <= 0) || !(displayHz > 0)) {
    throw new TypeError('Invalid frame targets');
  }
}

export function makeProfileKey({ gameBuild, renderer, adapter, driver, cpu, displayMode, configRevision }) {
  const values = [gameBuild, renderer, adapter, driver, cpu, displayMode, configRevision];
  if (values.some(value => typeof value !== 'string' || !value.trim() || value.length > 200)) return null;
  return JSON.stringify([SCHEMA_VERSION, ...values]);
}

export function selectCalibration(runs, targets, displayHz = Infinity) {
  if (!Array.isArray(runs)) throw new TypeError('Invalid calibration runs');
  validateTargets(targets, displayHz);
  const candidates = new Map();
  for (const { preset, rank, scene, metrics } of runs) {
    if (typeof preset !== 'string' || typeof scene !== 'string' || !Number.isFinite(rank)) {
      throw new TypeError('Invalid calibration run');
    }
    if (!candidates.has(preset)) candidates.set(preset, { preset, rank, metrics: [] });
    candidates.get(preset).metrics.push(metrics.frame);
  }
  const usable = [...candidates.values()].filter(group => group.metrics.length > 0 &&
    group.metrics.every(frame => frame && frame.samples >= 90 && frame.durationMs >= 2000 &&
      Number.isFinite(frame.p95Ms) && Number.isFinite(frame.p99Ms)));
  for (const targetFps of [...new Set(targets)].filter(value => value <= displayHz + 0.5).sort((a, b) => b - a)) {
    const budgetMs = 1000 / targetFps;
    const winner = usable.filter(group => group.metrics.every(frame =>
      frame.p95Ms <= budgetMs * 1.06 && frame.p99Ms <= budgetMs * 1.3 &&
      frame.stutters / frame.samples <= 0.01)).sort((a, b) => b.rank - a.rank)[0];
    if (winner) return { preset: winner.preset, targetFps };
  }
  return null;
}

export async function calibrate({ presets, scenes, targets, displayHz = Infinity, measure, passes = 2, signal }) {
  validateTargets(targets, displayHz);
  if (!Array.isArray(presets) || !presets.length || presets.length > 12 ||
      presets.some(preset => typeof preset?.id !== 'string' || !Number.isFinite(preset.rank)) ||
      new Set(presets.map(preset => preset.id)).size !== presets.length ||
      !Array.isArray(scenes) || !scenes.length || scenes.length > 12 ||
      scenes.some(scene => typeof scene !== 'string' || !scene) || new Set(scenes).size !== scenes.length ||
      !Number.isInteger(passes) || passes < 2 || passes > 6 || typeof measure !== 'function') {
    throw new TypeError('Invalid benchmark plan');
  }
  const runs = [];
  for (const preset of presets) {
    for (const scene of scenes) {
      for (let pass = 1; pass <= passes; pass++) {
        signal?.throwIfAborted();
        const frames = await measure({ preset: preset.id, scene, pass, signal });
        signal?.throwIfAborted();
        if (!Array.isArray(frames) || frames.length > 12000) throw new RangeError('Invalid benchmark capture');
        const window = new FrameWindow(Math.max(12, frames.length));
        for (const frame of frames) {
          if (!frame || window.push(frame) === null) throw new TypeError('Malformed benchmark frame');
        }
        runs.push({ preset: preset.id, rank: preset.rank, scene, pass,
          metrics: window.metrics(1000 / Math.min(...targets)) });
      }
    }
  }
  return { version: SCHEMA_VERSION, winner: selectCalibration(runs, targets, displayHz), runs };
}
