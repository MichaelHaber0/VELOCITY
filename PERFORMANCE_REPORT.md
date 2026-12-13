# PERFORMANCE_REPORT.md

**Real-hardware performance: UNVERIFIED.** No FPS, 1 % low or frame-time percentile has ever been measured on a GPU. Target PC: i7-2600, 16 GB, GeForce GT 710 (2 GB), Windows 10. Everything below is a proxy from headless Chromium with SwiftShader (software GL), where timings are meaningless.

## What exists to measure it
- F3 frame-time overlay (avg / 1 % low FPS, p50/p95/p99 ms, counts of frames > 33 ms and > 50 ms).
- Pause menu → Benchmark: a scripted 60 s run (camera pan → sprint with turns → 3 enemies + brick shatter). Results are stored locally and are copyable. **This is how the owner can produce the first real number.** (`test/browser/bench.test.cjs` checks the maths and a simulated run, not a GPU.)
- Frame limiter 30/60/120/off, AA, shadow resolution, texture quality, reflection quality, dynamic resolution, Low preset, GPU-name auto-preset (applies only on a weak GPU), Toy-brick style toggle (`limiter.test.cjs`, `resolution.test.cjs`).

## Geometry-load proxy (renderer.info, headless; from `TEST_RESULTS.md` §2)
| Scene | Toy style: draw calls / tris | Classic style: draw calls / tris |
|---|---|---|
| 24 figures only | 264 / 165,180 | 601 / 368,374 |
| Street view | 1,081 / 1.82 M | 1,696 / 2.50 M |
| Aerial view | 952 / 1.60 M | 1,579 / 2.29 M |

A toy figure ≈ 11 draw calls / 6.9 k tris (was ≈ 25 / 15.3 k). This is geometry load, not frame rate. 1.8 M triangles in the street view is high for a GT 710 even though draw calls are modest; the Low preset and dynamic resolution exist for that reason and remain unproven on the real card.

## Far-distance tree LOD (this round; proxy numbers, third-person camera at street level, yaw 0)
Trees were the largest single triangle cost: the `toy_tree_*` models are 1.8k–7.8k triangles each and were drawn in full out to the cull range (~540 m). New: `toy_tree_*_lod` models (decimated by `tools/blender_lod.py`, 10–22 % of the triangles, studs dropped) are drawn per instance beyond `Assets.lodDist()` (165 m high / 135 m medium / 100 m low; `src/assets.js`). Triangles in the camera frustum, all meshes, LOD off → on:

| Spot (x, z) | Without LOD | With LOD | Saved |
|---|---:|---:|---:|
| (122, 40) start street | 1,444k | 1,012k | 30 % |
| (0, 0) downtown | 1,772k | 1,267k | 28 % |
| (300, −200) | 2,481k | 1,371k | 45 % |
| (−600, −300) | 2,084k | 1,010k | 52 % |
| (−300, 250) | 1,544k | 1,461k | 5 % |
| (200, 200) | 1,449k | 1,428k | 1 % |
| (500, 500) | 1,364k | 1,346k | 1 % |
| (−100, −700) near the park | 3,009k | 998k | 67 % |

Same eight spots on the Low preset (what the GT 710 target gets; LOD distance 100 m) and Medium (135 m), triangles in the frustum, LOD off → on:

| Spot (x, z) | Low off → on | Medium off → on |
|---|---:|---:|
| (122, 40) | 821k → 807k | 1,026k → 902k |
| (0, 0) | 1,075k → 1,088k (calls 445 → 501) | 1,442k → 1,202k |
| (300, −200) | 1,507k → 1,137k | 2,071k → 1,284k |
| (−600, −300) | 1,274k → 791k | 1,541k → 865k |
| (−300, 250) | 1,379k → 1,352k | 1,482k → 1,418k |
| (200, 200) | 1,317k → 1,308k | 1,420k → 1,390k |
| (500, 500) | 1,180k → 1,160k | 1,263k → 1,214k |
| (−100, −700) | 1,717k → 646k | 2,430k → 780k |

On Low the LOD only pays where trees are dense (park, outskirts: −35 % to −62 %); downtown it is neutral in triangles and costs about 12 % more draw calls (445 → 501), so it is no clear win there — whether it helps or hurts frame time on a GT 710 is unmeasured. What still dominates a Low-preset view after the LOD: `win_frame` instanced real windows (193–528 k triangles with up to ~6,600 instances inside the 80 m ring, not frustum-culled), the constant instanced city pools (~218 k), `road_concrete` (93–167 k). These belong to the ws2/ws4 visual workstreams (window and road geometry); a lighter far-window frame is the obvious next saving.

The heaviest view fell from 3.0 M to 1.46 M triangles (High). Cost: the near/far split makes up to ~8 % more draw calls where a cell holds both near and far trees (e.g. 544 → 585 downtown), one `Assets.cull` pass (every 0.35 s) takes 0.16 ms on average. Visual check: park view at 1280×720, LOD on vs off (zoomed crops compared by eye) — the canopies keep their stepped-disc silhouette, only the studs vanish; no one has looked at it on a real display. Real-GPU frame time is still UNVERIFIED (`test/browser/lod.test.cjs` proves the numbers above, not the FPS).

