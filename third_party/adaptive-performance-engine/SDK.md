# Game integration SDK

Use `src/index.mjs` from a JavaScript host or bundle it into an existing renderer. Create the controller after the game renderer has initialized. If initialization throws, retain the game's stock quality controls.

```js
import { AdaptiveEngine } from './ape/src/index.mjs';
import { WebGlGpuTimer, makeRenderScaleAdapter } from './ape/adapters/webgl.mjs';

// The host binds its own transactional resize function and graphics context.
const adapter = makeRenderScaleAdapter({ resize: setInternalRenderScale });
const engine = new AdaptiveEngine({ adapter, targetFps: 60 });
const gpuTimer = new WebGlGpuTimer(gl);

function renderFrame(nowMs, frameMs, phase, scene) {
  gpuTimer.poll((id, ms) => engine.submitGpuTime(id, ms));
  if (phase === 'play') gpuTimer.begin();
  let id = null;
  try {
    const started = performance.now();
    drawScene();
    id = engine.submitFrame({ nowMs, frameMs, phase, scene, mainMs: performance.now() - started });
  } finally {
    gpuTimer.end(id);
  }
  engine.update(); // Apply changes after timed work and at a safe reconfiguration boundary.
}

function shutdown() {
  gpuTimer.dispose();
  engine.shutdown();
}
```

## Adapter contract

- Each descriptor includes `id`, numeric `levels` ordered from lower to higher quality, `cause` (`gpu`, `cpu`, `ram`, or `vram`), and `adaptive: true` only for explicitly safe cosmetic changes. Indices `initial`, `minimum`, and `maximum` describe the host's initial setting and its allowed range. Lower `impact` values make a reduction more likely.
- `applySetting(id, next, previous)` runs synchronously on the renderer thread. Return `true` only after the change succeeds. Restore `previous` before returning `false` or throwing. The controller latches a rejection in `getStatus().unavailableSetting`, and the host can return to its stock path.
- The host owns profile persistence, presentation timing, renderer resource lifecycle, and the active impact limits. Pass optional `ramTotalBytes`, `ramAvailableBytes`, `vramUsedBytes`, `vramBudgetBytes`, and measured diagnostic flags to `update()`. Source GPU budgets from the process and adapter actually rendering the game. DXGI's usage and budget are process scoped. [DXGI memory budget](https://learn.microsoft.com/en-us/windows/win32/api/dxgi1_4/nf-dxgi1_4-idxgiadapter3-queryvideomemoryinfo)
- Explicitly classify `play`, `menu`, `loading`, `paused`, or `cutscene`. Only play can trigger new recommendations. Stable scene IDs let the controller discard incomplete comparisons at transitions.
- Supply actual elapsed frame intervals before applying any game simulation timestep clamp. CPU and GPU durations are separate values. GPU query IDs allow delayed completion and are invalidated on window reset. [WebGL GPU queries](https://developer.mozilla.org/en-US/docs/Web/API/EXT_disjoint_timer_query)

## Diagnose stalls within a frame

Supply any measured critical-path durations with the associated frame. Use milliseconds and pass zero when you observed the stage and it took no time. Omit an unavailable duration. APE rejects negative values and stage times longer than the frame.

| Frame field | Measured work |
| --- | --- |
| `physicsMs` | Physics simulation |
| `gcPauseMs` | Garbage collection pause |
| `shaderCompileMs` | Blocking shader compilation |
| `streamingWaitMs` | Time waiting for an asset |
| `syncWaitMs` | Synchronization waits |

Read `metrics.workload[field].slowFrameEvidence` for the observed and significant slow-frame counts, GPU overlap and median stage duration on normal frames. Classification requires repeated events and at least 60% coverage. Overlapping evidence can yield a mixed diagnosis. The controller leaves render scale alone when a stage explains a slowdown.

## Controls and profiles

`setTargetFps`, `setQualityMode`, `lockSetting`, `setSetting`, and `restoreDefaults` support player controls. Set Custom mode to keep automatic changes off. Read `settings`, `getPerformanceMetrics()`, `getDiagnosis()`, `getFrameSeries()`, and `getHistory()` for diagnostics.

`calibrate()` tests multiple repeats of each preset in each supplied scene. Its `measure` callback owns warm-up and capture. The selector requires at least 90 frames and two seconds per run. It maximizes the sustainable FPS target first and then chooses the highest ranked preset that meets it in all runs. A display refresh cap is optional.

Use `makeProfileKey()` with versioned hardware, driver, game, display and configuration metadata before persisting `exportLearning()`. Changing any field changes the key. APE exposes `importLearning()` and `resetLearning()`. The browser implementation in `app/profile.mjs` and `app/dashboard.mjs` demonstrates skippable startup, settings restoration, invalidation and reset. A game host must supply its own representative scenes and save location. Keep the lab's preferences separate from game saves.

## VELOCITY example

Follow the [VELOCITY guide](VELOCITY.md) to build and test any of three supported revisions in a disposable checkout. Launch the rebuilt HTML with `?ape=1` to opt in. The adapter requires WebGL GPU queries. The game retains its normal controls when APE is absent or unavailable.

Use `window.velocityApeDiagnostics()` in the opt-in build to inspect its phase, metrics, and whether it owns adaptation. Keep automated gameplay and renderer tests separate from player update publication.
