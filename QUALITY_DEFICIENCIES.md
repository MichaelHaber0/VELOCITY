# Quality deficiencies — VELOCITY: After the Strike

Living list, ranked by **player impact** (what a player sees/feels in the first minutes). Evidence is always an in-game render from the real game renderer
(`node tools/capture_quality.cjs`, headless Chromium + software GL, 1920×1080) kept in `quality-review/`. No offline Blender renders are used as proof.
Status words: **OPEN** (not started) · **PARTIAL** (improved, still below target) · **FIXED** (verified in the later screenshot named) · **N/V** (cannot be verified here).

## How this list was made
1. Baseline capture of 17 fixed scenes from build `cb72947` → `quality-review/baseline/` (`SCENES.txt` says what each shows).
2. Own audit of every baseline image + close-ups of the hero from several angles (`hero_closeup`, scratch head turntables).
3. **Independent review** by a separate reviewer pass that was given only the screenshots and a rubric: score **26/100** for "premium brick-toy AAA quality"
   — `quality-review/reports/independent_visual_review_01.md`. Honest reading: the game is a competent prototype, **not** at the reference standard.
   The release scorecard (`docs/RELEASE_REPORT.md`) is still 56/100 and the release standard is **not** met.

Environment limits that bound every verdict here: no GPU (software GL), no Windows, no audio output, no controller, no human playtest. Frame timing, real
reflections on a GPU, sound and "feel" are therefore **N/V** unless a test proves a narrower claim.

## Ranked deficiencies

| # | Deficiency (player-visible) | Evidence | Root cause (category) | Status |
|---|---|---|---|---|
| D-01 | Lighting is flat and cold: no readable sun direction, pale outline fringe, characters/props float | `street_day`, `hero_front` | A vertical noon sun and 0.6 m normal offset hid contact shadows. The repeated asphalt rectangles also appear with shadows disabled and are in the road kit colour map. | PARTIAL — angled key, texel-snapped shadows, colour-balanced fill and bounded sharpening ([street](quality-review/iterations/ws3_01/street_day.jpg), [face](quality-review/iterations/ws3_01/hero_closeup.jpg)). Repeating asphalt repairs remain in the road kit. |
| D-02 | Default hero (civilian, hair 2) has a hole in the crown: the hair reads as headphones + a dark dish | `baseline/hero_closeup`, scratch top view | **geometry**: the 7 hair parts in `tools/blender_toy.py` were spherical domes sized for an older round head; the head became a cylinder (flat crown at y=0.30) so the crown poked through the dome | **FIXED** — hair is now a head-shaped cap (`hair_cap()`); all 8 styles checked from front-¾/top/back; `iterations/01_hair`, `02_idle_blob` |
| D-03 | Hero still generic: slab torso with one pocket square, no printed detail, hands are small blobs (no C-grip), legs plain boxes | `hero_closeup`, `hero_side` | model + texture art (atlas print is minimal for outfit 0) | OPEN |
| D-04 | Idle pose: forearms folded in front, hands at the belt ("clasped") in every screenshot | `hero_front/side` | animation pose constants in `Char.animate` (elbow −0.38/−0.46 rad, arms inward) | PARTIAL — elbows relaxed (−0.16/−0.20), arms hang; still no weight shift/guard stance near enemies (`iterations/02_idle_blob/hero_side`) |
| D-05 | Empty world around the hero: ~55 % of frame is bare road/plaza; `crowd_street` shows no crowd or traffic | `street_day`, `crowd_street`, `docks` | composition / population density (NPC/vehicle spawn, prop dressing within 30 m) | OPEN — first check whether NPCs spawn in the capture (could also be a capture-timing issue) |
| D-06 | Ground: blocky dark smudge layer on asphalt, grit noise; plaza/grass studs are soft ovals about as wide as the figure (scale lies) | `street_day`, `park_lake`, `docks` | texture / scale: stud pitch ≈ 3× real minifig scale, smudge texture is a low-res multiply | PARTIAL — studs now 0.5 m pitch on plaza/sidewalk/park and crisper (`iterations/03_ground/crowd_street`), asphalt patch/oil darkening reduced. The big dark rectangles in `street_day` did NOT change: they are most likely real building shadow-map patches, so they belong to the lighting work (D-01), not the ground shader. Docks/park captures are still mis-framed (see capture-tool list), so those two are unjudged |
| D-07 | Facades: smeared low-res brick, flat window rectangles, tower grids read as pixel art | `hero_front`, `industrial` | texture / material: no normal-mapped brick, no recessed windows, little silhouette detail | OPEN |
| D-08 | Night + rain: lower ~45 % of the frame is black; no lamp pools, wet reflections or splashes | `night_rain` | The grade crushed dark values, the road had limited environment detail and lamp pools were below the curb. | PARTIAL — [rainy plaza](quality-review/iterations/ws3_01/night_rain.jpg) and [crossing](quality-review/iterations/ws3_01/lighting_22_rain.jpg) show road markings, wet reflections, rain impacts and lamp glow. Reflections lose off-screen objects. |
| D-09 | Combat readability: dark enemy on dark asphalt, shield leaning like a door, no hit sparks | `combat` | art direction (enemy value vs ground), VFX | OPEN |
| D-10 | Destruction: bricks bigger than the hero's torso, flat primaries, no dust/impact | `destruction` | VFX / scale / material | OPEN |
| D-11 | Interiors: flat emissive rectangle for the apartment window, unreadable black sofa, empty dark hangar with matte floor | `interior_apartment`, `interior_base` | lighting / material / dressing | OPEN |
| D-12 | District identity: docks without water/quay, industrial without foundry features, low-poly mountains clash with brick style | `docks`, `industrial` | art direction / content | OPEN |
| D-13 | Water/fountain is a flat blue disc | `crowd_street`, `park_lake` | The plaza used static blue cylinders. The original camera faced away from the lake. | FIXED — [fountain](quality-review/iterations/ws3_01/lighting_fountain.jpg) and [shoreline](quality-review/iterations/ws3_01/lighting_shore.jpg) show reflective waves, foam and fountain spray on High. Low keeps the original bowls. |
| D-14 | Post-processing: no visible bloom/AO/reflection on stills; pale outline fringing | everywhere | Bloom was already enabled on High. A fixed threshold missed window glow, idle RGB separation coloured silhouettes, and sharpening amplified edges. | PARTIAL — controlled [night glow](quality-review/iterations/ws3_01/lighting_22_rain.jpg), [sunset](quality-review/iterations/ws3_01/dusk_bank.jpg), [silhouettes and contact shading](quality-review/iterations/ws3_01/hero_closeup.jpg). Fine AO stipple and some highlight clipping remain. |
| D-15 | HUD sub-labels low contrast over busy backgrounds; featureless minimap | HUD scenes | UI | OPEN (labels were improved for non-colour cues earlier; contrast plates not done) |
| D-16 | Boss bar overlapped the health block at 1280×720 and the minimap at 1.6× interface size | `hudfit` sweep | CSS layout | **FIXED** — new `.boss` rule (verified at 7 window/scale combinations with no overlap) |
| D-17 | A camera cut/teleport < 40 m left a motion-blur smear for a frame | `baseline/dusk_bank` (first capture) | `Game._pvOK` not reset by `Player.teleport` | **FIXED** — `Player.teleport` now resets it |

