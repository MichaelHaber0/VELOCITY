# Third-party assets

Other asset groups (3D models etc.) are listed in `ASSET_CREDITS.md`. This file lists anything that was NOT created in this repository.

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
