# ART_DIRECTION.md — Brick-Toy Look

## Pillars
1. **Moulded plastic, not painted wood.** Every surface reads as injection-moulded ABS: bevelled edges that catch a highlight, glossy-satin roughness (0.26–0.42), no metalness except true metal parts, tiny seams.
2. **Saturated, readable palette.** Primary red/blue/yellow/green with white and charcoal neutrals; hue variation per object; no crushed blacks or oversaturated clipping.
3. **Built, not drawn.** Buildings are stacks of brick courses (running bond), roofs and ground are studded baseplates, debris is real brick pieces.
4. **Faces carry the character.** Printed faces (eyes with iris/pupil/highlight, brows, mouth styles, lashes, facial hair); heroes get domino/cowl bands with glowing eyes.
5. **Originality.** Designs are original; no logos, characters or silhouettes from any existing franchise.

## Figure spec (see `tools/blender_toy.py`, `src/toy.js`)
* Units: metres, figure ≈ 1.75 m × 1.1 root scale; 35 parts: head (cylinder with bevel), torso, hips, belt, upper/fore arms, C-claw hands, thighs, shins, boots, soles, hair ×7, cowl, helmet, visor, full mask, hood, coat, shoulder pads, pack.
* Joints (identical to the previous rig): pelvis → spine → neck → head; shoulder/elbow/hand; hip/knee. Rigid parts only — no skinning, no rubber deformation.
* One draw call per joint-material group (≈ 11 per figure).
* Texturing: one 512 px (hero) / 256 px (others) atlas per appearance: face quadrant, torso front, torso back; every other face samples a white texel and is tinted by vertex colour.
* Material: `MeshStandardMaterial`, roughness 0.26 (hero) / 0.30, metalness 0, env intensity 1.25, Fresnel rim light.

## World spec (see `src/city.js`, `src/world.js`)
* Facade brick: 1.44 m × 0.44 m bricks, running bond, bevel highlight top-left / shade bottom-right, groove darkening, saturation boost; fades with screen-space derivatives to avoid aliasing at distance.
* Studs: roof 1.6 m pitch, sidewalks/park 0.9 m, plazas 1.2 m; analytic lit-disc + ring shading (no geometry).
* Props: `Assets.plasticize()` — roughness ≤ 0.42, metalness × 0.45, saturation × 1.22 (skips foliage, glass, lamps).
* Everything is behind `Settings.toy` (uniform `uToy`) and has the previous look as fallback.

## UI spec
Blue moulded panels with stud grid and 4 px dark-blue border, yellow primary buttons with 5 px "bottom edge", red menu buttons, yellow logo with red extrusion, yellow ring minimap, chunky segmented bars. Pure CSS (`body.toy`).

## Reference handling
The project reference is the *genre quality bar* of high-end brick-toy action-adventure games. No assets were extracted, traced or copied from any game; only general principles (plastic material response, bevels, printed faces, stud/brick patterns) were applied.
