// ============================================================================================
// AUDIO ENGINE (Snd). Sample-based, manifest-driven; falls back to SndLegacy (src/audio_legacy.js) when a sample/pack is missing.
// Samples are ORIGINAL procedural synthesis (tools/audio, CC0) packed into game/vendor.js as window.AUDIO_PACK / MUSIC_PACK / AUDIO_MANIFEST.
// Buses: Master / Music / Dialogue(voice) / Combat / Movement / Environment / Interface / Vehicles / Cinematics -> Master -> compressor.
// Public API (all safe to call before init / without packs):
//   Snd.init() resume() applyVolumes()/applyVolume() update(dt)
//   Snd.play(event, {pos, vol, pitch, bus, delay, noCooldown}) -> handle|null        Snd.sfx(legacyName, vol, pos)   (legacy vocabulary -> events)
//   Snd.step(surface, kind, pos, weight)  Snd.impact({kind,size,strength,pos})  Snd.debris(count,pos,size)  Snd.hit(kind,pos,dmg)
//   Snd.setSpace('street'|'interior'|'tunnel'|'hall')  Snd.setContext({indoor,night,space,machinery})  Snd.ambience(speedN,rainN,cityN)
//   Snd.music(legacyName) | Snd.music.set(state, intensity) | Snd.music.stinger(name) | Snd.music.stop(fade)   states: menu explore_day explore_night tension combat boss story credits
//   Snd.engine(id,rpmN,loadN,surface,{pos,kind:'car'|'heavy',speedN,brake}) Snd.engineStop(id,fade)   Snd.voice(type, expr, pos, o)   Snd.stats   Snd.capture(seconds)
// ============================================================================================
const Snd = {
  ctx: null, started: false, buses: {}, M: null, buf: {}, packs: null, failed: {}, vid: {}, q: [], qActive: 0, loaded: 0, total: 0, ready: { essential: false, ambience: false, music: false },
  voices: [], last: {}, bag: {}, raw: {}, MAXV: 48, listener: { x: 0, y: 0, z: 0 }, curTheme: null, intensity: 0.3, surface: null,
  stats: { played: {}, dropped: { cooldown: 0, limit: 0, global: 0, cull: 0, missing: 0, notLoaded: 0, mute: 0 }, stolen: 0, legacy: 0, active: 0, peakActive: 0, last: [], debris: { calls: 0, pieces: 0, voices: 0 }, decodeMs: 0, pumpMs: 0, pumpMaxMs: 0 },
  busNames: ['music', 'voice', 'combat', 'movement', 'environment', 'interface', 'vehicles', 'cinematics'],
  busTrim: { music: 0.8, voice: 1, combat: 1, movement: 1, environment: 1, interface: 1, vehicles: 1, cinematics: 1 },
  busSend: { music: 0, voice: 1, combat: 1, movement: 0.8, environment: 0.6, interface: 0, vehicles: 0.8, cinematics: 0.8 },
  SPACES: { street: { rt: 0.9, pre: 0.012, lp: 6500, wet: 0.16 }, interior: { rt: 0.5, pre: 0.006, lp: 5200, wet: 0.26 }, tunnel: { rt: 2.4, pre: 0.02, lp: 3600, wet: 0.36 }, hall: { rt: 1.8, pre: 0.015, lp: 4600, wet: 0.3 } },
  space: 'street', ctxState: { indoor: false, night: false, machinery: false, space: null },
  // legacy sfx vocabulary -> new events ('mapped' returns false => fall back to the old synth)
  LEG: {
    ui: 'ui.select', ok: 'ui.select', err: 'ui.error', whoosh: 'combat.whoosh.light', zap: 'power.zap', boom: 'power.boom', storm: 'power.storm', rewind: 'power.rewind', freeze: 'power.freeze',
    heavy: 'combat.hit.heavy', punch: 'combat.hit.light', phase: 'power.phase', perfect: 'combat.perfect', jump: 'move.jump', clone: 'power.clone', heal: 'power.heal', alert: 'ui.alert',
    dash: 'power.dash', vortex: 'power.vortex', swoosh: 'power.swoosh', unlock: 'ui.unlock', flash: 'power.flash',
    shot: 'proj.shot', drone: 'proj.drone', pickup: 'interact.pickup', dodge: 'combat.dodge', glass: 'impact.shatter', bolt: 'power.bolt', siren: 'amb.siren', news: 'ui.news', hit: 'combat.player_hurt',
  },
  LEG_FALL: { dash: 'whoosh', vortex: 'whoosh', swoosh: 'whoosh', unlock: 'levelup', flash: 'phase' },
  LEG_MUSIC: { menu: 'menu', city: 'explore_day', night: 'explore_night', action: 'combat', boss: 'boss', ruin: 'tension', field: 'boss', triumph: 'story', calm: 'story' },
  // ------------------------------------------------------------------------------------------ init / buses
  init() {
    if (this.ctx) { this.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC({ latencyHint: 'interactive' });
      const mk = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
      this.master = mk(0.9); this.comp = c.createDynamicsCompressor(); this.makeup = mk(1); this.tap = mk(1); this.zero = mk(0);
      // safety: transparent below |x| = 0.7, then a tanh knee that approaches 0.98 asymptotically (inputs up to +-2 are mapped; 48 simultaneous loud voices can sum above 0 dBFS)
      this.limPre = mk(0.5); this.limPost = mk(2); this.lim = c.createWaveShaper(); { const N = 8192, cv = new Float32Array(N), a = 0.7, L = 0.98; for (let i = 0; i < N; i++) { const x = ((i / (N - 1)) * 2 - 1) * 2, ax = Math.abs(x); cv[i] = (ax <= a ? ax : a + (L - a) * Math.tanh((ax - a) / (L - a))) * Math.sign(x) / 2; } this.lim.curve = cv; this.lim.oversample = '2x'; }
      this.master.connect(this.comp); this.comp.connect(this.makeup); this.makeup.connect(this.limPre); this.limPre.connect(this.lim); this.lim.connect(this.limPost); this.limPost.connect(this.tap); this.tap.connect(c.destination); this.zero.connect(c.destination);
      this.reverbIn = mk(1); this.reverbOut = mk(1); this.reverbOut.connect(this.master); this.conv = null;
      for (const n of this.busNames) {
        const g = mk(0), s = mk(0); g.connect(this.master);
        if (this.busSend[n] > 0) { g.connect(s); s.connect(this.reverbIn); }
        this.buses[n] = { g, send: s };
      }
      // outdoor ambience goes through an occlusion lowpass (interiors close it)
      this.occ = c.createBiquadFilter(); this.occ.type = 'lowpass'; this.occ.frequency.value = 20000; this.occ.Q.value = 0.5; this.occG = mk(1); this.occ.connect(this.occG); this.occG.connect(this.buses.environment.g);
      this.musicIn = mk(1); this.duckG = mk(1); this.musicIn.connect(this.duckG); this.duckG.connect(this.buses.music.g);
      this.applyVolumes(true); this.setSpace('street', true);
      SndLegacy.attach(c, { sfx: this.buses.combat.g, music: this.buses.music.g, amb: this.buses.environment.g, master: this.master });
      this.started = true;
      this._loadInit(); this._uiHooks();
      const wake = () => { this.resume(); if (c.state === 'running') { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); } };
      addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
    } catch (e) { console.warn('audio init failed', e); this.ctx = null; }
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => { }); },
  applyVolume() { this.applyVolumes(); },
  applyVolumes(first) {
    if (!this.ctx) return; const S = Settings, t = this.ctx.currentTime, k = first ? 0.001 : 0.05, v = (x, d) => (x === undefined || x === null ? d : x);
    const vol = { music: v(S.music, 0.55), voice: v(S.voice, 0.9), combat: v(S.sfx, 0.85), movement: v(S.sfx, 0.85), environment: v(S.amb, 0.8), interface: v(S.ui, 0.8), vehicles: v(S.sfx, 0.85), cinematics: v(S.sfx, 0.85) };
    // cancelScheduledValues first: an un-processed (silent) gain node keeps a stale timeline in Chromium and later setTarget events can be swallowed
    // (tracking the last target ourselves: AudioParam.value of an idle node is stale)
    const gt = this._gt || (this._gt = {}), sm = (p, x, key) => { const prev = gt[key] ?? x; gt[key] = x; p.cancelScheduledValues(t); p.setValueAtTime(prev, t); p.linearRampToValueAtTime(x, t + (first ? 0.001 : 0.04)); };
    sm(this.master.gain, v(S.master, 0.9), 'master');
    for (const n of this.busNames) sm(this.buses[n].g.gain, vol[n] * this.busTrim[n], n);
    // dynamic range: night/quiet mode = stronger compression and lower make-up
    const C = this.comp, dr = !!S.dynRange;
    C.threshold.setTargetAtTime(dr ? -34 : -16, t, k); C.knee.setTargetAtTime(dr ? 24 : 12, t, k); C.ratio.setTargetAtTime(dr ? 8 : 3.5, t, k); C.attack.setTargetAtTime(dr ? 0.002 : 0.004, t, k); C.release.setTargetAtTime(dr ? 0.35 : 0.22, t, k);
    this.makeup.gain.setTargetAtTime(dr ? 1.25 : 1.0, t, k);
    this._volMusic = vol.music; this._volAmb = vol.environment; this._volSfx = vol.vehicles; if (!first) this._musicRefresh();
  },
  // ------------------------------------------------------------------------------------------ loading (lazy, async, never blocks the frame)
  _loadInit() {
    const M = this.M = window.AUDIO_MANIFEST || null; this.packs = { audio: window.AUDIO_PACK || {}, music: window.MUSIC_PACK || {} };
    if (!M || !M.events) { this.M = null; return; }
    const pri = (n) => { const o = ['ui.', 'step.', 'combat.', 'plastic.', 'move.', 'impact.', 'proj.', 'power.', 'interact.', 'world.', 'car.', 'voice.', 'amb.thunder', 'amb.']; const i = o.findIndex((p) => n.startsWith(p)); return i < 0 ? 99 : i; };
    const ess = [], amb = [], mus = [];
    for (const n of Object.keys(M.events)) { const e = M.events[n]; for (const id of e.variations) { this.vid[id] = n; (e.pack === 'music' ? mus : e.group === 'ambience' ? amb : ess).push({ id, p: pri(n), pack: e.pack, g: e.group === 'ambience' ? 'a' : 'e' }); } }
    // walk/run before sprint/land/slide so the first footsteps work immediately
    const kp = (id) => (/\.(walk|run)\.|^ui\./.test(id) ? 0 : 1); ess.sort((a, b) => a.p - b.p || kp(a.id) - kp(b.id));
    this.total = ess.length + amb.length; this.q = ess.concat(amb); this._musicIds = mus; this._ess = ess.length; this._ambN = amb.length; this._doneE = 0; this._doneA = 0;
    this._pump();
  },
  _decode(item, done) {
    if (this.buf[item.id]) { if (item.g) this.loaded++; done(); return; } /* already decoded on demand by ensure() */ const pk = this.packs[item.pack], b64 = pk && pk[item.id], raw = this.raw[item.id]; if (!b64 && !raw) { this.failed[item.id] = 1; done(); return; }
    const t0 = performance.now();
    // base64 -> bytes: small files inline; big ones (ambience loops, music stems: 0.2-0.4 MB, 1-6 ms of JS each) through fetch(data: URL) so the conversion runs off the main thread
    const sync = (str) => { const bin = atob(str), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
    const run = (u8) => {
      if (item.pack === 'music') this.raw[item.id] = u8; // compressed bytes (~0.3 MB/stem) stay so evicted pieces can be decoded again
      if (b64) delete pk[item.id]; // free the base64 string
      const fin = (b) => { if (b) this.buf[item.id] = b; else this.failed[item.id] = 1; this.stats.decodeMs += performance.now() - t0; if (item.g) this.loaded++; /* progress counts the startup queue only (on-demand music decodes must not fill the bar early) */ done(); };
      try { const p = this.ctx.decodeAudioData(u8.buffer.slice(0), fin, () => fin(null)); if (p && p.catch) p.catch(() => { }); } catch (e) { fin(null); }
    };
    if (raw) { run(raw); return; }
    const inline = () => { let u; try { u = sync(b64); } catch (e) { this.failed[item.id] = 1; done(); return; } run(u); };
    if (b64.length > 40000 && typeof fetch === 'function') { try { fetch('data:application/octet-stream;base64,' + b64).then((r) => r.arrayBuffer()).then((ab) => run(new Uint8Array(ab)), inline); } catch (e) { inline(); } } else inline();
  },
  _pump() {
    if (this._pumping) return; this._pumping = true;
    // decodeAudioData is latency-bound (not CPU-bound) and parallel: keep many in flight, but only spend ~6 ms/step handing files over (big ones are converted off-thread) so frames never stall; fewer, fuller steps decode sooner than many small ones (A/B in the headless harness: 3 ms budget = 33-36 steps, 62-72 s to decode everything; 6 ms = 19-20 steps, 34-40 s)
    const step = () => {
      const t0 = performance.now(); let nItems = 0, bigId = null;
      while (this.qActive < 96 && this.q.length && performance.now() - t0 < 6) {
        const it = this.q.shift(); this.qActive++; nItems++; bigId = it.id;
        this._decode(it, () => { this.qActive--; if (it.g === 'e' && ++this._doneE >= this._ess) this.ready.essential = true; if (it.g === 'a' && ++this._doneA >= this._ambN) { this.ready.ambience = true; this._onReady(); } if (!this._ambN && this._doneE >= this._ess) this._onReady(); });
      }
      const dt = performance.now() - t0; this.stats.pumpMs += dt; this.stats.pumpSteps = (this.stats.pumpSteps || 0) + 1; if (dt > this.stats.pumpMaxMs) { this.stats.pumpMaxMs = dt; this.stats.pumpWorst = { ms: +dt.toFixed(1), items: nItems, step: this.stats.pumpSteps, lastId: bigId }; }
      if (this.q.length || this.qActive) setTimeout(step, this.q.length ? 6 : 40); else this._pumping = false;
    };
    step();
  },
  // decode extra ids with priority (music pieces on demand)
  ensure(ids, cb) {
    const need = ids.filter((id) => !this.buf[id] && !this.failed[id]); if (!need.length) { cb && cb(true); return; }
    let left = need.length; for (const id of need) { if (this._pend && this._pend[id]) { this._pend[id].push(() => { if (!--left) cb && cb(true); }); continue; } (this._pend ||= {})[id] = [];
      this.qActive++; this._decode({ id, pack: this.vid[id] && this.M.events[this.vid[id]].pack || 'music' }, () => { this.qActive--; const w = this._pend[id]; delete this._pend[id]; w.forEach((f) => f()); if (!--left) cb && cb(true); }); }
  },
  _onReady() { this._ambRefresh = true; },
  loadProgress() { return this.total ? Math.min(1, this.loaded / this.total) : 0; },
  has(name) { const e = this.M && this.M.events[name]; return !!(e && e.variations.some((id) => this.buf[id])); },
  // ------------------------------------------------------------------------------------------ playback core
  _pickVar(name, e, o) {
    const ids = e.variations; let n = ids.length; if (!n) return null;
    const last = this.bag[name]; let id, tries = 0;
    if (o && o.variation != null) return ids[o.variation % n];
    do { id = ids[(Math.random() * n) | 0]; tries++; } while ((id === last || !this.buf[id]) && tries < 12 && n > 1);
    if (!this.buf[id]) { id = ids.find((x) => this.buf[x]); if (!id) return null; }
    this.bag[name] = id; return id;
  },
  _stat(name, id, pos, vol) { const s = this.stats; s.played[name] = (s.played[name] || 0) + 1; const l = s.last; l.push({ name, id, t: performance.now(), ctx: this.ctx.currentTime, vol: +vol.toFixed(3), pos: pos ? [pos.x, pos.y, pos.z] : null }); if (l.length > 60) l.shift(); },
  play(name, o) {
    const c = this.ctx; if (!c || !this.M) return null; o = o || {};
    const e = this.M.events[name]; if (!e) { this.stats.dropped.missing++; return null; }
    const bus = this.buses[o.bus || e.bus]; if (!bus) return null;
    if (c.state === 'closed') return null;
    const now = performance.now(), cd = o.noCooldown ? 0 : e.cooldownMs; if (cd && now - (this.last[name] || -1e9) < cd) { this.stats.dropped.cooldown++; return false; }
    const sp = e.spatial, pos = o.pos && sp.mode === '3d' ? o.pos : null; let dist = 0;
    if (pos) { const L = this.listener; dist = Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z); if (dist > sp.maxDistance) { this.stats.dropped.cull++; return false; } }
    const id = this._pickVar(name, e, o); if (!id) { this.stats.dropped.notLoaded++; return null; }
    const b = this.buf[id], prio = o.prio ?? e.priority;
    // voice limits: per event (steal oldest of same event), then global (steal lowest priority/oldest)
    let same = 0, live = 0, oldest = null; for (const v of this.voices) if (!v.dying) { live++; if (v.name === name) { same++; if (!oldest || v.t0 < oldest.t0) oldest = v; } }
    if (this.voices.length >= this.MAXV + 16) { this.stats.dropped.global++; return false; } // dying (fading) voices are bounded too
    if (same >= e.voiceLimit) { if (!oldest) return false; this._kill(oldest, 0.015); this.stats.stolen++; live--; }
    if (live >= this.MAXV) { let low = null; for (const v of this.voices) if (!v.dying && (!low || v.prio < low.prio || (v.prio === low.prio && v.t0 < low.t0))) low = v; if (low && low.prio <= prio) { this._kill(low, 0.015); this.stats.stolen++; } else { this.stats.dropped.global++; return false; } }
    this.last[name] = now;
    const g0 = e.gain[0] + Math.random() * (e.gain[1] - e.gain[0]), vol = (o.vol ?? 1) * g0;
    const cents = e.pitchCents[0] + Math.random() * (e.pitchCents[1] - e.pitchCents[0]), rate = Math.pow(2, cents / 1200) * (o.pitch ?? 1);
    const src = c.createBufferSource(); src.buffer = b; src.playbackRate.value = rate; const g = c.createGain(); g.gain.value = vol; let node = g; src.connect(g);
    const t = c.currentTime + (o.delay || 0) + 0.003;
    if (pos) {
      const P = c.createPanner(); P.panningModel = 'equalpower'; P.distanceModel = 'inverse'; P.refDistance = sp.refDistance; P.maxDistance = sp.maxDistance; P.rolloffFactor = sp.rolloff;
      if (P.positionX) { P.positionX.value = pos.x; P.positionY.value = pos.y; P.positionZ.value = pos.z; } else P.setPosition(pos.x, pos.y, pos.z);
      // distance taper to silence at maxDistance + air absorption for far sources
      const tap = Math.min(1, Math.max(0, (sp.maxDistance - dist) / (sp.maxDistance * 0.4))); g.gain.value = vol * tap;
      node.connect(P); node = P;
      if (dist > 25) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(1800, 16000 / (1 + (dist - 25) / 35)); P.connect(f); node = f; }
    }
    node.connect(bus.g); const v = { name, id, prio, t0: now, src, g, bus: o.bus || e.bus, dying: false, end: now + (b.duration / rate) * 1000 + (o.delay || 0) * 1000 };
    src.onended = () => { const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); this.stats.active = this.voices.length; try { src.disconnect(); g.disconnect(); node.disconnect(); } catch (er) { } };
    src.start(t); this.voices.push(v); this.stats.active = this.voices.length; if (this.voices.length > this.stats.peakActive) this.stats.peakActive = this.voices.length;
    this._stat(name, id, pos, vol);
    return { name, id, stop: (f) => this._kill(v, f || 0.05) };
  },
  _kill(v, fade) { if (v.dying) return; v.dying = true; const c = this.ctx, t = c.currentTime; try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, Math.max(0.004, fade / 3)); v.src.stop(t + fade + 0.03); } catch (e) { } },
  // ------------------------------------------------------------------------------------------ legacy vocabulary: Snd.sfx(name, vol, pos)
  sfx(n, v = 1, pos) {
    if (!this.ctx || Settings.sfx <= 0) return; v = v == null ? 1 : v; let r = null;
    if (this.M) {
      switch (n) {
        case 'levelup': r = v < 0.6 ? this.play('interact.puzzle', { vol: 0.9, pos }) : (this.music.stinger('level_up') ? true : null); if (r === true) return r; break;
        case 'crash': r = this.impact({ kind: 'concrete', size: 0.4 + 0.5 * v, strength: v, pos }) && (this.v_scatter(pos, v), true); break;
        case 'explosion': r = this.play(v > 0.8 ? 'world.explosion.l' : v > 0.3 ? 'world.explosion.m' : 'world.explosion.s', { pos, vol: 0.8 + 0.2 * v }); break;
        case 'thunder': r = this.play(v > 0.7 ? 'amb.thunder.near' : 'amb.thunder.far', { vol: 0.5 + 0.5 * v }); break;
        case 'step': r = this.step(this.surfaceHint(), v < 0.45 ? 'walk' : v < 0.7 ? 'run' : 'sprint', pos, v); break;
        case 'land': r = this.step(this.surfaceHint(), 'land', pos, v); break;
        case 'boom': r = this.play('power.boom', { pos, vol: 0.7 + 0.3 * v }); break;
        case 'whoosh': r = this.play(v > 0.85 ? 'combat.whoosh.heavy' : 'combat.whoosh.light', { pos, vol: 0.6 + 0.4 * v }); break;
        case 'storm': r = this.play('power.storm', { pos, vol: 0.6 + 0.4 * v }); break;
        default: { const ev = this.LEG[n]; if (ev) r = this.play(ev, { pos, vol: 0.55 + 0.45 * Math.min(1, v) }); }
      }
      if (n === 'jump' && Math.random() < 0.5) this.voice('hero', 'effort', null, { vol: 0.8, delay: 0.01 }); else if (n === 'whoosh' && v > 0.85 && Math.random() < 0.5) this.voice('hero', 'effort', null, { vol: 0.85, delay: 0.02 });
      if (r !== null && r !== undefined) return r; // played, or deliberately dropped (cooldown / limit / cull): do not double up with the old synth
    }
    this.stats.legacy++; SndLegacy.sfx(this.LEG_FALL[n] || n, v);
  },
  // play an event, falling back to a legacy sfx name when the sample is not available
  ev(name, o, legacy, v) { const r = this.play(name, o); if (r === null && legacy) { this.stats.legacy++; SndLegacy.sfx(legacy, v == null ? 1 : v); } return r; },
  // old direct synth entry points (kept for compatibility, routed to the legacy synth on the effects bus)
  tone(...a) { SndLegacy.tone(...a); }, noise(...a) { SndLegacy.noise(...a); }, blip(...a) { SndLegacy.blip(...a); },
  // ------------------------------------------------------------------------------------------ high-level event helpers
  surfaceHint() {
    if (this.surface) return this.surface; const P = typeof Player !== 'undefined' ? Player : null; if (P && P.swim) return 'water';
    if (typeof G !== 'undefined' && G.interior) { const n = G.interior; return n === 'apartment' ? 'wood' : n === 'hospital' || n === 'lab' ? 'tile' : n === 'nexus' || n === 'base' || n === 'underground' ? 'metal' : 'concrete'; }
    return 'concrete';
  },
  // Snd.step(surface, kind, pos, weight): surfaces concrete|metal|wood|plastic|grass|dirt|gravel|water|tile; kinds walk|run|sprint|land|slide; weight 0..1
  step(surface, kind, pos, weight) {
    surface = this.SURF[surface] || surface || 'concrete'; kind = kind || 'walk'; weight = weight == null ? 0.6 : Math.max(0, Math.min(1, weight));
    const r = this.play('step.' + surface + '.' + kind, { pos, vol: 0.55 + 0.45 * weight, pitch: 1.08 - 0.16 * weight });
    return r === null ? null : r;
  },
  SURF: { stone: 'concrete', asphalt: 'concrete', road: 'concrete', pavement: 'concrete', sidewalk: 'concrete', floor: 'tile', steel: 'metal', grating: 'metal', brick: 'plastic', toy: 'plastic', sand: 'dirt', mud: 'dirt', soil: 'dirt', puddle: 'water', rubble: 'gravel' },
  // Snd.impact({kind:'plastic'|'metal'|'wood'|'glass'|'concrete', size:0..1, strength:0..1, pos})
  impact(o) {
    o = o || {}; const kind = o.kind || 'plastic', size = Math.max(0, Math.min(1, o.size ?? 0.4)), st = Math.max(0, Math.min(1, o.strength ?? 0.6));
    let ev; if (kind === 'plastic') ev = 'plastic.hit.' + (size < 0.15 ? 'xs' : size < 0.35 ? 's' : size < 0.55 ? 'm' : size < 0.8 ? 'l' : 'xl'); else ev = 'impact.' + kind + '.' + (size < 0.35 ? 's' : size < 0.7 ? 'm' : 'l');
    const r = this.play(ev, { pos: o.pos, vol: 0.35 + 0.65 * st, pitch: 1.12 - 0.3 * size + (Math.random() - 0.5) * 0.06, noCooldown: !!o.noCooldown });
    if (r && size > 0.55 && st > 0.6 && kind === 'plastic') this.play('plastic.scatter.s', { pos: o.pos, vol: 0.5 * st, delay: 0.03 });
    return r;
  },
  v_scatter(pos, v) { this.play(v > 0.6 ? 'plastic.scatter.m' : 'plastic.scatter.s', { pos, vol: 0.6 + 0.4 * v, delay: 0.04 }); },
  // Snd.debris(count, pos, size): aggregated per 100 ms so 100 falling pieces never mean 100 voices (1 scatter layer + a few ticks per window)
  debris(count, pos, size) {
    count = count || 1; size = size ?? 0.4; const D = this._deb || (this._deb = { n: 0, size: 0, pos: null, t: 0, timer: 0 }), s = this.stats.debris; s.calls++; s.pieces += count;
    D.n += count; D.size = Math.max(D.size, size); D.pos = pos || D.pos;
    if (!D.timer) { D.timer = setTimeout(() => { D.timer = 0; const n = D.n, sz = D.size, p = D.pos; D.n = 0; D.size = 0; D.pos = null; this._debrisFlush(n, sz, p); }, Math.max(0, 100 - (performance.now() % 100))); }
  },
  _debrisFlush(n, sz, pos) {
    const s = this.stats.debris; let v = 0;
    if (this.play(n > 40 || sz > 0.7 ? 'plastic.scatter.l' : n > 10 || sz > 0.4 ? 'plastic.scatter.m' : 'plastic.scatter.s', { pos, vol: Math.min(1, 0.45 + n / 60), noCooldown: true })) v++;
    const ticks = Math.min(4, Math.ceil(n / 8)); for (let i = 0; i < ticks; i++) if (this.play('plastic.hit.' + (sz > 0.5 ? 's' : 'xs'), { pos, vol: 0.5 + Math.random() * 0.4, delay: 0.01 + Math.random() * 0.09, noCooldown: true })) v++;
    s.voices += v;
  },
  // Snd.hit(kind, pos, dmg): a delivered melee/power hit on a foe
  hit(kind, pos, dmg) {
    const heavy = kind === 'heavy' || kind === 'speedpunch' || kind === 'counter' || kind === 'dash' || kind === 'boom' || kind === 'vortex'; const big = (dmg || 0) > 34;
    const r = this.play(big && kind !== 'light' ? 'combat.hit.finisher' : heavy ? 'combat.hit.heavy' : 'combat.hit.light', { pos, vol: 0.75 + 0.25 * Math.min(1, (dmg || 12) / 30) });
    if (r === null) { this.stats.legacy++; SndLegacy.sfx(heavy ? 'heavy' : 'punch', 0.8); }
    if (heavy || big) this.play('combat.enemy_hurt', { pos, vol: 0.7, delay: 0.04 });
    if (pos && (heavy || big || Math.random() < 0.3)) this.voice('thug', 'hurt', pos, { vol: 0.8, delay: 0.05 });
    return r;
  },
  block(pos) { if (this.play('combat.block', { pos }) === null) SndLegacy.sfx('hit', 0.5); },
  ko(pos) { if (this.play('combat.enemy_ko', { pos }) === null) SndLegacy.sfx('crash', 0.4); this.voice('thug', 'defeat', pos, { delay: 0.08 }); },
  hurt(dmg) { if (this.play('combat.player_hurt', { vol: 0.7 + 0.3 * Math.min(1, (dmg || 10) / 30) }) === null) SndLegacy.sfx('hit'); if ((dmg || 10) >= 4) this.voice('hero', 'hurt', null, { vol: 0.75 + 0.25 * Math.min(1, (dmg || 10) / 30), delay: 0.03 }); },
  honk(pos) { if (!this.play('car.honk', { pos })) { if (this.M && this.has('car.honk')) return; SndLegacy.tone(300, 0.2, 'square', 0.04); } },
  // Snd.voice(type, expr, pos, o): type hero|thug|civ, expr effort|hurt|surprise|success|defeat|taunt (synthetic non-verbal vocalisations); no pos = the player's own voice (centred)
  voice(type, expr, pos, o) { const n = 'voice.' + (type || 'hero') + '.' + expr; if (!this.M || !this.M.events[n]) return null; return this.play(n, Object.assign({ pos: pos || undefined }, o)); },
  // characters react through the engine, not through edits of the game files: civilians panicking, enemies noticing the player
  _characters(dt) {
    if (!this.M || G.state !== 'play') return; this._chT = (this._chT || 0) - dt; if (this._chT > 0) return; this._chT = 0.12; const L = this.listener, now = performance.now(), near = (p, r) => p && Math.hypot(p.x - L.x, p.z - L.z) < r;
    for (const n of G.npcs || []) { if (n.mode === 'flee') { if (!n._fl) { n._fl = 1; if (near(n.pos, 45) && now - (this._lastCiv || 0) > 1500 && Math.random() < 0.7) { this._lastCiv = now; this.voice('civ', Math.random() < 0.75 ? 'surprise' : 'hurt', n.pos, { delay: Math.random() * 0.25 }); } } } else n._fl = 0; }
    for (const e of G.enemies || []) { if (e.aware && !e.ko) { if (!e._tn) { e._tn = 1; if (!(e.def && e.def.mech) && near(e.pos, 50) && now - (this._lastTaunt || 0) > 3000 && Math.random() < 0.5) { this._lastTaunt = now; this.voice('thug', 'taunt', e.pos, { delay: 0.1 }); } } } else e._tn = 0; }
  },
  // ------------------------------------------------------------------------------------------ spaces / context
  _ir(name) {
    this._irc = this._irc || {}; if (this._irc[name]) return this._irc[name]; const c = this.ctx, S = this.SPACES[name]; const sr = c.sampleRate, n = Math.ceil(sr * (S.rt * 1.1 + S.pre)), b = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch), rng = mulberry32(0x51ed + name.length * 977 + ch * 131); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; if (t < S.pre) continue; const env = Math.exp(-6.9 * (t - S.pre) / S.rt), a = Math.min(0.95, 0.15 + 0.8 * Math.min(1, (t - S.pre) / S.rt) * (1 - S.lp / 22000)); lp += (((rng() * 2 - 1) * env) - lp) * (1 - a); d[i] = lp * 2.2; }
      for (let k = 0; k < 7; k++) { const i = Math.floor((S.pre + 0.002 + rng() * 0.04) * sr); if (i < n) d[i] += (rng() * 0.6 + 0.3) * (rng() < 0.5 ? -1 : 1) * 0.8; }
    }
    return (this._irc[name] = b);
  },
  setSpace(name, instant) {
    if (!this.ctx || !this.SPACES[name]) return; const c = this.ctx, S = this.SPACES[name], t = c.currentTime; this.space = name;
    const old = this.conv, cv = c.createConvolver(); cv.normalize = true; cv.buffer = this._ir(name); const g = c.createGain(); g.gain.value = 0; this.reverbIn.connect(cv); cv.connect(g); g.connect(this.reverbOut);
    g.gain.setTargetAtTime(1, t, instant ? 0.001 : 0.25); this.conv = { cv, g };
    if (old) { old.g.gain.setTargetAtTime(0, t, instant ? 0.001 : 0.25); setTimeout(() => { try { this.reverbIn.disconnect(old.cv); old.cv.disconnect(); old.g.disconnect(); } catch (e) { } }, 2500); }
    for (const n of this.busNames) this.buses[n].send.gain.setTargetAtTime(S.wet * this.busSend[n], t, 0.2);
  },
  setContext(o) {
    if (!this.ctx) return; const C = this.ctxState; Object.assign(C, o || {}); const t = this.ctx.currentTime;
    const sp = C.space || (C.indoor ? 'interior' : 'street'); if (sp !== this.space) this.setSpace(sp);
    this.occ.frequency.setTargetAtTime(C.indoor ? 650 : 20000, t, 0.12); this.occG.gain.setTargetAtTime(C.indoor ? 0.45 : 1, t, 0.12); this._ambRefresh = true;
  },
  // ------------------------------------------------------------------------------------------ ambience (layers + one-shots)
  AMB_LAYERS: {
    bed_city_day: 'amb.bed.city_day', bed_city_night: 'amb.bed.city_night', traffic: 'amb.traffic', wind_low: 'amb.wind_low', wind_high: 'amb.wind_high', rain_light: 'amb.rain_light', rain_heavy: 'amb.rain_heavy',
    room_tone: 'amb.room_tone', hum: 'amb.hum', machinery: 'amb.machinery',
  },
  _layerTargets(sp, rain, city) {
    const C = this.ctxState, ind = C.indoor ? 1 : 0, out = 1 - ind, night = C.night ? 1 : 0, ru = Math.max(0, Math.min(1, rain));
    return {
      bed_city_day: city * (1 - night) * (out + 0.06 * ind), bed_city_night: city * night * (out + 0.06 * ind), traffic: city * 0.8 * (out + 0.04 * ind),
      wind_low: (0.22 + 0.55 * sp) * (out + 0.08 * ind), wind_high: Math.pow(sp, 1.7) * 0.9 * out, rain_light: Math.min(1, ru * 2) * (1 - Math.max(0, ru - 0.5) * 1.2) * (out + 0.1 * ind), rain_heavy: Math.max(0, ru - 0.35) / 0.65 * (out + 0.12 * ind),
      room_tone: ind * 0.9, hum: ind * 0.55, machinery: ind * (C.machinery ? 0.8 : 0),
    };
  },
  ambience(speedN, rainN, cityN) {
    if (!this.ctx) return; this._ambExplicit = performance.now(); this._ambArgs = [speedN || 0, rainN || 0, cityN == null ? 1 : cityN];
    const lay = this.M && this.M.ambience && this.M.ambience.layers; const any = lay && Object.values(lay).some((id) => this.buf[id]);
    if (!any) { SndLegacy.ambience(speedN || 0, rainN || 0, cityN == null ? 1 : cityN); return; }
    if (SndLegacy.wind) SndLegacy.ambience(0, 0, 0);
    const T = this._layerTargets(speedN || 0, rainN || 0, cityN == null ? 1 : cityN), t = this.ctx.currentTime, A = this._amb || (this._amb = {});
    if ((this._volAmb ?? 1) <= 0.001) for (const k in T) T[k] = 0; // ambience slider at 0: let the layers drain and stop instead of mixing silently
    for (const k in this.AMB_LAYERS) {
      const evn = this.AMB_LAYERS[k], e = this.M.events[evn]; if (!e) continue; const id = e.variations[0], b = this.buf[id]; if (!b) continue; let L = A[k], tg = Math.max(0, T[k] || 0);
      if (!L) { if (tg < 0.01) continue; const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(e.loopLen || b.duration, b.duration); const g = this.ctx.createGain(); g.gain.value = 0; src.connect(g); const indoorLayer = k === 'room_tone' || k === 'hum' || k === 'machinery'; g.connect(indoorLayer ? this.buses.environment.g : this.occ); src.start(0, Math.random() * src.loopEnd); L = A[k] = { src, g, zero: 0 }; }
      const ev0 = e.gain ? e.gain[1] : 1; L.g.gain.setTargetAtTime(tg * ev0, t, tg > (L.cur || 0) ? 0.6 : 1.2); L.cur = tg;
      if (tg < 0.005) { L.zero += 1; if (L.zero > 200) { try { L.src.stop(); L.src.disconnect(); L.g.disconnect(); } catch (er) { } delete A[k]; } } else L.zero = 0;
    }
  },
  _oneShots(dt) {
    this._osT = (this._osT ?? 6) - dt; if (this._osT > 0 || !this.M || (this._volAmb ?? 1) <= 0.001) return; this._osT = 5 + Math.random() * 9;
    const C = this.ctxState, [sp, rain, city] = this._ambArgs || [0, 0, 1], L = this.listener, ang = Math.random() * 6.283, r = 40 + Math.random() * 140, pos = { x: L.x + Math.cos(ang) * r, y: L.y + 8, z: L.z + Math.sin(ang) * r };
    const pool = [];
    if (C.indoor) { pool.push(['amb.creak', 3, pos], ['amb.clank', C.machinery ? 3 : 1, pos], ['amb.drip', 1.5, pos], ['amb.pipe_knock', C.machinery ? 1.6 : 0.8, pos]); }
    else {
      if (city > 0.3) pool.push(['amb.siren_far', 1], ['amb.murmur', C.night ? 0.4 : 1.2], ['amb.clank', 0.8, pos], ['amb.door_far', 0.7, pos], ['amb.helicopter_far', 0.12, pos]);
      if (!C.night && rain < 0.2) pool.push(['amb.bird', 2.4, pos], ['amb.crow', 0.5, pos]); if (C.night && rain < 0.2) pool.push(['amb.cricket_burst', 1.4, pos]);
      if (sp > 0.25) pool.push(['amb.wind_gust', 0.8 + sp]); if (rain > 0.4) pool.push(['amb.thunder.far', 1.5 + rain * 2]); pool.push(['amb.creak', 0.4, pos]);
    }
    const ok = pool.filter((p) => this.M.events[p[0]]); let tot = 0; for (const p of ok) tot += p[1]; let x = Math.random() * tot; for (const p of ok) { x -= p[1]; if (x <= 0) { this.play(p[0], { pos: p[2], vol: 0.8 }); break; } }
  },
  // ------------------------------------------------------------------------------------------ adaptive music
  // Pieces are sets of stems of identical length; every stem of the active piece starts at the same AudioContext time and loops in lockstep.
  // Only stem gains change (smooth ramps) with intensity; piece changes happen on bar boundaries. Falls back to SndLegacy generative music if not decoded.
  _mus: { cur: null, want: null, intensity: 0.3, legacy: null, pending: null, state: null },
  _stemThr: { pad: [0, 0.05], bass: [0.12, 0.3], strings: [0.25, 0.45], pulse: [0.3, 0.5], perc_light: [0.35, 0.55], brass: [0.55, 0.75], perc_heavy: [0.65, 0.85], lead: [0.75, 0.95] },
  _musicPiece(state) { const m = this.M && this.M.music; return m && m.pieces && m.pieces[state] ? m.pieces[state] : null; },
  _stemIds(P) { return Object.values(P.stems).map((evn) => this.M.events[evn].variations[0]); },
  _stemGain(P, stem, inten) { const th = (P.thresholds && P.thresholds[stem]) || this._stemThr[stem] || [0, 0.1], u = Math.max(0, Math.min(1, (inten - th[0]) / Math.max(0.01, th[1] - th[0]))); return u * u * (3 - 2 * u) * ((P.gains && P.gains[stem]) ?? 1); },
  _musicSet(state, inten) {
    const m = this._mus; if (!this.ctx) return; m.state = state; m.intensity = inten = Math.max(0, Math.min(1, inten ?? m.intensity)); this.intensity = inten; this.curTheme = this.curTheme || state;
    const P = this._musicPiece(state), vol = this._volMusic ?? 0.55;
    if (vol <= 0.001) { this._musicStop(0.3); return; }
    if (!P) { this._legacyMusic(state); return; }
    const ids = this._stemIds(P);
    if (!ids.every((id) => this.buf[id])) { if (!m.cur) this._legacyMusic(state); if (!this.ready.essential) { clearTimeout(this._mw); this._mw = setTimeout(() => { if (m.state === state) this._musicSet(state, m.intensity); }, 600); return; } /* sound effects first: stems decode after the essential queue */ this.ensure(ids, () => { if (m.state === state) this._musicSet(state, m.intensity); }); return; }
    if (m.legacy) { SndLegacy.stopMusic(); m.legacy = null; }
    if (m.cur && m.cur.name === state) { this._applyStems(m.cur, inten); return; }
    this._musicSwitch(state, P, inten);
  },
  _applyStems(cur, inten) { const t = this.ctx.currentTime; for (const s in cur.stems) cur.stems[s].g.gain.setTargetAtTime(this._stemGain(cur.P, s, inten), t, 0.45); },
  _musicSwitch(name, P, inten) {
    const c = this.ctx, now = c.currentTime, old = this._mus.cur; let when = now + 0.12;
    if (old) { const bar = old.len / old.P.bars, k = Math.ceil((now - old.t0 + 0.06) / bar); when = old.t0 + k * bar; }
    const mix = c.createGain(); mix.gain.value = 0; mix.connect(this.musicIn); const stems = {}; let len = 0;
    for (const s in P.stems) {
      const e = this.M.events[P.stems[s]], b = this.buf[e.variations[0]]; len = e.loopLen || b.duration; const src = c.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(len, b.duration);
      const g = c.createGain(); g.gain.value = 0; src.connect(g); const pn = P.pan && P.pan[s]; if (pn && c.createStereoPanner) { const sp = c.createStereoPanner(); sp.pan.value = pn; g.connect(sp); sp.connect(mix); } else g.connect(mix); src.start(when); stems[s] = { src, g };
    }
    mix.gain.setValueAtTime(0, when); mix.gain.linearRampToValueAtTime(1, when + 0.08);
    const cur = { name, P, t0: when, len, mix, stems }; this._mus.cur = cur; for (const s in stems) stems[s].g.gain.setValueAtTime(this._stemGain(P, s, inten), when);
    if (old) { old.mix.gain.cancelScheduledValues(now); old.mix.gain.setValueAtTime(1, Math.max(now, when - 0.01)); old.mix.gain.linearRampToValueAtTime(0, when + 0.5); const stop = when + 0.6; for (const s in old.stems) { try { old.stems[s].src.stop(stop); } catch (e) { } } const fd = this._mus.fading || (this._mus.fading = []); fd.push(old); setTimeout(() => { try { old.mix.disconnect(); } catch (e) { } const i = fd.indexOf(old); if (i >= 0) fd.splice(i, 1); }, (stop - now) * 1000 + 300); }
    this.stats.musicSwitches = (this.stats.musicSwitches || 0) + 1; this.stats.musicPiece = name; this._musicHousekeeping(name);
  },
  // decoded music is ~50 MB per piece: keep the playing piece and the most likely next one, free the rest (compressed bytes stay in this.raw)
  _likelyNext: { menu: 'explore_day', explore_day: 'combat', explore_night: 'combat', tension: 'combat', combat: 'explore_day', boss: 'combat', story: 'explore_day', credits: 'menu' },
  _musicHousekeeping(name) {
    const keep = new Set([name, this._likelyNext[name]]); clearTimeout(this._hk);
    this._hk = setTimeout(() => {
      if (this.loaded < this.total) { this._musicHousekeeping(name); return; } // never compete with the startup decode queue
      const pcs = (this.M && this.M.music && this.M.music.pieces) || {};
      for (const pn in pcs) if (!keep.has(pn)) for (const evn of Object.values(pcs[pn].stems)) { const id = this.M.events[evn].variations[0]; if (this.buf[id] && !(this._mus.cur && this._mus.cur.name === pn)) delete this.buf[id]; }
      const nx = this._likelyNext[name], P = nx && pcs[nx]; if (P) this.ensure(this._stemIds(P));
    }, 4000);
  },
  _musicStop(fade) { const m = this._mus, c = this.ctx; if (m.legacy) { SndLegacy.stopMusic(); m.legacy = null; } const old = m.cur; if (!c) return; m.cur = null; const t = c.currentTime; /* the playing piece and any piece still cross-fading out */ for (const x of [old].concat(m.fading || [])) { if (!x) continue; x.mix.gain.cancelScheduledValues(t); x.mix.gain.setTargetAtTime(0, t, (fade || 0.5) / 3); for (const s in x.stems) { try { x.stems[s].src.stop(t + (fade || 0.5) + 0.2); } catch (e) { } } } },
  _musicRefresh() { const m = this._mus; if (!m.state) return; if ((this._volMusic ?? 1) <= 0.001) this._musicStop(0.3); else this._musicSet(m.state, m.intensity); },
  _legacyMusic(state) {
    const m = this._mus; if ((this._volMusic ?? 1) <= 0.001) return; const inv = { menu: 'menu', explore_day: 'city', explore_night: 'night', tension: 'ruin', combat: 'action', boss: 'boss', story: 'calm', credits: 'triumph' }[state] || 'city';
    if (m.legacy !== inv) { m.legacy = inv; SndLegacy.curTheme = null; SndLegacy.music(inv); } SndLegacy.intensity = m.intensity;
  },
  duck(amount, dur, rel) { if (!this.ctx) return; const t = this.ctx.currentTime, g = this.duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(Math.max(0.05, 1 - amount), t, 0.06); g.setTargetAtTime(1, t + (dur || 1), (rel || 0.5) / 3); },
  // ------------------------------------------------------------------------------------------ vehicles (engine loops, stage 4)
  // Snd.engine(id, rpmN, loadN, surface, o): rpmN 0..1 (idle..redline), loadN 0..1 (throttle), surface 'asphalt'|'gravel'|'wet', o = { pos, kind: 'car'|'heavy', speedN: 0..1, brake: 0..1 }.
  // Engine = seamless rpm layers (manifest vehicles.engines) whose playbackRate follows rpm / layer rpm, neighbours crossfaded (equal power); load opens a low-pass and lifts the gain;
  // tyre loop by surface (gain + rate follow speed), brake squeal loop (gain follows `brake`); own panner + distance taper + Doppler from the radial speed. Call every frame / ~20 Hz;
  // an engine not refreshed for 350 ms fades out by itself. Returns true when running, null when unavailable (samples not decoded yet, volume 0, too many engines).
  _eng: {}, _sid: 0, MAXENG: 5,
  _engSm(V, key, param, x, dt) { const t = this.ctx.currentTime, prev = V.gt[key] ?? x; V.gt[key] = x; param.cancelScheduledValues(t); param.setValueAtTime(prev, t); param.linearRampToValueAtTime(x, t + (dt || 0.08)); },
  _engSrc(V, evn, gain0) {
    const c = this.ctx, e = this.M.events[evn], b = this.buf[e.variations[0]], src = c.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(e.loopLen || b.duration, b.duration);
    const g = c.createGain(); g.gain.value = gain0 || 0; src.connect(g); g.connect(V.out); src.start(0, Math.random() * src.loopEnd); return { src, g };
  },
  engine(id, rpmN, loadN, surface, o) { return this._engine ? this._engine(id, rpmN, loadN, surface, o) : null; },
  _engine(id, rpmN, loadN, surface, o) {
    const c = this.ctx, Mv = this.M && this.M.vehicles; if (!c || !Mv || (this._volSfx ?? 1) <= 0.001) return null; o = o || {}; const kind = o.kind || 'car', K = Mv.engines[kind]; if (!K) return null; surface = Mv.tire[surface] ? surface : 'asphalt'; let V = this._eng[id];
    const evn = (x) => this.M.events[x], vid = (x) => evn(x).variations[0];
    if (!V) {
      const need = K.layers.map((l) => vid(l.event)).concat([vid(Mv.tire[surface]), vid(Mv.brake)]); if (!need.every((x) => this.buf[x])) { this.ensure(need); return null; }
      if (Object.keys(this._eng).length >= this.MAXENG) return null;
      const out = c.createGain(); out.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000; lp.Q.value = 0.5; out.connect(lp); let P = null, tail = lp;
      if (o.pos) { P = c.createPanner(); P.panningModel = 'equalpower'; P.distanceModel = 'inverse'; P.refDistance = 6; P.maxDistance = 90; P.rolloffFactor = 1.4; lp.connect(P); tail = P; }
      tail.connect(this.buses.vehicles.g); V = { id, K, out, lp, P, gt: {}, lay: [], tire: {}, sq: null, d0: null, t0: 0, dop: 1 };
      V.lay = K.layers.map((l) => Object.assign(this._engSrc(V, l.event, 0), { rpm: l.rpm })); V.sq = this._engSrc(V, Mv.brake, 0); this._eng[id] = V; this.stats.engines = Object.keys(this._eng).length;
    }
    const now = performance.now(), L = this.listener; V.t = now; const k01 = (x) => Math.max(0, Math.min(1, x || 0)), rpm = K.idleRpm + k01(rpmN) * (K.maxRpm - K.idleRpm), load = k01(loadN), spd = k01(o.speedN), pos = o.pos; let dist = 0;
    if (pos) {
      dist = Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z);
      if (V.d0 !== null && now > V.t0) { const vr = Math.max(-45, Math.min(45, (dist - V.d0) / ((now - V.t0) / 1000))); V.dop += (343 / (343 + vr) - V.dop) * 0.3; } V.d0 = dist; V.t0 = now;
      if (V.P) { const P = V.P; if (P.positionX) { P.positionX.value = pos.x; P.positionY.value = pos.y; P.positionZ.value = pos.z; } else P.setPosition(pos.x, pos.y, pos.z); }
      if (dist > 90) { this._engineStop(id, 0.3); return null; }
    }
    const Ls = V.lay, w = Ls.map(() => 0); let lo = 0; for (let j = 0; j < Ls.length; j++) if (rpm >= Ls[j].rpm) lo = j;
    if (rpm <= Ls[0].rpm) w[0] = 1; else if (lo >= Ls.length - 1) w[Ls.length - 1] = 1; else { const u = (rpm - Ls[lo].rpm) / (Ls[lo + 1].rpm - Ls[lo].rpm); w[lo] = Math.cos(u * Math.PI / 2); w[lo + 1] = Math.sin(u * Math.PI / 2); }
    for (let j = 0; j < Ls.length; j++) { this._engSm(V, 'g' + j, Ls[j].g.gain, w[j], 0.07); this._engSm(V, 'r' + j, Ls[j].src.playbackRate, Math.max(0.5, Math.min(2.3, rpm / Ls[j].rpm)) * V.dop, 0.07); }
    const taper = pos ? Math.min(1, Math.max(0, (90 - dist) / 36)) : 1, vol = (0.55 + 0.45 * load) * (0.7 + 0.3 * k01(rpmN)) * taper;
    this._engSm(V, 'out', V.out.gain, vol, V.gt.out === undefined ? 0.4 : 0.08);
    this._engSm(V, 'lp', V.lp.frequency, Math.min(1100 + 7000 * Math.pow(0.25 + 0.75 * load, 1.4), dist > 25 ? Math.max(1800, 16000 / (1 + (dist - 25) / 35)) : 20000), 0.1);
    // tyres (lazy per surface) and brake squeal
    if (!V.tire[surface] && this.buf[vid(Mv.tire[surface])]) V.tire[surface] = this._engSrc(V, Mv.tire[surface], 0);
    for (const sf in V.tire) { const T = V.tire[sf], on = sf === surface; this._engSm(V, 't' + sf, T.g.gain, on ? Math.pow(spd, 1.2) * 0.9 : 0, 0.12); this._engSm(V, 'tr' + sf, T.src.playbackRate, (0.75 + 0.7 * spd) * V.dop, 0.12); }
    this._engSm(V, 'sq', V.sq.g.gain, k01(o.brake) * Math.min(1, spd * 3), 0.06); this._engSm(V, 'sqr', V.sq.src.playbackRate, (0.92 + 0.16 * spd) * V.dop, 0.1);
    return true;
  },
  engineStop(id, fade) { return this._engineStop ? this._engineStop(id, fade) : null; },
  _engineStop(id, fade) {
    const V = this._eng[id]; if (!V || !this.ctx) return null; delete this._eng[id]; this.stats.engines = Object.keys(this._eng).length; const t = this.ctx.currentTime, f = fade == null ? 0.3 : fade;
    V.out.gain.cancelScheduledValues(t); V.out.gain.setValueAtTime(V.gt.out || 0, t); V.out.gain.linearRampToValueAtTime(0, t + f);
    for (const s of V.lay.concat(Object.values(V.tire), [V.sq])) { try { s.src.stop(t + f + 0.05); } catch (e) { } }
    setTimeout(() => { try { V.out.disconnect(); V.lp.disconnect(); if (V.P) V.P.disconnect(); } catch (e) { } }, (f + 0.4) * 1000); return true;
  },
  // drives the nearest traffic cars from game state (no changes to npc.js): simple gear model from c.speed, load from acceleration, squeal from hard braking; thrown-car collisions
  _vehicles(dt) {
    const now = performance.now(); for (const id in this._eng) if (now - this._eng[id].t > 350) this._engineStop(id, 0.25);
    const cars = typeof G !== 'undefined' && G.cars; if (!cars || !this.M || !this.M.vehicles) return; const L = this.listener, st = G.state, run = (st === 'play' || st === 'cutscene') && !G.interior && !(this._volSfx <= 0.001);
    const W = typeof World !== 'undefined' ? World : null, wet = W ? (W.weather - 1.2) / 1.2 > 0.35 : false, near = [];
    for (const c of cars) {
      let a = c._au; if (!a) a = c._au = { id: 'car' + (++this._sid), rpm: 0.05, spd: c.speed || 0, acc: 0, th: !!c.thrown };
      if (c.thrown && !a.th && c.pos) { const v = c.vel ? Math.hypot(c.vel.x, c.vel.y, c.vel.z) : 8; this.play(v > 20 ? 'vehicle.crash.l' : v > 11 ? 'vehicle.crash.m' : 'vehicle.crash.s', { pos: c.pos, vol: 0.9 }); } a.th = !!c.thrown;
      if (!run || c.thrown || c.wreck > 0 || c.removed || c.type === 'train' || !c.pos) continue; const d = Math.hypot(c.pos.x - L.x, c.pos.y - L.y, c.pos.z - L.z); if (d < 75) near.push([d, c, a]);
    }
    this._vhT = (this._vhT || 0) - dt; if (this._vhT > 0) return; const step = 0.05 - this._vhT; this._vhT = 0.05; near.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < near.length && i < this.MAXENG - 1; i++) {
      const [, c, a] = near[i], sp = Math.abs(c.speed || 0), acc = (sp - a.spd) / Math.max(0.016, step); a.spd = sp; a.acc += (acc - a.acc) * 0.35;
      const lim = [0, 6, 10.5, 16, 23, 34, 60]; let g = 0; while (g < 5 && sp > lim[g + 1]) g++; const tgt = sp < 0.4 ? 0.04 : 0.16 + 0.84 * Math.max(0, Math.min(1, (sp - lim[g]) / (lim[g + 1] - lim[g]))); a.rpm += (tgt - a.rpm) * Math.min(1, step * 5);
      const load = Math.max(0, Math.min(1, 0.2 + a.acc * 0.1 + Math.min(1, sp / 15) * 0.25)), brake = sp > 2.5 ? Math.max(0, Math.min(1, (-a.acc - 8) / 20)) * 0.8 : 0;
      this._engine(a.id, a.rpm, load, wet ? 'wet' : 'asphalt', { pos: c.pos, kind: c.type === 'truck' || c.type === 'van' ? 'heavy' : 'car', speedN: Math.min(1, sp / 30), brake });
    }
  },
  // ------------------------------------------------------------------------------------------ per-frame update
  update(dt) {
    const c = this.ctx; if (!c) return; dt = Math.min(0.1, dt || 0.016);
    // listener from the active camera (matrixWorld of last render: position, forward = -Z, up = +Y)
    const cam = typeof G !== 'undefined' && G.camera; if (cam && cam.matrixWorld) { const e = cam.matrixWorld.elements, L = c.listener, l = this.listener; l.x = e[12]; l.y = e[13]; l.z = e[14];
      if (L.positionX) { L.positionX.value = e[12]; L.positionY.value = e[13]; L.positionZ.value = e[14]; L.forwardX.value = -e[8]; L.forwardY.value = -e[9]; L.forwardZ.value = -e[10]; L.upX.value = e[4]; L.upY.value = e[5]; L.upZ.value = e[6]; } else { L.setPosition(e[12], e[13], e[14]); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); } }
    if (!this.M) return; const P = typeof Player !== 'undefined' ? Player : null, W = typeof World !== 'undefined' ? World : null, st = G.state, playing = st === 'play' || st === 'cutscene' || st === 'paused';
    // context from game state: indoors / night / machinery
    const ind = !!G.interior, night = W ? (W.hour < 5.5 || W.hour > 19.5) : false, mach = ind && /nexus|base|underground|ruinlab|lab/.test(String(G.interior)); const C = this.ctxState;
    if (ind !== C.indoor || night !== C.night || mach !== C.machinery) {
      const was = C.indoor; this.setContext({ indoor: ind, night, machinery: mach, space: G.dimension === 'ruin' && !ind ? 'tunnel' : null });
      if (ind !== was && this._ctxSeen) this.play(ind ? 'interact.door_open' : 'interact.door_close', { vol: 0.9 }); this._ctxSeen = 1;
    } else this._ctxSeen = 1;
    // ambience drive (an explicit Snd.ambience() call from game code wins for 1 s)
    this._ambT = (this._ambT || 0) - dt;
    if (this._ambT <= 0 && performance.now() - (this._ambExplicit || 0) > 1000) {
      this._ambT = 0.12; const sp = P && st !== 'menu' ? Math.min(1, (P.speedN ?? Math.min(1, (P.speed || 0) / 60))) : 0, rain = W && !ind ? Math.max(0, Math.min(1, (W.weather - 1.2) / 1.2)) : 0, city = G.dimension === 'city' || !G.dimension ? 1 : 0.25;
      const ea = this._ambExplicit; this.ambience(sp, rain, st === 'menu' ? 0.7 : city); this._ambExplicit = ea; this._ambArgs = [sp, rain, city];
    }
    if (playing && st !== 'paused') this._oneShots(dt);
    this._vehicles(dt); this._characters(dt);
    // state-driven movement sounds
    if (P && st === 'play') {
      if (P.mode === 'wallrun' && (this._wrT = (this._wrT || 0) - dt) <= 0) { this._wrT = 0.32; this.play('move.wallrun', { pos: P.pos, vol: 0.8 }); }
      if (P.sliding && P.grounded && (this._slT = (this._slT || 0) - dt) <= 0) { this._slT = 0.5; this.step(this.surfaceHint(), 'slide', P.pos, 0.7); }
    }
    // music director: keeps explicit Snd.music(name) calls adaptive (explore <-> combat, day/night, intensity)
    this._dirT = (this._dirT || 0) - dt; if (this._dirT <= 0) { this._dirT = 0.25; this._director(P, W, st); }
  },
  _director(P, W, st) {
    const m = this._mus, base = m.base; if (!base || st === 'boot') return; let state = base, inten = m.baseIntensity ?? 0.35;
    if (st === 'menu' || st === 'creator') { state = base; }
    else if (base === 'explore_day' || base === 'explore_night') {
      const night = W ? (W.hour < 5.5 || W.hour > 19.5) : base === 'explore_night'; state = night ? 'explore_night' : 'explore_day';
      const spd = P ? (P.speedN || 0) : 0, foes = G.enemies ? G.enemies.filter((e) => !e.ko && e.aware).length : 0;
      if (G.combatActive) { state = 'combat'; inten = Math.min(1, 0.45 + foes * 0.12 + (P && P.hp < P.maxHp * 0.4 ? 0.15 : 0)); } else inten = Math.min(0.85, 0.3 + spd * 0.45 + (G.combatT > 0 ? 0.1 : 0));
    } else if (base === 'combat') inten = Math.min(1, 0.55 + (G.enemies ? G.enemies.filter((e) => !e.ko && e.aware).length : 0) * 0.1);
    else if (base === 'boss') inten = G.boss ? Math.min(1, 0.7 + (1 - (G.boss.hp || 1) / (G.boss.maxHp || 1)) * 0.3) : 0.85;
    const key = state + ':' + Math.round(inten * 10); if (key === m.dirKey) return; m.dirKey = key; this._musicSet(state, inten);
  },
  // ------------------------------------------------------------------------------------------ UI hooks: hover/slider/toggle sounds without touching ui.js
  _uiHooks() {
    const near = (t) => t && t.closest && t.closest('button,.slot,.shopitem,[data-a],[data-act],.tab');
    document.addEventListener('pointerover', (e) => { const b = near(e.target); if (b && !b.disabled && b !== this._hov) { this._hov = b; if (e.pointerType !== 'touch') this.play('ui.nav', { vol: 0.8 }); } }, true);
    document.addEventListener('pointerout', (e) => { if (this._hov && !this._hov.contains(e.relatedTarget)) this._hov = null; }, true);
    document.addEventListener('input', (e) => { const t = e.target; if (t && t.type === 'range') this.play('ui.slider', { vol: 0.8 }); }, true);
    document.addEventListener('change', (e) => { const t = e.target; if (t && t.type === 'checkbox') this.play(t.checked ? 'ui.toggle_on' : 'ui.toggle_off'); }, true);
  },
  // ------------------------------------------------------------------------------------------ dev/test helpers
  // Snd.capture(seconds, onStart) -> Promise<{sampleRate, startTime, channels:[Float32Array, Float32Array]}> tapping the final output (after compressor); onStart(t0) runs in the first block so a test can trigger sounds at a known time
  capture(sec = 1, onStart) {
    return new Promise((res, rej) => {
      const c = this.ctx; if (!c) { rej(new Error('no audio context')); return; } const sp = c.createScriptProcessor(2048, 2, 2), ch = [[], []], need = Math.round(sec * c.sampleRate); let n = 0, t0 = null;
      sp.onaudioprocess = (e) => { if (t0 === null) { t0 = e.playbackTime; if (onStart) onStart(t0); } for (let i = 0; i < 2; i++) ch[i].push(new Float32Array(e.inputBuffer.getChannelData(i))); n += e.inputBuffer.length;
        if (n >= need) { sp.onaudioprocess = null; try { this.tap.disconnect(sp); sp.disconnect(); } catch (er) { } const out = [new Float32Array(n), new Float32Array(n)]; for (let i = 0; i < 2; i++) { let o = 0; for (const b of ch[i]) { out[i].set(b, o); o += b.length; } } res({ sampleRate: c.sampleRate, startTime: t0, channels: out }); } };
      this.tap.connect(sp); sp.connect(this.zero);
    });
  },
};
// music: callable (legacy theme / state name) + namespace for the adaptive API
Snd.music = Object.assign(function (name) {
  const S = Snd; if (name === S.curTheme && S._mus.base) return; S.curTheme = name; if (!S.ctx) { S._mus.base = S.LEG_MUSIC[name] || name; return; }
  const st = S.LEG_MUSIC[name] || name; S._mus.base = st; S._mus.dirKey = null; S._mus.baseIntensity = { menu: 0.45, explore_day: 0.35, explore_night: 0.35, tension: 0.4, combat: 0.7, boss: 0.9, story: 0.4, credits: 0.6 }[st] ?? 0.4; S._musicSet(st, S._mus.baseIntensity);
}, {
  set(state, intensity) { const S = Snd; S._mus.dirKey = null; S._mus.base = state; if (intensity != null) S._mus.baseIntensity = intensity; S.curTheme = state; S._musicSet(state, intensity); },
  intensity(v) { Snd.setIntensity(v); },
  stop(fade) { Snd._mus.base = null; Snd._mus.state = null; Snd._mus.dirKey = null; Snd._musicStop(fade); },
  stinger(name) {
    const S = Snd; if (!S.ctx) return false; const ev = 'music.stinger.' + name, e = S.M && S.M.events[ev];
    if (name === 'failure') S.voice('hero', 'defeat', null, { delay: 0.4 }); else if (name === 'success' || name === 'mission_complete' || (name === 'level_up' && Math.random() < 0.4)) S.voice('hero', 'success', null, { delay: 0.35 });
    if (e && S.has(ev)) { S.duck(0.6, 1.2, 1.2); return !!S.play(ev, { bus: 'music', noCooldown: true }); }
    const leg = { level_up: 'levelup', success: 'levelup', mission_complete: 'levelup', failure: 'err' }[name]; if (leg) { S.stats.legacy++; SndLegacy.sfx(leg, 0.9); return true; } return false;
  },
});
Snd.setIntensity = function (v) { this.intensity = v; const m = this._mus; m.baseIntensity = v; if (m.cur) this._applyStems(m.cur, v); SndLegacy.intensity = v; };
