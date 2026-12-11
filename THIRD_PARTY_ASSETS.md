# THIRD_PARTY_ASSETS.md

## Third-party content used in the shipped game
**No third-party textures, models, sounds, music or fonts are shipped.**

| Item | Source | Licence | Notes |
|---|---|---|---|
| 3D models (233 in `game/assets.pack.js`) | Generated here with Blender/bpy scripts in `tools/blender_*.py` | Original work | Inventory with SHA-256: `ASSET_MANIFEST.json` |
| Textures | Procedural (canvas, GLSL, numpy) | Original | — |
| Player body base mesh | Derived from the user-supplied ZBrush sculpt (`full_body.zip`) | Supplied by the project owner | See `ASSET_CREDITS.md` |
| Audio | Procedurally synthesised (Python/numpy/scipy) in `tools/audio/`; packed into `vendor.js` by `tools/build.mjs` | Original (CC0-1.0) | See the Audio section below; manifest in `assets/audio/` |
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

## Audio

**No external audio is used.** Every sound in `assets/audio/` (sound effects, ambience, voices, music) is original procedural synthesis written for this
game (numpy/scipy, `tools/audio/synth_*.py`), generated deterministically (seeded per event/variation) and released under CC0-1.0.
The music is algorithmic composition rendered by code (oscillators, filters, noise and reverb written in `tools/audio/synth_music.py`); it is synthesized, not
performed by musicians and not made from orchestral samples. The voices are non-verbal vocalisations from a source-filter formant model
(`tools/audio/synth_voice.py`); they are not recordings of any person and not a cloned or text-to-speech voice.
No recordings, sample libraries, loops, presets or AI-generated audio were imported or used as a source, and no network downloads were involved
(the free sound libraries that were considered, Kenney, Sonniss and Freesound, could not be reached without login/payment from the build sandbox, so none was used).

| item | source | licence | notes |
| --- | --- | --- | --- |
| all `assets/audio/ogg/*.ogg`, `assets/audio/pack/*.pack.js` | `tools/audio/` (original) | CC0-1.0 | rebuilt with `python3 tools/audio/build_all.py` |

Tools used (not shipped): Python 3 with numpy, scipy, soundfile; ffmpeg with libvorbis for the OGG encode; Playwright/Chromium for the test run.

If an external audio file is ever added, it must be listed here with: file(s), origin URL, author, licence text/identifier and any attribution
requirement. `tests/audio/test_audio_assets.py` fails when this Audio section is missing, and `tools/audio/validate.py` rejects events whose `source` is not original unless they are listed here.
