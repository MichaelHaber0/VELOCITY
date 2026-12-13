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
  view: 'third', toy: true, reduceFx: false, fpsCap: 'off', resCap: 'auto', aa: 'auto', shadowQ: 'auto', padDead: 0.15, padSens: 1, texQ: 'auto', reflQ: 'auto', quality: 'high', sens: 1, invertY: false, fov: 70, shake: 1, motion: 1, mblur: 0.6, perfLight: false, perfAuto: true, ao: true, flashing: true, master: 0.9, music: 0.55, sfx: 0.85, amb: 0.8, voice: 0.9, ui: 0.8, dynRange: false, subtitles: true, subs: true,
  difficulty: 'normal', bind: JSON.parse(JSON.stringify(DEFAULT_BIND)), autosave: true, showFps: false, adaptive: true, ape: false, bloom: true, shadows: true, gore: true, scale: 1,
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
// The sound engine lives in src/audio.js (Snd); the old generative synth is kept as SndLegacy in src/audio_legacy.js
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// ---- tiny event bus & timers ------------------------------------------------
const Bus = { h: {}, on(e, f) { (this.h[e] ||= []).push(f); }, emit(e, ...a) { if (typeof Cinema !== 'undefined' && Cinema.active && (e === 'bossDown' || e === 'bossSpawn' || e === 'bossPhase')) return; (this.h[e] || []).forEach((f) => f(...a)); } };
const Timers = {
  list: [], after(sec, fn, real) { this.list.push({ t: sec, fn, real }); },
  update(dt, raw) { for (let i = this.list.length - 1; i >= 0; i--) { const x = this.list[i]; x.t -= x.real ? raw : dt; if (x.t <= 0) { this.list.splice(i, 1); try { x.fn(); } catch (e) { console.error(e); } } } },
};

// canvas helper for procedural textures
function makeCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); return c; }
function canvasTex(w, h, draw, repeat) { const tx = new T.CanvasTexture(makeCanvas(w, h, draw)); tx.colorSpace = T.SRGBColorSpace; if (repeat) { tx.wrapS = tx.wrapT = T.RepeatWrapping; } tx.anisotropy = 8; return tx; }
