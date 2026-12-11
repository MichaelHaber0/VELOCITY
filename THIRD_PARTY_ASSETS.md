# THIRD_PARTY_ASSETS.md

## Third-party content used in the shipped game
**No third-party textures, models, sounds, music or fonts are shipped.**

| Item | Source | Licence | Notes |
|---|---|---|---|
| 3D models (174 in `game/assets.pack.js`) | Generated here with Blender/bpy scripts in `tools/blender_*.py` | Original work | Inventory with SHA-256: `ASSET_MANIFEST.json` |
| Textures | Procedural (canvas, GLSL, numpy) | Original | — |
| Player body base mesh | Derived from the user-supplied ZBrush sculpt (`full_body.zip`) | Supplied by the project owner | See `ASSET_CREDITS.md` |
| Audio | Procedurally synthesised (Python/numpy) in `tools/audio/` | Original | See `AUDIO_MANIFEST.json` once merged |
| Fonts | System font stack only (`Arial Rounded MT Bold`, `Trebuchet MS`, `Segoe UI`, `Arial Black`, `Impact`, fallbacks) | OS fonts, not redistributed | — |

## Software dependencies
| Software | Licence | How used |
|---|---|---|
| Three.js 0.170 | MIT | Runtime (bundled into `vendor.js`) |
| Electron 33.2.0 | MIT | Desktop shell |
| electron-builder 25.1.8 | MIT | Packaging |
| Blender / bpy 5.3.1 | GPL | Authoring tool only; output GLBs are original works |
| Playwright | Apache-2.0 | Tests only |

## Libraries probed but not used
Poly Haven (CC0), ambientCG (CC0), Freesound (per-file licences, login required), Kenney (403 from this network), Sonniss GDC bundle (403 from this network). Nothing was downloaded from them, so there are no records to keep. If any are added later: record name, URL, licence, author, download date and SHA-256 here **before** use.

## Trademark note
The game is original. It is not an official product of, nor affiliated with, any toy, comic or game company; it uses no third-party names, logos or character designs.
