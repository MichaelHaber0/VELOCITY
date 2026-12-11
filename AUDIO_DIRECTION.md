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

## Mix

Buses: `music`, `voice`, `combat`, `movement`, `environment`, `interface`, `vehicles`, `cinematics` -> master -> compressor -> make-up -> safety
soft-limiter -> output. Loudness is set per category (`process.CATS`) in K-weighted LUFS (momentary max for one-shots, integrated for loops).
Intended hierarchy, loud to quiet: explosions > heavy hits and big powers > powers > light hits and whooshes > plastic > footsteps and interface >
ambience. The soft limiter is transparent below -3 dBFS and keeps 48 simultaneous loud voices below 0 dBFS.

* Voice limits per event (steal the oldest of that event), a global cap of 48 audible voices (steal the lowest priority/oldest), per-event cooldowns,
  a non-repeating variation bag and +-cent pitch / gain jitter keep repeated sounds from machine-gunning or filling the mix.
* Spatialisation: `PannerNode` (equal-power, inverse distance) plus a hard taper to silence at the event's `maxDistance` and a low-pass for far sources;
  listener follows the camera. Sources beyond `maxDistance` are not started.
* Reverb: two convolvers crossfaded per space (street, interior, tunnel, hall) with JS-generated impulse responses; `Snd.setSpace` / `setContext`.
* Occlusion: outdoor ambience goes through a low-pass that closes indoors.
* Options (settings menu): Master, Music, Effects, Ambience, Voice, Interface sliders and "Reduced dynamic range (night mode)" (stronger compression, lower peaks).

## Loading

The packs (`window.AUDIO_PACK`, `window.MUSIC_PACK`, `window.AUDIO_MANIFEST`) travel inside `game/vendor.js`. Samples are decoded lazily and in
parallel with `decodeAudioData` (essential families first, ambience next, music on demand); the base64 string of a decoded file is released; the
main-thread cost of the pump is below one frame per step. If a sample or pack is missing the engine falls back to the previous synthesized sounds
(`src/audio_legacy.js`), so the game never goes silent or throws.

## Open items

Listed with measured results in `docs/AUDIO_REPORT.md`.
