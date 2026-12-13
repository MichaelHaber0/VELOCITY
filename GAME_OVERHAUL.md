# GAME_OVERHAUL.md — Brick-Toy Overhaul (living status document)

Last updated: 2026-12-11 (second prop batch, benchmark tool, leak fix). Branch: `claude/bold-ramanujan-nx1b35`. Rollback tag (local): `checkpoint/pre-brick-overhaul` = `a8425b5`.

## Mission
Turn *VELOCITY: After the Strike* into a cinematic, brick-toy-styled action game (articulated plastic toy figures, brick-built
world, brick destruction, original audio) while keeping its story, characters, missions and purpose. All art, models and
audio are original and generated here; nothing is taken from any third-party game, studio or product. The game is not an
official product of, or affiliated with, any toy or comic company.

## Honest scope statement (read first)
This work is done in a cloud Linux container: **no GPU, no Windows, no speakers, no controller, no attached user PC.**
Everything below was run only in headless Chromium with a software (SwiftShader) renderer. Consequences:

* No real-hardware frame rates exist. Nothing in this repository claims a measured FPS on real hardware.
* Subjective audio quality, mix balance and "does it sound good" are **UNVERIFIED** (only numeric analysis was possible).
* No 2-hour soak, no controller test, no clean-Windows install test, no independent human review have been done.
* The release standard in the project directive (95/100 scorecard) **is not met and is not claimed.** See `docs/RELEASE_REPORT.md`.

## Engine decision
Stay on **Three.js 0.170 + Electron 33** (existing, working, updater-compatible). Godot/Unreal/Unity were evaluated and
rejected: a port would discard the 25-mission story runtime, the in-game updater, and all existing systems in exchange
for assets we generate anyway. Cost: $0.

