# TEST_RESULTS.md — what was actually run, and what was not

Environment for every run below: cloud Linux container, Node 22, headless Chromium
(Playwright) rendering through **SwiftShader (CPU software GL)**. There is **no GPU, no
Windows, no audio output device, no gamepad, and no attached user computer**. Everything
labelled "proxy" is a software-renderer number and says **nothing** about frame rate on real
hardware. Nothing here was measured on the target machine (i7-2600 / GT 710 / 16 GB).

Status words: PASS = ran and succeeded here, FAIL = ran and failed, UNVERIFIED = could not be
run in this environment, N/A = not applicable.

## 1. Automated / scripted checks that were run

| # | Check | How | Result |
|---|-------|-----|--------|
| 1 | In-game updater tests | `npm test` (`node --test test/updater.test.mjs`) — fake server, corrupt/tamper/rollback cases | PASS 9/9 (run after the toy-figure pass and after the environment pass) |
| 2 | Build | `node tools/build.mjs` → `game/game.js`, `vendor.js`, `assets.pack.js`, `manifest.json` | PASS after every change; manifest version at last build `20261211-bae11314`, pack = 143 assets |
| 3 | Mission-script smoke test, all 25 story missions | `test/browser/missions.test.cjs` (originally `run3.js`) — starts each mission and force-advances every step with `Missions.next()`, dialogue auto-skipped. **This proves the mission scripts run without exceptions; it does not prove a human can complete the objectives** | PASS — no exceptions, no page errors (missions 0–7 and 8–24 after the environment pass; 0–12 again after the vehicle/tree/prop pass) |
| 4 | Interiors | `test/browser/interiors.test.cjs` — builds, enters and renders every interior | PASS 7/7 (apartment, hospital, lab, underground, base, nexus, ruin lab) |
| 4b | Save system | `test/browser/save.test.cjs` — validation, previous-save backup, truncated/garbage/NaN save rejection, recovery from the backup, erase | PASS 14/14 (after hardening `Prog.save/read`: validate → keep previous valid save as `_bak` → write → read-back) |
| 5 | Bosses + enemy + NPC rendering | `bosses.js`, `en.js` — spawns all bosses/enemy types, screenshots | PASS — no page errors; every boss/enemy/NPC renders as a toy figure with its gear |
| 6 | Toy figure lineup, animation poses | screenshot review (idle/fight stance, run, sprint, air, slide, cast, cheer, KO) | PASS visually — rigid-limb animation reads correctly |
| 7 | Third-person camera | screenshots idle/run/sprint | PASS after fixing a NaN-yaw bug found by this check (player was invisible after moving) |
| 8 | Brick environment | aerial + street + facade close-ups | PASS visually (studded sidewalks/plaza, brick-course facades, studded roofs) |
| 9 | Brick destruction | spawn/shatter/reassemble screenshots + tick timing | PASS visually; full game tick 0.46 ms with 90 bricks active (spawned 92, peak 92) |
| 10 | UI skin | menu, HUD, pause, settings screenshots | PASS visually after fixing logo/button overlap |
| 11 | First-person toy arms/legs | screenshot | PASS visually |

Page-error policy: every headless run listens for `pageerror` / `console.error`; the runs above
reported none.

## 2. Performance — software-renderer PROXY only (not real FPS)

Measured by counting submitted draw calls/triangles through the three.js renderer info in
headless Chromium; the CPU-side submit cost is dominated by SwiftShader and is not meaningful
for a GPU.

| Scene | Toy style: draw calls / tris | Classic style: draw calls / tris |
|-------|------------------------------|----------------------------------|
| 24 figures only | 264 meshes / 165,180 tris | 601 meshes / 368,374 tris |
| Street view | 1,081 / 1.82 M | 1,696 / 2.50 M |
| Aerial view | 952 / 1.60 M | 1,579 / 2.29 M |

Per figure that is ≈ 11 vs 25 draw calls and ≈ 6.9 k vs 15.3 k triangles, i.e. the toy
figures are lighter than the figures they replaced. This is a *geometry-load* comparison, not a
frame-rate measurement.

**Real-hardware FPS, 1% lows, frame-time p95/p99 on the 1080p High target: UNVERIFIED — never
measured.** No benchmark numbers are claimed anywhere in this repository for real hardware.

## 3. Before / after evidence (toy style off vs on, same scene)

`docs/evidence/before_after_chars.jpg`, `before_after_aerial.jpg`, `before_after_street.jpg`
(left = classic look, right = brick-toy look). Other evidence: `toy_lineup.jpg`,
`toy_hero_closeup.jpg`, `toy_animation_poses.jpg`, `third_person_sheet.jpg`,
`brick_environment_aerial.jpg`, `brick_destruction.jpg`, `ui_skin_sheet.jpg`,
`ui_panels.jpg`, `first_person_toy_hands.jpg`, `bosses_as_toys.jpg`.

Honest reading of the before/after: the toy pass is clearly visible on characters (blocky
articulated figures, printed faces, hair/cowl/helmet parts) and in the street (brick-course
facades, studded roofs/sidewalks). At gameplay distance on a software renderer the environment
change is subtle; the character change is the strong one. Cars, trees, street furniture and
most props are **still the old models** (see gaps).

## 4. Self-correction loop actually performed

Visual issues found by looking at screenshots and then fixed and re-checked:
hair covering the eyes; head stud poking through hair/cowl; cowl dome ending mid-head;
figures leaning/flipped in lineup (Euler decomposition from `lookAt`); player invisible in
third person (NaN yaw); ground-shader scope error; menu buttons overlapping the logo;
test-harness artefacts (player model/car occluding the camera). Each was re-rendered after the fix.

## 5. NOT run / UNVERIFIED (cannot be done in this environment)

- Real-hardware performance (any GPU), 1080p High 60 FPS targets, 1%-low and p95/p99
  frame-time targets, the target PC (GT 710): **UNVERIFIED**
- 2-hour soak / memory-leak test: **UNVERIFIED** (not run)
- Clean-Windows install + launch of the packaged build, antivirus/SmartScreen behaviour: **UNVERIFIED**
- Controller / gamepad play: **UNVERIFIED**
- Subjective audio quality (listening), loudness feel, mix balance: **UNVERIFIED** — no audio device,
  no ability to listen. Objective audio measurements (if any) are in the audio section of the release report.
- Full playthrough by a human tester, difficulty/pacing review, independent review: **UNVERIFIED**
- Accessibility audit beyond existing toggles: not performed
- The 95/100 scorecard: cannot be honestly supported by the evidence above — see
  `docs/RELEASE_REPORT.md`.

## 6. Known issues

- The Settings → Subtitles checkbox controls nothing: all story dialogue is on-screen text, there is no voiced dialogue to subtitle. (Its key was corrected from `subtitles` to `subs`, but no code reads either.)
- `npm run test:browser` needs Playwright + Chromium installed (not a repo dependency).
