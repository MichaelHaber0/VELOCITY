# Working on VELOCITY: After the Strike (for ChatGPT / Codex / Claude / humans)

Edit **`src/*.js`**. `game/game.js` is generated: it concatenates `src/*.js` in the order listed in `src/order.txt` into one IIFE (shared scope).

```bash
npm ci
node tools/build.mjs        # rebuilds game/game.js, game/vendor.js
npm run dist:win            # optional: Windows build in dist/win-unpacked
```

Rules that avoid breaking the game:
- All `src/` files share one scope; a syntax error only shows at runtime, so always run `node tools/build.mjs` and load `game/index.html` once.
- Do not add city blocks/buildings without presetting `seed` and `ruinF` (the seeded city layout shifts and breaks mission points; see `src/city.js`).
- Models come from Blender scripts in `tools/blender_*.py` packed into `game/assets.pack.js` by `tools/pack_default.sh`. Do not hand-edit `assets.pack.js`. To test a single re-modelled GLB without the download folders: `python3 tools/repack_assets.py GLB_DIR` (replaces/adds entries in the pack, keeps order; `--list`, `--extract DIR`), then `python3 tools/gen_asset_manifest.py && node tools/build.mjs`.
- Far-distance LOD: instanced models with a `<name>_lod` sibling (today the `toy_tree_*` set) draw the decimated copy beyond `Assets.lodDist()` (165/135/100 m by quality, see `Assets.build/cull` in `src/assets.js`; ~80 % fewer tree triangles in view). The `_lod` entries are generated, not modelled: after changing a `toy_tree_*` model run `tools/make_lods.sh` (needs bpy; deterministic) so the LODs follow. `test/browser/lod.test.cjs` checks them.
- Third-party performance booster (APE, Adaptive Performance Engine): `third_party/adaptive-performance-engine/` is copied unmodified from the APE repository (commit and checksums in `PROVENANCE.md` there) and bundled into `src/ape.bundle.js` by `node tools/build_ape.mjs` (never hand-edit the bundle; `--check` is run by `test/browser/ape.test.cjs`). It is **off by default** (Settings row "Adaptive Performance Engine", or `?ape=1`). Every `_ape` hook in `src/game.js` must stay a no-op while it is off, and the game must behave exactly as without it when the browser has no GPU timer. To update APE, copy the new files from upstream, record the commit, rerun the bundle build and the test; do not edit the vendored files.
- Every Blender-model use in code keeps a primitive fallback (`Assets.has('name') ? ... : old code`). Keep that pattern.
- The city group's transforms are frozen after `City.generate()` (`City.freeze()`, `src/city.js`) to save per-frame CPU. Breakable props only toggle `.visible`, which is fine. If you move/rotate/scale anything under `City.group` after generation, call `City.thaw()` (adding a direct child of `City.group` is detected automatically). `test/browser/freeze.test.cjs` checks this.
- Never claim a feature is finished unless it was actually run. The game has only been run in headless Chromium, not on real Windows hardware.

Automation: pushes to any branch rebuild `game/game.js` automatically (workflow `build.yml`), so edits that only touch `src/` are fine. Pull requests and branch pushes are welcome; the maintainer's Claude session watches the pull request and merges edits.

## In-game updater (players click "Check for Updates" in the main menu)
- `electron/updater.js` downloads changed files from `game/` on GitHub (`main`, and the dev branch listed in `DEFAULT_REFS`), verifies SHA-256 against `game/manifest.json`, and stores them in the user data folder. The bundled copy is never touched; "Reset to built-in version" removes the download.
- **After ANY change that should reach players: run `node tools/build.mjs` and commit `game/game.js`, `game/vendor.js`, `game/index.html`, `game/assets.pack.js` and `game/manifest.json` together, then push.** A stale manifest makes players' updates fail verification (the updater refuses them and changes nothing).
- Changes to `electron/*` (main.js, preload.js, updater.js) cannot be delivered by the in-game updater: bump `SHELL` in `electron/updater.js` and `shell` in `tools/build.mjs` together; old installs will then say a new installer zip is needed.
- Tests: `npm test` (fake server, corrupt/tamper/rollback cases). Real-Electron cycle test: see docs/UPDATER.md.
