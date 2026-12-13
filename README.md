# VELOCITY: After the Strike

A 3D open-world super-speed action-adventure for Windows, built with Electron + Three.js.

## Brick-toy overhaul (current look)
The game now presents as an original brick-toy world: articulated plastic figures (`tools/blender_toy.py`, `src/toy.js`), brick-course facades and studded roofs/sidewalks (shaders in `src/city.js` / `src/world.js`), brick vehicles, trees and street props (`tools/blender_toycars.py`, `blender_toytrees.py`, `blender_toyprops.py`), pooled brick debris (`src/bricks.js`) and a plastic UI skin. All designs are original; nothing is extracted from, or presented as, any commercial toy or game product. Settings → **Toy-brick style** turns the look off (the earlier models remain as fallbacks).
Third person is now the default camera; press **V** (or Settings → Camera view) for first person. Read `GAME_OVERHAUL.md` (what exists, what does not), `ART_DIRECTION.md`, `TEST_RESULTS.md` (what was actually run) and `docs/RELEASE_REPORT.md` (checklist + scorecard — the release standard is **not** met; see its limitations). Sections below that describe "fully first person" or the "skinned human sculpt" describe the earlier look.

## Controls (defaults, remappable in Settings)
W A S D move · Shift super-speed sprint · Space jump · Ctrl/B brake-slide · E interact · Q Speed Vision · R lightning · F phase · G tornado · X clones · T time · Z dodge · 1–7 special powers · H heal · Y temporal · V camera view · C outfit · M map · J journal · Tab skills · Esc pause. A gamepad is read through the browser Gamepad API (untested on real controllers here).

F3 shows a live FPS / frame-time overlay. Pause → Settings → *Run 60-second benchmark* plays a scripted run and reports FPS, 1 % low and p95/p99 frame time for *your* PC (local only, nothing is uploaded).

## Tests
`npm test` runs the updater tests (no extra dependencies). `npm run test:browser` runs the headless-Chromium checks in `test/browser/` (save + settings persistence, interiors, real keyboard/gamepad input, frame limiter and quality settings, procedural animation, resource growth across transitions, the benchmark tool, all 25 mission scripts); it needs Playwright. These use software rendering and say nothing about real-GPU frame rate.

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

## Characters & faces
Every person in the game (hero, civilians, enemies, bosses) is the same skinned human sculpt (`src/bodydata.js`); pedestrians and ordinary enemies use a vertex-clustered low-poly copy of it (denser on the head, built at load time). Faces are **procedural, resolution-independent shader art** on that sculpt (`realBodyMat` in `src/character.js`): eyes with fibre-pattern irises, limbal rings, catch-lights and lid shading; brows; lips; nostrils; skin pores, blush, freckles and age lines; stubble, mustache, goatee or full beard; and scars. Each character gets its own parameter set (derived deterministically from their appearance, or hand-designed for the eight bosses), plus mild jaw/chin/cheek shape morphs from the creator's *face shape* choice.

Limits: the face is painted onto the sculpt's geometry, so features that need real geometry (lips protruding, deep eye sockets, ears) are only as detailed as the 32k-vertex sculpt. There is one (male, muscular) base body; sliders reshape its width only slightly, and women are approximated with a narrower build, softer face parameters, fuller lips and stronger lashes rather than a separate female sculpt. The four named story NPCs and eight bosses have hand-designed faces; everyone else gets a seed-derived one. Only verified in headless Chromium with software rendering.

## 3D assets & Blender pipeline
Real models are embedded from `game/assets.pack.js` (see `ASSET_CREDITS.md`; all original Blender models, see tools/blender_props.py). They are optimised with **Blender** (free) using the scripts in `tools/`:
`fetch_assets.py` (download) → `blender_pack.py` (decimate/shrink/export) → `pack_default.sh` (bundle). Trees (`blender_trees.py`), cars (`blender_cars.py`) and a few city props (`blender_make.py`) are modelled from scratch in Blender.
**Roads and buildings (`tools/blender_city.py`)**: road tiles (asphalt, curbs, paver sidewalks, double-yellow/dashed/edge lines, zebra crossings, stop lines) and seven building kits (plinth, cornice, pilasters, fins, string courses, parapets, loading docks, porches) plus a gable roof are modelled in Blender. Road tiles are draped on the terrain at load. Building kits are "9-slice": the Blender trim keeps its real-world size on any footprint, while the facade shader still paints windows, shops and night lights. Honest limits: window/glass detail is shader-painted (not geometry), only ~7 archetypes exist (neighbouring buildings of one type share trim), road corners are square, and none of it has been run on a real GPU (only software-rendered headless Chromium). If a Blender model or its shader is unavailable the game falls back to the earlier procedural roads and boxes.

**Real windows**: buildings within ~95 m of the camera get Blender-modelled window frames, mullions, sills, lintels and glass panes (up to 9,000 instances); farther buildings keep the shader-painted windows (a level-of-detail switch).

**The Warehouse (your base, `tools/blender_base.py`)**: the HQ is now a converted warehouse in Old Meridian with a Blender-modelled exterior (corrugated walls, roller door, neon sign, floodlights, skylights) and interior (shell with roof trusses, monitor-wall console, chair, workbench, lockers, lamps, suit stand). **Dex Okafor**, your guy in the chair, sits at the console; talk to him there (his lines change as the story advances) and meet him in the first Warehouse cutscene.
If a model is missing the game falls back to its old procedural geometry.

