'use strict';
// ============================================================================
// VELOCITY: After the Strike — core utilities, input, audio, storage
// ============================================================================
const T = window.THREE;
const V3 = T.Vector3, Q4 = T.Quaternion, C3 = T.Color;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const smooth = (t) => t * t * (3 - 2 * t);
const sat = (v) => clamp(v, 0, 1);
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const dampAng = (a, b, k, dt) => { if (!(a === a)) a = b || 0; return a + angDiff(a, b || 0) * (1 - Math.exp(-k * dt)); };
const dist2 = (ax, az, bx, bz) => { const x = ax - bx, z = az - bz; return Math.sqrt(x * x + z * z); };
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const fmt = (n) => Math.round(n).toLocaleString('en-US');

// ---- global game state ------------------------------------------------------
const G = {
  state: 'boot', // boot | menu | creator | play | cutscene | paused | map | skills | journal | ending
  time: 0, dt: 0, rawDt: 0, timeScale: 1, playerScale: 1,
  enemies: [], npcs: [], cars: [], projectiles: [], telegraphs: [], interactables: [],
  player: null, prog: null, settings: null, interior: null, dimension: 'city', frame: 0,
  hooks: [], noRender: false,
};

// ---- storage ----------------------------------------------------------------
const Store = {
  mem: {},
  get(k) { try { const v = localStorage.getItem(k); if (v !== null) return v; } catch (e) { } return this.mem[k] ?? null; },
  set(k, v) { this.mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { } },
  del(k) { delete this.mem[k]; try { localStorage.removeItem(k); } catch (e) { } },
};

// ---- settings ---------------------------------------------------------------
const DEFAULT_BIND = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], sprint: ['ShiftLeft', 'ShiftRight'], jump: ['Space'],
  brake: ['ControlLeft', 'KeyB'], vision: ['KeyQ'], interact: ['KeyE'], lightning: ['KeyR'], phase: ['KeyF'], tornado: ['KeyG'],
  clones: ['KeyX'], time: ['KeyT'], view: ['KeyV'], outfit: ['KeyC'], map: ['KeyM'], skills: ['Tab'], pause: ['Escape'],
  dodge: ['KeyZ'], storm: ['Digit1'], mirage: ['Digit2'], disarm: ['Digit3'], heal: ['KeyH'], temporal: ['KeyY'], journal: ['KeyJ'], boom: ['Digit4'], flash: ['Digit5'], vortex: ['Digit6'], trail: ['Digit7'],
};
const BIND_LABELS = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', sprint: 'Super-speed sprint', jump: 'Jump', brake: 'Brake / slide',
  vision: 'Speed Vision', interact: 'Interact / rescue', lightning: 'Lightning attack', phase: 'Phase', tornado: 'Tornado', clones: 'Speed clones',
  time: 'Time reversal', view: 'First / third person', outfit: 'Civilian / hero outfit', map: 'City map', skills: 'Skill tree', pause: 'Pause',
  dodge: 'Dodge', storm: 'Lightning storm', mirage: 'Speed mirage', disarm: 'Instant disarm', heal: 'Rapid healing', temporal: 'Temporal travel', journal: 'Mission journal', boom: 'Sonic boom', flash: 'Flash step', vortex: 'Vortex pull', trail: 'Friction fire',
};
const Settings = {
  view: 'third', toy: true, reduceFx: false, fpsCap: 'off', aa: 'auto', shadowQ: 'auto', padDead: 0.15, padSens: 1, texQ: 'auto', reflQ: 'auto', quality: 'high', sens: 1, invertY: false, fov: 70, shake: 1, motion: 1, mblur: 0.6, perfLight: false, perfAuto: true, ao: true, flashing: true, music: 0.55, sfx: 0.85, subs: true,
  difficulty: 'normal', bind: JSON.parse(JSON.stringify(DEFAULT_BIND)), autosave: true, showFps: false, adaptive: true, bloom: true, shadows: true, gore: true, scale: 1,
  save() { Store.set('vats_settings', JSON.stringify(this, (k, v) => (typeof v === 'function' ? undefined : v))); },
  load() { try { const o = JSON.parse(Store.get('vats_settings') || '{}'); for (const k in o) if (k !== 'bind') this[k] = o[k]; if (o.bind) for (const a in DEFAULT_BIND) if (o.bind[a]) this.bind[a] = o.bind[a]; } catch (e) { } },
};
Settings.load();
G.settings = Settings;

