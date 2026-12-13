# Meridian City environment

Use the [game-wide art direction](../ART_DIRECTION.md) for figure scale and plastic finish. Build a place the player can recognize first from the skyline, then at running speed, then on foot. Keep a clear route between the street and each mission entrance.

## Districts

| Place | Long view | At the kerb | Colour and material |
| --- | --- | --- | --- |
| Founders Plaza | Two-tier fountain with a suspended blue gem and a brass hoop | Striped produce stalls, benches, flowers, lamps, a sheltered stop and an arcade of shops | Petrol green, cream, warm red and brass. Reserve cyan for water. |
| Meridian Trust | A stepped crown with a round seal above a broad portico | Three gold bars in the seal, fluted columns, a dark sign band and paired entrance doors | Warm stone and deep green with gilt highlights |
| Old Meridian | Four clock faces above the roofline and a stepped lantern | Slatted seats, enamel street plates, painted shop signs | Copper, ivory and dark teal |
| Central Park | A vermilion footbridge across the eastern part of the lake | Stepped flower beds, rental boats, lily pads and flowering crowns | Vary leaf plates from pine through jade to yellow-green. Use pink as an accent. |
| Harbor Docks | Cable-stayed yellow cranes and stacked freight | Numbered sheds, corrugated containers, striped quay edges, mooring posts and life rings | Safety yellow, oxidized red and navy with pale metal trim |
| Foundry Row | Groups of three brick-red stacks, stepped in height | Tanks with steel bands, overhead pipes, shuttered bays and chevron barriers | Rust, charcoal and amber. Keep the brightest orange at the furnace openings. |
| Horizon and the sub-lab | A three-ring crown on the main tower and deep, square gate frames | Cool vertical strips and block lettering | Oyster white, blue-black and ice blue |
| Engine site | Broken induction ring behind the ruins | Separate segments and interrupted violet inserts | Deep violet and graphite |
| Heights and the horizon | Overlapping courses with visible studs in silhouette | Alternate the direction of the joints. Reserve snow caps for the highest shelves. | Moss, cool stone and snow |

## Rooms

**Apartment.** Keep the clear walking route between the phone, TV and front door. The resident reads, listens to the morning news and works at home. Convey that through the objects on the tables, the reading lamp, the books and the desk. Use a warm woven rug and a teal sofa to separate the living area from the work area. The framed views use an original printed morning skyline. They do not follow the clock.

**Warehouse.** The central pod is the visual anchor. The left bay holds the service vehicle. The right bench holds the suit and instruments. Cool floor lines lead to the pod. Orange identifies service equipment. Preserve the approaches to all six existing stations. Align diffusers with the room lights and use printed graphics on the monitors.

## Implementation and review

- Stage fixed props in `City.streetFurniture()` before the static city freezes. Use a separate random stream, keep the original block list and leave the seeded building generator alone. Changes to a frozen descendant's transform require `City.thaw()`.
- `DistrictKit` batches repeated parts by geometry and material in 96 m local cells and 240 m landmark cells. The existing asset culler shortens their ranges on Low. Parked vehicles are static scenery with collision. Moving vehicles remain in the traffic simulation.
- Aim for fewer than 5,000 triangles per new prop. Use flat faces, bevels on silhouettes and small groups of exposed studs. Reuse the same print on identical objects. Keep each dimension of a print at or below 1,024 pixels.
- Use the same capture path for both builds. The nine requested scenes are in `quality-review/iterations/ws4_00/` and `ws4_01/`. The apartment and HQ captures use the actual entry camera. The two extra room views use fixed camera coordinates. Older camera compositions are in `quality-review/baseline/`.
- `--stats` measures one complete game render, including postprocessing. Counts vary with population and camera position. The traffic counters exclude static parked models. These numbers are not frame rates.

### Regenerate the changed models

The source branch carries the Blender generators. The normal JavaScript build alone will reuse the existing asset pack. For the revised hills, trees and vehicles, regenerate just these entries before the integration build. These steps use Blender 4.3 and a temporary directory so the other world models stay untouched. The last command regenerates all six distant tree models, then rebuilds the manifest and JavaScript. It expects a Python interpreter with Blender’s bpy module. Set BLENDER_PY to that interpreter if needed.

```sh
stage=$(mktemp -d)
blender -b -P tools/blender_toytrees.py -- "$stage/models"
blender -b -P tools/blender_toycars.py -- "$stage/models"
blender -b -P tools/blender_world.py -- "$stage/world"
cp "$stage/world/mountain_ring.glb" "$stage/models/"
python3 tools/repack_assets.py "$stage/models"
tools/make_lods.sh
```

If only the Blender executable is installed, replace the last command with the following equivalent steps. The input directory already contains the six full-detail models.

```sh
blender -b -P tools/blender_lod.py -- "$stage/models" "$stage/lods"
python3 tools/repack_assets.py "$stage/lods"
python3 tools/gen_asset_manifest.py
node tools/build.mjs
```

### Capture the nine comparison scenes

```sh
node tools/capture_quality.cjs --stats --out quality-review/iterations/ws4_check \
  --only street_day,crowd_street,dusk_bank,aerial_downtown,park_lake,docks,industrial,interior_apartment,interior_base
```
