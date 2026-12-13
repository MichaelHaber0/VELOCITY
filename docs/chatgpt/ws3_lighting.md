# COMMON BRIEF (read fully before touching anything)

You are joining a team that builds **VELOCITY: After the Strike** — a 3D open-world superhero-speedster action RPG with an **original brick-toy visual style** (everything looks like moulded plastic construction toys), shipped as an Electron + Three.js (r170) Windows app.
Repo: https://github.com/MichaelHaber0/VELOCITY . Base branch for ALL your work: `claude/bold-ramanujan-nx1b35` (newest code; `main` is stale).

The owner has rated the current visual quality **unacceptable**. An independent review scored it **26/100**. You own ONE visual workstream (below). Four other ChatGPT accounts own the other four workstreams at the same time, and a Claude session (the maintainer) integrates, tests and merges. Stay inside your files and your D-numbers.

## Quality bar
A current premium licensed brick-toy action-adventure game: convincing moulded-plastic characters (bevels, clean specular highlights, printed details), crisp studs, glossy reflections, rich materials, cinematic lighting, satisfying destruction, a lived-in city. **Original designs only** — never use or imitate any real franchise, character, logo or name (no LEGO, Batman, DC, Marvel designs or trademarks), no ripped models/textures. Use only your own work or CC0 sources (Poly Haven, ambientCG, Kenney); record every external source in `ASSET_CREDITS.md`.

## Honesty rules (non-negotiable)
- Never say something is done, fixed or "looks great" unless you actually ran it and looked at an in-game screenshot. Say what you could not verify and mark it **UNVERIFIED**.
- Do not inflate scores. Before opening your PR, act as a harsh art director on your own after-screenshots and list the 5 worst remaining problems in the PR body.
- The game has only ever been run in headless Chromium with software GL. Nobody has run it on the owner's real PC (i7-2600, 16 GB, GeForce GT 710 2 GB, Windows 10). Performance claims are proxies, not real FPS.

## Setup
```bash
git clone https://github.com/MichaelHaber0/VELOCITY && cd VELOCITY
git checkout -b visual/<ws>-<topic> origin/claude/bold-ramanujan-nx1b35     # e.g. visual/ws2-asphalt
npm ci
npm i --no-save playwright && npx playwright install chromium               # screenshots + browser tests (not a repo dependency)
node tools/build.mjs                                                         # rebuilds game/game.js from src/*.js
```
Blender work (optional but expected for models): `pip install bpy` (or a local Blender 4.2+: `blender -b -P tools/blender_xxx.py -- OUT_DIR`). Scripts take the output dir as the last argument and write GLBs.
After producing a GLB: `python3 tools/repack_assets.py OUT_DIR` patches the model into `game/assets.pack.js` **for your local test only** (entry order preserved; `--list` / `--extract` also exist), then `python3 tools/gen_asset_manifest.py && node tools/build.mjs`.

## How to LOOK at the game (mandatory)
```bash
node tools/capture_quality.cjs --out quality-review/iterations/<ws>_01 --only street_day,hero_closeup,crowd_street
```
This loads the built game in headless Chromium and writes 1920×1080 JPGs of fixed scenes (`tools/capture_quality.cjs` lists them: street_day, hero_closeup, hero_front/side/back, civilian_front, crowd_street, dusk_bank, night_rain, aerial_downtown, park_lake, docks, industrial, combat, interior_apartment, interior_base, destruction). Baselines of the same scenes (before any of this work) are in `quality-review/baseline/`; the ranked problem list with evidence is `QUALITY_DEFICIENCIES.md` (D-01 … D-17). **Open the JPGs and look at them**; compare against the baseline. Add new scenes for your area at the END of the `SCENES` array in a block commented with your workstream name (other accounts edit the same array — append only, never reorder). A scene is one object, e.g. `{ id: 'my_scene', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'close', settle: 60, note: '…' }` (x/z world position, yaw facing, hour 0–24, w weather 0 clear / 1 overcast / 2 rain, cam 'front'|'side'|'back'|'close'|'aerial', `combat`/`smash`/`civ`/`interior` flags — read the loop in the tool for the rest). `--pre "<js>"` runs JS in the page first (handy for lighting experiments). Software GL means colours/lighting are the real shader output, frame timing is meaningless.