**Props and interiors (`tools/blender_props.py`, `tools/blender_interiors.py`)**: the 40 street props and furniture pieces that used to be CC0 Poly Haven stand-ins (cones, hydrants, bins, lamp, bench, barrels, crates, sofas, tables, cabinets, carts, generator, wheelchair, …) are now original Blender models under the same asset names. Interiors have Blender floors/wall dressing (`int_<name>`) plus modelled furniture (apartment bed/wardrobe/TV/desk, hospital beds/desk/partition, lab platform/consoles, base pillars, underground track/pillars, Warehouse stations/core pod). The old box meshes are kept invisible as collision only. Not yet remodelled: the Warehouse's ceiling-light slabs and accent strips, the ruined lab's rubble blocks, the interior walls/ceilings/floors themselves (still plain boxes, dressed by the Blender overlays), and the character body (the supplied ZBrush sculpt).

**Smooth look**: a depth-based camera motion blur (Settings > Motion blur, 0 to 1; off with Motion effects off; auto-skipped on camera cuts) sits on top of the existing speed blur. Frame time is de-jittered for the simulation (the FPS counter still shows true frame time), and the adaptive render scale keeps the frame rate near 60. Verified only in headless Chromium: the blur renders and the resize path works, but real-GPU smoothness and cost are untested.

**Ambient occlusion**: a slope-aware screen-space AO (16 depth taps, ordered-dither rotation, Settings > Ambient occlusion) adds contact shading at building bases, under cars and in recesses. Off on the Low preset. Tested only in headless Chromium; its real-GPU cost is unmeasured.

**First person**: play is now fully first person (`src/fpview.js`). You see sleeved arms and hands (punch, sprint-pump, cast glow), a blob shadow, and legs when you look down (run cycle, air tuck, slide). The eye has a smoothed crouch/slide height, walking bob, landing dip and strafe lean. Cutscenes, cinematics and any scripted camera automatically switch to the full third-person body; the old V toggle is gone. For performance the city's building meshes are split into 400 m cells that are frustum-culled (about 25% fewer triangles in the test spots; draw calls stay around 1000). The arms and legs are simple primitives, not the sculpted body, and the whole thing is only tested in headless Chromium.

## Realistic limbs, performance lighting, no grain

- **First-person limbs** are now original Blender models (`tools/blender_fpv.py`): sleeved arms with cuffs, palms, curled fingers and thumb, plus thighs, knee pads and boots for the legs. The viewmodel has a fixed FOV and mouse-look sway. These are simple lofted-tube models, not the ZBrush body sculpt.
- **Film grain removed.**
- **Performance lighting** (Settings, or auto-enabled when fps stays under ~48): no shadows, bloom, AO, sun shafts or sharpen pass; stronger hemisphere and interior light instead.
- **Low-end work:** building cells are frustum- and distance-culled, smaller window/prop ranges, thicker fog on low settings, MSAA 2 on low/medium/perf-light, dynamic resolution targets 55-58 fps. MSAA changes apply on next launch.

**Honesty:** none of this was run on a real GPU or Windows PC. Only headless software rendering was available, so a steady 60 fps on low-end hardware is a target, not a verified result. The measured proxy is about 35% fewer triangles and 17-20% fewer draw calls, plus fewer render passes under performance lighting.

**Low-end round 2:** breakable street props (benches, bins, meters, bags...) were individual meshes drawn at any distance; they are now distance-culled (95 m low/perf-light, 150 m medium, 240 m high), and small instanced props have a tighter range on low tiers. In the software-render bench, draw calls in a typical street view fell from ~775 to ~220 (low + performance lighting) and ~920 to ~400 (ultra). Still not measured on real hardware.

**Map marker + combat models:** the minimap and full map no longer use a white arrow in a round frame; the player is a bolt emblem with a view cone and the minimap has a chamfered octagon frame. The combat drone, enemy pistol and race/checkpoint gate are now original Blender models (`tools/blender_combat.py`) instead of primitive shapes. Remaining primitives are small: boss/NPC accessory boxes, the sky dome, platforms in the Field dimension and some interior fallbacks.

**Gear and regalia:** enemy helmets, plate-carrier vests, riot shields, scientist goggles, enhanced-enemy energy veins, the police cap, 8 unique boss regalia sets (capacitor pack, ice crystals, gravity halo, mirage feathers, stone pauldrons, chrono disc, void tendrils, golden halo), the metro train car and the quest beacon are now Blender models (`tools/blender_gear.py`). Old primitive versions remain as fallbacks. Still primitive: NPC/traffic car fallback boxes (only used if the car models fail to load), sky dome, Field-dimension platforms, FX shapes (rings, telegraphs).

**World objects:** Field-dimension platforms, energy generators, anomaly orbs, collectible shards, the warehouse/lab reactor cores and ring, the character-creator stage and the distant mountain range (ridged rock with snow caps) are now Blender models (`tools/blender_world.py`). Intentionally not meshes: the sky dome (a procedural sky shader), rain, weather, and flat effects (telegraph rings, bolts, sparks, boss field discs), which are shader/particle effects rather than models. Traffic-car fallback boxes remain only for the case the car models fail to load.

## Contributing / GitHub workflow
Source of truth is this repository. Edit `src/`; see `AGENTS.md`. Pushes rebuild `game/game.js` via GitHub Actions (`build.yml`, written but not yet run on GitHub). The "windows-build" workflow builds the unsigned Windows zip on demand (also not yet run on GitHub). Powers: bolts are now camera-facing glow ribbons, rings are soft and eased, particles fade smoothly, time-slow eases in/out, and the big powers add a camera FOV kick.

## Quality overhaul (in progress)
See `docs/QUALITY_PLAN.md` for the audit, engine decision, what changed and what is still unfinished.
