# In-game updater

Main menu → **Check for Updates** → **Download & install** → **Restart game now**.

- Source: this GitHub repo (`game/manifest.json` + files), branches `main` and the dev branch (newest wins).
- Only files whose SHA-256 changed are downloaded (usually just `game.js`, ~2 MB; `assets.pack.js` ~18 MB only when models change).
- Every file is verified before anything is switched; any failure leaves the current game untouched.
- A downloaded update that fails to start (no game within 25 s) is removed automatically and the built-in game is used.
- **Reset to built-in version** removes the download. Saves are in the browser storage of the app and are not touched.
- Updates cannot change the app shell (`electron/`). If one needs that, the menu says a new installer zip is required.
- Trust model: it trusts whatever is on the repo's branches (integrity check = hashes from the same repo).
- GitHub's raw file cache can lag a few minutes after a push; a "did not verify" message just means try again shortly.

## Tests
`npm test` runs `test/updater.test.mjs`. The real-Electron cycle (check → install → relaunch on update → reset) was run under xvfb against a local server with Playwright's Electron support.
