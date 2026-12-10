# VELOCITY: After the Strike

A 3D open-world super-speed action-adventure for Windows, built with Electron + Three.js.

## Run (Windows)
Unzip `VELOCITY-After-the-Strike-win64.zip` and run `VELOCITY After the Strike.exe`.
(Unsigned build: Windows SmartScreen may warn — choose *More info → Run anyway*.)
Fullscreen toggles with F11 / Alt+Enter. A GPU with WebGL2 is required.

## Develop
```bash
npm install
npm run build      # bundle src/ -> game/
npm start          # run in Electron
npm run dist:win   # package Windows build into dist/win-unpacked
```

Source lives in `src/` (concatenated in the order in `src/order.txt`); `tools/build.mjs` bundles it.
