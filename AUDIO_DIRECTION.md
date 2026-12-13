# Audio direction

Goal: a toy-brick world that sounds tactile. Everything the player touches is hard plastic over something (concrete, metal, wood, glass); big events
are layered (impact + debris + room); the mix stays readable in fights and breathes between them. The reference feel is "plastic clicks, snaps, hollow
shell impacts, scattering pieces" in the manner of toy-brick action games. Nothing here is an official product sound; every sample is original
procedural synthesis (CC0, see `THIRD_PARTY_ASSETS.md`).

What cannot be claimed: the sounds have been analysed (levels, spectra, spectrogram images, tests) but **nobody has listened to them**. Whether they
actually read as "plastic" or "cinematic" is UNVERIFIED subjective territory. Judge by ear and tune `tools/audio/synth_*.py` / `process.CATS`.

## Palette (how the material vocabulary is built)

* **Plastic shell hit**: modal synthesis of a thin hollow ABS shell (several inharmonic modes 1.2 to 9 kHz, short decays) + a cavity/air resonance +
  a contact transient (excitation width sets brightness) + 1 to 3 small bounces. Size classes xs, s, m, l, xl change mode frequencies, decay and level.
* **Click / snap / ratchet / rattle / scrape**: the micro-detail layers that make brick contact: very short bursts and ticks, snap = click + bright tick,
  ratchet = periodic ticks with randomised intervals, scrape = stick-slip noise.
* **Debris**: scatter = Poisson/bounce cluster of micro hits with a falling rate; one scatter sound plus a handful of ticks stands in for any number
  of falling pieces (`Snd.debris` aggregates per 100 ms).
* **Other materials**: metal (inharmonic modal bar/plate + ring), wood (damped low modes + knock), glass (bright high modes + shatter noise cloud),
  concrete (low thump + grit), each in s/m/l.
* **Footsteps**: toy-plastic foot (tick + shell) plus a surface component, for 9 surfaces (concrete, metal, wood, plastic, grass, dirt, gravel, water, tile)
  x 5 kinds (walk, run, sprint, land, slide), 6 variations each, picked with a no-immediate-repeat bag, slight random pitch and gain.
* **Combat**: layered hits (light, heavy, finisher, counter), whooshes, block, dodge, perfect dodge, enemy hurt/KO, player hurt/KO, projectiles, three
  explosion sizes with rumble and debris tail. **Powers**: zap, bolt, storm, boom, rewind, freeze, phase, clone, heal, dash, vortex, flash.
* **Interface/interaction**: short plastic/bell blips (nav, select, back, error, toggles, slider tick, open/close, unlock, achievement...), buttons,
  switches, doors, levers, pick-ups, puzzle, equip.
* **Ambience** (`synth_ambience.py`): ten seamless loops that the engine layers by context (city bed day/night, traffic, low/high wind, light/heavy rain,
  room tone, electrical hum, machinery), each 24 to 40 s, built circularly (random-phase spectra, integer-cycle tones, periodic modulators,
  wrap-around events) and rotated to the join with the smoothest 100 ms level (`best_rotation`); plus eight sparse one-shots the director scatters
  (birds, drips, wind gusts, a far helicopter, pipe knocks, a far door, crickets, creaks...). Wind follows player speed, rain follows the weather, indoors
  swaps the outdoor layers for room tone / hum / machinery, and the outdoor layers go through the occlusion low-pass.
* **Music** (`synth_music.py`): original, algorithmic, **synthesized and not performed** (no musicians, no orchestra samples). 104 BPM, D minor,
  16-bar loops of 36.923 s. Seven pieces (menu, explore_day, explore_night, tension, combat, boss, story) are sets of eight stems that have exactly the same
  length (pad, bass, pulse, strings, brass, perc_light, perc_heavy, lead; stem sample rates are multiples of 13 so the loop is an exact integer number of
  samples at every rate), plus a 56-bar `credits` piece (about two minutes) and four stingers (success, failure, mission_complete, level_up).
  The engine starts all stems of a piece at one context time and only moves their gains: intensity 0..1 fades the layers in (pad first, then
  bass, strings, pulse, light percussion, then brass, heavy percussion and lead; thresholds live in the manifest), and a change of piece starts on the
  next bar line of the old one with a short cross-fade. Combat, exploration (day/night), boss and story states follow the game through the music
  director; stingers duck the music bed.
