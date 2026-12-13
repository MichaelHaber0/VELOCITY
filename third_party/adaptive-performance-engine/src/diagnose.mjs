import { SLOW_FRAME_RATIO } from './telemetry.mjs';

const STAGES = [
  { channel: 'physicsMs', kind: 'physics', label: 'Physics simulation' },
  { channel: 'gcPauseMs', kind: 'gc', label: 'Garbage collection pauses' },
  { channel: 'shaderCompileMs', kind: 'shader', label: 'Blocking shader compilation' },
  { channel: 'streamingWaitMs', kind: 'streaming', label: 'Blocking asset streaming' },
  { channel: 'syncWaitMs', kind: 'sync', label: 'Synchronization waits' },
];

export function observed(metrics, channel, coverage = 0.6) {
  const series = metrics.workload[channel];
  return series && series.samples >= metrics.frame.samples * coverage ? series.p75 : null;
}

function measuredStage(metrics) {
  const matches = [];
  for (const stage of STAGES) {
    const series = metrics.workload?.[stage.channel];
    const evidence = series?.slowFrameEvidence;
    if (!evidence || series.samples < metrics.frame.samples * 0.6) continue;
    const { significant, slowFrames, referenceMs } = evidence;
    if (referenceMs === null && metrics.frame.samples - slowFrames >= 3) continue;
    if (significant >= Math.max(2, slowFrames * 0.6)) matches.push({ ...stage, evidence });
  }
  if (!matches.length) return null;
  const first = matches[0];
  const { significant, slowFrames, overlappingGpu } = first.evidence;
  if (matches.length > 1) {
    const labels = matches.map(match => match.label.toLowerCase()).join(' and ');
    return { kind: 'mixed', confidence: 0.78, evidence: `Slow frames coincide with ${labels}` };
  }
  if (overlappingGpu >= Math.max(2, significant * 0.6)) {
    return { kind: 'mixed', confidence: 0.78,
      evidence: `${first.label} and GPU work both consume substantial time in ${overlappingGpu} slow frames` };
  }
  return { kind: first.kind, confidence: 0.86,
    evidence: `${first.label} consumed significant time in ${significant} of ${slowFrames} slow frames` };
}

export function detectBottleneck(metrics, budgetMs, system = {}) {
  const answer = (kind, confidence, evidence) => ({ kind, confidence, evidence });
  if (!metrics.frame || metrics.frame.samples < 12) return answer('unknown', 0, 'Collecting gameplay samples');

  if (system.thermalThrottling === true) return answer('thermal', 0.95, 'Adapter reported active thermal throttling');
  if (system.powerLimited === true) return answer('power', 0.9, 'Adapter reported active power limiting');
  if (Number.isFinite(system.vramBudgetBytes) && system.vramBudgetBytes > 0 &&
      Number.isFinite(system.vramUsedBytes) && system.vramUsedBytes / system.vramBudgetBytes >= 0.95) {
    return answer('vram', 0.93, 'Renderer usage is at least 95% of its memory budget');
  }
  if (Number.isFinite(system.ramTotalBytes) && system.ramTotalBytes > 0 &&
      Number.isFinite(system.ramAvailableBytes) && system.ramAvailableBytes >= 0 &&
      system.ramAvailableBytes / system.ramTotalBytes < 0.05) {
    return answer('ram', 0.88, 'Available system memory is below 5%');
  }
  const stage = measuredStage(metrics);
  if (stage) return stage;
  if (metrics.frame.p95Ms <= budgetMs * SLOW_FRAME_RATIO) return answer('within-budget', 0.9, 'P95 frame time meets the target');
  if (system.shaderCompiling === true) return answer('shader', 0.85, 'Adapter reported shader compilation during slow frames');
  if (system.streamingStall === true) return answer('streaming', 0.85, 'Adapter reported a blocking asset dependency');
  if (system.synchronizationStall === true) return answer('sync', 0.85, 'Adapter reported a blocking synchronization point');
  if (system.gcStall === true) return answer('gc', 0.85, 'Adapter reported a garbage collection pause');

  const main = observed(metrics, 'mainMs');
  const render = observed(metrics, 'renderMs');
  const gpu = observed(metrics, 'gpuMs');
  const cpu = Math.max(main ?? 0, render ?? 0);
  const limit = budgetMs * 0.85;
  if (gpu !== null && gpu >= limit && gpu - cpu > budgetMs * 0.12) {
    return answer('gpu', main !== null ? 0.93 : 0.78, 'Sustained GPU work approaches or exceeds the frame budget');
  }
  if (cpu >= limit && (gpu === null || cpu - gpu > budgetMs * 0.12)) {
    return answer(main === cpu ? 'main-thread' : 'render-thread', gpu === null ? 0.78 : 0.93,
      'Sustained CPU work approaches or exceeds the frame budget');
  }
  if (gpu !== null && gpu >= limit && cpu >= limit) {
    return answer('mixed', 0.82, 'CPU and GPU both approach or exceed the frame budget');
  }
  return answer('unknown', 0.35, 'Slow frames lack enough timing evidence to choose a setting');
}
