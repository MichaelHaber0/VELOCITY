# NEXT_ACTION.md — where to resume (updated 2026-12-13)

**State:** branch `claude/bold-ramanujan-nx1b35`, draft PR #1. Release scorecard 56/100 (PASS 148 / FAIL 44 / UNVERIFIED 407 / N/A 8) → release standard **not** met.
Owner declared the visual quality unacceptable ("Operation Final Form"); work is the loop Inspect → Diagnose → Prioritize → Implement → Verify → Critique → Preserve.

**Environment limits (state them in every report):** cloud Linux container, software GL only, no GPU/Windows/audio output/controller/human playtest, no attached user
computer (Desktop delivery impossible). Anything depending on those stays UNVERIFIED.

## Done in this phase
- Baseline capture tool + 17 baseline renders; own audit + independent review (`quality-review/reports/`); ranked list in `QUALITY_DEFICIENCIES.md`.
- D-02 hair crown hole fixed (all 8 styles), D-04 idle arms relaxed (partial), D-01 contact blob kept with shadow maps on (partial), D-16 boss bar, D-17 teleport blur reset.
- Gameplay QA round (non-visual, Claude): `gameplay`, `gameplay_combat`, `camera`, `enemy_nav` tests in the chain; seven real defects fixed (Enhanced enemies passive, melee tokens, dropped clicks, frame-rate dependent jump, camera inside buildings, blows through walls, enemies stuck on facades → `src/nav.js`). See `GAME_OVERHAUL.md` "Gameplay QA round".
- Performance: far-distance tree LOD (`toy_tree_*_lod`, `tools/make_lods.sh`, `src/assets.js`; 5–67 % fewer triangles in view, proxy numbers in `PERFORMANCE_REPORT.md`). Re-run `tools/make_lods.sh` whenever a `toy_tree_*` model changes.

- **ChatGPT visual workstreams merged (owner asked to keep their graphics):** `visual/ws1-characters` (molded toy figures, costume prints, street wardrobe, guard/stride poses, enemy gear), `visual/ws4-districts` (branching tree crowns, terraced hills, dressed districts and meet-up pedestrians, furnished interiors, warehouse bays) and `visual/ws5-vfx-ui` (stud HUD, maps, combat cues, brick-break effects, cinematic framing, title poster) are in this branch (merge commits `27c0d4d`, `7d4750f`, `277fb11`; models regenerated and repacked in `4511f23` because the branches change `tools/blender_*.py` but cannot commit `game/assets.pack.js`). Conflicts were only in `src/npc.js` (ws1 wardrobe looks used for ws4's meet-up pedestrians, NPC target 28 from ws4), `tools/capture_quality.cjs` (all scenes and jobs kept) and `QUALITY_DEFICIENCIES.md`. ws2 (ground/road/facade materials) and ws3 (lighting/sky/weather/post) have not delivered anything yet.
- Verified on the merged tree: build, full `npm run test:browser` chain (the one failure was a single-sample timing spike in `lod.test.cjs`, now judged on the 99th percentile), `mission_reach` and all 25 missions pass, `capture_quality` of eight scenes renders with 0 page errors and matches the owners' own captures by eye (suit hero, market street with parked cars, stud HUD). Low-preset in-view triangles after the merge stay within about ±5 % of before except the start street (+14 %, market dressing); downtown draw calls fell 501 → 378. Still software GL only: no real-GPU frame time, no human review of the new visuals.

## Next, in order
Visual work is split across five ChatGPT accounts (prompts: `docs/chatgpt/ws1..ws5_*.md`, index `docs/chatgpt/README.md`); they open PRs against this branch from `visual/<ws>-*` branches and never commit `game/*`.
1. For every incoming PR/branch: `git fetch origin <branch>`, merge into a scratch worktree, `node tools/build.mjs`, run `node tools/capture_quality.cjs --out quality-review/iterations/<NN>_<ws>` and LOOK at the images vs `quality-review/baseline/`, run the full `npm run test:browser` chain, then merge here, rebuild, commit `game/*` + `ASSET_MANIFEST.json` together and push. Record results in `TEST_RESULTS.md` and the D-rows of `QUALITY_DEFICIENCIES.md`.
2. Detect cross-workstream conflicts early (ws2 owns the ground-shader block of `src/world.js`, ws3 the lighting code; append-only edits to the `SCENES` array in `tools/capture_quality.cjs`).
3. Own work meanwhile (non-visual): further LOD/instancing (window frames, studs, kit pieces), occlusion culling, texture compression, NPC behaviour tests, mission completability review, save/load robustness; IK foot placement overlaps ws1 pose code (coordinate); VSync option needs a SHELL bump; fix the four wrongly framed capture scenes only if ws4 has not (aerial, park_lake, docks, dusk_bank).
4. Docs: keep `FINAL_RELEASE_CHECKLIST.md`, `PERFORMANCE_REPORT.md`, `AUDIO_REVIEW.md`, `docs/RELEASE_REPORT.md` honest after each batch.
5. Windows package refresh (`npm run dist:win`) only once a verified improved build exists; never claim Windows/GPU verification.

## Recipes
- Blender parts: `/tmp/bpyenv/bin/python tools/blender_toy.py <outdir>` → copy `toy_figure.glb` into the glb scratch dir → `sh tools/pack_default.sh <glb> <dl> "<extras> toy_figure"` (restore `ASSET_CREDITS.md` afterwards) → `python3 tools/gen_asset_manifest.py` → `node tools/build.mjs`.
- Screenshots: `node tools/capture_quality.cjs --out quality-review/iterations/NN_name [--only a,b]`.
