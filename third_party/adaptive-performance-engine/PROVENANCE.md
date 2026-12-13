# Adaptive Performance Engine (APE), vendored

Third-party performance module, kept separate from the game's own source.

| | |
| --- | --- |
| Upstream | `MichaelHaber0/adaptive-performance-engine` (private, same owner as this repository) |
| Commit | `41671dd9c4d5d16b0e697dcb3174611ead0f5afa` (2026-12-12, "Add skippable calibration, hardware profiles and comparisons to the three-scene Windows lab") |
| Copied unmodified | `src/*.mjs`, `adapters/webgl.mjs`, `adapters/velocity.mjs`, `SDK.md` |
| Not copied | the Windows diagnostics app (`app/`), CLI, packaging scripts and APE's own tests; they are not part of the game |
| Licence | upstream has no licence file; written for this project by the same owner |

SHA-256 of the copied files (compare with upstream before replacing anything):

```
31f286eab046cd8335fb96feabb72a55ad817123ad91975a8c0ed5096d171309  src/calibration.mjs
8eb05d5a5d751b1c56a37b128193110b39b7e085eec45e196f989c5cd1728d73  src/diagnose.mjs
b495d176471e1dd43f2bd05dda9282a23dc93af05f458af38bf5f63e31c96db0  src/index.mjs
d5444b98368d553fcb0f3f8b854b1279a8559b480bad9c6c8b7a58bfb3fa17b2  src/telemetry.mjs
3edb580578af01076ce1bb92e17a1a05932b4f15b2bebac1c4320f7d2277ec10  adapters/velocity.mjs
602e7d855bbe66bf02b74af60919b712a84affe17851bc495cbede846886d8b8  adapters/webgl.mjs
bfac05742b6ef841f2f62d57cc05a7664d503a445beab5aa2a34ec75a0a508ff  SDK.md
```

## How it is built into the game

`node tools/build_ape.mjs` bundles `adapters/velocity.mjs` with esbuild into `src/ape.bundle.js` (global `VelocityApe`). That file is listed in `src/order.txt` just before `game.js`, so `node tools/build.mjs` includes it. `node tools/build_ape.mjs --check` fails if the committed bundle no longer matches the vendored sources. Do not hand-edit `src/ape.bundle.js`.

## What it does in the game, and what it never does

- **Off by default.** It runs only when Settings > "Adaptive Performance Engine" is ticked (takes effect on the next launch) or the page is opened with `?ape=1`. With it off no APE code runs: `Game._ape` stays undefined and every hook is a no-op optional call.
- **Only render scale.** When on, it replaces the game's own coarse resolution stepping (`_dyn`) with APE's measured scale control. The player's frame limit, render-height cap, Render scale setting and "adaptive" setting still apply, and the game's own performance-lighting fallback stays active.
- **Falls back to stock behaviour.** If the browser has no WebGL 2 GPU timer (`EXT_disjoint_timer_query_webgl2`), if anything throws, or if the context is lost, the adapter retires itself, restores scale 1 and the game continues exactly as without it.
- **Does not touch** gameplay, missions, saves, audio, assets, the city or any visual setting other than the scale multiplier.
- **Cinematics and the built-in 60-second benchmark** are reported to APE as "cutscene", so it never changes scale during them.
- No performance gain is claimed. APE's own documentation says its VELOCITY comparison is a single short run on one GeForce GT 710; see `docs/VELOCITY.md` upstream.

Differences from APE's own installer (`tools/install-velocity.mjs`), which only accepts three old revisions of this repository: the hooks were applied by hand at the current revision, the opt-in also comes from a Settings row (the packaged app cannot be started with `?ape=1`), only the resolution-stepping block is disabled while APE is active (the installer also disabled the game's automatic performance-lighting fallback), and the unrelated `tools/build.mjs` Windows-path change is not applied.
