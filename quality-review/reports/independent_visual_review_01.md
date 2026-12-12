<!-- Independent review produced by a separate reviewer pass (fresh context, given only the baseline screenshots and a rubric — not this project's own conclusions). Reviewed baseline = build cb72947. Kept verbatim. -->
# VELOCITY: independent visual review (art director / QA)

## 1. Score: 26 / 100

In the first 10 seconds a player sees a tiny, stiff, generic blocky man (about 20% of screen height, hands clasped at his belt) alone on a huge, empty, murky-blue road or plaza. The skyline behind him is the best thing in the frame. Nothing reads as molded plastic: the figure has no hair piece, printed torso or C-hands, and there are no reflections, contact shadows or pooled light anywhere. Wall and floor textures are blurry. Several scenes are empty, black, badly framed, or do not show what their name says. It looks like an early prototype with a brick-flavoured texture pack, not a premium licensed brick-toy game.

## 2. Deficiencies, worst player impact first

1. **Hero model (hero_closeup/front/side/back).** The head is a plain cylinder with a flat sticker face and a bald, notched scalp with sunglasses perched on top. The headphones are flat black slabs (in hero_side one slab covers the whole face). The torso is a blank blue box with one darker square "pocket". No neck stud, no print, no C-hands. It reads as Roblox, not a bevelled toy figure. *Cause: model geometry / art direction.* Fix: hair piece, small ear-cups, printed torso, real C-hands, bold hero silhouette (cape or emblem).
2. **Idle pose (every scene with the hero).** Arms are glued behind the torso, hands clasped at the belt. In `combat` he stands like this while enemies attack. *Cause: animation pose.* Fix: relaxed idle with weight shift and breathing; a guard stance near enemies.
3. **Dead, empty world (street_day, crowd_street, docks, interior_base).** About 55% of the frame is empty asphalt or plaza in horizontal bands. `crowd_street` shows no crowd or traffic, only specks at the horizon. *Cause: composition / art direction.* Fix: dress the first 30 m (cars, lamps, benches, NPC clusters) and tighten the default camera.
4. **Ground textures (street_day, crowd_street, docks, park_lake).** Asphalt has blocky dark smudges plus gritty noise. Studs on plaza, grass and lot are soft blurry ovals roughly as wide as the hero; real stud scale is about half a torso width, so scale lies. *Cause: texture / scale.* Fix: crisp, smaller studs, baseplate seams, drop the smudge layer.
5. **Facades (street_day grey shop, hero_front towers, industrial).** Brick is a smeared, low-res blur with no bevel, stud rows or mortar depth. Windows are flat pastel rectangles; skyscrapers are tiled window grids with random cream squares (pixel-art feel). *Cause: texture / material.* Fix: normal-mapped bricks, recessed windows, reflective glass, setbacks, roof props.
6. **Flat cold lighting (street_day, hero_front).** "Noon" has no visible sun direction or crisp shadows. The hero has no contact shadow, only a pale fringe on his legs, and navy legs on navy road lose figure/ground. *Cause: lighting / shadows / AO.* Fix: warmer, stronger key, contact shadow and AO under characters, brighter palette.
7. **Night rain (night_rain).** The lower ~45% of the frame is pure black: no lamp pools, no wet-asphalt reflections, no splashes. Rain is sparse thin white lines. Trees are black blobs. *Cause: lighting / reflections / post.* Fix: cubemap or SSR-lite ground reflections, emissive pools, raised ambient floor, splashes.
8. **Destruction (destruction).** Bricks are huge (the orange one is bigger than the hero's torso), flat saturated primaries with no specular, floating as foreground clutter. No dust, flash, ground debris or shadows; the destroyed prop is not visible. *Cause: VFX / scale / material.* Fix: scale to the prop, glossy ABS with studs, dust puffs, settle phase.
9. **Combat readability (combat).** The black enemy on dark asphalt is nearly invisible. The shield is a flat slab leaning like a door. A floating dark-skinned head with huge white eyes and red cheeks looks detached and risks reading as a caricature. No hit sparks or lock-on. *Cause: art direction / model / VFX.* Fix: redesign that face, rim-light enemies, attach heads, add hit VFX.
10. **Aerial_downtown.** Not aerial: the camera sits on a featureless blue slab filling ~70% of the frame with hard black mullion shadows; no hero, no HUD. *Cause: camera / composition.* Fix: reposition, frame the hero.
11. **Park_lake.** A giant tree canopy fills the top third and fades through a dithered pale-green ramp. The trunk stands directly behind the hero, no lake is visible, and distant trees are copy-paste rows. *Cause: camera / density.* Fix: pull the camera out, hide occluders, show the water, vary trees.
12. **Docks.** No water or quay, only a vast blue lot. Containers are plain coloured boxes with no ribs. Faceted low-poly mountains clash with the brick style. *Cause: model geometry / art direction.* Fix: quay, water, ribbed containers, cranes, brick-style hills.
13. **Interior_apartment.** A flat emissive yellow rectangle with a floating diamond lamp dominates the back wall. The black sofa and speakers are unreadable slabs. Top-right glare is blown out; walls are beige and the rug is a flat brown rectangle. *Cause: lighting / material.* Fix: real window with a view, textured fabric, balanced exposure.
14. **Interior_base.** A dark, empty hangar: black ceiling, one floating pendant lamp, matte floor that does not reflect it. *Cause: art direction / reflections.* Fix: set dressing, glossy floor, several lights.
15. **Industrial (Foundry Row).** Grey alley, magnified blurry bricks, no foundry features, thin sky strip, no storm look. *Cause: texture / art direction.* Fix: props, rust and colour accents, higher-res bricks.
16. **Fountain (crowd_street).** Flat blue water disc, no spray or reflection; two plain grey cylinders. *Cause: material / reflections.* Fix: glossy animated water, particle spray, bevelled basin.
17. **Dusk_bank.** No bank in frame. A hard, low-res diagonal shadow slices the plaza; the foreground tile apron has thick black grout and an abrupt edge; a tree box overlaps the minimap. *Cause: shadows / texture / camera.* Fix: softer shadow filter, thinner grout, frame the bank.
18. **HUD (all with HUD).** Sub-labels ("AWAKENING · UNKNOWN", "18:36 · CLEAR", "Downtown") are low-contrast over busy backgrounds. The minimap is a featureless blue grid. *Cause: UI.* Fix: backing plates, brick-toy styling, landmarks.
19. **Post-processing (everywhere).** No visible bloom, AO or SSR; silhouettes show pale outline fringing and shimmering road noise. *Cause: post-processing.* Fix: subtle bloom, AO, tone-map and grade, edge cleanup.

## 3. Genuinely good (preserve)

- Dusk sky gradient and warm lit tower windows (dusk_bank, night_rain upper half).
- Stacked-slab lollipop and pine trees (hero_back, dusk_bank pine): clean toy forms, saturated colour.
- Orange and red brick mid-rise with column rhythm (hero_side left, crowd_street left): the most convincing brick-built asset.
- Haze and depth on the skyline (hero_side, hero_back).
- The hero's face reads as friendly, and the torso and shoulder spheres catch bevel highlights (hero_closeup).

## 4. Top 3 changes per hour of work

1. **Light and shadow pass.** Warm key light, contact shadow and AO under characters, lifted night ambient, lamp pools, cheap road reflection, light bloom. Fixes #6, #7 and #19.
2. **Hero silhouette and idle.** Hair, ear-cups, printed torso, relaxed idle. He is on screen in 15 of 17 shots, so this changes every frame.
3. **Fill the street.** Cars, NPCs, lamps and props within 30 m, shrink the studs, replace the asphalt smudges with crisp detail. Fixes #3 and #4, mostly data work.
