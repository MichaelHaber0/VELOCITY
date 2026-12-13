# tools/audio : procedural audio pipeline

Everything the game plays is synthesized here (numpy/scipy, deterministic seeds), loudness-normalised, encoded to Ogg Vorbis, listed in
`AUDIO_MANIFEST.json` and packed into JS packs that `tools/build.mjs` appends to `game/vendor.js` (so the in-game updater, which only knows
`index.html`, `vendor.js`, `assets.pack.js` and `game.js`, delivers audio too, and `game/manifest.json` hashes cover it). No external audio is used
(see `THIRD_PARTY_ASSETS.md`). WAV masters are written to `assets/audio/_masters/` and are gitignored.

## Run

```bash
python3 tools/audio/build_all.py                 # synthesize + process + encode everything, write AUDIO_MANIFEST.json and the packs (~65 s on 4 cores)
python3 tools/audio/build_all.py --only step. ui. # partial rebuild by event-name prefix (merges into the existing manifest; no pack rewrite, run `python3 -m tools.audio.pack_audio` after)
VELOCITY_AUDIO_SKIP=synth_music,synth_vehicle,synth_voice python3 tools/audio/build_all.py   # dev builds without the slow modules (never commit a manifest made this way)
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
| `synth_ambience.py` | ten seamless ambience loops (circular synthesis + `best_rotation` loop-point choice) and eight ambient one-shots |
| `synth_music.py` | original algorithmic music: seven 16-bar pieces of eight lockstep stems, `credits`, four stingers (104 BPM, D minor; synthesized, not performed) |
| `synth_vehicle.py` | engine rpm layers (car, heavy), tyre loops, brake squeal, crashes, scrape |
| `synth_voice.py` | formant-synthesized non-verbal voices (hero, thug, civilian) x six reactions; not speech, not recordings |
| `catalog.py` | the event registry (`add(name, cat, nvar, fn, trigger, bus, spatial, limit, prio, cd, gain, cents, loop, q, sr, pack ...)`) |
| `process.py` | trim, fades, tail guard, per-category loudness target (BS.1770 K-weighted LUFS), peak ceiling -1.5 dBFS |
| `encode.py` | ffmpeg/libvorbis encode, decode-verify loop (decoded peak <= -1 dBFS, zero clipped samples), `enc_pad(sr)` tail pad (see below) |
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

* Chromium's `decodeAudioData` drops a few samples at the very end of a Vorbis stream (start is aligned to 1e-8). Measured on this library in headless
  Chromium: 0..129 samples at 32, 44.1 and 48 kHz, 0..257 samples at 24 kHz. `encode.enc_pad(sr)` therefore appends 160 samples (320 below 30 kHz) to
  every file: zeros for one-shots, the loop's own first samples for loops. The manifest records `body_samples` and `pad_samples`; loop playback must use
  `loopEnd = loopLen = body_samples / sr`. `gameplay_audio_test.js` compares every decoded buffer with the manifest and fails when the body is shorter.
* The same codec has a start-of-stream error about three times the interior error in the first ~16 samples; for low-frequency loop material this decides
  the loop seam (the bass stems use a higher Vorbis quality for that reason).
* Files are mono Vorbis (q 0 to 5): 48 kHz for effects, 32 kHz for ambience, 24 kHz for voices, 22.022 / 32.032 / 44.044 kHz for music stems (multiples of 13 so
  that 16 bars at 104 BPM, 3840/104 s, is an exact integer number of samples: 480*sr/13); the browser resamples to the context rate (44.1 or 48 kHz).
* Loop seams: `validate.py` judges every loop on its body (pad excluded). Jump criterion: the sample step across the wrap must not exceed max(4 mean steps,
  the largest natural step of the loop itself, p99.99 of |diff| / mean |diff|). Level criterion (ambience/vehicle loops, not music stems, whose
  rhythm makes 100 ms levels vary legitimately): the level difference between the last and first 100 ms must not exceed max(1.5 dB, the 95th percentile of the
  loop's own adjacent-100 ms level changes). Ambience loops must be at least 20 s, music loops at least 10 s, other loops at least 1.5 s.
* Loudness is "LUFS-M max" (400 ms momentary, K-weighted) for one-shots and gated integrated LUFS for loops/beds; the per-category targets are in `process.CATS`.

## Gameplay test (`gameplay_audio_test.js`)

`node tools/audio/gameplay_audio_test.js [--out DIR] [--json FILE] [--only EVENT_PREFIX] [--no-sweep] [--no-gameplay]`

Loads `game/index.html` headless, waits for all samples to decode, then (1) triggers every one-shot event in the manifest while capturing the final
output (`Snd.capture`), (2) hammers the voice limiter (400 calls of one event, 700 mixed calls, 100 debris pieces), checks spatial roll-off and the
volume settings, (3) starts a new game and drives real gameplay (footsteps by holding the forward key, melee hits/KO through `Foes.hurt`, `Player.hurt`,
jump/land, powers, crash/debris, explosion, stingers, UI hover/click/toggle) and asserts the expected events were played without falling back to the
legacy synth, (4) checks music (lazy decode path, 8 stems playing with `loopEnd == loopLen`, bar-line piece changes without a level dropout, prefetch of
the likely next piece, stem gains vs the manifest thresholds, worst-case headroom with a stinger and SFX on top, stinger ducking, memory housekeeping),
ambience layers by context, vehicles (rpm sweep must use at least three layers and raise the pitch, load, tyre surfaces, brake squeal, engine cap of five,
automatic release, no engine at SFX 0, a scripted traffic car passing the player with Doppler and rpm following its speed, a thrown car playing a crash),
voices (hooks for hurt/KO/taunt/flee/stingers, the Voice slider) when the manifest has them, (5) fails on any console or page error.
The level build-up of the music layers cannot be compared in the browser (the captures sit at different loop positions), so it is checked offline in `tests/audio`. Captures go to
`<tmpdir>/velocity_audio_test` (never into the repo) and are measured with `analyze.py --dir`; results are written as JSON (`results.json`).

Latency numbers are call -> graph output on a capture clock calibrated with a pulse at a known context time. They do not include the device
output latency, which is not measurable in headless Chromium (the browser's `baseLatency` / `outputLatency` are reported alongside).

Nothing in this pipeline or its tests can judge how the sounds sound. Subjective listening review is UNVERIFIED until a person does it.
