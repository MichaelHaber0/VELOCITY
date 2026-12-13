# Status table for tools/gen_release_report.py.  Rules for this file:
#  PASS       = it was run or inspected in this project and met the requirement (evidence named in the note)
#  FAIL       = not implemented, or implemented but known not to meet the requirement
#  UNVERIFIED = implemented (or pre-existing) but not tested well enough to claim it passes
#  N/A        = genuinely incompatible with the game's design, with the reason written in the note
# Edit this file, then run  python3 tools/gen_release_report.py  (never hand-edit docs/RELEASE_REPORT.md).
U, P, F, NA = 'UNVERIFIED', 'PASS', 'FAIL', 'N/A'
SW = 'software-GL headless only'

FACTS = {
 'verdict': ('**The game does NOT meet the release standard in the contract.** The checklist cannot be passed from this environment: there is no GPU, no Windows machine, no audio output, no controller and no human tester, '
             'so real-hardware performance, subjective audio quality, a full playthrough, a clean-Windows install test and independent review are all UNVERIFIED, and several visual/gameplay requirements are FAIL. '
             'The brick-toy overhaul that was done (figures, environment, vehicles, trees, props, destruction, UI skin, audio pipeline, save hardening) is real, was run in headless Chromium, and is documented with screenshots, but it is an indie-grade stylised look, not parity with a commercial AAA reference.'),
 'score_note': ('Scores are my own assessment from what was actually inspected; they are not independently reviewed and the contract itself says the score is not proof of equivalence to a commercial game. '
                'Because real-hardware performance, a full playthrough, subjective audio review and independent review are all missing, the "verified" score the contract asks for cannot be 95 or higher. I did not raise any score to reach the threshold.'),
 'approval': [
   ('Overall verified score of at least 95/100', 'FAIL', 'see scorecard'),
   ('Every individual category meets its minimum', 'FAIL', 'see scorecard'),
   ('No mandatory checklist items marked FAIL', 'FAIL', 'see per-section tables'),
   ('No mandatory checklist items marked UNVERIFIED', 'FAIL', 'see per-section tables'),
   ('All performance requirements verified against the documented target hardware', 'FAIL', 'no real-hardware measurement exists'),
   ('All core gameplay systems verified', 'UNVERIFIED', 'scripted smoke tests only'),
   ('Full-game playthrough completed', 'FAIL', 'not performed'),
   ('Visual quality independently reviewed', 'FAIL', 'not performed'),
   ('Audio quality independently reviewed', 'FAIL', 'not performed; no listening possible here'),
   ('Packaged executable tested', 'UNVERIFIED', 'packaged with electron-builder; never launched on Windows'),
 ],
 'perf': [
   ('Resolution / preset', '1920x1080, High', 'UNVERIFIED — not measured on any real GPU'),
   ('Average FPS', '>= 60', 'UNVERIFIED'),
   ('1% low FPS', '>= 50', 'UNVERIFIED'),
   ('p95 frame time', '<= 20 ms', 'UNVERIFIED'),
   ('p99 frame time', '<= 25 ms', 'UNVERIFIED'),
   ('High-refresh (120 FPS)', 'where hardware permits', 'UNVERIFIED'),
   ('Initial loading time', '<= 15 s on SSD', 'UNVERIFIED — not measured on target hardware'),
   ('Level transitions', '<= 5 s', 'UNVERIFIED'),
   ('Pause menu opens', '<= 250 ms', 'measured DOM-side in `test/browser/input.test.cjs` (see TEST_RESULTS.md); rendering time on a real GPU unmeasured'),
   ('Crashes during acceptance testing', '0', 'UNVERIFIED — no acceptance testing'),
   ('Progression-blocking bugs', '0', 'UNVERIFIED — none known, no human playthrough'),
   ('Save corruption during testing', '0', 'none in the automated save tests (`test/browser/save.test.cjs`); packaged-exe save behaviour untested'),
 ],
 'final': [
   ('Completed release checklist', 'this document'),
   ('Final quality scorecard', 'above'),
   ('Installed development tools', 'see `PRODUCTION_PLAN.md` (installed vs used vs not used) and `THIRD_PARTY_ASSETS.md`'),
   ('Before-and-after screenshots', '`docs/evidence/before_after_*.jpg` (characters, aerial, street, vehicles)'),
   ('Representative gameplay footage', '`docs/evidence/clip_*.mp4` — frame-stepped capture under software GL (fixed time step, one frame screenshot per step, assembled at 30 fps), not a real-time recording'),
   ('Representative gameplay audio', 'see audio section below / `docs/audio/` — rendered offline from the engine; not listened to'),
   ('Hardware specifications', 'development container: no GPU; target PC from owner screenshot: i7-2600 / 16 GB / GT 710 2 GB / Windows 10 Pro'),
   ('Performance benchmark results', 'none on real hardware; software-renderer geometry proxy in `TEST_RESULTS.md`'),
   ('Frame-time measurements', 'none on real hardware'),
   ('Memory measurements', 'automated resource-growth check in `test/browser/transitions.test.cjs` (renderer resource counts + JS heap, software GL)'),
   ('Stability test results', 'no 2-hour soak was run; see TEST_RESULTS.md'),
   ('Automated test results', '`TEST_RESULTS.md`'),
   ('Full-playthrough results', 'not performed'),
   ('Asset licensing documentation', '`THIRD_PARTY_ASSETS.md`, `ASSET_MANIFEST.json`, `ASSET_CREDITS.md`'),
   ('Remaining limitations', 'see every FAIL/UNVERIFIED row above and `GAME_OVERHAUL.md`'),
   ('Exact executable location', 'see the final message of the session (zip delivered as a file; no Desktop placement possible without an attached computer)'),
 ],
}