## What is implemented and was run
| Area | State | Evidence |
|---|---|---|
| Toy figures | Blender-modelled beveled parts (35 parts, weighted normals) → `toy_figure` GLB; printed faces/torsos via canvas atlas; 5 face styles, 8 hair styles, 6 civilian outfits + cop/tactical, 6 hero suit variants, 4 hero mask types; same joint hierarchy as before so all animation/gear code works; sculpted body kept as fallback | `docs/evidence/toy_*.jpg`, `src/toy.js`, `tools/blender_toy.py` |
| Rigid-limb animation | Existing state machine drives rigid parts (idle/fight stance/run/sprint/air/slide/cast/cheer/KO checked visually) | `docs/evidence/toy_animation_poses.jpg` |
| Enemies, bosses, NPCs | Render as toys through the same builder; boss/enemy gear attaches (checked in `bosses`/`en` scripts) | `docs/evidence/bosses_as_toys.jpg` |
| Contact shadows | Soft blob disc under every toy figure, visible only when shadow maps are off (Low preset, performance lighting, automatic performance switch); one shared material toggled by `Game.applyQuality`, kept flat on the ground while the player jumps/flies (hidden > 6 m up), stripped from afterimage ghosts | `src/toy.js` (`BlobShadow`), `test/browser/blob.test.cjs` |
| Accessibility | Settings → Interface size (0.8–1.6×), High-contrast HUD, Calm mode (no shake / streaks / blur / flashes / debris, restores previous values when switched off); existing: FOV, camera shake, screen flashes, motion blur, reduce effects, difficulty, full rebinding, gamepad menu navigation; minimum UI text 11 px | `src/access.js`, `test/browser/access.test.cjs`, `docs/evidence/acc_hud.jpg`, `acc_settings.jpg` |
| Footsteps / walk cycle | Walking figures now actually swing their legs (the stride phase only ran in run mode); foot strikes are emitted per half stride and drive surface-aware footstep sounds when the new audio engine is present | `src/character.js` (`onStep`), `src/player.js` (`footstep`, `surfaceKind`), `test/browser/anim.test.cjs` |
| Render height cap | Settings > Render height cap (auto, 1440, 1080, 900, 720, 576, 480 px): limits the internal render height whatever the window/monitor size, for slow GPUs; applies live | `src/game.js` (`capPR`), `src/ui.js`, `test/browser/resolution.test.cjs` |
| Menu layout on small screens | Settings and Controls use compact 3-column grids on windows up to 900 px tall so every option and the Back button stay on screen at 1280x720 and 1366x768; below ~640 px the panel scrolls. At Interface size 1.6 every panel stays inside the window (scrolling when taller) and the compact layouts follow the zoom-adjusted window size. Checked by `test/browser/settings_layout.test.cjs` (headless geometry only). | Done, tested in headless Chromium |
| Colour-independent HUD cues | Minimap markers are shape-coded (enemy diamond, point of interest ring, mission waypoint disc with core, own waypoint square) and the health / energy / XP bars have text labels. Partial: other HUD elements and world markers not audited. | Done (partial), tested in headless Chromium |
| Camera | Third person is now the default; `V` or Settings → Camera view toggles first person; first-person arms/legs are toy parts | `docs/evidence/third_person_sheet.jpg`, `first_person_toy_hands.jpg` |
| Bug found + fixed | `Player.yawTarget` undefined → NaN yaw when moving in third person (first person had hidden it) | commit `0cde354` |
| Environment | Facade shader: brick courses with bevel highlights, saturated colour; roofs/sidewalks/parks get stud patterns (distance-faded via derivatives); GLB props get a glossier, less metallic plastic pass | `docs/evidence/brick_environment_aerial.jpg` |
| Brick destruction | `src/bricks.js`: 420-piece pooled `InstancedMesh`, cheap physics, dust, brick "reassembly" on hero change; fed by `FX.debris`, explosions, crashes, thrown cars | `docs/evidence/brick_destruction.jpg` |
| Vehicles | `tools/blender_toycars.py`: sedan/hatch/SUV/sport/van/police/truck as chunky beveled blocks with slope-brick cabins, 2x2 studs on roof/hood/boot, popped-out wheels, glass slabs; police light-bar objects keep their names so the flashing code works; same footprints as the old cars; old low-poly cars remain as fallback | `docs/evidence/before_after_vehicles.jpg` |
| Trees | `tools/blender_toytrees.py`: stepped-disc balloon canopies, stacked-block canopies, tiered pines (6 types, swap 1:1 for the old trees in `City.initAssets`) | screenshots in the session; see `ART_DIRECTION.md` |
| Street props | `tools/blender_toyprops.py`: lamp, hydrants, cone, bench, bins, bollard, meter, news box, mailbox, dumpster, planter, vending, phone booth, bus stop, barrels (25 models incl. crates, boxes, bin bag, sign pole, bike rack); the breakable-prop table and lamp field pick the `toy_` variant when `Settings.toy !== false`, otherwise the old model | `tools/blender_toyprops.py` |
| Landing / turning animation | Hard landings crouch (speed-scaled, blended), turning leans the root and shuffles feet at rest; dodge pose guarded against NaN | `test/browser/anim.test.cjs` (8 checks), `docs/evidence/landing_turn_poses.jpg` |
| GPU memory hygiene | Per-figure merged geometry is now disposed on every removal path (NPC despawn/clear, enemies, hero rebuild, creator preview, mission civilians); a spawn/render/despawn cycle returns the renderer to baseline | `test/browser/transitions.test.cjs` |
| Graphics / input options | FPS cap, AA, shadow resolution, texture quality, reflection quality, controller look sensitivity and dead zone, Toy-brick style, Reduce effects; persisted across reload | `test/browser/limiter.test.cjs`, `input.test.cjs`, `save.test.cjs` |
| Built-in benchmark | F3 frame-time overlay (avg / 1 % low FPS, p50/p95/p99 ms, >33/>50 ms counts) and a 60 s scripted benchmark from the pause menu; results are stored locally and copyable — this is how the owner produces **real** numbers on the target PC | `src/bench.js`, `test/browser/bench.test.cjs`, `docs/MANUAL_TEST_PLAN.md` |
| Interior furniture | 37 toy variants (sofas/armchair, tables, chairs, bookshelf, cabinets, beds, desks, TV unit, wardrobe, lockers, consoles, carts, generator, stove, wheelchair, lamps …) with the original footprints; `Interiors.deco` picks the `toy_` variant when `Settings.toy !== false` | `tools/blender_toyprops.py`, `docs/evidence/toy_furniture_a/b/c.jpg`, `toy_interiors_*.jpg`, `test/browser/assets.test.cjs` |
| Interior structure | Toy variants of the underground pillar (brick courses + hazard bands), base pillar (neon strips), hospital partition (mint panels + glass band), warehouse core pod (open frame), metro track (sleepers + rails), lab platform (7×7 studded deck, hazard edge), reactor cores (blue/orange studded gems) and reactor ring (20 segments); `deco` entries pick the toy variant via `Interiors.deco`, the reactor pieces via `Assets.tn()`; footprints kept within tolerance | `tools/blender_toyprops.py` (`SPECS5`), `test/browser/assets.test.cjs`, contact sheets checked visually |
| Gameplay props | Toy-brick variants of the Velocity shard (glowing hex gem on a stud), race gate (24-brick ring with studs), quest beacon (re-tintable marker diamond), enemy drone (plus-frame, four studded rotors), metro car (red/white toy train, studded roof) and anomaly orb; chosen through `Assets.tn()` with the old model as fallback; bounding boxes match the originals (gate 10.6 vs 10.64, beacon 1.08×1.12 vs 1.09×1.12) | `tools/blender_toyprops.py` (`SPECS4`), `docs/evidence/toy_gameplay_props.jpg`, `toy_race_gate.jpg`, asset test footprints |
| Gamepad menu navigation | D-pad / left stick moves a white focus ring over the visible menu buttons, A activates, B backs out (Esc), left/right changes sliders, Start keeps pause/resume; menus consume D-pad/A/B so abilities and jump do not fire; ring hides on mouse movement | `src/padnav.js`, `test/browser/padnav.test.cjs` (synthetic pad, 19 checks) |
| CPU: static city freeze | The 6.6k-object city subtree no longer recomputes local/world matrices every frame (≈45 % of main-thread JS in a CPU profile); `City.thaw()` for the rare mover | `test/browser/freeze.test.cjs`; container proxy only, no real-CPU number |
| Asset pack integrity | Manifest count/hash inventory; every model instantiates; every toy variant keeps its original footprint | `test/browser/assets.test.cjs` |
| UI | CSS toy-brick skin (plastic panels, studs, primary-colour buttons, chunky HUD) | `docs/evidence/ui_*.jpg` |
| Audio | **Merged.** New Snd engine (`src/audio.js`; the old synth stays as `src/audio_legacy.js` fallback while samples decode): 252 original procedural events / 866 Ogg files (plastic clicks, snaps and scatter, size-classed impacts, combat, powers, 9-surface footsteps in 5 gaits, vehicles with rpm layers, non-verbal voices, UI), seamless ambience layers, 8 adaptive 8-stem music pieces plus stingers, bus sliders (Master / Music / Effects / Ambience / Voice / Interface) and a reduced-dynamic-range mode. Everything was measured; **nothing has been listened to** (subjective quality UNVERIFIED). Cost: `game/vendor.js` grows from 0.7 MB to about 25 MB (base64 audio packs appended by `tools/build.mjs`; the in-game updater whitelist is unchanged but the first update download is large) | `AUDIO_DIRECTION.md`, `AUDIO_MANIFEST.json`, `docs/AUDIO_REPORT.md`, `tools/audio/`, `tests/audio/`, `test/browser/footsteps.test.cjs` |