## After merging the ChatGPT workstreams (ws1 figures, ws4 districts, ws5 effects/UI)
Same eight spots, Low preset, in-frustum triangles with the tree LOD on (before merge → after): (122, 40) 807k → 918k, (0, 0) 1,088k → 1,024k (draw calls 501 → 378), (300, −200) 1,137k → 1,111k, (−600, −300) 791k → 768k, (−300, 250) 1,352k → 1,328k, (200, 200) 1,308k → 1,313k, (500, 500) 1,160k → 1,108k, (−100, −700) 646k → 641k. The branching tree crowns are 2,708 triangles each for the a/b/c/jac models (was 1,984–7,848; the LODs are 516, 19 %); the start street grew about 14 % from the market-row dressing, the other spots did not. This is a software-GL geometry proxy only: ws5's new effects (pooled spark/ring/dust sprites, stud HUD, trails) and the extra pedestrians/parked cars have no GPU measurement; the Low preset and `perfLight` keep the cheap paths the workstreams were told to preserve.

## ws2 materials merge — Low-preset geometry proxy
`visual/ws2-materials` adds no models, textures, passes or lights (its own statement; the Low-view counts below agree). Low preset, view with far-tree LOD, thousand triangles / draw calls, before (dev tip with APE off) → after (merged tree), same eight locations as the earlier tables (the first, fifth and sixth moved with random traffic and pedestrians): (122,40) 918k/156 → 803k/156, (0,0) 1,032k/390 → 1,011k/369, (300,-200) 1,111k/182 → 1,111k/182, (-600,-300) 768k/204 → 768k/204, (-300,250) 1,338k/458 → 1,308k/410, (200,200) 1,305k/388 → 1,291k/368, (500,500) 1,120k/369 → 1,114k/360, (-100,-700) 641k/202 → 641k/202. Geometry is neutral. **Fragment-shader cost of the new road/paving/façade/glass code is unmeasured** (software GL cannot tell); by construction `uMaterialDetail` is 0 on Low and in performance-lighting mode, so fine wear is skipped there, and ws2 reports zero texture fetches for the road/paver/kerb/paint code (terrain keeps one 32×32 district-map lookup).

## APE booster merge (opt-in) — no gain is claimed
`third_party/adaptive-performance-engine/` (APE, commit `41671dd`) is merged as an optional module that is **off by default**. What was measured here:

| Check | Result |
| --- | --- |
| Size added to `game/game.js` | +32 KB (2,144 KB → 2,179 KB, one bundle plus the hooks); parsed at start even when off |
| Work done per frame when off | five optional calls on an undefined field (`this._ape?.…`); no APE code runs, no timers, no queries |
| Screenshots with APE off, seven scenes, 1280×720, old build vs integrated build | interior_apartment and ws4_alley bit-identical; street_day, hero_suit_front, combat, destruction, lighting_22_rain differ from the old build no more than two runs of the old build differ from each other (moving traffic, NPCs and debris are not deterministic), so identity is shown for the static scenes only |
| APE on, headless software GL | no GPU timer exists, so APE retires itself and the stock path runs (tested); with a stubbed timer the active path runs, lowers the scale under slow frames (lowest 0.92 in the test), obeys the render-height cap and gives the scale back when "adaptive" is switched off |

What is **not** known: whether APE improves frame rate or frame pacing on real hardware. Software GL has no GPU timer and says nothing about shader cost. APE's own documentation shows one five-second capture pair on a GeForce GT 710 (average 29.51 vs 29.61 fps at a 30 fps cap) and says itself that it cannot establish a gain. Treat APE as an experiment until matched, repeated stock/APE sessions on the target PC exist (tick the Settings row, relaunch, compare with the in-game F3 frame times).

## ws3 lighting merge — cost is unmeasured
`visual/ws3-lighting` adds wet-street reflections to the post pass (High only, `uReflection`), animated water meshes, fountain spray, rain splashes and lamp haze. By construction (`cheap = quality low || perfLight` in `src/game.js`, `src/world.js`) the water meshes, spray, splashes, lamp haze, reflections, motion blur and AO are off on Low / light-render mode, and the rain line count is capped (1,500 instead of 4,800). Low-preset captures confirm they render without errors; nothing has measured the GPU cost of the High/Medium paths (software GL says nothing about shader cost) and the geometry proxies in this report were not re-run after ws3.

## CPU-side measures that were verified in tests
- City subtree transforms are frozen after generation (`freeze.test.cjs`: bit-exact vs full recompute over 400 sprint frames).
- Leak checks over repeated passes and two new-game cycles: geometries 660 → 660, textures 97 → 97, scene root children 192 → 192 (last chain run).
- Input latency / resolution cap behaviour covered by `input.test.cjs` and `resolution.test.cjs` (synthetic).
- Enemy path planner (`src/nav.js`, grid A*): at most one search per frame, 1.5–2.7 ms per search in the headless container (112 searches in `enemy_nav.test.cjs`, slowest 2.7 ms), only run for an enemy that cannot see the player or is hardly moving, then at most once a second per enemy. The GT 710 target machine is slower; the cost there is unmeasured.

## Known unmeasured costs (do not claim they are fine)
- Toy facade / stud / asphalt ground shader cost on a GT 710 (texture fetches, ALU) — unmeasured; mitigation is Toy-brick style off or the Low preset.
- Shadow maps 2048/4096, SSAO, sun shafts, camera motion blur at High — unmeasured.
- Crowd of figures (11 draw calls each) — unmeasured on hardware.
- No occlusion culling, no texture compression (KTX2/basis), no VSync option (needs an Electron shell bump) — listed as FAIL in the checklist.

## Budget the visual workstreams must respect
Textures ≤ 1024² (hero ≤ 2048²), no new point lights, no per-frame allocations, every new full-screen pass / shadow / particle system needs a cheap or off state in Low / `perfLight`, ≤ 2 extra draw calls per figure, ≤ 12 k tris hero, ≤ 5 k tris per prop.

## To close this report
Run the 60 s benchmark on the GT 710 PC at Low, Medium, High (1080p and 720p), paste the copied results here, and re-run `tools/gen_release_report.py` after updating `tools/release_status.py`.