// ---- input ------------------------------------------------------------------
const Input = {
  keys: {}, pressedKeys: {}, virt: null, mouse: { dx: 0, dy: 0, x: 0, y: 0, l: false, r: false, lp: false, rp: false }, wheel: 0, locked: false, freelook: false,
  pad: { lx: 0, ly: 0, rx: 0, ry: 0, btn: {}, prev: {}, active: false }, rebinding: null, canvas: null,
  init(canvas) {
    this.canvas = canvas;
    const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); };
    window.addEventListener('keydown', (e) => {
      if (this.rebinding) { e.preventDefault(); this.rebinding(e.code); this.rebinding = null; return; }
      if (typing(e)) return;
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || e.ctrlKey) e.preventDefault();
      if (!this.keys[e.code]) this.pressedKeys[e.code] = true;
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; });
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (this.locked) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; }
    });
    window.addEventListener('mousedown', (e) => {
      if (e.target.closest && e.target.closest('.panel,button,input,select')) return;
      if (e.button === 0) { this.mouse.l = true; this.mouse.lp = true; } if (e.button === 2) { this.mouse.r = true; this.mouse.rp = true; }
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => { if (G.state === 'play') this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === canvas;
      if (was && !this.locked && G.state === 'play' && !G.suppressPause) Game.pause();
    });
    document.addEventListener('pointerlockerror', () => { this.freelook = true; });
    window.addEventListener('gamepadconnected', () => { this.pad.active = true; });
  },
  lock() { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { this.freelook = true; }); } catch (e) { this.freelook = true; } },
  unlock() { G.suppressPause = true; try { document.exitPointerLock(); } catch (e) { } setTimeout(() => (G.suppressPause = false), 100); },
  down(a) { if (this.virt) return !!this.virt.down[a]; const b = Settings.bind[a]; if (!b) return false; for (const c of b) if (this.keys[c]) return true; return this.padDown(a); },
  pressed(a) { if (this.virt) return !!this.virt.pressed[a]; const b = Settings.bind[a]; if (!b) return false; for (const c of b) if (this.pressedKeys[c]) return true; return this.padPressed(a); },
  padMap: { jump: 0, interact: 2, lightning: 3, sprint: 7, brake: 1, dodge: 5, vision: 6, phase: 4, pause: 9, map: 8, tornado: 12, clones: 13, time: 14, skills: 15 },
  padDown(a) { const i = this.padMap[a]; return i !== undefined && !!this.pad.btn[i]; },
  padPressed(a) { const i = this.padMap[a]; return i !== undefined && !!this.pad.btn[i] && !this.pad.prev[i]; },
  pollPad() {
    const gp = (navigator.getGamepads && navigator.getGamepads()) || []; let g = null; for (const p of gp) if (p) { g = p; break; }
    this.pad.prev = this.pad.btn; this.pad.btn = {};
    if (!g) { this.pad.lx = this.pad.ly = this.pad.rx = this.pad.ry = 0; return; }
    this.pad.active = true;
    const dzt = Math.min(0.6, Math.max(0, +Settings.padDead >= 0 ? +Settings.padDead : 0.15)), dz = (v) => (Math.abs(v || 0) < dzt ? 0 : v);
    this.pad.lx = dz(g.axes[0]); this.pad.ly = dz(g.axes[1]); this.pad.rx = dz(g.axes[2]); this.pad.ry = dz(g.axes[3]);
    g.buttons.forEach((b, i) => { this.pad.btn[i] = b.pressed; });
    if (g.buttons[7] && g.buttons[7].value > 0.3) this.pad.btn[7] = true;
    this.mouse.l = this.mouse.l || !!this.pad.btn[10]; // stick click placeholder
    if (this.pad.btn[5] && !this.pad.prev[5]) this.mouse.lp = true;
    if (this.pad.btn[2] && !this.pad.prev[2]) { /* interact */ }
  },
  endFrame() { if (this.virt) this.virt.pressed = {}; this.pressedKeys = {}; this.mouse.dx = 0; this.mouse.dy = 0; this.mouse.lp = false; this.mouse.rp = false; this.wheel = 0; },
};