## Not implemented / known gaps (do not assume these exist)
* Not yet re-modelled as toys: interior shells (walls/floors/ceilings: `shell_*`/`int_*`), boats, pickups other than the shard, gear/boss accessory props, `energy_generator`, `creator_stage`, `mountain_ring`, `warehouse_ext`; building massing relies on the facade shader (no modelled bricks per building).
* True contact shadows/SSAO changes, new AA mode, new tone-mapping — the existing post stack is unchanged.
* IK foot placement; animation is the existing procedural pose system on rigid parts.
* Crowd draw-call budget for toy figures not measured on real hardware (each figure ≈ 11 draw calls).
* Full destruction of buildings (debris is effect-level; buildings are not deformable).
* Controller/gamepad play is only tested against a stubbed gamepad object; gamepad menu navigation (`src/padnav.js`) is tested only with a synthetic pad; no accessibility audit beyond the existing toggles.
* **Fixed (was an open defect):** renderer geometry used to grow linearly by ≈ 0.7 per interior entry (607 → 787 over 40 passes) because the figure-geometry `own` flag was shared between clones (`BufferGeometry.clone()` shares `userData`); fixed in `Parts.add`/`toyColored`, regression-tested with 12 simultaneous figures (`transitions.test.cjs`), 100-pass churn now flat. No 2-hour soak has been run.
* The toy facade/stud shaders' cost on the target GT 710 is unmeasured; mitigation is Settings → Toy-brick style off, or the Low preset.