## Hard rules from AGENTS.md (breaking these breaks the game)
- Edit `src/*.js` (+ `src/index.html`). **Never hand-edit `game/game.js`, `game/vendor.js`, `game/assets.pack.js`.** All `src/` files share ONE scope (one IIFE); a syntax error only shows at runtime, so always run `node tools/build.mjs` and load the game (the capture tool does) before you push.
- **Do NOT commit anything under `game/` or `ASSET_MANIFEST.json`.** Run `git checkout -- game ASSET_MANIFEST.json` (or `git restore`) before committing. The maintainer rebuilds those after merging, so branches don't conflict on generated files.
- Models come from Blender scripts `tools/blender_*.py`. Commit the **script**, not hand-made binaries. Every Blender-model use in code keeps a primitive fallback (`Assets.has('name') ? model : old code`).
- Do not add city blocks/buildings without presetting `seed` and `ruinF` (see `src/city.js`; the seeded layout shifts and breaks mission points). The city group's transforms are frozen after generation (`City.freeze()`); if you move/rotate/scale anything under `City.group` afterwards call `City.thaw()` (`test/browser/freeze.test.cjs` checks).
- Updater: players update by downloading `game/` files; do not add new top-level files under `game/`. Changes to `electron/*` are NOT deliverable by the updater — avoid them.
- Keep the Low preset / `Game.perfLight` path working: every new full-screen pass, shadow, light or particle system needs a cheap or off state there. Budget on the target PC: 60 fps at 1080p-ish; textures ≤ 1024² (≤ 2048² for the hero only); no per-frame allocations; prefer procedural shaders and instancing; no new point lights.
- Tests must keep passing: `npm test` (updater) and `npm run test:browser` (~25 min, 230+ checks incl. HUD/accessibility/gamepad/layout/mission bot). Run at least the tests touching your files (`node test/browser/<name>.test.cjs`) and the full chain once before the final push. If a test needs updating because you changed intended behaviour, change it deliberately and say so in the PR.

## Git / hand-off protocol
- Small commits, one PR per coherent improvement, **PR base = `claude/bold-ramanujan-nx1b35`**, title `[WSn] <what>`. `git fetch origin claude/bold-ramanujan-nx1b35 && git rebase`/merge it often — the maintainer pushes there too.
- Commit message ends with a line saying which D-numbers it addresses. Never force-push shared branches; never push to `main`.
- Put before/after evidence in `quality-review/iterations/<ws>_NN/` (JPGs from the capture tool, nothing hand-edited) and reference the files in the PR body. Update only YOUR rows in `QUALITY_DEFICIENCIES.md` (status OPEN → PARTIAL/FIXED, with the screenshot that proves it).
- PR body template: **What changed** · **Files** · **Before/After screenshots (paths)** · **Tests run + exact results** · **UNVERIFIED** · **Performance notes** · **5 worst remaining problems**.
- If you cannot run commands at all (plain chat), deliver complete replacement code/diffs for your owned files only, and mark everything UNVERIFIED.

## Already done by the maintainer (do not redo)
Hair pieces rebuilt as head-shaped caps (hole in the crown fixed); idle arms relaxed; faint contact blob under figures; smaller/crisper studs on plaza/sidewalk/park ground and calmer asphalt blotches; boss-bar layout fix. Everything else in `QUALITY_DEFICIENCIES.md` is open.

---
# WORKSTREAM 3 — Lighting, sky, weather, water, reflections & post-processing

**Goal:** cinematic lighting with a clear sun direction, rich shadows, lit night and rain, glossy reflections on plastic, and believable water — without breaking the low-end preset.

**You own:** the lighting/sky/weather code in `src/world.js` (`sample()`, `update()` lighting block, sky shader, fog, environment map, lightning, water: lake and fountain) — **not** the ground shader block (another account owns it); the post-processing shader and settings at the top of `src/game.js` (SSAO, sun shafts, grade, AA/sharpen, motion blur uniforms, vignette) and `applyQuality`; rain/splash particles in `src/fx.js`; street-lamp light pools (`City.lampPool`) if needed.
**Do not touch:** materials of ground/facades, characters, UI, VFX other than rain/splash.

**Problems to fix:**
- **D-01** Flat/cold lighting: no readable sun direction at noon, pale outline fringes, characters float. A simple ×1.35 sun / ×0.72 ambient / ×1.12 exposure experiment changed almost nothing visually (tested and rejected) — fix the real causes: shadow-map resolution/bias/cascade (dark rectangular shadow patches on the asphalt in `street_day` look wrong — find out whether they are real building shadows or artefacts and fix), sun colour/angle, ambient hue, a stronger warm/cool split-tone grade, controlled bloom on bright speculars/windows, AO strength. Keep it readable: plastic highlights should pop.
- **D-08** Night + rain (`night_rain`): the lower ~45 % of the frame is pure black. Raise the night ambient floor, add cheap lamp light pools / emissive decals (no real point lights), wet-asphalt reflections (env-map/fresnel trick or planar-ish hack), raindrop splashes and streaks that read at 1080p, window glow spill, volumetric-feeling haze around lamps.
- **D-13** Water: fountain and lake are flat blue discs. Add animated normals, fresnel, sky reflection, foam edge, fountain spray particles (pooled).
- **D-14** Post: bloom is off/invisible in the default preset, AO is subtle, silhouettes show pale fringing — make the High preset visibly better and keep Low/perfLight untouched or cheaper than today.
- Dusk and dawn: keep the warm sky gradient (it is one of the best things in the game); check every hour of the day 0–24 (scene fields `hour` and `w`; `GAME.World.setTime(h)` and `GAME.World.setWeather(w, true)` exist for `--pre`) — add `lighting_*` scenes at 7, 12, 17, 19, 22 h, in clear/overcast/rain.

**Acceptance:** before/after of street_day, hero_closeup, dusk_bank, night_rain, park_lake, crowd_street + your lighting_* series. State the GPU cost of each new effect (passes, texture fetches, loops) and its Low-preset behaviour; the target PC is a GT 710. Keep `test/browser/resolution.test.cjs`, `bench.test.cjs` and `limiter.test.cjs` passing.
