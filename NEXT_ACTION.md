# NEXT_ACTION.md — where to resume (updated 2026-12-12)

**State:** branch `claude/bold-ramanujan-nx1b35`, draft PR #1. Release scorecard 55/100 (PASS 130 / FAIL 44 / UNVERIFIED 425 / N/A 8) → release standard **not** met.
Owner declared the visual quality unacceptable ("Operation Final Form"); work is the loop Inspect → Diagnose → Prioritize → Implement → Verify → Critique → Preserve.

**Environment limits (state them in every report):** cloud Linux container, software GL only, no GPU/Windows/audio output/controller/human playtest, no attached user
computer (Desktop delivery impossible). Anything depending on those stays UNVERIFIED.

## Done in this phase
- Baseline capture tool + 17 baseline renders; own audit + independent review (`quality-review/reports/`); ranked list in `QUALITY_DEFICIENCIES.md`.
- D-02 hair crown hole fixed (all 8 styles), D-04 idle arms relaxed (partial), D-01 contact blob kept with shadow maps on (partial), D-16 boss bar, D-17 teleport blur reset.

## Next, in order
1. D-01 lighting pass: warmer/stronger key light, ambient colour, check shadow-map resolution/cascade (the rectangular dark patches on asphalt in `street_day`), subtle bloom/AO in the default preset; verify with `capture_quality`.
2. D-05 street life: check NPC/vehicle spawn near the player in `crowd_street` (is it density or capture timing?), dress the first 30 m.
3. D-06 ground: stud pitch ≈ real minifig scale, remove smudge layer; D-07 facade normal/bevel detail.
4. D-03 hero: printed torso detail, C-hands, costume scene (force `G.prog.flags.suit`).
5. D-08 night/rain floor + lamp pools; D-09/D-10 combat readability + destruction scale/dust; D-11/D-12 interiors and district identity.
6. Fix the four wrongly framed capture scenes (aerial, park_lake, docks, dusk_bank).
7. After each batch: `node tools/build.mjs`, commit `game/*` + `ASSET_MANIFEST.json`, run `npm run test:browser` (use a scratch git worktree so `game/` is not rebuilt under a running suite), push.
8. Windows package refresh (`npm run dist:win`) only once a verified improved build exists; never claim Windows/GPU verification.

## Recipes
- Blender parts: `/tmp/bpyenv/bin/python tools/blender_toy.py <outdir>` → copy `toy_figure.glb` into the glb scratch dir → `sh tools/pack_default.sh <glb> <dl> "<extras> toy_figure"` (restore `ASSET_CREDITS.md` afterwards) → `python3 tools/gen_asset_manifest.py` → `node tools/build.mjs`.
- Screenshots: `node tools/capture_quality.cjs --out quality-review/iterations/NN_name [--only a,b]`.
