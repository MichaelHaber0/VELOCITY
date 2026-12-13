import { AdaptiveEngine, FRAME_TARGETS } from '../src/index.mjs';
import { makeRenderScaleAdapter, WebGlGpuTimer } from './webgl.mjs';

export function createVelocityAdapter({ gl, resize, optIn }) {
  if (optIn !== true) return null;
  const timer = new WebGlGpuTimer(gl);
  if (!timer.available) return null;
  const engine = new AdaptiveEngine({ adapter: makeRenderScaleAdapter({ resize }) });
  let previous;
  let started = 0;
  let renderStarted;
  let enabled = false;
  let measuredPhase = 'menu';
  let brickUpdate = null;
  let failed = false;
  const receive = (frame, ms) => engine.submitGpuTime(frame.id, ms);
  const retire = () => {
    if (failed) return;
    failed = true;
    enabled = false;
    try { timer.dispose(); } catch { /* Context may already be lost. */ }
    try { engine.shutdown(); } catch { /* Game keeps the stock fallback. */ }
    try { resize(1); } catch { /* Renderer controls recovery. */ }
  };
  return {
    begin(ts, useAdaptive, stage, fpsCap) {
      if (failed) return;
      try {
        const cap = Number(fpsCap);
        const target = FRAME_TARGETS.includes(cap) ? cap : 60;
        if (target !== engine.targetFps) {
          engine.setTargetFps(target);
          previous = undefined;
        }
        if (useAdaptive !== enabled) {
          enabled = useAdaptive;
          engine.setQualityMode(enabled ? 'auto' : 'custom');
          engine.restoreDefaults();
          previous = undefined;
        }
        // The interval ending now belongs to the work submitted on the preceding callback.
        if (previous && previous.phase === stage) {
          previous.frameMs = ts - previous.nowMs;
          previous.nowMs = ts;
          previous.id = engine.submitFrame(previous);
        }
        previous = undefined;
        timer.poll(receive);
        engine.update();
        measuredPhase = stage;
        renderStarted = undefined;
        brickUpdate = null;
        started = performance.now();
      } catch {
        retire();
      }
    },
    beginRender() {
      renderStarted = performance.now();
      if (enabled && measuredPhase === 'play') {
        try { timer.begin(); } catch { retire(); }
      }
    },
    recordBrickUpdate(ms, active) {
      if (!failed && measuredPhase === 'play') brickUpdate = { ms, active };
    },
    end(ts, stage, scene) {
      if (failed) return;
      try {
        const finished = performance.now();
        if (measuredPhase === stage) {
          previous = { nowMs: ts, phase: stage, scene, mainMs: finished - started,
            renderMs: renderStarted === undefined ? undefined : finished - renderStarted };
        }
        timer.end(previous);
        const current = engine.getStatus();
        if (current.phase !== stage || current.scene !== scene) {
          engine.submitFrame({ nowMs: ts, phase: stage, scene });
          engine.update();
        }
        if (engine.getStatus().unavailableSetting) retire();
      } catch {
        retire();
      }
    },
    get active() { return !failed && enabled; },
    getDiagnostics() {
      const { phase, scene } = engine.getStatus();
      return { phase, scene, active: this.active, targetFps: engine.targetFps,
        renderScale: engine.settings['render-scale'].value, diagnosis: engine.getDiagnosis(),
        brickUpdate: brickUpdate && { ...brickUpdate }, metrics: engine.getPerformanceMetrics(), history: engine.getHistory() };
    },
    retire,
  };
}

export function velocityPhase(stage, foreground, scripted) {
  if (!foreground) return 'paused';
  if (scripted || stage === 'cutscene') return 'cutscene';
  if (stage === 'play') return 'play';
  return stage === 'menu' || stage === 'creator' ? 'menu' : 'paused';
}