SCORE = [
 ('Graphics and rendering', 15, 14, 9, 'stylised, consistent toy look verified in screenshots; no GI/contact shadows/new AA work; real-GPU look and cost unverified; interiors/props only partly restyled'),
 ('Character models', 10, 9, 6, 'original beveled articulated figures with printed faces/torsos in every role; simple hands/feet, no expressions, 5 face styles'),
 ('Environmental quality', 10, 9, 6, 'brick-course facades, studded ground, toy cars/trees/props; buildings are shader-faked, not built from pieces; several world objects untouched'),
 ('Lighting', 5, 4, 3, 'existing ACES + hemisphere/sun + AO + sun shafts; nothing added; no contact shadows'),
 ('Animation', 10, 9, 5, 'procedural rigid-limb pose system with landing crouch and turn lean/foot shuffle (anim.test.cjs, landing_turn_poses.jpg); no IK foot placement, no expression changes; self-assessed, no outside review'),
 ('Gameplay and controls', 15, 14, 10, 'large existing game; automated QA now measures movement (frame-rate independence, 128 collision-fuzz sprints), combat (hit/dodge/counter/attacker limit, walls stop blows), camera (0 inside-wall frames) and enemy navigation (16/16 around buildings); six real bugs found and fixed by those tests; no human playtest, controller untested, feel unverified'),
 ('Sound effects and mixing', 10, 9, 5, 'engine merged: 252 original procedural events (plastic, impacts, combat, powers, 9-surface footsteps, vehicles, voices), voice caps, limiter, bus sliders, measured clipping/latency/roll-off; nothing has been listened to, so quality is unverified and the score is capped'),
 ('Music and atmosphere', 5, 4, 3, '8 original adaptive pieces with 8 stems each, bar-quantised switching, stingers, seamless ambience layers, all measured; no listening review, so quality is unverified'),
 ('Interface and presentation', 5, 4, 3, 'consistent plastic UI skin verified in screenshots; no controller navigation'),
 ('Performance and optimization', 10, 9, 3, 'lighter figures, pooled debris, frozen city transforms (-1.3 ms render-submit per frame in the container CPU profile), built-in F3 overlay + 60 s benchmark; all proxy numbers; no real-hardware measurement, targets unverified'),
 ('Stability and completeness', 5, 5, 3, 'all 25 mission scripts, 7 interiors and the save system pass automated checks; no playthrough, no soak, no packaged test'),
]

