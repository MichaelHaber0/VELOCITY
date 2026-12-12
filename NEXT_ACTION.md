# NEXT_ACTION.md — where to resume (updated 2026-12-12)

**State:** branch `claude/bold-ramanujan-nx1b35`, draft PR #1. Release scorecard 55/100 (PASS 130 / FAIL 44 / UNVERIFIED 425 / N/A 8) → release standard **not** met.
Owner declared the visual quality unacceptable ("Operation Final Form"); work is the loop Inspect → Diagnose → Prioritize → Implement → Verify → Critique → Preserve.

**Environment limits (state them in every report):** cloud Linux container, software GL only, no GPU/Windows/audio output/controller/human playtest, no attached user
computer (Desktop delivery impossible). Anything depending on those stays UNVERIFIED.

## Done in this phase
- Baseline capture tool + 17 baseline renders; own audit + independent review (`quality-review/reports/`); ranked list in `QUALITY_DEFICIENCIES.md`.
- D-02 hair crown hole fixed (all 8 styles), D-04 idle arms relaxed (partial), D-01 contact blob kept with shadow maps on (partial), D-16 boss bar, D-17 teleport blur reset.

## Next, in order
Visual work is split across five ChatGPT accounts (prompts: `docs/chatgpt/ws1..ws5_*.md`, index `docs/chatgpt/README.md`); they open PRs against this branch from `visual/<ws>-*` branches and never commit `game/*`.
1. For every incoming PR/branch: `git fetch origin <branch>`, merge into a scratch worktree, `node tools/build.mjs`, run `node tools/capture_quality.cjs --out quality-review/iterations/<NN>_<ws>` and LOOK at the images vs `quality-review/baseline/`, run the full `npm run test:browser` chain, then merge here, rebuild, commit `game/*` + `ASSET_MANIFEST.json` together and push. Record results in `TEST_RESULTS.md` and the D-rows of `QUALITY_DEFICIENCIES.md`.
2. Detect cross-workstream conflicts early (ws2 owns the ground-shader block of `src/world.js`, ws3 the lighting code; append-only edits to the `SCENES` array in `tools/capture_quality.cjs`).
3. Own work meanwhile: fix the four wrongly framed capture scenes only if ws4 has not (aerial, park_lake, docks, dusk_bank); IK foot placement; VSync option (needs a SHELL bump); occlusion culling; texture compression; hero-suit capture scenes if ws1 has not added them.
4. Docs: keep `FINAL_RELEASE_CHECKLIST.md`, `PERFORMANCE_REPORT.md`, `AUDIO_REVIEW.md`, `docs/RELEASE_REPORT.md` honest after each batch.
5. Windows package refresh (`npm run dist:win`) only once a verified improved build exists; never claim Windows/GPU verification.

## Recipes
- Blender parts: `/tmp/bpyenv/bin/python tools/blender_toy.py <outdir>` → copy `toy_figure.glb` into the glb scratch dir → `sh tools/pack_default.sh <glb> <dl> "<extras> toy_figure"` (restore `ASSET_CREDITS.md` afterwards) → `python3 tools/gen_asset_manifest.py` → `node tools/build.mjs`.
- Screenshots: `node tools/capture_quality.cjs --out quality-review/iterations/NN_name [--only a,b]`.