* **Vehicles** (`synth_vehicle.py`): two engine kinds (`car`: 4-cylinder, `heavy`: 6-cylinder diesel) as four seamless rpm layers each, cross-faded
  with equal power while `playbackRate` follows rpm and the radial speed (Doppler); throttle load opens a low-pass and lifts the level; tyre loops for
  asphalt / gravel / wet, brake squeal, three crash sizes and a scrape. Only the traffic cars (`G.cars`) make engine sound (nearest four within 75 m,
  at most five engines in total); the game has no player-driven vehicle, so the API (`Snd.engine`) is ready for one but nothing drives it yet.
* **Voices**: three synthetic voice types (hero, thug, civilian) x six non-verbal reactions (effort, hurt, surprise, success, defeat, taunt/laugh), four
  variations each, from a source-filter model (glottal pulse + aspiration noise through four moving formant resonators). They are **not speech, not
  recordings and not a cloned or text-to-speech voice**. Hooked to jumps/heavy whooshes (hero effort), damage (hero hurt), enemy hits and KOs, fleeing
  civilians, enemies noticing the player (taunt) and the success/failure stingers. The manifest carries a caption text per event, but the game shows
  no captions (the Subtitles option has no voiced speech to caption).

## Mix

Buses: `music`, `voice`, `combat`, `movement`, `environment`, `interface`, `vehicles`, `cinematics` -> master -> compressor -> make-up -> safety
soft-limiter -> output. Loudness is set per category (`process.CATS`) in K-weighted LUFS (momentary max for one-shots, integrated for loops).
Intended hierarchy, loud to quiet: explosions > heavy hits and big powers > powers > light hits and whooshes > plastic > footsteps and interface >
voices (short, about -24 LUFS-M) > vehicles > music bed > ambience. Measured at default sliders the music bed sits around -28 dBFS RMS and the
ambience around -29 dBFS RMS against SFX peaks of -3 to -8 dBFS: that balance comes from the loudness targets, not from listening, and is the first
thing to retune by ear (`process.CATS`, the `busTrim` table and the default Music slider). The soft limiter is transparent below -3 dBFS and keeps 48 simultaneous loud voices below 0 dBFS.

* Voice limits per event (steal the oldest of that event), a global cap of 48 audible voices (steal the lowest priority/oldest), per-event cooldowns,
  a non-repeating variation bag and +-cent pitch / gain jitter keep repeated sounds from machine-gunning or filling the mix.
* Spatialisation: `PannerNode` (equal-power, inverse distance) plus a hard taper to silence at the event's `maxDistance` and a low-pass for far sources;
  listener follows the camera. Sources beyond `maxDistance` are not started.
* Reverb: two convolvers crossfaded per space (street, interior, tunnel, hall) with JS-generated impulse responses; `Snd.setSpace` / `setContext`.
* Occlusion: outdoor ambience goes through a low-pass that closes indoors.
* Buses and sliders: Music -> music bus, Effects -> combat/movement/vehicles/cinematics (pick-ups, doors and other interaction sounds ride the movement bus, so the
  Ambience slider never mutes them), Ambience -> environment bus, Voice -> voice bus, Interface -> interface bus. With a slider at 0 the engine stops
  scheduling that family altogether (no ambience one-shots, no engines, no music).
* Options (settings menu): Master, Music, Effects, Ambience, Voice, Interface sliders and "Reduced dynamic range (night mode)" (stronger compression, lower peaks).

## Loading

The packs (`window.AUDIO_PACK`, `window.MUSIC_PACK`, `window.AUDIO_MANIFEST`) travel inside `game/vendor.js`. Samples are decoded lazily and in
parallel with `decodeAudioData` (essential families first, ambience next); the base64 string of a decoded file is released; the
main-thread cost of the pump is below one frame per step. Music is decoded on demand and only after the essential samples are ready: a requested
piece plays the old generative music until its stems are decoded, then switches on a bar line; the piece in use and the likely next one stay
decoded (about 50 MB per piece), everything else is released and can be decoded again from the compressed bytes kept in `Snd.raw`. Chromium's
Vorbis decoder drops a few samples at the end of a stream, so every file carries a pad (see `tools/audio/README.md`). If a sample or pack is missing the engine falls back to the previous synthesized sounds
(`src/audio_legacy.js`), so the game never goes silent or throws.

## Open items

Listed with measured results in `docs/AUDIO_REPORT.md`.
