# Manual test plan (things only a person on real hardware can verify)

The automated tests in `test/browser/` run in headless Chromium with a **software** renderer. They prove that code paths run and
that logic is correct. They cannot prove frame rate, GPU cost, how anything sounds or feels, or that the Windows build starts.
Every item below is **UNVERIFIED** in `docs/RELEASE_REPORT.md` until someone runs it and records the result.

Record results in a copy of this file (date, PC, build version from Check for Updates or `game/manifest.json`).

## 0. Setup
1. Unzip `VELOCITY-After-the-Strike-win64.zip` to a folder you can write to (not Program Files). Run `VELOCITY After the Strike.exe`.
   Windows SmartScreen will warn (the build is unsigned): *More info → Run anyway*. Do not disable antivirus.
2. Note the PC: CPU, RAM, GPU, driver version, display resolution/refresh rate, Windows version.
3. Note the build version (main menu → Check for Updates → shows the installed version).

## 1. Launch and basics (Checklist §40, §39)
- [ ] Game window opens to the main menu in under 15 s (stopwatch from double-click).
- [ ] Copy the folder somewhere else (e.g. `D:\Games\Test`) and launch again from there.
- [ ] New Game → character creator → play. Move (WASD), sprint (Shift), jump (Space), look (mouse), attack (LMB), pause (Esc).
- [ ] Quit from the pause menu; relaunch; Continue loads the same place and progress.
- [ ] Kill the process during play (Task Manager), relaunch: Continue still works (save is written with a backup).

## 2. Performance measurement (Checklist §26, §29, §30) — the only valid source of FPS numbers
Two built-in tools (both local-only; nothing is sent anywhere):
- **F3** (or Settings → Show FPS and frame times) shows a live overlay: FPS, 1 % low, p95/p99 frame time, resolution scale, preset.
- **Pause → Settings → Run 60-second benchmark**: a scripted run (15 s look around, 30 s sprint through the streets, 15 s fight + brick destruction) that ends with a result panel
  (average FPS, 1 % low, p95/p99, worst frame, GPU name, settings) and a *Copy to clipboard* button. Esc cancels. Run it once per preset and paste the results into your copy of this file.
If you can, also use an external frame-time logger (PresentMon, CapFrameX or MSI Afterburner — all free) to cross-check.
For each preset (Low, Medium, High, Ultra) at your display resolution:
1. Run the built-in benchmark (above), then also play normally for a few minutes in each district with the overlay on.
2. Record average FPS, 1 % low, p95 / p99 frame time, and whether the dynamic-resolution step changed (shown in the FPS overlay).
3. Repeat with **Settings → Toy-brick style** off, and with **Reduce effects** on, to see what each costs.
4. Note stutter you can *see* (a number can hide a hitch): where it happened and what you were doing.

Targets from the contract: 1080p High — average ≥ 60, 1 % low ≥ 50, p95 ≤ 20 ms, p99 ≤ 25 ms. Write the real numbers whether or not they meet it.
Target PC from the owner's screenshot (i7-2600 / 16 GB / GT 710): the *Lowest/Low* preset is the one meant for it; High is not expected to hold 60 there.

## 3. Soak test (Checklist §30)
- [ ] Play continuously for 2 hours (mix: free roam, missions, interiors, fights, pause/resume, save/load).
- [ ] Watch Task Manager: memory and GPU memory at 0, 30, 60, 90, 120 min. A steady climb that never levels off is a leak — report it.
- [ ] No crash, no black screen, no audio dropout, no input that stops responding.

## 4. Controller (Checklist §8, §22, §25)
- [ ] Plug in an Xbox-style pad. Left stick moves, right stick looks, RT sprints, A jumps, X attacks, Y interacts.
- [ ] Settings → Controller dead zone / look sensitivity change the feel.
- [ ] Menus: Start pauses; D-pad / left stick shows a white focus ring and moves it; A activates, B goes back, left/right changes a focused slider; the Skill Tree does not close when D-pad right is pressed; in Settings and Controls every row (including the last sliders and Back) can be reached with the D-pad; moving the mouse hides the ring. (Implemented in `src/padnav.js`, automated test uses a synthetic pad only.)

## 5. Visual review (Checklist §2–7, §23, §37) — subjective, please be harsh
Walk through every district and each interior. For each, note anything that looks unfinished, out of style, too dark/bright, flickers, clips through geometry or pops in. Compare to `docs/evidence/before_after_*.jpg`.
Known gaps: interior shells, boats and boss/enemy gear props are not restyled; buildings are shader-drawn brick courses, not built from pieces; no IK foot planting.
On the Low preset (or with Settings → Performance lighting on) every figure should have a soft dark disc under its feet instead of a real shadow; check that it sits on the ground, follows the player's jump, and does not flicker or z-fight on roads, pavements and interior floors (it is drawn 7 cm above the surface).

## 6. Audio review (Checklist §16–21, §38) — nobody has listened to this audio yet
Use headphones at a normal volume, then laptop/TV speakers. Rate each 1–5 and write what is wrong:
- [ ] Footsteps on road / sidewalk / grass / metal / interior; sprint vs walk vs landing.
- [ ] Punches/kicks/blocks/perfect-dodge; brick break and debris; car crash.
- [ ] Super-speed whoosh; power use; pickup/UI clicks.
- [ ] Ambience in each district and interiors; weather; day vs night.
- [ ] Music: exploration vs combat transitions, boss themes; loops without clicks.
- [ ] Mixing: nothing clips or hurts at high volume; dialogue text beats and effects do not mask each other.
- [ ] Settings volume sliders (master/music/effects) work immediately; muting works.

## 7. Settings (Checklist §25, §29)
Set Interface size to 1.6 and open Settings, Controls, Skills, Journal and the cinematics gallery: each must stay inside the window and you must still be able to reach Back (scroll if the panel is taller than the window). On your real monitor, open Settings and Controls: every row and the Back button should be on screen without scrolling at 1280x720 and larger (if one is cut off, note the window size and Windows display scaling %). Then open every option in Settings; change it; confirm it does what it says (and survives quit/relaunch):
FOV, mouse sensitivity, invert Y, shake, flashing, motion blur, difficulty, camera view (first/third), frame-rate limit, AA, shadow resolution,
texture quality, reflection quality, render scale, render height cap (try 480 on a slow PC and check the picture gets softer but the frame rate improves), toy style, reduce effects, key remapping.
Accessibility (colour): on the minimap, enemies are red diamonds, points of interest are hollow rings, mission waypoints are discs with a dark core and your own waypoint is a square; tell us if any of these is hard to tell apart (ideally ask someone with colour-vision deficiency to look). Accessibility: Interface size (try 0.8, 1.0, 1.6 on the main menu, HUD, pause, skills, journal, dialogue; the map and creator are meant to stay unzoomed), High-contrast HUD, Calm mode (then switch it off and confirm shake/blur/flashes/effects return to what you had). Is any text still too small or low-contrast for you?

## 8. In-game updater (docs/UPDATER.md)
- [ ] Main menu → Check for Updates: with internet it reports "up to date" or downloads; with no internet it says so and the game still runs.
- [ ] Reset to built-in version restores the bundled files.

## 9. Full playthrough (Checklist §31, §39)
Play missions 1–25 in order, with at least one boss fight, all 8 districts, all interiors, and the ending. Log every bug with the mission number and what you did.
`test/browser/missions.test.cjs` forces each mission step to run; it does **not** prove each objective can be completed by a human.

## Reporting
Send back: the filled-in copy of this file, the PresentMon/CapFrameX CSVs if you made them, and screenshots of anything wrong.
