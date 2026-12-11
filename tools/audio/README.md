# tools/audio : procedural audio pipeline

Everything the game plays is synthesized here (numpy/scipy, deterministic seeds), loudness-normalised, encoded to Ogg Vorbis, listed in
`AUDIO_MANIFEST.json` and packed into JS packs that `tools/build.mjs` appends to `game/vendor.js` (so the in-game updater, which only knows
`index.html`, `vendor.js`, `assets.pack.js` and `game.js`, delivers audio too, and `game/manifest.json` hashes cover it). No external audio is used
(see `THIRD_PARTY_ASSETS.md`). WAV masters are written to `assets/audio/_masters/` and are gitignored.

## Run

```bash
python3 tools/audio/build_all.py                 # synthesize + process + encode everything, write AUDIO_MANIFEST.json and the packs (~20 s on 4 cores)
python3 tools/audio/build_all.py --only step. ui. # partial rebuild by event-name prefix (no pack rewrite; run the full build or pack_audio.py after)
python3 tools/audio/pack_audio.py                # (re)write assets/audio/pack/audio.pack.js and music.pack.js from the OGGs
python3 tools/audio/validate.py                  # all hard checks, exit code 1 on any error
python3 tools/audio/report.py                    # spectrogram contact sheets -> docs/audio/spec_*.png   (--table prints the per-category table)
node tools/build.mjs                             # embeds the packs in game/vendor.js, rebuilds game.js and game/manifest.json
npm run test:audio                               # pytest: static asset checks (tests/audio/test_audio_assets.py)
node tools/audio/gameplay_audio_test.js          # headless Chromium: the real engine + real packs (see below); needs playwright and a fresh build
```

Requirements: Python 3.10+ (numpy, scipy, soundfile, pytest, Pillow for the PNGs), `ffmpeg` with libvorbis, Node + Playwright for the gameplay test.

## Layout

| file | purpose |
| --- | --- |
| `dsp.py` | filters, envelopes, modal resonators, contact pulses, mixing timeline, reverb IR, `rng_for(event, variation)` seeds |
| `synth_plastic.py` | brick-toy shell hits (modal plastic shell + cavity + transient), clicks, snaps, rattles, scrapes, ratchets, scatter/debris |
| `synth_surfaces.py` | metal / wood / glass / concrete impacts, glass shatter, footsteps for 9 surfaces x 5 kinds |
| `synth_combat.py`, `synth_powers.py`, `synth_ui.py`, `synth_move.py`, `synth_common.py` | event families (each module has `register(add)`) |
| `catalog.py` | the event registry (`add(name, cat, nvar, fn, trigger, bus, spatial, limit, prio, cd, gain, cents, loop, q, sr, pack ...)`) |
| `process.py` | trim, fades, tail guard, per-category loudness target (BS.1770 K-weighted LUFS), peak ceiling -1.5 dBFS |
| `encode.py` | ffmpeg/libvorbis encode, decode-verify loop (decoded peak <= -1 dBFS, zero clipped samples), `ENC_PAD` tail pad (see below) |
| `analyze.py` | measurements (LUFS-M / integrated, peak, true peak, spectral centroid, decay, lead/tail silence, loop seam) and `--dir DIR --json OUT` batch mode |
| `build_all.py`, `manifest.py`, `pack_audio.py` | orchestration, manifest writer, pack writer |
| `validate.py`, `report.py` | checks, spectrogram sheets and tables |
| `gameplay_audio_test.js` | in-engine test (Playwright) |

## Adding / changing a sound

1. Write or edit a synth function `fn(rng, i) -> float array` (mono, at `ev['sr']`, usually 48 kHz) in a `synth_*.py` module and register it:
   `add('combat.my_sound', 'hit_light', 6, fn, 'when it plays', 'combat', spatial=('3d', 2, 40, 1.4), limit=4, prio=5, cd=40, gain=(0.9, 1.0), cents=(-60, 60))`.
   Use `cat` from `process.CATS` (loudness class) or add a new class there with a measured target.
2. `python3 tools/audio/build_all.py && python3 tools/audio/validate.py`, look at `python3 tools/audio/report.py`, then `node tools/build.mjs`.
3. Play it from game code with `Snd.play('combat.my_sound', {pos})`, or map a legacy `Snd.sfx(name)` to it in `src/audio.js` (`LEG`).
4. Commit the OGGs, `AUDIO_MANIFEST.json`, the two packs (and `game/` outputs when the change should reach players, see `AGENTS.md`).

Frequently repeated families (steps, plastic hits, light hits, UI nav/select, pickups, whooshes) must have >= 6 variations (`validate.py` enforces it).
Seeds depend only on `(event name, variation index)`, so a rebuild is byte-identical (checked by `tests/audio/test_audio_assets.py`).

## Format facts that the engine depends on

* Chromium's `decodeAudioData` drops up to ~128 samples at the very end of a Vorbis stream (measured; start is aligned to 1e-8). `encode.ENC_PAD`
  (160 samples) is therefore appended to every file: zeros for one-shots, the loop's own first samples for loops. The manifest records
  `body_samples` and `pad_samples`; loop playback must use `loopEnd = body_samples / sr`.
* Files are 48 kHz mono Vorbis (q 3 to 5); the browser resamples to the context rate (44.1 or 48 kHz).
* Loudness is "LUFS-M max" (400 ms momentary, K-weighted) for one-shots and gated integrated LUFS for loops/beds; the per-category targets are in `process.CATS`.

## Gameplay test (`gameplay_audio_test.js`)

`node tools/audio/gameplay_audio_test.js [--out DIR] [--json FILE] [--only EVENT_PREFIX] [--no-sweep] [--no-gameplay]`

Loads `game/index.html` headless, waits for all samples to decode, then (1) triggers every one-shot event in the manifest while capturing the final
output (`Snd.capture`), (2) hammers the voice limiter (400 calls of one event, 700 mixed calls, 100 debris pieces), checks spatial roll-off and the
volume settings, (3) starts a new game and drives real gameplay (footsteps by holding the forward key, melee hits/KO through `Foes.hurt`, `Player.hurt`,
jump/land, powers, crash/debris, explosion, stingers, UI hover/click/toggle) and asserts the expected events were played without falling back to the
legacy synth, (4) checks music states / ambience layers when the manifest has them, (5) fails on any console or page error. Captures go to
`<tmpdir>/velocity_audio_test` (never into the repo) and are measured with `analyze.py --dir`; results are written as JSON (`results.json`).

Latency numbers are call -> graph output on a capture clock calibrated with a pulse at a known context time. They do not include the device
output latency, which is not measurable in headless Chromium (the browser's `baseLatency` / `outputLatency` are reported alongside).

Nothing in this pipeline or its tests can judge how the sounds sound. Subjective listening review is UNVERIFIED until a person does it.
