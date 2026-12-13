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
| D-01 | Lighting is flat and cold: no readable sun direction, pale outline fringe, characters/props float | `street_day`, `hero_front` | lighting / shadows / AO: weak key light, cool ambient, no contact shading under figures | PARTIAL — faint contact blob now stays under figures with shadow maps on (`iterations/02_idle_blob`); key light/ambient not retuned yet |
| D-02 | Default hero (civilian, hair 2) has a hole in the crown: the hair reads as headphones + a dark dish | `baseline/hero_closeup`, scratch top view | **geometry**: the 7 hair parts in `tools/blender_toy.py` were spherical domes sized for an older round head; the head became a cylinder (flat crown at y=0.30) so the crown poked through the dome | **FIXED** — hair is now a head-shaped cap (`hair_cap()`); all 8 styles checked from front-¾/top/back; `iterations/01_hair`, `02_idle_blob` |
| D-03 | Hero still generic: slab torso with one pocket square, no printed detail, hands are small blobs (no C-grip), legs plain boxes | `hero_closeup`, `hero_side` | model + texture art (atlas print is minimal for outfit 0) | FIXED — [civilian print](quality-review/iterations/ws1_01/hero_closeup.jpg), [grips and boots](quality-review/iterations/ws1_01/hero_suit_side.jpg), [suit and belt](quality-review/iterations/ws1_01/hero_suit_front.jpg) and [8 m silhouette](quality-review/iterations/ws1_01/hero_distance.jpg). |
| D-04 | Idle pose: forearms folded in front, hands at the belt ("clasped") in every screenshot | `hero_front/side` | animation pose constants in `Char.animate` (elbow −0.38/−0.46 rad, arms inward) | FIXED — [relaxed idle](quality-review/iterations/ws1_01/hero_front.jpg), [nearby threat guard](quality-review/iterations/ws1_01/hero_guard.jpg) and [walk, run and sprint](quality-review/iterations/ws1_01/ws1_stride.jpg). Breathing and weight transfer use the existing pose clock. |
| D-05 | Empty world around the hero: ~55 % of frame is bare road/plaza; `crowd_street` shows no crowd or traffic | `street_day`, `crowd_street`, `docks` | composition / population density (NPC/vehicle spawn, prop dressing within 30 m) | PARTIAL — local gathering points, nearer traffic, kerbside parking and plaza props. 6 pedestrians within 30 m in the sampled crowd frame. More draw calls and some empty approaches remain. See [street](quality-review/iterations/ws4_01/street_day.jpg), [market](quality-review/iterations/ws4_01/crowd_street.jpg) and [counts](quality-review/iterations/ws4_01/STATS.json). |
| D-06 | Ground: blocky dark smudge layer on asphalt, grit noise; plaza/grass studs are soft ovals about as wide as the figure (scale lies) | `street_day`, `park_lake`, `docks` | texture / scale: stud pitch ≈ 3× real minifig scale, smudge texture is a low-res multiply | PARTIAL — studs now 0.5 m pitch on plaza/sidewalk/park and crisper (`iterations/03_ground/crowd_street`), asphalt patch/oil darkening reduced. The big dark rectangles in `street_day` did NOT change: they are most likely real building shadow-map patches, so they belong to the lighting work (D-01), not the ground shader. Docks/park captures are still mis-framed (see capture-tool list), so those two are unjudged |
| D-07 | Facades: smeared low-res brick, flat window rectangles, tower grids read as pixel art | `hero_front`, `industrial` | texture / material: no normal-mapped brick, no recessed windows, little silhouette detail | OPEN |
| D-08 | Night + rain: lower ~45 % of the frame is black; no lamp pools, wet reflections or splashes | `night_rain` | lighting: night ambient floor too low, no light pools, no reflection on wet ground | OPEN |
| D-09 | Combat readability: dark enemy on dark asphalt, shield leaning like a door, no hit sparks | `combat` | art direction (enemy value vs ground), VFX | PARTIAL. [Wind-up](quality-review/iterations/ws5_01/after/ws5_windup.jpg), [dusk contact](quality-review/iterations/ws5_01/after/ws5_hit.jpg) and [plaza contact](quality-review/iterations/ws5_01/after/ws5_day_hit.jpg) show the new cues. The dark clothing and oversized shield remain visible in [combat](quality-review/iterations/ws5_01/after/combat.jpg). ws1 also separated the enemy armor colours and stood the shield upright: [separate armor colors and upright shield](quality-review/iterations/ws1_01/ws1_foes.jpg) in [combat](quality-review/iterations/ws1_01/combat.jpg). Hit effects remain open. |
| D-10 | Destruction: bricks bigger than the hero's torso, flat primaries, no dust/impact | `destruction` | VFX / scale / material | PARTIAL. The [news box](quality-review/iterations/ws5_01/after/ws5_prop.jpg) breaks into smaller studded pieces with [dust and sparks](quality-review/iterations/ws5_01/after/ws5_impact.jpg) that [settle on the sidewalk](quality-review/iterations/ws5_01/after/ws5_settle.jpg). Fragments close to the camera still dominate the synthetic burst. |
| D-11 | Interiors: flat emissive rectangle for the apartment window, unreadable black sofa, empty dark hangar with matte floor | `interior_apartment`, `interior_base` | lighting / material / dressing | PARTIAL — framed skyline, furnishings, suit bench, vehicle bay and revised entrance views. The skyline stays fixed and the floor still shows bright highlights. See [living area](quality-review/iterations/ws4_01/ws4_living.jpg), [apartment](quality-review/iterations/ws4_01/interior_apartment.jpg) and [warehouse](quality-review/iterations/ws4_01/interior_base.jpg). |
| D-12 | District identity: docks without water/quay, industrial without foundry features, low-poly mountains clash with brick style | `docks`, `industrial` | art direction / content | PARTIAL — [quay and cranes](quality-review/iterations/ws4_01/docks.jpg), [Foundry Row](quality-review/iterations/ws4_01/industrial.jpg), [park bridge](quality-review/iterations/ws4_01/park_lake.jpg) and [bank](quality-review/iterations/ws4_01/dusk_bank.jpg). The hill courses need more variation. Generic blocks still repeat outside these areas. |
| D-13 | Water/fountain is a flat blue disc | `crowd_street`, `park_lake` | material (no reflection/animation/spray) | OPEN |
| D-14 | Post-processing: no visible bloom/AO/reflection on stills; pale outline fringing | everywhere | post stack tuned for low-end first; SSAO/bloom off or too weak in default preset | OPEN (needs GPU to judge cost) |
| D-15 | HUD sub-labels low contrast over busy backgrounds; featureless minimap | HUD scenes | UI | FIXED. [Daytime HUD](quality-review/iterations/ws5_01/after/street_day.jpg) shows the backing plates. The [downtown](quality-review/iterations/ws5_01/after/ws5_minimap.jpg) and [park](quality-review/iterations/ws5_01/after/ws5_park.jpg) scopes show building lots, roads, a bank marker, park paths and water. |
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