// ---- audio ------------------------------------------------------------------
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const Snd = {
  ctx: null, master: null, musicG: null, sfxG: null, ambG: null, noiseBuf: null, started: false, theme: null, intensity: 0.3,
  wind: null, rain: null, hum: null, step16: 0, nextT: 0, timer: null, curTheme: null, blipLast: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp); comp.connect(c.destination);
      this.musicG = c.createGain(); this.sfxG = c.createGain(); this.ambG = c.createGain();
      this.musicG.connect(this.master); this.sfxG.connect(this.master); this.ambG.connect(this.master);
      this.applyVolumes();
      const len = c.sampleRate * 2; this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.startAmbience();
      this.timer = setInterval(() => this.schedule(), 90);
      this.started = true;
    } catch (e) { console.warn('audio init failed', e); }
  },
  applyVolumes() { if (!this.ctx) return; this.musicG.gain.value = Settings.music; this.sfxG.gain.value = Settings.sfx; this.ambG.gain.value = Settings.sfx * 0.7; },
  noiseSrc(loop) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = !!loop; return s; },
  startAmbience() {
    const c = this.ctx;
    // wind: filtered noise, volume set by speed
    const w = this.noiseSrc(true), wf = c.createBiquadFilter(), wg = c.createGain(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.6; wg.gain.value = 0;
    w.connect(wf); wf.connect(wg); wg.connect(this.ambG); w.start(); this.wind = { f: wf, g: wg };
    const r = this.noiseSrc(true), rf = c.createBiquadFilter(), rg = c.createGain(); rf.type = 'highpass'; rf.frequency.value = 2500; rg.gain.value = 0;
    r.connect(rf); rf.connect(rg); rg.connect(this.ambG); r.start(); this.rain = { f: rf, g: rg };
    const city = this.noiseSrc(true), cf = c.createBiquadFilter(), cg = c.createGain(); cf.type = 'lowpass'; cf.frequency.value = 260; cg.gain.value = 0;
    city.connect(cf); cf.connect(cg); cg.connect(this.ambG); city.start(); this.hum = { f: cf, g: cg };
  },
  ambience(speedN, rainN, cityN) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.wind.g.gain.setTargetAtTime(Math.pow(speedN, 1.5) * 0.9, t, 0.15); this.wind.f.frequency.setTargetAtTime(300 + speedN * 2600, t, 0.2);
    this.rain.g.gain.setTargetAtTime(rainN * 0.22, t, 0.5); this.hum.g.gain.setTargetAtTime(cityN * 0.22, t, 0.5);
  },
  tone(f, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0, dest) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay; const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxG); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, type = 'lowpass', f0 = 2000, f1 = 400, vol = 0.3, delay = 0, q = 1) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay; const s = this.noiseSrc(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxG); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  },
  sfx(n, v = 1) {
    if (!this.ctx || Settings.sfx <= 0) return;
    switch (n) {
      case 'punch': this.noise(0.12, 'lowpass', 1800, 200, 0.5 * v); this.tone(110, 0.12, 'sine', 0.5 * v, -60); break;
      case 'heavy': this.noise(0.25, 'lowpass', 1400, 100, 0.7 * v); this.tone(70, 0.3, 'sine', 0.8 * v, -40); break;
      case 'hit': this.noise(0.1, 'bandpass', 900, 300, 0.4 * v); this.tone(180, 0.08, 'square', 0.15 * v, -100); break;
      case 'whoosh': this.noise(0.35, 'bandpass', 400, 2600, 0.3 * v, 0, 1.2); break;
      case 'boom': this.tone(90, 1.1, 'sine', 0.95 * v, -70); this.noise(0.9, 'lowpass', 2500, 80, 0.9 * v); break;
      case 'thunder': this.noise(2.4, 'lowpass', 900, 60, 0.9 * v); this.tone(45, 1.8, 'sine', 0.5 * v, -15); break;
      case 'zap': this.tone(1400, 0.22, 'sawtooth', 0.25 * v, -1100); this.noise(0.2, 'highpass', 3000, 6000, 0.3 * v); break;
      case 'storm': this.tone(300, 0.7, 'sawtooth', 0.35 * v, -250); this.noise(0.9, 'highpass', 1500, 5000, 0.5 * v); this.tone(60, 0.8, 'sine', 0.7 * v, -30); break;
      case 'step': this.noise(0.05, 'lowpass', 900, 300, 0.12 * v); break;
      case 'jump': this.tone(200, 0.15, 'sine', 0.2 * v, 250); break;
      case 'land': this.noise(0.15, 'lowpass', 600, 100, 0.35 * v); break;
      case 'pickup': this.tone(660, 0.1, 'triangle', 0.25 * v); this.tone(990, 0.18, 'triangle', 0.25 * v, 0, 0.08); break;
      case 'ui': this.tone(520, 0.05, 'square', 0.08 * v); break;
      case 'ok': this.tone(440, 0.08, 'triangle', 0.2 * v); this.tone(660, 0.1, 'triangle', 0.2 * v, 0, 0.07); break;
      case 'err': this.tone(160, 0.2, 'sawtooth', 0.2 * v); break;
      case 'explosion': this.noise(1.2, 'lowpass', 2200, 60, 1 * v); this.tone(55, 1, 'sine', 0.9 * v, -25); break;
      case 'glass': this.noise(0.3, 'highpass', 4000, 9000, 0.3 * v); break;
      case 'rewind': this.tone(200, 0.8, 'sawtooth', 0.25 * v, 1800); this.noise(0.8, 'bandpass', 500, 4000, 0.25 * v); break;
      case 'freeze': this.tone(220, 0.6, 'sine', 0.35 * v, -150); break;
      case 'phase': this.tone(300, 0.4, 'triangle', 0.3 * v, 500); this.tone(310, 0.4, 'triangle', 0.3 * v, 520); break;
      case 'clone': this.tone(500, 0.3, 'triangle', 0.2 * v, 300); this.tone(700, 0.3, 'triangle', 0.2 * v, 400, 0.05); break;
      case 'heal': this.tone(500, 0.4, 'sine', 0.2 * v, 400); break;
      case 'levelup': [0, 4, 7, 12, 16].forEach((n, i) => this.tone(midi(60 + n), 0.35, 'triangle', 0.25 * v, 0, i * 0.08)); break;
      case 'alert': this.tone(880, 0.12, 'square', 0.15 * v); this.tone(660, 0.12, 'square', 0.15 * v, 0, 0.14); break;
      case 'shot': this.noise(0.12, 'bandpass', 2400, 600, 0.35 * v, 0, 2); this.tone(140, 0.1, 'square', 0.15 * v, -80); break;
      case 'drone': this.tone(220, 0.15, 'sawtooth', 0.1 * v, 30); break;
      case 'crash': this.noise(0.5, 'lowpass', 1800, 100, 0.8 * v); this.tone(80, 0.4, 'square', 0.3 * v, -50); break;
      case 'bolt': this.tone(900, 0.15, 'sawtooth', 0.2 * v, -700); this.noise(0.15, 'highpass', 2500, 6000, 0.25 * v); break;
      case 'dodge': this.noise(0.18, 'bandpass', 1200, 3000, 0.25 * v, 0, 2); break;
      case 'perfect': this.tone(1200, 0.3, 'sine', 0.3 * v, 600); this.tone(80, 0.5, 'sine', 0.5 * v, -30); break;
      case 'siren': this.tone(700, 0.45, 'sawtooth', 0.06 * v, 300); this.tone(1000, 0.45, 'sawtooth', 0.06 * v, -300, 0.45); break;
      case 'news': this.tone(392, 0.12, 'square', 0.1 * v); this.tone(523, 0.12, 'square', 0.1 * v, 0, 0.12); this.tone(659, 0.2, 'square', 0.1 * v, 0, 0.24); break;
    }
  },
  blip(pitch = 1, vol = 0.05) {
    if (!this.ctx || performance.now() - this.blipLast < 45) return; this.blipLast = performance.now();
    this.tone(180 * pitch * rnd(0.9, 1.25), 0.05, 'square', vol * Settings.sfx);
  },
  // --- generative music ---
  THEMES: {
    menu: { bpm: 78, root: 45, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], arp: true, drums: 0.25, bass: true },
    city: { bpm: 96, root: 50, chords: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -2, 2]], arp: true, drums: 0.4, bass: true },
    night: { bpm: 84, root: 47, chords: [[0, 3, 7], [3, 7, 10], [-4, 0, 3], [-2, 2, 5]], arp: true, drums: 0.2, bass: true },
    action: { bpm: 138, root: 45, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-7, -4, 0]], arp: true, drums: 1, bass: true, drive: true },
    boss: { bpm: 156, root: 41, chords: [[0, 3, 7], [-4, 0, 3], [-5, -2, 2], [-7, -4, -1]], arp: true, drums: 1, bass: true, drive: true, dark: true },
    ruin: { bpm: 64, root: 43, chords: [[0, 3, 6], [-2, 1, 5], [0, 3, 6], [-4, -1, 3]], arp: false, drums: 0.1, bass: true, dark: true },
    field: { bpm: 110, root: 52, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [2, 5, 9]], arp: true, drums: 0.5, bass: true },
    triumph: { bpm: 100, root: 48, chords: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0]], arp: true, drums: 0.6, bass: true },
    calm: { bpm: 70, root: 48, chords: [[0, 4, 7], [-3, 0, 4], [-5, -1, 2], [-7, -3, 0]], arp: true, drums: 0, bass: false },
  },
  music(name) { if (name === this.curTheme) return; this.curTheme = name; this.theme = this.THEMES[name] || null; this.step16 = 0; if (this.ctx) this.nextT = this.ctx.currentTime + 0.1; },
  setIntensity(v) { this.intensity = v; },
  schedule() {
    if (!this.ctx || !this.theme || Settings.music <= 0) return; const c = this.ctx, th = this.theme;
    if (this.nextT < c.currentTime - 0.5) this.nextT = c.currentTime + 0.05;
    const spb = 60 / th.bpm / 4;
    while (this.nextT < c.currentTime + 0.35) {
      const s = this.step16, bar = Math.floor(s / 16) % th.chords.length, chord = th.chords[bar], st = s % 16, t = this.nextT;
      const mv = (n, d, type, vol, f) => { const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = type; o.frequency.value = midi(n); fl.type = 'lowpass'; fl.frequency.value = f || 2400; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(fl); fl.connect(g); g.connect(this.musicG); o.start(t); o.stop(t + d + 0.05); };
      if (st === 0) { for (const n of chord) { mv(th.root + 12 + n, spb * 15.5, 'sawtooth', 0.045, th.dark ? 700 : 1100); mv(th.root + 12 + n + 0.07, spb * 15.5, 'sawtooth', 0.03, 900); } }
      if (th.bass) { if (th.drive) { if (st % 2 === 0) mv(th.root - 12 + chord[0], spb * 1.8, 'sawtooth', 0.13, 500); } else if (st % 8 === 0) mv(th.root - 12 + chord[0], spb * 7.5, 'sine', 0.2, 400); }
      if (th.arp && (!th.drive ? st % 2 === 0 : true) && (this.intensity > 0.15 || th.drive)) { const n = chord[(st >> (th.drive ? 0 : 1)) % chord.length] + (st % 8 > 3 ? 12 : 0); mv(th.root + 24 + n, spb * 1.6, 'triangle', 0.05 + this.intensity * 0.03, 3000); }
      const dr = th.drums * (0.4 + this.intensity * 0.8);
      if (dr > 0.1) {
        if (st % 4 === 0 && (th.drive || st % 8 === 0)) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(0.5 * Math.min(1, dr), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g); g.connect(this.musicG); o.start(t); o.stop(t + 0.25); }
        if (st % 8 === 4) { const s2 = this.noiseSrc(false), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 1800; g.gain.setValueAtTime(0.25 * Math.min(1, dr), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); s2.connect(f); f.connect(g); g.connect(this.musicG); s2.start(t); s2.stop(t + 0.2); }
        if (st % 2 === 0 && dr > 0.4) { const s2 = this.noiseSrc(false), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s2.connect(f); f.connect(g); g.connect(this.musicG); s2.start(t); s2.stop(t + 0.08); }
      }
      this.step16++; this.nextT += spb;
    }
  },
};

// ---- tiny event bus & timers ------------------------------------------------
const Bus = { h: {}, on(e, f) { (this.h[e] ||= []).push(f); }, emit(e, ...a) { if (typeof Cinema !== 'undefined' && Cinema.active && (e === 'bossDown' || e === 'bossSpawn' || e === 'bossPhase')) return; (this.h[e] || []).forEach((f) => f(...a)); } };
const Timers = {
  list: [], after(sec, fn, real) { this.list.push({ t: sec, fn, real }); },
  update(dt, raw) { for (let i = this.list.length - 1; i >= 0; i--) { const x = this.list[i]; x.t -= x.real ? raw : dt; if (x.t <= 0) { this.list.splice(i, 1); try { x.fn(); } catch (e) { console.error(e); } } } },
};

// canvas helper for procedural textures
function makeCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); return c; }
function canvasTex(w, h, draw, repeat) { const tx = new T.CanvasTexture(makeCanvas(w, h, draw)); tx.colorSpace = T.SRGBColorSpace; if (repeat) { tx.wrapS = tx.wrapT = T.RepeatWrapping; } tx.anisotropy = 8; return tx; }