STATUS = {
 1: {'default': (U, 'see below'), 'items': {
     1: (F, 'FAIL/UNVERIFIED rows exist below'), 2: (P, 'every PASS in this report names its evidence'),
     3: (U, 'no known critical/major bug; no human QA'), 4: (U, 'all pre-existing systems still run in the smoke tests; no playthrough'),
     5: (F, 'interior shells, the metro car, drones, boats and some pickups/gear props still use the earlier models (plastic material pass only)'),
     6: (P, 'results in TEST_RESULTS.md are copied from real runs; unrun items are labelled UNVERIFIED'),
     7: (P, 'all models/audio are generated by scripts in tools/ (see THIRD_PARTY_ASSETS.md); nothing extracted from any commercial game'),
     8: (P, 'no paid tool or service used (PRODUCTION_PLAN.md)'),
     9: (F, 'only part of the game received the full treatment'), 10: (F, 'no independent test; never launched on Windows')}},
 2: {'default': (U, 'subjective; no independent review'), 'items': {1: (F, 'reads as a stylised indie game, not as a modern commercial AAA title')}},
 3: {'default': (U, 'visual inspection by the author only; see docs/evidence/toy_*.jpg'), 'items': {
     1: (U, 'original models (tools/blender_toy.py); "professionally designed" needs outside review'),
     2: (P, 'toy_lineup.jpg, toy_hero_closeup.jpg'), 3: (P, '35 beveled sculpted parts, not primitive cubes'), 4: (P, 'one shared rig/proportion set'),
     5: (P, 'head part with printed face atlas, hair/cowl/helmet parts'), 6: (P, 'sculpted torso/hip assemblies with printed torso art'),
     7: (P, 'jointed arms/legs, checked in toy_animation_poses.jpg'), 8: (F, 'hands and feet are simple mitt/block parts, no finger/toe detail'),
     9: (P, 'Blender bevels + weighted normals'), 11: (P, 'printed torso graphics per outfit/suit'), 12: (F, '5 static face styles; no expression changes'),
     13: (P, '8 hair styles, helmets/cowls/gear attach to the rig')}},
 4: {'default': (U, 'not verified'), 'items': {
     1: (P, 'MeshStandardMaterial everywhere; Assets.plasticize pass'), 5: (F, 'not implemented'), 6: (F, 'glass is opaque/tinted, no transmission'),
     9: (F, 'fabric is represented only by printed torso art'), 10: (F, 'toy parts use vertex colour, no normal maps'), 11: (F, 'no roughness maps')}},
 5: {'default': (U, 'not verified'), 'items': {
     1: (P, 'three.js PBR + sun + hemisphere + shadows'), 3: (P, 'slope-aware SSAO exists (Settings > Ambient occlusion)'), 4: (F, 'only blob shadows under characters'),
     9: (F, 'no dedicated character key/rim lighting'), 11: (P, 'ACES filmic tone mapping on the renderer')}},
 6: {'default': (U, 'not verified location by location'), 'items': {
     15: (U, 'all 7 interiors build and render (test/browser/interiors.test.cjs); contents not reviewed'), 20: (F, 'interiors and several world objects are visibly less restyled than streets/characters')}},
 7: {'default': (U, 'not verified'), 'items': {
     2: (F, 'buildings are shader-drawn brick courses; props are beveled blocks, not assembled from visible pieces'), 3: (F, 'no visible connection logic between pieces'),
     4: (P, 'bevels on figures, vehicles, trees, props (screenshots)'), 6: (F, 'interactive objects are not built from modular components'),
     7: (F, 'debris is generic 2x2 bricks; the destroyed object does not itself separate into its own pieces'),
     8: (P, 'bricks fly in and snap into place on hero transformation (Bricks.reassemble) — that is the only use')}},
 8: {'default': (U, 'pre-existing system; only scripted smoke tests'), 'items': {
     2: (P, 'measured (test/browser/gameplay.test.cjs): no speed snapping (largest acceleration 20 m/s²), speed rises monotonically from rest to the cap, releasing the keys stops in 0.17 s without sliding backwards; how it FEELS has not been human-tested'),
     4: (P, 'jump apex 2.30 m, identical at 20/30/60/144 fps and across 5 consecutive jumps (it was 6.5 % frame-rate dependent until this round; gameplay.test.cjs)'),
     5: (P, 'every jump lands exactly back on the ground with no bounce or hover (y within 0.05 m, 0 bounces; gameplay.test.cjs)'),
     6: (P, 'walk 11.0 m/s and sprint 34.0 m/s at every frame rate; the 3-second distance differs 0.15 % (walk) / 0.19 % (sprint) between 20 and 144 fps (gameplay.test.cjs)'),
     7: (P, 'player vs buildings, exterior city: 128 random sprints over all 8 speed tiers (60 fps and 20 fps with hitch frames, 20,480 ticks incl. 9,298 wall-crash ticks) never ended inside a solid; interiors and non-player characters were not fuzzed'),
     8: (U, 'the same 128 sprints never ended under the ground and all 20 points of interest are safe to stand on, but only the player was tested and not every rooftop/interior'),
     9: (P, 'player vs buildings, exterior city: see item 7 (includes 20 fps hitch frames at the fastest tier); interiors not fuzzed'),
     10: (U, 'starting hard against 24 building corners, walking in 8 directions always leads away (> 4 m in 2 s; gameplay.test.cjs); only ordinary building corners, not every alley/prop/interior'),
     12: (U, 'keyboard verified with real key events (test/browser/input.test.cjs); mouse look and pointer lock are not testable headless'), 14: (P, 'Settings > Mouse sensitivity'),
     15: (P, 'Settings > Controller look sensitivity; verified with a stubbed Gamepad API (input.test.cjs), no physical controller was available'), 16: (P, 'Settings > Controller dead zone; verified the same way'),
     18: (P, 'walk/sprint distance, final speed and jump apex agree across 20/30/60/144 fps (gameplay.test.cjs)')}},
 9: {'default': (U, 'combat numbers are measured (test/browser/gameplay_combat.test.cjs) but whether it is satisfying is a human feel question; no human playtest'), 'items': {
     3: (U, 'combo 1-2-3-1 registers every click at 0.22 s spacing (the 0.26 s cooldown used to drop clicks; a 0.2 s input buffer now keeps them), finisher 16 vs 11 damage; smoothness is a feel question'),
     4: (P, 'light 11 / heavy 30 damage (heavy about 2.7x light, 0.75 s vs 0.26 s recovery); armoured enemies resist repeated heavies (gameplay_combat.test.cjs)'),
     5: (P, 'enemies in front of the player AND of the camera are hit, enemies 9 m away or behind are not, one hit per press; blows no longer land through walls (found and fixed this round: both melee directions did); gameplay_combat.test.cjs'),
     8: (U, 'dodge i-frames 0.38 s; the safe window to press dodge before a hit is 0.65 s (thug, shield) / 0.48 s (gangster); feel not human-tested'),
     9: (P, 'a perfect dodge (within 0.26 s) opens a counter: the next attack teleports behind the enemy for 55 damage and the dodge takes no damage (gameplay_combat.test.cjs)'),
     11: (P, 'wind-up times differ per type (thug/shield 0.55 s, speedster 0.3 s with a 3-hit blink chain, gangster 0.8 s, mercenary 0.9 s, scientist 1.0 s, charger 0.9 s) and melee/ranged/charge/blink behaviours are distinct; all 8 types verified to act and hurt (the Enhanced type was passive until this round); gameplay_combat.test.cjs'),
     12: (U, 'every enemy attack is telegraphed for at least 0.25 s, the usual human reaction time (measured); whether the telegraph READS on screen is a visual question'),
     18: (U, 'every tested attack has a >= 0.2 s dodge window, except the speedster blink chain: one dodge cuts it to one hit, avoiding all three needs a second dodge or movement (design observation, not changed)'),
     19: (P, 'combo advances 1-2-3-1, no skipped or stuck states, mashing cannot exceed the cooldown rate (gameplay_combat.test.cjs)'),
     20: (U, 'tested: holding/mashing does not multiply damage (light <= 50/s, heavy <= 45/s), repeated same-type hits are resisted, attacker limit 2 normal / 3 hard; dodge i-frame uptime is about 52 % (84 % with skill c3, a design observation); no human exploit hunt')}},
 10: {'default': (U, 'procedural pose system; not reviewed by a human animator'), 'items': {
     5: (P, 'lean into turns while running, foot shuffle when turning on the spot (test/browser/anim.test.cjs checks the joint angles)'), 8: (P, 'landing crouch scaled by fall speed (anim.test.cjs)'), 18: (F, 'no IK foot placement'), 21: (P, 'figures are rigid parts only (toy_animation_poses.jpg)'),
     22: (P, 'foot strikes come from the stride phase (Char.animate onStep) and drive Snd.step by surface and gait; walking now advances the stride phase too (anim.test.cjs, footsteps.test.cjs)')}},
 11: {'default': (U, 'not verified'), 'items': {
     2: (P, 'mouse look is exact (delta x 0.0022 x sensitivity, no added latency), Invert Y works (test/browser/camera.test.cjs); a real mouse was not available'),
     3: (P, 'Settings > Field of view'),
     4: (P, 'running along 60 facades 0.45-0.95 m from the wall (jog and sprint, 9,000 frames) the camera was inside a building in 0 frames (11 % of frames before this round) and never closer than 0.72 m to the head (camera.test.cjs); exterior city only'),
     9: (U, 'the strongest shake moves the camera at most 0.42 m (white noise, x0.35 of the shake value); whether that is restrained is a feel question'),
     10: (P, 'Settings > Screen shake; shake 0 removes it entirely (camera.test.cjs)'),
     11: (P, 'see item 4: 0 inside-wall frames over 9,000 (exterior city; interiors and cinematics not tested)'),
     12: (P, 'a standing camera does not drift (0 rad in 5 s) and holding forward+right while sprinting turns the auto-align at most 0.85 rad/s (camera.test.cjs)')}},
 12: {'default': (U, 'pre-existing AI; boss/enemy/NPC spawn runs show no errors, behaviour not reviewed by a human'), 'items': {
     1: (U, 'improved and tested (test/browser/enemy_nav.test.cjs): 16 of 16 enemies walk around 14-40 m buildings (two on raised ground) to reach a player on the far side within 14.3 s, before this round 1 of 14 (grid A* in src/nav.js); drones fly round too; interiors, doors and stairs not tested'),
     5: (U, 'staggers/knock-back/stun exist and are exercised; reaction quality not reviewed'),
     6: (P, 'eight enemy types with different speeds, wind-ups, ranges and attack kinds, each verified to act and damage a stationary player (gameplay_combat.test.cjs); whether they feel distinct is not human-tested'),
     7: (U, 'ranged enemies walk to a position with a clear line of fire (gangster 8.1 s, mercenary 7.6 s from behind a building; enemy_nav.test.cjs) and melee attackers are limited to 2 normal / 3 hard at once; positioning quality not reviewed'),
     11: (U, 'a stuck detector (hardly moving for ~1 s) triggers the path planner; all 16 test buildings were rounded; not proven for every geometry'),
     12: (P, 'melee blows (both directions) and enemy bullets are stopped by a 0.4 m wall (gameplay_combat.test.cjs); a blow through a wall used to land (fixed this round)')}},
 13: {'default': (U, 'not verified'), 'items': {
     1: (F, 'props burst into generic bricks, not their own components'), 10: (P, 'Bricks ring buffer of 420 pooled instances; measured full tick 0.46 ms with 90 active (software run)'),
     12: (P, 'reassembly used for hero transformation')}},
 14: {'default': (U, 'pre-existing; not verified by a human'), 'items': {9: (U, 'automated placement check only: test/browser/mission_reach.test.cjs — all 198 ground-level objective positions of the 25 missions are on ground connected to the start street and none sits inside a building (11 rooftop and 27 interior/Field positions are not covered); a human still has to find and reach them')}},
 15: {'default': (U, 'pre-existing; not verified'), 'items': {
     1: (NA, 'the player has no drivable vehicles; cars are traffic and set pieces'), 2: (NA, 'same'), 3: (NA, 'same'), 7: (NA, 'same'), 8: (NA, 'same')}},
 16: {'default': (U, 'the sound exists and was measured (docs/AUDIO_REPORT.md, spectrogram sheets in docs/audio/) but nobody has listened to it; whether it sounds like toy plastic is UNVERIFIED'), 'items': {
     1: (U, 'plastic_xs/s clicks exist (16 + 14 files); not listened to'), 2: (U, 'plastic_snap: 6 files, 12 ms decay, centroid ~8.9 kHz; not listened to'),
     7: (U, 'xs 11 ms / 5.3 kHz centroid vs xl 68 ms / 1.4 kHz (docs/AUDIO_REPORT.md); whether that reads as distinct is a listening question'), 8: (U, 'hit_light/hit_heavy and impact_s/m/l classes exist and differ in the measurements; not listened to'),
     9: (U, 'brick reassembly only reuses the scatter sound; no dedicated assembly sound design'), 10: (U, 'toy-mechanical movement sounds are limited to cloth/climb/wallrun/vehicle sets; not listened to'),
     11: (P, 'tools/audio/validate.py + tests/audio: plastic_xs 16, plastic_s 14, other plastic classes 6 variants, impact classes 16 each, footsteps 6 per surface and gait; played with random variant selection'),
     12: (U, 'Snd.impact scales volume/pitch/event size with strength and size in code; not measured separately and not listened to'), 14: (U, 'the old synthesised beeps remain only as the fallback while samples decode; not listened to')}},
 17: {'default': (U, 'the sounds exist (combat.hit.light/heavy/finisher, counter, hurt, KO, powers: 13 combat + 14 power events) and were triggered in the real game loop (gameplay_audio_test: melee_hits_and_ko, player_hurt, powers_and_dash); nobody has listened to them'), 'items': {
     11: (U, 'call-to-first-sample latency 9 / 14.8 / 17.7 / 34.6 ms (graph only, headless); device latency and visual sync unmeasured'),
     12: (U, 'voice limiter: 700 mixed calls in a frame gave at most 48 audible voices, peak -0.2 dBFS, 0 clipped; whether it stays clear is a listening question')}},
 18: {'default': (U, 'not listened to'), 'items': {
     1: (P, 'foot strikes are emitted by the stride animation (Char.animate -> Player.footstep -> Snd.step); test/browser/footsteps.test.cjs + anim.test.cjs; alignment to the visible foot on screen not reviewed by a person'),
     3: (P, 'concrete on roads, grass in the park, water, interior floors (wood/tile/metal) selected per position: test/browser/footsteps.test.cjs; 9 surface sets in the engine'),
     5: (U, 'step.<surface>.land plays on landing (gameplay_audio_test jump_and_land); not listened to'), 6: (U, 'move.jump plays on jump (gameplay_audio_test); not listened to'),
     7: (U, 'move.climb / move.wallrun events exist; not listened to'), 8: (U, 'move.cloth event exists; no gear/equipment-specific movement sounds'),
     9: (P, '54 files per gait over 9 surfaces = 6 variants per surface and gait (docs/AUDIO_REPORT.md, validate.py)'), 12: (P, 'no foot strikes while idle, airborne, sliding, swimming, downed or paused: footsteps.test.cjs, anim.test.cjs')}},
 19: {'default': (U, 'the layers exist and were measured (docs/AUDIO_REPORT.md ambience table); not listened to'), 'items': {
     2: (P, 'measured active layers per state: city bed, traffic, low/high wind, light/heavy rain, room tone, hum, machinery (docs/AUDIO_REPORT.md)'),
     8: (P, 'one-shots and vehicles use PannerNodes; roll-off 3/15/30/140 m = -3.2/-13.2/-19.1 dBFS/culled (docs/AUDIO_REPORT.md)'),
     13: (P, 'every measured ambience state is non-silent (-29..-33.5 dBFS RMS, 7 states); headless container, not real hardware'),
     1: (U, 'ambience follows day/night, rain, speed and indoor/outdoor, not individual districts')}},
 20: {'default': (U, 'not listened to'), 'items': {
     3: (P, 'menu piece: 8 stems, measured (docs/AUDIO_REPORT.md)'), 4: (P, 'explore_day and explore_night pieces: 8 stems each, measured'), 5: (P, 'tension piece, measured'), 6: (P, 'combat piece with 8 intensity stems, measured'),
     7: (P, 'boss piece, measured'), 8: (U, 'a story piece exists but cutscenes are not wired to it explicitly'), 9: (P, 'stingers success/failure/mission_complete/level_up play over the bed with ducking (docs/AUDIO_REPORT.md)'),
     10: (U, 'piece switches land on bar lines, worst dip -3.5/-4.6 dB, 0 clipped (measured); smoothness is a listening question'),
     11: (P, 'intensity 0.05/0.5/0.95 = 1/5/8 audible stems on the combat piece (docs/AUDIO_REPORT.md); Snd.music.set(state, intensity) and the director in Snd.update'),
     13: (P, 'every sample is generated by tools/audio/ (original, CC0); no external audio or compositions (THIRD_PARTY_ASSETS.md)')}},
 21: {'default': (U, 'not listened to'), 'items': {
     1: (P, 'src/audio.js (Snd): one engine for SFX, ambience, music, vehicles and voices; old engine kept only as a fallback'),
     2: (P, 'Settings: Master, Music, Effects, Ambience, Voice and Interface volume; measured: master 0.5 -7 vs -3 dBFS, effects 0 = -180 dBFS, voice 0 silent (gameplay_audio_test)'),
     3: (P, 'PannerNode per positioned voice; roll-off measured'), 5: (P, 'roll-off 3/15/30/140 m = -3.2/-13.2/-19.1 dBFS/culled'),
     6: (P, 'priority-based voice stealing and per-event voice caps (400 calls of one event -> at most 5 voices)'), 7: (P, '700 mixed calls in a frame -> at most 48 audible voices; 100 debris calls -> 5 voices'),
     8: (P, '0 clipped samples; stress peak -0.2 dBFS with the output limiter; worst-case music + stinger + finisher + explosion peak -1.2 dBFS'), 4: (U, 'left/right panning was not measured'),
     12: (U, 'graph latency 9 / 14.8 / 17.7 / 34.6 ms measured headless; real device/driver latency unmeasured'), 13: (P, 'validate.py 0 errors/0 warnings (866 files, 252 events), tests/audio 14 passed, 809/809 samples decoded, 0 failed decodes'),
     15: (P, 'Ogg Vorbis, 8.28 MB of SFX and 10.30 MB of music against 9 and 14 MB budgets (docs/AUDIO_REPORT.md)'),
     16: (P, 'Settings > Reduced dynamic range (stronger compression, lower peaks); engine test measured the effect, not listened to'),
     18: (F, 'no listening test was performed; nobody can listen in this environment'), 19: (P, 'headless stress run and all 25 mission scripts ran with the engine active and no page errors; real hardware not measured')}},
 22: {'default': (U, 'inspected in screenshots only (docs/evidence/ui_*.jpg)'), 'items': {
     3: (P, 'one plastic skin across menu/HUD/panels'), 11: (U, 'src/padnav.js: D-pad / left stick moves a focus ring, A activates, B backs out, left/right adjusts sliders; automated test with a synthetic gamepad only (padnav.test.cjs), never used with a real controller')}},
 23: {'default': (U, 'not verified'), 'items': {
     13: (U, 'particle cap + pooled bricks; software run only'), 14: (P, 'Settings > Reduce effects (drops 2/3 of particles and all brick debris)'),
     15: (P, 'Settings > Screen flashes, Screen shake')}},
 24: {'default': (U, '16 scripted cinematics were run to the end in earlier rounds (headless); not re-reviewed by a human')},
 25: {'default': (U, 'not verified'), 'items': {
     1: (P, 'Settings > Master volume (measured: 0.5 = -7 dBFS vs -3 dBFS, gameplay_audio_test)'), 2: (P, 'Settings > Music / Effects / Ambience / Voice / Interface volume and Reduced dynamic range'), 3: (P, 'Settings > Mouse sensitivity'), 4: (P, 'Settings > Field of view'), 5: (P, 'Controls menu rebinding; input.test.cjs (real key events) and save.test.cjs (remap persists after reload, other bindings keep defaults)'),
     7: (U, 'Settings > Interface size 0.8-1.6x, High-contrast HUD, Calm mode (access.test.cjs); smallest HUD/menu text is 11 px (test); how readable it is on a real monitor has not been reviewed'), 6: (NA, 'no spoken dialogue exists: story is on-screen text; voice sounds are non-verbal'),
     8: (U, 'partly addressed, not a full audit: minimap markers differ by shape (enemy diamond, point of interest ring, mission waypoint disc with core, own waypoint square) and the health / energy / XP bars carry text labels (hud_cues.test.cjs, software GL); the HUD, world-space markers, toasts and effects have not been reviewed in full, and nobody with colour-vision deficiency has looked at it'),
     9: (P, 'Settings > Screen shake'), 10: (P, 'Settings > Screen flashes'), 11: (P, 'Settings > Motion blur'), 12: (P, 'Easy / Normal / Hard'),
     13: (P, 'test/browser/save.test.cjs reloads the page and checks settings persist')}},
 27: {'default': (U, 'not profiled on a GPU'), 'items': {
     1: (P, 'Assets.field instancing, Bricks InstancedMesh, per-cell building batches'), 3: (P, 'three.js frustum culling + per-cell distance culling'),
     4: (F, 'no occlusion culling'), 8: (F, 'textures are uncompressed (no KTX2/basis)'), 17: (F, 'only software-GL geometry proxies, no GPU profiling')}},
 28: {'default': (U, 'not verified'), 'items': {3: (P, 'Bricks ring buffer and FX particle buffer are pooled'),
     13: (U, 'transitions.test.cjs: two real GPU-geometry leaks were found and fixed (11 per despawned figure; then 5 per figure when several figures are alive because clone() shared the dispose flag), both with deterministic regression checks; a 100-pass interior churn is now flat within noise, but no 2-hour soak was run, so no soak claim'),
     9: (P, 'automated resource-count monitoring in transitions.test.cjs (software GL)')}},
 29: {'default': (U, 'not verified'), 'items': {
     1: (P, 'Low'), 2: (P, 'Medium'), 3: (P, 'High'), 4: (P, 'Ultra (4096 shadow map, MSAA 4)'), 5: (P, 'Settings > Render height cap (auto, 1440, 1080, 900, 720, 576, 480 px): the canvas never has more lines than the cap through presets, render scale, dynamic resolution and window resize (test/browser/resolution.test.cjs). It caps the internal render height; it does not change the window size or the monitor mode'),
     6: (U, 'F11 / Alt+Enter toggle fullscreen in the Electron shell; never run in a real window'), 7: (U, 'not tested'),
     8: (F, 'VSync is browser-controlled; no option'), 9: (P, 'Settings > Frame-rate limit (off/30/60/120), verified with synthetic timestamps in limiter.test.cjs'),
     10: (P, 'Settings > Texture quality (anisotropic filtering cap), verified in limiter.test.cjs'), 11: (P, 'Settings > Shadow resolution, applies live, verified'),
     12: (P, 'Settings > Reflection quality (environment-map size and refresh rate), verified'),
     13: (P, 'Settings > Antialiasing off/2x/4x maps to MSAA samples (verified); raising it takes effect on the next launch'),
     14: (P, 'Settings > Reduce effects (on/off only, no graded levels)'),
     15: (P, 'Settings > Motion blur'), 16: (P, 'Settings > Render scale + dynamic resolution'), 18: (P, 'settings persist across a page reload (save.test.cjs)')}},
 30: {'default': (U, 'not run on real hardware'), 'items': {7: (P, 'transitions.test.cjs repeats interior enter/exit and new-game cycles (software GL)'), 13: (F, 'the two-hour continuous stress test was not performed')}},
 31: {'default': (U, 'content exists (25 story missions, 8 bosses); no human playthrough')},
 32: {'default': (U, 'not verified'), 'items': {
     8: (P, 'Prog.validSave on every read/write (test/browser/save.test.cjs)'), 9: (P, 'previous valid save kept as <slot>_bak; read-back after write'),
     10: (P, 'corrupt/truncated/NaN saves rejected, backup restored (save.test.cjs)'), 13: (F, 'packaged executable never run')}},
 33: {'default': (U, 'not verified'), 'items': {
     8: (P, 'scan of the repository found no credentials (see TEST_RESULTS.md)'), 9: (P, 'only electron, electron-builder as dependencies'), 10: (P, 'the only network use is the optional "Check for Updates" against this repository'),
     12: (U, 'the Subtitles checkbox was a no-op and has been removed'), 13: (P, 'GAME_OVERHAUL.md, ART_DIRECTION.md, PRODUCTION_PLAN.md, docs/'),
     15: (P, 'git history on branch claude/bold-ramanujan-nx1b35; local tag checkpoint/pre-brick-overhaul')}},
 34: {'default': (U, 'not verified'), 'items': {
     1: (P, 'THIRD_PARTY_ASSETS.md, ASSET_MANIFEST.json (SHA-256 per asset), ASSET_CREDITS.md'), 2: (NA, 'no external assets are used; all models/audio/textures are generated by scripts in tools/'),
     4: (P, 'every model has its generator script in tools/'), 10: (P, 'no proprietary assets used'), 11: (P, 'PRODUCTION_PLAN.md')}},
 35: {'default': (U, 'no known bugs of this kind; no human QA')},
 36: {'default': (U, 'not verified'), 'items': {
     1: (P, 'test/browser/harness.cjs opens the built game and starts play'), 4: (P, 'test/browser/save.test.cjs'),
     9: (P, 'transitions.test.cjs monitors renderer geometry/texture counts (software GL, not a soak)'), 11: (P, 'docs/MANUAL_TEST_PLAN.md'), 5: (P, 'test/browser/missions.test.cjs (scripts only, not human-completable objectives)'),
     6: (P, 'test/browser/input.test.cjs'), 8: (P, 'built-in scripted benchmark (Pause > Settings > Run 60-second benchmark, src/bench.js) with test/browser/bench.test.cjs verifying the mechanism; no real-hardware results exist yet'), 10: (P, 'node tools/build.mjs + npm test (manifest hashes)'), 13: (P, 'no test was weakened')}},
 37: {'default': (U, 'not verified'), 'items': {
     1: (P, 'docs/evidence/before_after_*.jpg'), 2: (P, 'toy_lineup.jpg, bosses_as_toys.jpg'), 4: (P, 'toy_hero_closeup.jpg'), 5: (P, 'third_person_sheet.jpg and clip_*.mp4'),
     7: (P, 'brick_destruction.jpg'), 11: (P, 'frame-stepped clips, not real time'), 12: (P, 'TEST_RESULTS.md §4'), 13: (P, 're-rendered after each fix')}},
 38: {'default': (U, 'measured, not listened to: docs/AUDIO_REPORT.md and docs/audio/ (spectrogram sheets) were inspected as numbers and images only'), 'items': {
     1: (P, 'tools/audio/gameplay_audio_test.js plays 15 real-game scenarios and 173 one-shots through the engine and captures the output (docs/audio/gameplay_results.json)'), 9: (P, '0 clipped samples; worst true peak -0.2 dBTP over 233 captures'),
     10: (P, 'loudness measured per category against targets (validate.py); music pieces within 5 dB of each other'), 11: (P, 'foot strikes tested against the stride animation (footsteps.test.cjs); call-to-first-sample latency measured; not checked against video on a device'),
     14: (P, 'failures found by the tests were fixed in the engine or pipeline (decode pump budget, voice-slider test, a NaN panner position from bricks.js found in the merge dry run), thresholds were not loosened'), 15: (P, 'gameplay_audio_test final run PASS; merged tree 146 browser checks PASS, 14 pytest, 9 updater tests'),
     16: (F, 'no listening was possible in this environment')}},
 39: {'default': (F, 'no full playthrough was performed'), 'items': {2: (P, 'newGame() is exercised by every automated test')}},
 40: {'default': (U, 'not verified'), 'items': {
     3: (P, 'portable zip, no installer'), 5: (P, 'no paid dependencies'), 8: (P, 'VELOCITY: After the Strike'), 13: (P, 'README.md'),
     14: (F, 'never launched outside this container'), 15: (F, 'not tested'), 16: (F, 'no Windows environment available'),
     18: (NA, 'no authorised access to the owner\'s Desktop: no computer is attached to this session'), 19: (P, 'stated in the final message')}},
}
