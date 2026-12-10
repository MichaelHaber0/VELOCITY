# VELOCITY: After the Strike

A 3D open-world super-speed action-adventure for Windows, built with Electron + Three.js.

## Run (Windows)
Unzip `VELOCITY-After-the-Strike-win64.zip` and run `VELOCITY After the Strike.exe`.
(Unsigned build: Windows SmartScreen may warn — choose *More info → Run anyway*.)
Fullscreen toggles with F11 / Alt+Enter. A GPU with WebGL2 is required.

## Develop
```bash
npm install
npm run build      # bundle src/ -> game/
npm start          # run in Electron
npm run dist:win   # package Windows build into dist/win-unpacked
```

Source lives in `src/` (concatenated in the order in `src/order.txt`); `tools/build.mjs` bundles it.

## Cinematics
Main menu / pause menu → **Cinematics**: 16 scripted set-pieces (about 8¾ minutes with *Play All*). They are not pre-rendered video: a director (`src/cinematics.js`, scenes in `src/cinedefs.js`) drives the real hero through a virtual input layer, so the sprinting, wall-running, water-running, phasing, lightning, tornado, clones, time reversal, Speed Vision, melee combat and two boss fights you see are the game's own mechanics. ENTER skips a scene, ESC leaves. Launching from the pause menu snapshots and restores your position, stats and progression; nothing in a cinematic grants XP or counts toward missions.

Status: verified only in headless Chromium (software rendering) — every scene plays to the end and cleans up, but timing/feel on a real GPU is untested.

## 3D assets & Blender pipeline
Real models are embedded from `game/assets.pack.js` (see `ASSET_CREDITS.md`; CC0 from Poly Haven). They are optimised with **Blender** (free) using the scripts in `tools/`:
`fetch_assets.py` (download) → `blender_pack.py` (decimate/shrink/export) → `pack_default.sh` (bundle). Trees (`blender_trees.py`), cars (`blender_cars.py`) and a few city props (`blender_make.py`) are modelled from scratch in Blender.
If a model is missing the game falls back to its old procedural geometry.