## Operation Final Form (quality reconstruction) — started 2026-12-12
The owner rated the visual quality **unacceptable**; the checklist score (56/100, `docs/RELEASE_REPORT.md`) agrees that the release standard is not met.
Method: capture the real game (`tools/capture_quality.cjs` → `quality-review/baseline`), audit it (own + independent reviewer pass, 26/100), rank deficiencies in
`QUALITY_DEFICIENCIES.md`, fix the worst first, re-capture into `quality-review/iterations/NN_*`, regression-test, repeat.
Done so far: hair parts rebuilt as head-shaped caps (the default hero had a hole in the crown), relaxed idle arms, faint contact shading kept under figures when
shadow maps are on, boss bar no longer overlaps the HUD, teleport resets motion-blur history. Everything else in the ranked list is still open.

### Gameplay QA round (non-visual, 2026-12-12)
Because the visual work is split across five ChatGPT workstreams (`docs/chatgpt/`), the Claude session took everything else. Method: write a test that drives the real
game loop frame by frame, see what it finds, fix, re-run. New tests (all in the `test:browser` chain): `gameplay.test.cjs`, `gameplay_combat.test.cjs`, `camera.test.cjs`,
`enemy_nav.test.cjs`. Real defects they found and fixed: (1) regular *Enhanced* enemies never moved or attacked; (2) a wind-up did not hold a melee token, so 6 thugs
attacked 3 at a time; (3) clicks 0.233 s apart were dropped by the 0.26 s cooldown (now a 0.2 s input buffer); (4) jump height depended on frame rate (6.5 %); (5) the
third-person camera sat inside a building in 11 % of frames along facades; (6) melee blows from enemy to player and player to enemy landed through walls; (7) ground enemies
and drones pressed against a facade forever when a building stood between them and the player (13 of 14 never arrived in 30 s) — new `src/nav.js` grid A*, now 16 of 16.
Observations left as design (not changed): dodge i-frames cover ~52 % of the time (84 % with skill c3); the speedster's 3-hit blink chain needs two dodges to avoid fully;
a crossing traffic car knocks a sprinting player from 34 to 21 m/s. Still unproven: how any of it FEELS (no human playtest, no controller, no real GPU).

## Next action (for session recovery)
See `NEXT_ACTION.md` (kept current; the older list that used to be here is obsolete — the audio merge and Settings toggles are done).
