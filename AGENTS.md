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
- Models come from Blender scripts in `tools/blender_*.py` packed into `game/assets.pack.js` by `tools/pack_default.sh`. Do not hand-edit `assets.pack.js`.
- Every Blender-model use in code keeps a primitive fallback (`Assets.has('name') ? ... : old code`). Keep that pattern.
- Never claim a feature is finished unless it was actually run. The game has only been run in headless Chromium, not on real Windows hardware.

Automation: pushes to any branch rebuild `game/game.js` automatically (workflow `build.yml`), so edits that only touch `src/` are fine. Pull requests and branch pushes are welcome; the maintainer's Claude session watches the pull request and merges edits.