## Negative results (tried, measured by screenshot, NOT adopted)
- Lighting multipliers via `--pre` (sun x1.35, ambient x0.72, exposure 1.12, `envInt` 1.1) on `street_day`/`hero_front`: the picture barely changed, so D-01 is not a matter of intensity constants. The real causes (shadow-map bias/resolution, sun angle/colour, ambient hue, bloom) are handed to workstream 3 in `docs/chatgpt/ws3_lighting.md`.

## Capture-tool / harness problems found (not game defects, recorded so nobody trusts the wrong picture)
- The dark-blue "CLICK TO CONTROL" overlay and the mission banner/letterbox were in the first baseline pass; the tool now hides them (a real player sees the overlay only until the first click).
- `aerial_downtown`, `park_lake`, `docks`, `dusk_bank` frame the wrong thing (camera inside a roof slab; tree trunk behind the hero; no water/bank in view). The scene list needs better framings before those four can be compared fairly. **OPEN**.
- At the start of the story the player is the civilian (hero suit not unlocked), so "hero" scenes show the civilian outfit; costume scenes need `G.prog.flags.suit` forced. **OPEN**.

## Not assessable from this environment
Animation feel, input latency on real hardware, audio mix/voice clarity (technical analysis only, see `docs/AUDIO_REPORT.md`), real frame rate (GT 710 target), gamepad feel,
long-session stability, Windows packaging behaviour.

## What is already good (keep)
Skyline haze/depth and dusk sky; stacked-slab trees; the orange brick mid-rise with column rhythm; the friendly printed face; bevel highlights on torso/shoulders.
