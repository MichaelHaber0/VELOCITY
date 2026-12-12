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

## CPU-side measures that were verified in tests
- City subtree transforms are frozen after generation (`freeze.test.cjs`: bit-exact vs full recompute over 400 sprint frames).
- Leak checks over repeated passes and two new-game cycles: geometries 660 → 660, textures 97 → 97, scene root children 192 → 192 (last chain run).
- Input latency / resolution cap behaviour covered by `input.test.cjs` and `resolution.test.cjs` (synthetic).

## Known unmeasured costs (do not claim they are fine)
- Toy facade / stud / asphalt ground shader cost on a GT 710 (texture fetches, ALU) — unmeasured; mitigation is Toy-brick style off or the Low preset.
- Shadow maps 2048/4096, SSAO, sun shafts, camera motion blur at High — unmeasured.
- Crowd of figures (11 draw calls each) — unmeasured on hardware.
- No occlusion culling, no texture compression (KTX2/basis), no VSync option (needs an Electron shell bump) — listed as FAIL in the checklist.

## Budget the visual workstreams must respect
Textures ≤ 1024² (hero ≤ 2048²), no new point lights, no per-frame allocations, every new full-screen pass / shadow / particle system needs a cheap or off state in Low / `perfLight`, ≤ 2 extra draw calls per figure, ≤ 12 k tris hero, ≤ 5 k tris per prop.

## To close this report
Run the 60 s benchmark on the GT 710 PC at Low, Medium, High (1080p and 720p), paste the copied results here, and re-run `tools/gen_release_report.py` after updating `tools/release_status.py`.
