# PRODUCTION_PLAN.md

Budget: **$0**. Everything below is free/open tooling, run in a Linux container.

## Toolchain inventory (real versions on this machine)
| Tool | Version | Role | Status |
|---|---|---|---|
| Blender (pip `bpy`) | 5.3.1 | Model toy parts, props, city kits → GLB | **Used** |
| Blender standalone | 4.2.23 (downloaded earlier) | Fallback | Installed, unused this phase |
| Python | 3.13.18 | Build/asset/audio scripts | **Used** |
| numpy / scipy / soundfile / Pillow | 2.5.3 / 1.18.1 / 0.14.0 / 13.0.0 | Audio synthesis, images | **Used** |
| FFmpeg | 6.1.1 (libvorbis, libopus) | Audio encode | **Used** (audio workstream) |
| Node.js / npm | 22.23.5 | Build, Electron, tests | **Used** |
| Three.js / Electron / electron-builder | 0.170 / 33.2.0 / 25.1.8 | Runtime and packaging | **Used** |
| Playwright + Chromium (SwiftShader) | preinstalled | Headless visual/regression tests | **Used** |
| Git | 2.43.0 | Version control, checkpoints | **Used** |
| Godot / Unreal / Unity | — | Alternative engines | Evaluated, **not installed** (port would discard the shipped runtime/updater) |
| Material Maker / Krita | — | Texture authoring | Not installed — textures are generated procedurally (canvas/GLSL/numpy) |
| Audacity / LMMS | — | Audio editing/sequencing | Not installed — audio is synthesised by Python/numpy |
| RenderDoc | — | GPU capture | Not installed — needs a GPU |
| Poly Haven / ambientCG / Kenney / Sonniss / Freesound | — | Asset libraries | Reachability probed (Poly Haven, ambientCG, Freesound homepage OK; Kenney and Sonniss returned 403). **No asset from any of them is used.** |

## Phases and status
1. Audit + checkpoint — done (tag `checkpoint/pre-brick-overhaul`).
2. Toolchain + docs — this file, `GAME_OVERHAUL.md`, `ART_DIRECTION.md`, `THIRD_PARTY_ASSETS.md`, `ASSET_MANIFEST.json`, `TEST_RESULTS.md`.
3. Toy characters — done (see `GAME_OVERHAUL.md`).
4. Environment/material pass — done (shader-level; Blender brick props not done).
5. Destruction — done (effect-level).
6. Camera — done (third person default, V toggles).
7. Audio — done and merged (measured only; no listening possible here). See `AUDIO_DIRECTION.md`, `docs/AUDIO_REPORT.md`.
8. UI skin — CSS done; audio bus sliders, reduced dynamic range, interface size / high-contrast / calm mode in Settings.
9. Performance — only proxy measurements possible here; see `TEST_RESULTS.md`.
10. Packaging — `npm run dist:win` (Windows zip; not tested on Windows).

## Risks
* Audio merge conflicts in `src/ui.js`, `src/game.js`, `src/player.js`, `src/npc.js`.
* The in-game updater whitelists `index.html, vendor.js, assets.pack.js, game.js`; audio packs are embedded into `vendor.js` to avoid new files.
* No real-hardware validation (GPU, Windows) is possible in this environment.
