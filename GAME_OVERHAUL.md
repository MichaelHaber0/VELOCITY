# GAME_OVERHAUL.md — Brick-Toy Overhaul (living status document)

Last updated: 2026-12-11. Branch: `claude/bold-ramanujan-nx1b35`. Rollback tag (local): `checkpoint/pre-brick-overhaul` = `a8425b5`.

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
| Camera | Third person is now the default; `V` or Settings → Camera view toggles first person; first-person arms/legs are toy parts | `docs/evidence/third_person_sheet.jpg`, `first_person_toy_hands.jpg` |
| Bug found + fixed | `Player.yawTarget` undefined → NaN yaw when moving in third person (first person had hidden it) | commit `0cde354` |
| Environment | Facade shader: brick courses with bevel highlights, saturated colour; roofs/sidewalks/parks get stud patterns (distance-faded via derivatives); GLB props get a glossier, less metallic plastic pass | `docs/evidence/brick_environment_aerial.jpg` |
| Brick destruction | `src/bricks.js`: 420-piece pooled `InstancedMesh`, cheap physics, dust, brick "reassembly" on hero change; fed by `FX.debris`, explosions, crashes, thrown cars | `docs/evidence/brick_destruction.jpg` |
| Vehicles | `tools/blender_toycars.py`: sedan/hatch/SUV/sport/van/police/truck as chunky beveled blocks with slope-brick cabins, 2x2 studs on roof/hood/boot, popped-out wheels, glass slabs; police light-bar objects keep their names so the flashing code works; same footprints as the old cars; old low-poly cars remain as fallback | `docs/evidence/before_after_vehicles.jpg` |
| Trees | `tools/blender_toytrees.py`: stepped-disc balloon canopies, stacked-block canopies, tiered pines (6 types, swap 1:1 for the old trees in `City.initAssets`) | screenshots in the session; see `ART_DIRECTION.md` |
| Street props | `tools/blender_toyprops.py`: lamp, hydrants, cone, bench, bins, bollard, meter, news box, mailbox, dumpster, planter, vending, phone booth, bus stop, barrels (18 models); the breakable-prop table and lamp field pick the `toy_` variant when `Settings.toy !== false`, otherwise the old model | `tools/blender_toyprops.py` |
| UI | CSS toy-brick skin (plastic panels, studs, primary-colour buttons, chunky HUD) | `docs/evidence/ui_*.jpg` |
| Audio | **In progress in a separate workstream** (procedural synthesis pipeline, engine, manifest) — see `AUDIO_DIRECTION.md` / `AUDIO_MANIFEST.json` once merged | — |

## Not implemented / known gaps (do not assume these exist)
* Remaining props not yet re-modelled as toys: crates, cardboard boxes, trash bags, bike racks, sign poles, benches in parks, boats/trains/metro car, drones, interiors' furniture (they only get the plastic material pass). Toggling `Settings.toy` rebuilds characters on the next spawn but trees/props/cars only swap on the next world load.
* True contact shadows/SSAO changes, new AA mode, new tone-mapping — the existing post stack is unchanged.
* IK foot placement; animation is the existing procedural pose system on rigid parts.
* Crowd draw-call budget for toy figures not measured on real hardware (each figure ≈ 11 draw calls).
* Full destruction of buildings (debris is effect-level; buildings are not deformable).
* Controller/gamepad play, accessibility audit beyond existing flash/shake/motion toggles.

## Next action (for session recovery)
1. Merge the audio worktree branch (`worktree-agent-a6b4925b9080e82ff`), resolve `src/ui.js`/`src/game.js`/`src/player.js` conflicts, rebuild, run `npm test` + `pytest tests/audio`.
2. Wire footsteps (`Snd.step`) from run phase + surface detection; brick audio hooks (`Snd.debris`, `Snd.brick`).
3. Add Settings toggles: Toy style, Reduce effects.
4. Regression: `node --test test/updater.test.mjs`, headless mission bot (25 missions), interiors, bosses.
5. Package `npm run dist:win`, zip, deliver. Update `docs/RELEASE_REPORT.md`.
