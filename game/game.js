"use strict";
(() => {
  const T = window.THREE;
  const V3 = T.Vector3;
  const Q4 = T.Quaternion;
  const C3 = T.Color;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
  const rndi = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const smooth = (t) => t * t * (3 - 2 * t);
  const sat = (v) => clamp(v, 0, 1);
  function mulberry32(a) {
    return function() {
      a |= 0;
      a = a + 1831565813 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const angDiff = (a, b) => {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  };
  const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
  const dist2 = (ax, az, bx, bz) => {
    const x = ax - bx, z = az - bz;
    return Math.sqrt(x * x + z * z);
  };
  const $ = (s, r) => (r || document).querySelector(s);
  const G = {
    state: "boot",
    // boot | menu | creator | play | cutscene | paused | map | skills | journal | ending
    time: 0,
    dt: 0,
    rawDt: 0,
    timeScale: 1,
    playerScale: 1,
    enemies: [],
    npcs: [],
    cars: [],
    projectiles: [],
    telegraphs: [],
    interactables: [],
    player: null,
    prog: null,
    settings: null,
    interior: null,
    dimension: "city",
    frame: 0,
    hooks: [],
    noRender: false
  };
  const Store = {
    mem: {},
    get(k) {
      try {
        const v = localStorage.getItem(k);
        if (v !== null) return v;
      } catch (e) {
      }
      return this.mem[k] ?? null;
    },
    set(k, v) {
      this.mem[k] = v;
      try {
        localStorage.setItem(k, v);
      } catch (e) {
      }
    },
    del(k) {
      delete this.mem[k];
      try {
        localStorage.removeItem(k);
      } catch (e) {
      }
    }
  };
  const DEFAULT_BIND = {
    forward: ["KeyW"],
    back: ["KeyS"],
    left: ["KeyA"],
    right: ["KeyD"],
    sprint: ["ShiftLeft", "ShiftRight"],
    jump: ["Space"],
    brake: ["ControlLeft", "KeyB"],
    vision: ["KeyQ"],
    interact: ["KeyE"],
    lightning: ["KeyR"],
    phase: ["KeyF"],
    tornado: ["KeyG"],
    clones: ["KeyX"],
    time: ["KeyT"],
    view: ["KeyV"],
    outfit: ["KeyC"],
    map: ["KeyM"],
    skills: ["Tab"],
    pause: ["Escape"],
    dodge: ["KeyZ"],
    storm: ["Digit1"],
    mirage: ["Digit2"],
    disarm: ["Digit3"],
    heal: ["KeyH"],
    temporal: ["KeyY"],
    journal: ["KeyJ"]
  };
  const BIND_LABELS = {
    forward: "Move forward",
    back: "Move back",
    left: "Move left",
    right: "Move right",
    sprint: "Super-speed sprint",
    jump: "Jump",
    brake: "Brake / slide",
    vision: "Speed Vision",
    interact: "Interact / rescue",
    lightning: "Lightning attack",
    phase: "Phase",
    tornado: "Tornado",
    clones: "Speed clones",
    time: "Time reversal",
    view: "First / third person",
    outfit: "Civilian / hero outfit",
    map: "City map",
    skills: "Skill tree",
    pause: "Pause",
    dodge: "Dodge",
    storm: "Lightning storm",
    mirage: "Speed mirage",
    disarm: "Instant disarm",
    heal: "Rapid healing",
    temporal: "Temporal travel",
    journal: "Mission journal"
  };
  const Settings = {
    quality: "high",
    sens: 1,
    invertY: false,
    fov: 70,
    shake: 1,
    motion: 1,
    flashing: true,
    music: 0.55,
    sfx: 0.85,
    subs: true,
    difficulty: "normal",
    bind: JSON.parse(JSON.stringify(DEFAULT_BIND)),
    autosave: true,
    showFps: false,
    bloom: true,
    shadows: true,
    scale: 1,
    save() {
      Store.set("vats_settings", JSON.stringify(this, (k, v) => typeof v === "function" ? void 0 : v));
    },
    load() {
      try {
        const o = JSON.parse(Store.get("vats_settings") || "{}");
        for (const k in o) if (k !== "bind") this[k] = o[k];
        if (o.bind) {
          for (const a in DEFAULT_BIND) if (o.bind[a]) this.bind[a] = o.bind[a];
        }
      } catch (e) {
      }
    }
  };
  Settings.load();
  G.settings = Settings;
  const Input = {
    keys: {},
    pressedKeys: {},
    mouse: { dx: 0, dy: 0, x: 0, y: 0, l: false, r: false, lp: false, rp: false },
    wheel: 0,
    locked: false,
    freelook: false,
    pad: { lx: 0, ly: 0, rx: 0, ry: 0, btn: {}, prev: {}, active: false },
    rebinding: null,
    canvas: null,
    init(canvas) {
      this.canvas = canvas;
      const typing = (e) => {
        const t = e.target;
        return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
      };
      window.addEventListener("keydown", (e) => {
        if (this.rebinding) {
          e.preventDefault();
          this.rebinding(e.code);
          this.rebinding = null;
          return;
        }
        if (typing(e)) return;
        if (e.code === "Tab" || e.code === "Space" || e.code.startsWith("Arrow") || e.ctrlKey) e.preventDefault();
        if (!this.keys[e.code]) this.pressedKeys[e.code] = true;
        this.keys[e.code] = true;
      });
      window.addEventListener("keyup", (e) => {
        this.keys[e.code] = false;
      });
      window.addEventListener("blur", () => {
        this.keys = {};
      });
      window.addEventListener("mousemove", (e) => {
        this.mouse.x = e.clientX;
        this.mouse.y = e.clientY;
        if (this.locked) {
          this.mouse.dx += e.movementX;
          this.mouse.dy += e.movementY;
        }
      });
      window.addEventListener("mousedown", (e) => {
        if (e.target.closest && e.target.closest(".panel,button,input,select")) return;
        if (e.button === 0) {
          this.mouse.l = true;
          this.mouse.lp = true;
        }
        if (e.button === 2) {
          this.mouse.r = true;
          this.mouse.rp = true;
        }
      });
      window.addEventListener("mouseup", (e) => {
        if (e.button === 0) this.mouse.l = false;
        if (e.button === 2) this.mouse.r = false;
      });
      window.addEventListener("contextmenu", (e) => e.preventDefault());
      window.addEventListener("wheel", (e) => {
        if (G.state === "play") this.wheel += Math.sign(e.deltaY);
      }, { passive: true });
      document.addEventListener("pointerlockchange", () => {
        const was = this.locked;
        this.locked = document.pointerLockElement === canvas;
        if (was && !this.locked && G.state === "play" && !G.suppressPause) Game.pause();
      });
      document.addEventListener("pointerlockerror", () => {
        this.freelook = true;
      });
      window.addEventListener("gamepadconnected", () => {
        this.pad.active = true;
      });
    },
    lock() {
      try {
        const p = this.canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => {
          this.freelook = true;
        });
      } catch (e) {
        this.freelook = true;
      }
    },
    unlock() {
      G.suppressPause = true;
      try {
        document.exitPointerLock();
      } catch (e) {
      }
      setTimeout(() => G.suppressPause = false, 100);
    },
    down(a) {
      const b = Settings.bind[a];
      if (!b) return false;
      for (const c of b) if (this.keys[c]) return true;
      return this.padDown(a);
    },
    pressed(a) {
      const b = Settings.bind[a];
      if (!b) return false;
      for (const c of b) if (this.pressedKeys[c]) return true;
      return this.padPressed(a);
    },
    padMap: { jump: 0, interact: 2, lightning: 3, sprint: 7, brake: 1, dodge: 5, vision: 6, phase: 4, pause: 9, map: 8, tornado: 12, clones: 13, time: 14, skills: 15 },
    padDown(a) {
      const i = this.padMap[a];
      return i !== void 0 && !!this.pad.btn[i];
    },
    padPressed(a) {
      const i = this.padMap[a];
      return i !== void 0 && !!this.pad.btn[i] && !this.pad.prev[i];
    },
    pollPad() {
      const gp = navigator.getGamepads && navigator.getGamepads() || [];
      let g = null;
      for (const p of gp) if (p) {
        g = p;
        break;
      }
      this.pad.prev = this.pad.btn;
      this.pad.btn = {};
      if (!g) {
        this.pad.lx = this.pad.ly = this.pad.rx = this.pad.ry = 0;
        return;
      }
      this.pad.active = true;
      const dz = (v) => Math.abs(v) < 0.15 ? 0 : v;
      this.pad.lx = dz(g.axes[0]);
      this.pad.ly = dz(g.axes[1]);
      this.pad.rx = dz(g.axes[2]);
      this.pad.ry = dz(g.axes[3]);
      g.buttons.forEach((b, i) => {
        this.pad.btn[i] = b.pressed;
      });
      if (g.buttons[7] && g.buttons[7].value > 0.3) this.pad.btn[7] = true;
      this.mouse.l = this.mouse.l || !!this.pad.btn[10];
      if (this.pad.btn[5] && !this.pad.prev[5]) this.mouse.lp = true;
      if (this.pad.btn[2] && !this.pad.prev[2]) {
      }
    },
    endFrame() {
      this.pressedKeys = {};
      this.mouse.dx = 0;
      this.mouse.dy = 0;
      this.mouse.lp = false;
      this.mouse.rp = false;
      this.wheel = 0;
    }
  };
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const Snd = {
    ctx: null,
    master: null,
    musicG: null,
    sfxG: null,
    ambG: null,
    noiseBuf: null,
    started: false,
    theme: null,
    intensity: 0.3,
    wind: null,
    rain: null,
    hum: null,
    step16: 0,
    nextT: 0,
    timer: null,
    curTheme: null,
    blipLast: 0,
    init() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume();
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const c = this.ctx = new AC();
        this.master = c.createGain();
        this.master.gain.value = 0.9;
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        this.master.connect(comp);
        comp.connect(c.destination);
        this.musicG = c.createGain();
        this.sfxG = c.createGain();
        this.ambG = c.createGain();
        this.musicG.connect(this.master);
        this.sfxG.connect(this.master);
        this.ambG.connect(this.master);
        this.applyVolumes();
        const len = c.sampleRate * 2;
        this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.startAmbience();
        this.timer = setInterval(() => this.schedule(), 90);
        this.started = true;
      } catch (e) {
        console.warn("audio init failed", e);
      }
    },
    applyVolumes() {
      if (!this.ctx) return;
      this.musicG.gain.value = Settings.music;
      this.sfxG.gain.value = Settings.sfx;
      this.ambG.gain.value = Settings.sfx * 0.7;
    },
    noiseSrc(loop) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = !!loop;
      return s;
    },
    startAmbience() {
      const c = this.ctx;
      const w = this.noiseSrc(true), wf = c.createBiquadFilter(), wg = c.createGain();
      wf.type = "bandpass";
      wf.frequency.value = 500;
      wf.Q.value = 0.6;
      wg.gain.value = 0;
      w.connect(wf);
      wf.connect(wg);
      wg.connect(this.ambG);
      w.start();
      this.wind = { f: wf, g: wg };
      const r = this.noiseSrc(true), rf = c.createBiquadFilter(), rg = c.createGain();
      rf.type = "highpass";
      rf.frequency.value = 2500;
      rg.gain.value = 0;
      r.connect(rf);
      rf.connect(rg);
      rg.connect(this.ambG);
      r.start();
      this.rain = { f: rf, g: rg };
      const city = this.noiseSrc(true), cf = c.createBiquadFilter(), cg = c.createGain();
      cf.type = "lowpass";
      cf.frequency.value = 260;
      cg.gain.value = 0;
      city.connect(cf);
      cf.connect(cg);
      cg.connect(this.ambG);
      city.start();
      this.hum = { f: cf, g: cg };
    },
    ambience(speedN, rainN, cityN) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.wind.g.gain.setTargetAtTime(Math.pow(speedN, 1.5) * 0.9, t, 0.15);
      this.wind.f.frequency.setTargetAtTime(300 + speedN * 2600, t, 0.2);
      this.rain.g.gain.setTargetAtTime(rainN * 0.22, t, 0.5);
      this.hum.g.gain.setTargetAtTime(cityN * 0.22, t, 0.5);
    },
    tone(f, dur, type = "sine", vol = 0.3, slide = 0, delay = 0, dest) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime + delay;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
      g.gain.setValueAtTime(1e-4, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      o.connect(g);
      g.connect(dest || this.sfxG);
      o.start(t);
      o.stop(t + dur + 0.05);
    },
    noise(dur, type = "lowpass", f0 = 2e3, f1 = 400, vol = 0.3, delay = 0, q = 1) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime + delay;
      const s = this.noiseSrc(false), f = c.createBiquadFilter(), g = c.createGain();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      s.connect(f);
      f.connect(g);
      g.connect(this.sfxG);
      s.start(t, Math.random() * 1.5);
      s.stop(t + dur + 0.05);
    },
    sfx(n, v = 1) {
      if (!this.ctx || Settings.sfx <= 0) return;
      switch (n) {
        case "punch":
          this.noise(0.12, "lowpass", 1800, 200, 0.5 * v);
          this.tone(110, 0.12, "sine", 0.5 * v, -60);
          break;
        case "heavy":
          this.noise(0.25, "lowpass", 1400, 100, 0.7 * v);
          this.tone(70, 0.3, "sine", 0.8 * v, -40);
          break;
        case "hit":
          this.noise(0.1, "bandpass", 900, 300, 0.4 * v);
          this.tone(180, 0.08, "square", 0.15 * v, -100);
          break;
        case "whoosh":
          this.noise(0.35, "bandpass", 400, 2600, 0.3 * v, 0, 1.2);
          break;
        case "boom":
          this.tone(90, 1.1, "sine", 0.95 * v, -70);
          this.noise(0.9, "lowpass", 2500, 80, 0.9 * v);
          break;
        case "thunder":
          this.noise(2.4, "lowpass", 900, 60, 0.9 * v);
          this.tone(45, 1.8, "sine", 0.5 * v, -15);
          break;
        case "zap":
          this.tone(1400, 0.22, "sawtooth", 0.25 * v, -1100);
          this.noise(0.2, "highpass", 3e3, 6e3, 0.3 * v);
          break;
        case "storm":
          this.tone(300, 0.7, "sawtooth", 0.35 * v, -250);
          this.noise(0.9, "highpass", 1500, 5e3, 0.5 * v);
          this.tone(60, 0.8, "sine", 0.7 * v, -30);
          break;
        case "step":
          this.noise(0.05, "lowpass", 900, 300, 0.12 * v);
          break;
        case "jump":
          this.tone(200, 0.15, "sine", 0.2 * v, 250);
          break;
        case "land":
          this.noise(0.15, "lowpass", 600, 100, 0.35 * v);
          break;
        case "pickup":
          this.tone(660, 0.1, "triangle", 0.25 * v);
          this.tone(990, 0.18, "triangle", 0.25 * v, 0, 0.08);
          break;
        case "ui":
          this.tone(520, 0.05, "square", 0.08 * v);
          break;
        case "ok":
          this.tone(440, 0.08, "triangle", 0.2 * v);
          this.tone(660, 0.1, "triangle", 0.2 * v, 0, 0.07);
          break;
        case "err":
          this.tone(160, 0.2, "sawtooth", 0.2 * v);
          break;
        case "explosion":
          this.noise(1.2, "lowpass", 2200, 60, 1 * v);
          this.tone(55, 1, "sine", 0.9 * v, -25);
          break;
        case "glass":
          this.noise(0.3, "highpass", 4e3, 9e3, 0.3 * v);
          break;
        case "rewind":
          this.tone(200, 0.8, "sawtooth", 0.25 * v, 1800);
          this.noise(0.8, "bandpass", 500, 4e3, 0.25 * v);
          break;
        case "freeze":
          this.tone(220, 0.6, "sine", 0.35 * v, -150);
          break;
        case "phase":
          this.tone(300, 0.4, "triangle", 0.3 * v, 500);
          this.tone(310, 0.4, "triangle", 0.3 * v, 520);
          break;
        case "clone":
          this.tone(500, 0.3, "triangle", 0.2 * v, 300);
          this.tone(700, 0.3, "triangle", 0.2 * v, 400, 0.05);
          break;
        case "heal":
          this.tone(500, 0.4, "sine", 0.2 * v, 400);
          break;
        case "levelup":
          [0, 4, 7, 12, 16].forEach((n2, i) => this.tone(midi(60 + n2), 0.35, "triangle", 0.25 * v, 0, i * 0.08));
          break;
        case "alert":
          this.tone(880, 0.12, "square", 0.15 * v);
          this.tone(660, 0.12, "square", 0.15 * v, 0, 0.14);
          break;
        case "shot":
          this.noise(0.12, "bandpass", 2400, 600, 0.35 * v, 0, 2);
          this.tone(140, 0.1, "square", 0.15 * v, -80);
          break;
        case "drone":
          this.tone(220, 0.15, "sawtooth", 0.1 * v, 30);
          break;
        case "crash":
          this.noise(0.5, "lowpass", 1800, 100, 0.8 * v);
          this.tone(80, 0.4, "square", 0.3 * v, -50);
          break;
        case "bolt":
          this.tone(900, 0.15, "sawtooth", 0.2 * v, -700);
          this.noise(0.15, "highpass", 2500, 6e3, 0.25 * v);
          break;
        case "dodge":
          this.noise(0.18, "bandpass", 1200, 3e3, 0.25 * v, 0, 2);
          break;
        case "perfect":
          this.tone(1200, 0.3, "sine", 0.3 * v, 600);
          this.tone(80, 0.5, "sine", 0.5 * v, -30);
          break;
        case "siren":
          this.tone(700, 0.45, "sawtooth", 0.06 * v, 300);
          this.tone(1e3, 0.45, "sawtooth", 0.06 * v, -300, 0.45);
          break;
        case "news":
          this.tone(392, 0.12, "square", 0.1 * v);
          this.tone(523, 0.12, "square", 0.1 * v, 0, 0.12);
          this.tone(659, 0.2, "square", 0.1 * v, 0, 0.24);
          break;
      }
    },
    blip(pitch = 1, vol = 0.05) {
      if (!this.ctx || performance.now() - this.blipLast < 45) return;
      this.blipLast = performance.now();
      this.tone(180 * pitch * rnd(0.9, 1.25), 0.05, "square", vol * Settings.sfx);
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
      calm: { bpm: 70, root: 48, chords: [[0, 4, 7], [-3, 0, 4], [-5, -1, 2], [-7, -3, 0]], arp: true, drums: 0, bass: false }
    },
    music(name) {
      if (name === this.curTheme) return;
      this.curTheme = name;
      this.theme = this.THEMES[name] || null;
      this.step16 = 0;
      if (this.ctx) this.nextT = this.ctx.currentTime + 0.1;
    },
    setIntensity(v) {
      this.intensity = v;
    },
    schedule() {
      if (!this.ctx || !this.theme || Settings.music <= 0) return;
      const c = this.ctx, th = this.theme;
      if (this.nextT < c.currentTime - 0.5) this.nextT = c.currentTime + 0.05;
      const spb = 60 / th.bpm / 4;
      while (this.nextT < c.currentTime + 0.35) {
        const s = this.step16, bar = Math.floor(s / 16) % th.chords.length, chord = th.chords[bar], st = s % 16, t = this.nextT;
        const mv = (n, d, type, vol, f) => {
          const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
          o.type = type;
          o.frequency.value = midi(n);
          fl.type = "lowpass";
          fl.frequency.value = f || 2400;
          g.gain.setValueAtTime(1e-4, t);
          g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
          g.gain.exponentialRampToValueAtTime(1e-4, t + d);
          o.connect(fl);
          fl.connect(g);
          g.connect(this.musicG);
          o.start(t);
          o.stop(t + d + 0.05);
        };
        if (st === 0) {
          for (const n of chord) {
            mv(th.root + 12 + n, spb * 15.5, "sawtooth", 0.045, th.dark ? 700 : 1100);
            mv(th.root + 12 + n + 0.07, spb * 15.5, "sawtooth", 0.03, 900);
          }
        }
        if (th.bass) {
          if (th.drive) {
            if (st % 2 === 0) mv(th.root - 12 + chord[0], spb * 1.8, "sawtooth", 0.13, 500);
          } else if (st % 8 === 0) mv(th.root - 12 + chord[0], spb * 7.5, "sine", 0.2, 400);
        }
        if (th.arp && (!th.drive ? st % 2 === 0 : true) && (this.intensity > 0.15 || th.drive)) {
          const n = chord[(st >> (th.drive ? 0 : 1)) % chord.length] + (st % 8 > 3 ? 12 : 0);
          mv(th.root + 24 + n, spb * 1.6, "triangle", 0.05 + this.intensity * 0.03, 3e3);
        }
        const dr = th.drums * (0.4 + this.intensity * 0.8);
        if (dr > 0.1) {
          if (st % 4 === 0 && (th.drive || st % 8 === 0)) {
            const o = c.createOscillator(), g = c.createGain();
            o.frequency.setValueAtTime(130, t);
            o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
            g.gain.setValueAtTime(0.5 * Math.min(1, dr), t);
            g.gain.exponentialRampToValueAtTime(1e-3, t + 0.2);
            o.connect(g);
            g.connect(this.musicG);
            o.start(t);
            o.stop(t + 0.25);
          }
          if (st % 8 === 4) {
            const s2 = this.noiseSrc(false), f = c.createBiquadFilter(), g = c.createGain();
            f.type = "bandpass";
            f.frequency.value = 1800;
            g.gain.setValueAtTime(0.25 * Math.min(1, dr), t);
            g.gain.exponentialRampToValueAtTime(1e-3, t + 0.15);
            s2.connect(f);
            f.connect(g);
            g.connect(this.musicG);
            s2.start(t);
            s2.stop(t + 0.2);
          }
          if (st % 2 === 0 && dr > 0.4) {
            const s2 = this.noiseSrc(false), f = c.createBiquadFilter(), g = c.createGain();
            f.type = "highpass";
            f.frequency.value = 7e3;
            g.gain.setValueAtTime(0.06, t);
            g.gain.exponentialRampToValueAtTime(1e-3, t + 0.05);
            s2.connect(f);
            f.connect(g);
            g.connect(this.musicG);
            s2.start(t);
            s2.stop(t + 0.08);
          }
        }
        this.step16++;
        this.nextT += spb;
      }
    }
  };
  const Bus = { h: {}, on(e, f) {
    (this.h[e] ||= []).push(f);
  }, emit(e, ...a) {
    (this.h[e] || []).forEach((f) => f(...a));
  } };
  const Timers = {
    list: [],
    after(sec, fn, real) {
      this.list.push({ t: sec, fn, real });
    },
    update(dt, raw) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const x = this.list[i];
        x.t -= x.real ? raw : dt;
        if (x.t <= 0) {
          this.list.splice(i, 1);
          try {
            x.fn();
          } catch (e) {
            console.error(e);
          }
        }
      }
    }
  };
  function makeCanvas(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    draw(g, w, h);
    return c;
  }
  function canvasTex(w, h, draw, repeat) {
    const tx = new T.CanvasTexture(makeCanvas(w, h, draw));
    tx.colorSpace = T.SRGBColorSpace;
    if (repeat) {
      tx.wrapS = tx.wrapT = T.RepeatWrapping;
    }
    tx.anisotropy = 8;
    return tx;
  }
  const FX = {
    maxP: 6e3,
    n: 0,
    pos: null,
    vel: null,
    col: null,
    life: null,
    size: null,
    grav: null,
    pts: null,
    geo: null,
    tmpC: new C3(),
    rings: [],
    bolts: [],
    texts: [],
    fires: [],
    ghosts: [],
    shake: 0,
    flash: 0,
    speedLines: null,
    init(scene) {
      const N = this.maxP;
      this.pos = new Float32Array(N * 3);
      this.vel = new Float32Array(N * 3);
      this.col = new Float32Array(N * 4);
      this.life = new Float32Array(N * 2);
      this.size = new Float32Array(N);
      this.grav = new Float32Array(N);
      const g = this.geo = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(this.pos, 3));
      g.setAttribute("color", new T.BufferAttribute(this.col, 4));
      g.setAttribute("size", new T.BufferAttribute(this.size, 1));
      const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uScale: { value: 600 } },
        vertexShader: "attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*uScale/max(0.5,-mv.z); }",
        fragmentShader: "varying vec4 vC; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float a=smoothstep(0.5,0.0,r); gl_FragColor=vec4(vC.rgb*a*vC.a*1.6, a*vC.a); }"
      });
      this.mat = m;
      this.pts = new T.Points(g, m);
      this.pts.frustumCulled = false;
      scene.add(this.pts);
      const rg = new T.RingGeometry(0.85, 1, 48);
      rg.rotateX(-Math.PI / 2);
      for (let i = 0; i < 24; i++) {
        const mesh = new T.Mesh(rg, new T.MeshBasicMaterial({ color: 16777215, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
        mesh.visible = false;
        scene.add(mesh);
        this.rings.push({ mesh, t: 0, dur: 1, r: 1, active: false });
      }
      for (let i = 0; i < 40; i++) {
        const geo2 = new T.BufferGeometry();
        geo2.setAttribute("position", new T.BufferAttribute(new Float32Array(24 * 3), 3));
        const line = new T.Line(geo2, new T.LineBasicMaterial({ color: 16777215, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
        line.visible = false;
        line.frustumCulled = false;
        scene.add(line);
        this.bolts.push({ line, t: 0, dur: 0.2, active: false });
      }
      this.scene = scene;
      this.layer = document.getElementById("fxtext");
      this.slCanvas = document.getElementById("speedlines");
      this.slCtx = this.slCanvas.getContext("2d");
    },
    emit(x, y, z, vx, vy, vz, r, g, b, a, size, life, grav = 0) {
      if (this.n >= this.maxP) return;
      const i = this.n++, i3 = i * 3, i4 = i * 4;
      this.pos[i3] = x;
      this.pos[i3 + 1] = y;
      this.pos[i3 + 2] = z;
      this.vel[i3] = vx;
      this.vel[i3 + 1] = vy;
      this.vel[i3 + 2] = vz;
      this.col[i4] = r;
      this.col[i4 + 1] = g;
      this.col[i4 + 2] = b;
      this.col[i4 + 3] = a;
      this.size[i] = size;
      this.life[i * 2] = life;
      this.life[i * 2 + 1] = life;
      this.grav[i] = grav;
    },
    spark(p, color = 6737151, n = 12, spd = 6, size = 0.18, life = 0.5, grav = 8) {
      const c = this.tmpC.set(color);
      for (let i = 0; i < n; i++) {
        const a = rnd(0, TAU), b = rnd(-0.2, 1), s = rnd(0.3, 1) * spd;
        this.emit(p.x, p.y, p.z, Math.cos(a) * s, b * s, Math.sin(a) * s, c.r, c.g, c.b, 1, size * rnd(0.6, 1.4), life * rnd(0.6, 1.2), grav);
      }
    },
    burst(p, color, n, spd, size, life, up = 0) {
      const c = this.tmpC.set(color);
      for (let i = 0; i < n; i++) {
        const a = rnd(0, TAU), el2 = rnd(-1, 1), r = Math.sqrt(1 - el2 * el2), s = rnd(0.4, 1) * spd;
        this.emit(p.x, p.y, p.z, Math.cos(a) * r * s, el2 * s + up, Math.sin(a) * r * s, c.r, c.g, c.b, 1, size, life * rnd(0.7, 1.2), 0);
      }
    },
    trail(p, vel, color, size = 0.25, life = 0.35) {
      const c = this.tmpC.set(color);
      this.emit(p.x + rnd(-0.2, 0.2), p.y + rnd(0, 1.6), p.z + rnd(-0.2, 0.2), vel.x * -0.05 + rnd(-0.4, 0.4), rnd(-0.2, 0.4), vel.z * -0.05 + rnd(-0.4, 0.4), c.r, c.g, c.b, 0.9, size, life, 0);
    },
    smoke(p, n = 6, size = 1.2, color = 5592405, life = 1.5) {
      const c = this.tmpC.set(color);
      for (let i = 0; i < n; i++) this.emit(p.x + rnd(-1, 1), p.y, p.z + rnd(-1, 1), rnd(-1, 1), rnd(1, 3), rnd(-1, 1), c.r * 0.6, c.g * 0.6, c.b * 0.6, 0.35, size * rnd(0.7, 1.5), life * rnd(0.7, 1.3), -0.5);
    },
    debris(p, color = 8947848, n = 14) {
      const c = this.tmpC.set(color);
      for (let i = 0; i < n; i++) {
        const a = rnd(0, TAU), s = rnd(2, 9);
        this.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * s, rnd(2, 8), Math.sin(a) * s, c.r * 1.5, c.g * 1.5, c.b * 1.5, 0.9, rnd(0.15, 0.4), rnd(0.8, 1.6), 14);
      }
    },
    explosion(p, big = 1) {
      this.burst(p, 16755251, 50 * big, 14 * big, 0.5 * big, 0.8);
      this.burst(p, 16729105, 30 * big, 9 * big, 0.8 * big, 1.1);
      this.smoke(p, 12, 2.2 * big, 4473924, 2.5);
      this.ring(p, 16759637, 10 * big, 0.5);
      this.addShake(0.6 * big, p);
      this.flashScreen(0.25 * big);
      Snd.sfx("explosion");
    },
    ring(p, color, r, dur = 0.5, y = 0.2) {
      const o = this.rings.find((x) => !x.active) || this.rings[0];
      o.active = true;
      o.t = 0;
      o.dur = dur;
      o.r = r;
      o.mesh.visible = true;
      o.mesh.position.set(p.x, p.y + y, p.z);
      o.mesh.material.color.set(color);
    },
    bolt(a, b, color = 6737151, dur = 0.18, jag = 0.6) {
      const o = this.bolts.find((x) => !x.active);
      if (!o) return;
      o.active = true;
      o.t = 0;
      o.dur = dur;
      o.line.visible = true;
      o.line.material.color.set(color);
      const arr = o.line.geometry.attributes.position.array, n = 24, dir = new V3().subVectors(b, a), len = dir.length();
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1), j = i === 0 || i === n - 1 ? 0 : jag * Math.min(1, len / 30) * (1 + len * 0.02);
        arr[i * 3] = a.x + dir.x * f + rnd(-j, j);
        arr[i * 3 + 1] = a.y + dir.y * f + rnd(-j, j);
        arr[i * 3 + 2] = a.z + dir.z * f + rnd(-j, j);
      }
      o.line.geometry.attributes.position.needsUpdate = true;
    },
    text(p, str, color = "#fff", size = 22) {
      if (!this.layer) return;
      const el2 = document.createElement("div");
      el2.className = "ftxt";
      el2.textContent = str;
      el2.style.color = color;
      el2.style.fontSize = size + "px";
      this.layer.appendChild(el2);
      this.texts.push({ el: el2, p: p.clone(), t: 0, vy: 1.4 });
      if (this.texts.length > 24) {
        const o = this.texts.shift();
        o.el.remove();
      }
    },
    addShake(v, p) {
      let s = v * Settings.shake;
      if (p && G.player) {
        const d = p.distanceTo(G.player.pos);
        s *= clamp(1 - d / 80, 0, 1);
      }
      this.shake = Math.max(this.shake, s);
    },
    flashScreen(a) {
      if (Settings.flashing) this.flash = Math.max(this.flash, a);
    },
    fireAt(p, size = 1) {
      const f = { p: p.clone(), size, t: 0, on: true };
      this.fires.push(f);
      return f;
    },
    extinguishNear(p, r) {
      let c = 0;
      for (const f of this.fires) if (f.on && f.p.distanceTo(p) < r) {
        f.on = false;
        c++;
      }
      return c;
    },
    ghost(src, color = 6737151, life = 0.5) {
    },
    update(dt) {
      for (let i = 0; i < this.n; ) {
        const i3 = i * 3, l = this.life;
        l[i * 2] -= dt;
        if (l[i * 2] <= 0) {
          const last = --this.n;
          if (i !== last) {
            const L3 = last * 3, L4 = last * 4;
            for (let k = 0; k < 3; k++) {
              this.pos[i3 + k] = this.pos[L3 + k];
              this.vel[i3 + k] = this.vel[L3 + k];
            }
            for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[L4 + k];
            this.size[i] = this.size[last];
            this.life[i * 2] = this.life[last * 2];
            this.life[i * 2 + 1] = this.life[last * 2 + 1];
            this.grav[i] = this.grav[last];
          }
          continue;
        }
        this.vel[i3 + 1] -= this.grav[i] * dt;
        this.pos[i3] += this.vel[i3] * dt;
        this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
        this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
        if (this.pos[i3 + 1] < 0.02 && this.grav[i] > 0) {
          this.pos[i3 + 1] = 0.02;
          this.vel[i3 + 1] *= -0.3;
          this.vel[i3] *= 0.7;
          this.vel[i3 + 2] *= 0.7;
        }
        this.col[i * 4 + 3] = Math.min(1, this.life[i * 2] / this.life[i * 2 + 1] * 1.4) * (this.col[i * 4 + 3] > 0.3 && this.size[i] > 0.9 ? 1 : 1);
        i++;
      }
      this.geo.setDrawRange(0, this.n);
      for (const k of ["position", "color", "size"]) this.geo.attributes[k].needsUpdate = true;
      for (const r of this.rings) if (r.active) {
        r.t += dt;
        const f = r.t / r.dur;
        if (f >= 1) {
          r.active = false;
          r.mesh.visible = false;
          continue;
        }
        const s = r.r * (0.15 + f * 0.85);
        r.mesh.scale.set(s, 1, s);
        r.mesh.material.opacity = (1 - f) * 0.9;
      }
      for (const b of this.bolts) if (b.active) {
        b.t += dt;
        if (b.t >= b.dur) {
          b.active = false;
          b.line.visible = false;
        } else b.line.material.opacity = 1 - b.t / b.dur;
      }
      for (const f of this.fires) {
        if (!f.on) continue;
        f.t += dt;
        if (Math.random() < dt * 40 * f.size) this.emit(f.p.x + rnd(-0.6, 0.6) * f.size, f.p.y, f.p.z + rnd(-0.6, 0.6) * f.size, rnd(-0.3, 0.3), rnd(2, 4.5), rnd(-0.3, 0.3), 1, rnd(0.35, 0.65), 0.1, 0.9, 0.7 * f.size, rnd(0.5, 0.9), -0.5);
        if (Math.random() < dt * 8 * f.size) this.smoke(f.p.clone().add(new V3(0, 2, 0)), 1, 1.8 * f.size, 2236962, 2.4);
      }
      if (this.fires.length > 60) this.fires = this.fires.filter((f) => f.on);
      this.shake = Math.max(0, this.shake - dt * 2.5);
      this.flash = Math.max(0, this.flash - dt * 1.8);
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const o = this.texts[i];
        o.t += dt;
        o.p.y += o.vy * dt;
        if (o.t > 1.1) {
          o.el.remove();
          this.texts.splice(i, 1);
          continue;
        }
        const v = o.p.clone().project(G.camera);
        if (v.z > 1) {
          o.el.style.display = "none";
          continue;
        }
        o.el.style.display = "block";
        o.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px,${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`;
        o.el.style.opacity = String(1 - o.t / 1.1);
      }
    },
    drawSpeedLines(speedN, time) {
      const c = this.slCanvas, g = this.slCtx;
      const w = c.width = innerWidth, h = c.height = innerHeight;
      g.clearRect(0, 0, w, h);
      const k = (speedN - 0.35) / 0.65 * Settings.motion;
      if (k <= 0) return;
      const cx = w / 2, cy = h / 2, n = Math.floor(30 + k * 70);
      g.lineCap = "round";
      for (let i = 0; i < n; i++) {
        const a = (i * 2.399963 + time * 0.3 * (i % 3)) % TAU, r0 = 0.35 + (i * 0.618 + time * (1 + i % 5 * 0.4)) % 1 * 0.7, r1 = r0 + 0.05 + k * 0.22;
        const d = Math.max(w, h) * 0.55;
        g.strokeStyle = `rgba(190,235,255,${0.05 + k * 0.16 * (i % 4) / 3})`;
        g.lineWidth = 1 + i % 3;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * d * r0, cy + Math.sin(a) * d * r0);
        g.lineTo(cx + Math.cos(a) * d * r1, cy + Math.sin(a) * d * r1);
        g.stroke();
      }
    }
  };
  const BS = 120;
  const NB = 24;
  const HALFW = NB * BS / 2;
  const bc = (i) => (i - NB / 2 + 0.5) * BS;
  const bidx = (v) => Math.floor(v / BS + NB / 2);
  const DISTRICTS = {
    downtown: { name: "Downtown", col: "#5b6b86" },
    old: { name: "Old Meridian", col: "#8a6a4f" },
    industrial: { name: "Industrial District", col: "#6e6a58" },
    harbor: { name: "Harbor District", col: "#4f7288" },
    heights: { name: "The Heights", col: "#4d7a4a" },
    park: { name: "Central Park", col: "#3f8a45" },
    horizon: { name: "Horizon District", col: "#6fb5c8" },
    water: { name: "Meridian Bay", col: "#1c4a66" },
    underground: { name: "Underground Network", col: "#555" }
  };
  function districtOf(i, j) {
    if (i === 19) return "water";
    if (i >= 20 && j >= 15) return "water";
    if (i >= 11 && j >= 22) return "water";
    if (i >= 8 && i <= 14 && j >= 2 && j <= 8) return "park";
    if (i >= 15 && j <= 2 || i >= 20 && j <= 11) return "heights";
    if (i >= 15 && i <= 18 && j >= 3 && j <= 11) return "horizon";
    if (i <= 10 && j >= 17) return "industrial";
    if (i >= 11 && j >= 16) return "harbor";
    if (i <= 8 && j >= 9) return "old";
    if (i <= 7 && j <= 8) return "old";
    if (i >= 20 && j >= 12 && j <= 14) return "harbor";
    if (i >= 9 && i <= 18 && j >= 9 && j <= 15) return "downtown";
    return i < 9 ? "old" : "downtown";
  }
  const PARK_RECT = { x0: (8 - 12) * BS + 12, z0: (2 - 12) * BS + 12, x1: (15 - 12) * BS - 12, z1: (9 - 12) * BS - 12 };
  const LAKE = { x: -60, z: -780, rx: 130, rz: 85 };
  const BRIDGE_Z = [-840, -360, 0, 360];
  const RIVER = { x0: 852, x1: 948 };
  const UNI = { uNight: { value: 0 }, uRuin: { value: 0 }, uTime: { value: 0 }, uGlitch: { value: 0 }, uTint: { value: new C3(1, 1, 1) }, uWet: { value: 0 }, uParkRect: { value: new T.Vector4(PARK_RECT.x0, PARK_RECT.z0, PARK_RECT.x1, PARK_RECT.z1) }, uBlockMap: { value: null }, uLake: { value: new T.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) } };
  function heightsMask(x, z) {
    const a = smooth(sat((x - 330) / 120)) * smooth(sat((-1040 - z) / 120));
    const b = smooth(sat((x - 880) / 120)) * smooth(sat((-z + 0) / 120));
    return Math.max(a, b);
  }
  function hillH(x, z) {
    const m = heightsMask(x, z);
    if (m <= 0) return 0;
    const e = 14 + 0.05 * Math.max(0, -z - 900) + 0.035 * Math.max(0, x - 900) + 8 * Math.sin(x * 0.011) * Math.cos(z * 0.013) + 5 * Math.sin(x * 0.027 + z * 0.021);
    return m * Math.max(0, e);
  }
  function groundHeight(x, z) {
    if (x > 4e3 || x < -4e3 || z > 4e3) return 0;
    return hillH(x, z);
  }
  function onBridge(x, z) {
    if (x < RIVER.x0 - 30 || x > RIVER.x1 + 30) return false;
    for (const bz of BRIDGE_Z) if (Math.abs(z - bz) < 13) return true;
    return false;
  }
  function waterAt(x, z) {
    if (Math.abs(x) > 3e3 || z > 3e3) return false;
    if (x > RIVER.x0 && x < RIVER.x1 && !onBridge(x, z)) return true;
    if (x > 960 && z > 360 && !onBridge(x, z)) {
      return true;
    }
    if (z > 1200 && x > -120) return true;
    const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz;
    if (dx * dx + dz * dz < 1) return true;
    return false;
  }
  const Col = {
    cell: 40,
    map: /* @__PURE__ */ new Map(),
    all: [],
    stamp: 1,
    key(cx, cz) {
      return (cx + 1024) * 2048 + (cz + 1024);
    },
    add(b) {
      b.id = this.all.length;
      b.q = 0;
      if (b.dead === void 0) b.dead = false;
      this.all.push(b);
      const c = this.cell, x0 = Math.floor(b.x0 / c), x1 = Math.floor(b.x1 / c), z0 = Math.floor(b.z0 / c), z1 = Math.floor(b.z1 / c);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
        const k = this.key(cx, cz);
        let l = this.map.get(k);
        if (!l) {
          l = [];
          this.map.set(k, l);
        }
        l.push(b);
      }
      return b;
    },
    box(cx, cz, w, d, y0, y1, extra) {
      return this.add(Object.assign({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1 }, extra));
    },
    near(x, z, r, out) {
      out.length = 0;
      this.stamp++;
      const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
        const l = this.map.get(this.key(cx, cz));
        if (!l) continue;
        for (let i = 0; i < l.length; i++) {
          const b = l[i];
          if (b.q !== this.stamp && !b.dead) {
            b.q = this.stamp;
            out.push(b);
          }
        }
      }
      return out;
    },
    tmp: [],
    // highest standable surface below y+step at (x,z)
    groundAt(x, z, y, r = 0.3, step = 0.7) {
      let g = groundHeight(x, z);
      const l = this.near(x, z, r + 1, this.tmp);
      for (let i = 0; i < l.length; i++) {
        const b = l[i];
        if (b.phase && b.phaseActive) continue;
        if (b.noStand) continue;
        if (x > b.x0 - r * 0.4 && x < b.x1 + r * 0.4 && z > b.z0 - r * 0.4 && z < b.z1 + r * 0.4 && b.y1 <= y + step && b.y1 > g) g = b.y1;
      }
      return g;
    },
    // ceiling above head
    ceilingAt(x, z, y, h, r = 0.3) {
      let c = 1e9;
      const l = this.near(x, z, r + 1, this.tmp);
      for (let i = 0; i < l.length; i++) {
        const b = l[i];
        if (b.noStand || b.phase && b.phaseActive) continue;
        if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y0 > y + h * 0.5 && b.y0 < c && b.y0 > 0.5) c = b.y0;
      }
      return c;
    },
    // push circle (x,z,r) out of boxes overlapping vertical range [y, y+h]; returns {hit, nx, nz, box}
    resolve(p, r, h, step = 0.55, phase = false) {
      const res = { hit: false, nx: 0, nz: 0, box: null };
      const l = this.near(p.x, p.z, r + 2, this.tmp);
      for (let i = 0; i < l.length; i++) {
        const b = l[i];
        if (b.noBlock || phase && !b.solid || b.phase && b.phaseActive) continue;
        if (p.y + h < b.y0 + 0.05 || p.y > b.y1 - step) continue;
        const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
        let dx = p.x - cx, dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          dx /= d;
          dz /= d;
          p.x = cx + dx * r;
          p.z = cz + dz * r;
          res.nx = dx;
          res.nz = dz;
        } else {
          const a = p.x - b.x0, bb = b.x1 - p.x, c = p.z - b.z0, dd = b.z1 - p.z, m = Math.min(a, bb, c, dd);
          if (m === a) {
            p.x = b.x0 - r;
            res.nx = -1;
            res.nz = 0;
          } else if (m === bb) {
            p.x = b.x1 + r;
            res.nx = 1;
            res.nz = 0;
          } else if (m === c) {
            p.z = b.z0 - r;
            res.nx = 0;
            res.nz = -1;
          } else {
            p.z = b.z1 + r;
            res.nx = 0;
            res.nz = 1;
          }
        }
        res.hit = true;
        res.box = b;
      }
      return res;
    },
    // segment raycast vs boxes (returns distance or -1)
    ray(ox, oy, oz, dx, dy, dz, maxT, ignoreFn) {
      let best = maxT + 1;
      const step = this.cell * 0.9, n = Math.ceil(maxT / step);
      this.stamp++;
      const stamp = this.stamp;
      for (let s = 0; s <= n; s++) {
        const t = Math.min(maxT, s * step), px = ox + dx * t, pz = oz + dz * t, cx = Math.floor(px / this.cell), cz = Math.floor(pz / this.cell);
        for (let ax = cx - 1; ax <= cx + 1; ax++) for (let az = cz - 1; az <= cz + 1; az++) {
          const l = this.map.get(this.key(ax, az));
          if (!l) continue;
          for (let i = 0; i < l.length; i++) {
            const b = l[i];
            if (b.q === stamp || b.dead || b.noBlock) continue;
            b.q = stamp;
            if (ignoreFn && ignoreFn(b)) continue;
            let t0 = 0, t1 = best;
            for (let a = 0; a < 3; a++) {
              const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz, mn = a === 0 ? b.x0 : a === 1 ? b.y0 : b.z0, mx = a === 0 ? b.x1 : a === 1 ? b.y1 : b.z1;
              if (Math.abs(d) < 1e-9) {
                if (o < mn || o > mx) {
                  t0 = 1e9;
                  break;
                }
              } else {
                let a1 = (mn - o) / d, a2 = (mx - o) / d;
                if (a1 > a2) {
                  const q = a1;
                  a1 = a2;
                  a2 = q;
                }
                t0 = Math.max(t0, a1);
                t1 = Math.min(t1, a2);
                if (t0 > t1) break;
              }
            }
            if (t0 <= t1 && t0 < best && t0 >= 0) best = t0;
          }
        }
      }
      return best <= maxT ? best : -1;
    }
  };
  const World = {
    group: null,
    cityGroup: null,
    pois: {},
    sunDir: new V3(0.4, 0.8, 0.3),
    hour: 19.5,
    timeRate: 0.02,
    weather: 0,
    weatherT: 0,
    lightningT: 8,
    flash: 0,
    targetWeather: 0,
    rainLines: null,
    skyMesh: null,
    sun: null,
    hemi: null,
    playerLight: null,
    water: [],
    envT: 99,
    envScene: null,
    dimension: "city",
    stormLock: false,
    interiorGroup: null,
    init(renderer, scene, camera) {
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.group = new T.Group();
      scene.add(this.group);
      this.cityGroup = new T.Group();
      scene.add(this.cityGroup);
      scene.fog = new T.FogExp2(8952234, 7e-4);
      this.hemi = new T.HemisphereLight(10470399, 2763312, 0.9);
      scene.add(this.hemi);
      this.sun = new T.DirectionalLight(16773853, 3);
      this.sun.castShadow = Settings.shadows;
      scene.add(this.sun);
      scene.add(this.sun.target);
      const sc = this.sun.shadow.camera;
      sc.left = -90;
      sc.right = 90;
      sc.top = 90;
      sc.bottom = -90;
      sc.near = 10;
      sc.far = 600;
      this.sun.shadow.bias = -4e-4;
      this.sun.shadow.normalBias = 0.6;
      this.playerLight = new T.PointLight(6737151, 0, 18, 2);
      scene.add(this.playerLight);
      this.buildSky();
      this.buildGround();
      this.buildWater();
      this.buildRain();
      this.buildMountains();
      this.pmrem = new T.PMREMGenerator(renderer);
      this.updateEnv(true);
      this.setQuality(Settings.quality);
    },
    buildSky() {
      const m = new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uTop: { value: new C3(0.1, 0.3, 0.8) }, uHor: { value: new C3(0.6, 0.75, 0.95) }, uSun: { value: new V3(0, 1, 0) }, uNight: UNI.uNight, uTime: UNI.uTime, uCloud: { value: 0.3 }, uFlash: { value: 0 }, uSunCol: { value: new C3(1, 0.9, 0.7) }, uRuin: UNI.uRuin, uTint: UNI.uTint, uField: { value: 0 } },
        vertexShader: "varying vec3 vD; void main(){ vD=normalize(position); vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_Position.z=gl_Position.w*0.99999; }",
        fragmentShader: `varying vec3 vD; uniform vec3 uTop,uHor,uSun,uSunCol,uTint; uniform float uNight,uTime,uCloud,uFlash,uRuin,uField;
      float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p*=2.03;a*=.5;}return s;}
      void main(){
        vec3 d=normalize(vD); float e=d.y; float t=pow(sat(1.-max(e,0.)),2.2);
        vec3 col=mix(uTop,uHor,t);
        float sd=max(dot(d,uSun),0.); col+=uSunCol*(pow(sd,900.)*6.+pow(sd,24.)*0.35+pow(sd,4.)*0.12)*(1.-uNight*0.8);
        // moon
        vec3 md=normalize(vec3(-uSun.x,abs(uSun.y)*0.6+0.35,-uSun.z)); float mm=max(dot(d,md),0.); col+=vec3(0.75,0.82,1.)*(smoothstep(0.9993,0.9997,mm)*1.5+pow(mm,60.)*0.1)*uNight;
        // stars
        if(e>0.){ vec2 sp=d.xz/(e+0.35)*140.; vec2 ip=floor(sp); float r=h21(ip); float s=step(0.985,r)*smoothstep(0.5,0.,length(fract(sp)-0.5)); col+=vec3(s)*uNight*(0.5+0.5*sin(uTime*2.+r*50.))*(0.8+uField*2.); }
        // clouds
        if(e>0.01){ vec2 cp=d.xz/(e+0.12)*1.3+vec2(uTime*0.01,uTime*0.004); float c=fbm(cp); c=smoothstep(0.55-uCloud*0.35,0.95-uCloud*0.2,c)*smoothstep(0.0,0.15,e);
          vec3 cc=mix(vec3(1.),vec3(0.28,0.3,0.36),uCloud*0.9); cc*=mix(vec3(1.),uHor*1.5+0.2,0.35); cc=mix(cc,cc*0.15+uHor*0.2,uNight); cc+=uSunCol*pow(sd,6.)*0.4*(1.-uNight);
          col=mix(col,cc,c*(0.5+uCloud*0.5)); }
        col+=vec3(0.7,0.8,1.)*uFlash;
        col=mix(col,vec3(dot(col,vec3(0.33)))*vec3(1.1,0.6,0.5),uRuin*0.75);
        col*=uTint;
        gl_FragColor=vec4(col,1.);
      }`.replace(/sat\(/g, "clamp01(")
      });
      m.fragmentShader = "float clamp01(float x){return clamp(x,0.,1.);}\n" + m.fragmentShader;
      this.skyMesh = new T.Mesh(new T.SphereGeometry(1, 32, 16), m);
      this.skyMesh.scale.setScalar(4e3);
      this.skyMesh.renderOrder = -10;
      this.skyMesh.frustumCulled = false;
      this.scene.add(this.skyMesh);
      this.skyMat = m;
    },
    buildGround() {
      const data = new Uint8Array(32 * 32 * 4), cols = { downtown: [105, 108, 114], old: [96, 88, 80], industrial: [78, 78, 70], harbor: [96, 104, 112], heights: [40, 82, 38], park: [36, 88, 40], horizon: [128, 134, 140], water: [30, 70, 90] };
      for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
        const d = districtOf(clamp(i, 0, 23), clamp(j, 0, 23));
        const c = cols[d];
        const k = (j * 32 + i) * 4;
        data[k] = c[0];
        data[k + 1] = c[1];
        data[k + 2] = c[2];
        data[k + 3] = d === "park" || d === "heights" ? 255 : 0;
      }
      const tex = new T.DataTexture(data, 32, 32, T.RGBAFormat);
      tex.magFilter = T.NearestFilter;
      tex.minFilter = T.NearestFilter;
      tex.colorSpace = T.SRGBColorSpace;
      tex.needsUpdate = true;
      UNI.uBlockMap.value = tex;
      const segs = 150, size = 3600;
      const geo2 = new T.PlaneGeometry(size, size, segs, segs);
      geo2.rotateX(-Math.PI / 2);
      const p = geo2.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)));
      geo2.computeVertexNormals();
      const mat = new T.MeshStandardMaterial({ color: 16777215, roughness: 0.92, metalness: 0 });
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { uBlockMap: UNI.uBlockMap, uParkRect: UNI.uParkRect, uWet: UNI.uWet, uTint: UNI.uTint, uRuin: UNI.uRuin, uLake: UNI.uLake, uNight: UNI.uNight });
        sh.vertexShader = "varying vec3 vWP;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz;");
        sh.fragmentShader = `varying vec3 vWP; uniform sampler2D uBlockMap; uniform vec4 uParkRect; uniform vec4 uLake; uniform float uWet,uRuin,uNight; uniform vec3 uTint;
      float gh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}
      ` + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      float gRough=0.92; float gGlow=0.; float gPud=0.;
      {
        vec2 p=vWP.xz; vec2 cell=floor(p/120.); vec2 loc=p-cell*120.; float rx=min(loc.x,120.-loc.x), rz=min(loc.y,120.-loc.y);
        vec2 bi=cell+12.; vec4 bm=texture2D(uBlockMap,(bi+0.5)/32.); vec3 lot=bm.rgb;
        bool inPark = p.x>uParkRect.x && p.x<uParkRect.z && p.y>uParkRect.y && p.y<uParkRect.w;
        bool roadX=rx<12.; bool roadZ=rz<12.;
        float nz=gn(p*0.4)*0.5+gn(p*2.3)*0.3+gn(p*9.)*0.2;
        vec3 col;
        if(inPark || vWP.y>1.5 && false){ col=vec3(0.07,0.26,0.07)*(0.7+nz*0.6); float path=0.;
          float c1=abs(p.y-(-780.+170.*sin(p.x*0.012)))-2.4; float c2=abs(p.x-(-60.+190.*sin(p.y*0.011)))-2.4; float c3=abs(length(p-vec2(-60.,-780.))-165.)-2.2;
          path=1.-smoothstep(0.,0.9,min(min(c1,c2),c3)); col=mix(col,vec3(0.55,0.5,0.42)*(0.8+nz*0.3),path);
          vec2 lq=(p-uLake.xy)/uLake.zw; float lr=length(lq); col=mix(col,vec3(0.6,0.55,0.4),smoothstep(1.25,1.0,lr)*smoothstep(0.9,1.0,lr)); gRough=0.95; }
        else if(roadX||roadZ){
          col=vec3(0.07,0.072,0.08)*(0.8+nz*0.5); gRough=0.62;
          { float grain=gn(p*21.)*0.5+gn(p*53.)*0.5; col*=0.86+grain*0.3;
            float dcl=roadX&&!roadZ?rx:(roadZ&&!roadX?rz:99.);
            float wear=exp(-pow((dcl-3.)/1.7,2.))+exp(-pow((dcl-9.)/1.7,2.)); col*=1.-0.16*wear; gRough-=0.14*wear;
            float pch=smoothstep(0.7,0.74,gn(p*0.11+3.7)); col*=1.-0.12*pch; gRough+=0.1*pch;
            float crk=1.-smoothstep(0.0,0.035,abs(gn(p*0.55)-0.5)); crk*=smoothstep(0.35,0.7,gn(p*0.05)); col*=1.-0.55*crk;
            float oil=smoothstep(0.62,0.72,gn(p*0.32+11.)); col*=1.-0.18*oil*step(dcl,10.); gRough-=0.2*oil;
            float pud=smoothstep(0.5,0.62,gn(p*0.045)*0.55+gn(p*0.16)*0.45); gPud=pud; }
          float ax=rx, az=rz; // distances from centre lines
          if(roadX && !roadZ){ float dsh=step(fract(p.y/7.),0.55); if(ax<0.35||(ax>0.55&&ax<0.9)) col=vec3(0.75,0.6,0.1); if(ax>5.8&&ax<6.1) col=mix(col,vec3(0.75),dsh); if(ax>11.0&&ax<11.35) col=vec3(0.7); }
          else if(roadZ && !roadX){ float dsh=step(fract(p.x/7.),0.55); if(az<0.35||(az>0.55&&az<0.9)) col=vec3(0.75,0.6,0.1); if(az>5.8&&az<6.1) col=mix(col,vec3(0.75),dsh); if(az>11.0&&az<11.35) col=vec3(0.7); }
          else { // intersection: zebra crossings
            float zx=step(fract(p.x/1.4),0.55), zz=step(fract(p.y/1.4),0.55);
            if(rz>8.6 && rx<10.) col=mix(col,vec3(0.78),zx); if(rx>8.6 && rz<10.) col=mix(col,vec3(0.78),zz); gRough=0.7; }
          if(vWP.y>3.0) col*=0.9;
        } else {
          bool sw = rx<15.6||rz<15.6; col = bm.a>0.5? vec3(0.07,0.26,0.07)*(0.7+nz*0.6) : lot*0.55*(0.8+nz*0.4);
          if(sw){ col=vec3(0.42,0.42,0.43)*(0.85+nz*0.3); float jx=step(fract(p.x/3.),0.03)+step(fract(p.y/3.),0.03); col*=1.-0.15*jx; gRough=0.8; if(rx<12.5||rz<12.5) col*=0.75; }
        }
        // wet / ruin
        col*=mix(1.,0.78,uWet)*(1.-0.35*gPud*uWet); gRough=mix(gRough,min(gRough,0.2),uWet*(0.35+0.65*gn(p*0.08))); gRough=mix(gRough,0.03,gPud*uWet);
        col=mix(col,vec3(dot(col,vec3(0.33)))*vec3(0.8,0.55,0.5),uRuin*0.8)*uTint;
        diffuseColor.rgb=col;
      }`).replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor=gRough;");
      };
      this.ground = new T.Mesh(geo2, mat);
      this.ground.receiveShadow = true;
      this.group.add(this.ground);
    },
    buildWater() {
      const c = makeCanvas(256, 256, (g, w, h) => {
        const im = g.createImageData(w, h);
        const hf = new Float32Array(w * h);
        for (let o = 0; o < 4; o++) {
          const f = 2 << o, ph = Math.random() * 6;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hf[y * w + x] += Math.sin(x / w * TAU * f + ph + Math.sin(y / h * TAU * f * 0.5) * 2) * Math.cos(y / h * TAU * (f + 1) + ph) / (1 + o);
        }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const l = hf[y * w + (x - 1 + w) % w], r = hf[y * w + (x + 1) % w], u = hf[(y - 1 + h) % h * w + x], d = hf[(y + 1) % h * w + x];
          const k = (y * w + x) * 4;
          im.data[k] = 128 + (l - r) * 40;
          im.data[k + 1] = 128 + (u - d) * 40;
          im.data[k + 2] = 255;
          im.data[k + 3] = 255;
        }
        g.putImageData(im, 0, 0);
      });
      const nm = new T.CanvasTexture(c);
      nm.wrapS = nm.wrapT = T.RepeatWrapping;
      nm.repeat.set(60, 60);
      this.waterNormal = nm;
      const mat = new T.MeshStandardMaterial({ color: 668487, roughness: 0.06, metalness: 0.4, normalMap: nm, normalScale: new T.Vector2(0.6, 0.6), transparent: true, opacity: 0.93, envMapIntensity: 1.4 });
      const mk = (x0, z0, x1, z1) => {
        const m = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), mat);
        m.rotation.x = -Math.PI / 2;
        m.position.set((x0 + x1) / 2, 0.06, (z0 + z1) / 2);
        this.group.add(m);
        return m;
      };
      mk(RIVER.x0, -1700, RIVER.x1, 1700);
      mk(948, 360, 1800, 1800);
      mk(-120, 1200, 1800, 1800);
      const lake = new T.Mesh(new T.CircleGeometry(1, 48), mat);
      lake.rotation.x = -Math.PI / 2;
      lake.scale.set(LAKE.rx, LAKE.rz, 1);
      lake.position.set(LAKE.x, 0.06, LAKE.z);
      this.group.add(lake);
      this.waterMat = mat;
    },
    buildMountains() {
      const g = new T.RingGeometry(1750, 3300, 96, 8, 0, TAU);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), f = (r - 1750) / 1550;
        const a = Math.atan2(z, x);
        p.setY(i, (Math.sin(a * 7) * 90 + Math.sin(a * 17 + 1) * 50 + Math.sin(a * 3) * 120 + 160) * Math.sin(Math.min(1, f * 2.2) * Math.PI * 0.5) * (f < 0.1 ? f * 10 : 1) - 8);
      }
      g.computeVertexNormals();
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 2898485, roughness: 1, flatShading: true }));
      this.mountains = m;
      this.group.add(m);
    },
    buildRain() {
      const N = 3500, pos = new Float32Array(N * 6);
      for (let i = 0; i < N; i++) {
        const x = rnd(-40, 40), y = rnd(0, 40), z = rnd(-40, 40);
        pos.set([x, y, z, x, y - 1.2, z], i * 6);
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(pos, 3));
      this.rainLines = new T.LineSegments(g, new T.LineBasicMaterial({ color: 11191517, transparent: true, opacity: 0.35, depthWrite: false }));
      this.rainLines.frustumCulled = false;
      this.rainLines.visible = false;
      this.scene.add(this.rainLines);
    },
    setQuality(q) {
      Settings.quality = q;
      const r = this.renderer;
      const pr = Math.min(window.devicePixelRatio || 1, q === "ultra" ? 2 : q === "high" ? 1.5 : q === "medium" ? 1 : 0.75) * (Settings.scale || 1);
      r.setPixelRatio(pr);
      const sz = q === "ultra" ? 4096 : q === "high" ? 2048 : 1024;
      this.sun.shadow.mapSize.set(sz, sz);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
      this.sun.castShadow = Settings.shadows && q !== "low";
      r.shadowMap.enabled = this.sun.castShadow;
      this.drawScale = q === "low" ? 0.6 : q === "medium" ? 0.8 : 1;
      if (Game.composer) Game.resize();
    },
    // --- sky colours across the day ---
    KEYS: [
      { h: 0, top: [0.012, 0.02, 0.07], hor: [0.04, 0.06, 0.14], sun: 0, amb: 0.38, fog: [0.03, 0.05, 0.1] },
      { h: 4.8, top: [0.015, 0.03, 0.09], hor: [0.06, 0.08, 0.17], sun: 0, amb: 0.4, fog: [0.05, 0.07, 0.14] },
      { h: 6.1, top: [0.2, 0.28, 0.55], hor: [1, 0.5, 0.28], sun: 1.4, amb: 0.7, fog: [0.7, 0.5, 0.42] },
      { h: 8, top: [0.12, 0.35, 0.8], hor: [0.62, 0.78, 0.95], sun: 3.1, amb: 0.95, fog: [0.6, 0.72, 0.85] },
      { h: 13, top: [0.1, 0.32, 0.85], hor: [0.55, 0.75, 0.98], sun: 3.5, amb: 1, fog: [0.58, 0.72, 0.88] },
      { h: 17, top: [0.13, 0.3, 0.72], hor: [0.8, 0.72, 0.65], sun: 3, amb: 0.9, fog: [0.7, 0.66, 0.62] },
      { h: 18.4, top: [0.18, 0.18, 0.42], hor: [1, 0.38, 0.18], sun: 1.2, amb: 0.65, fog: [0.7, 0.42, 0.32] },
      { h: 19.8, top: [0.03, 0.05, 0.14], hor: [0.14, 0.12, 0.25], sun: 0, amb: 0.42, fog: [0.1, 0.1, 0.2] },
      { h: 24, top: [0.012, 0.02, 0.07], hor: [0.04, 0.06, 0.14], sun: 0, amb: 0.38, fog: [0.03, 0.05, 0.1] }
    ],
    sample(h) {
      const K = this.KEYS;
      let a = K[0], b = K[1];
      for (let i = 0; i < K.length - 1; i++) if (h >= K[i].h && h <= K[i + 1].h) {
        a = K[i];
        b = K[i + 1];
        break;
      }
      const t = (h - a.h) / Math.max(1e-4, b.h - a.h), l = (x, y) => x.map((v, i) => lerp(v, y[i], t));
      return { top: l(a.top, b.top), hor: l(a.hor, b.hor), sun: lerp(a.sun, b.sun, t), amb: lerp(a.amb, b.amb, t), fog: l(a.fog, b.fog) };
    },
    setTime(h) {
      this.hour = (h % 24 + 24) % 24;
      this.envT = 99;
    },
    setWeather(w, instant) {
      this.targetWeather = w;
      if (instant) this.weather = w;
    },
    updateEnv(force) {
      if (!force && this.envT < 12) return;
      this.envT = 0;
      if (!this.pmrem) return;
      const s = new T.Scene();
      const sky = new T.Mesh(this.skyMesh.geometry, this.skyMat);
      sky.scale.setScalar(50);
      s.add(sky);
      const rt = this.pmrem.fromScene(s, 0.02, 0.1, 1e3);
      if (this.envRT) this.envRT.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = this.envInt || 0.8;
    },
    setDimension(name) {
      this.dimension = name;
      const ruin = name === "ruin", alt = name === "alt", field = name === "field";
      UNI.uRuin.value = ruin ? 1 : 0;
      UNI.uGlitch.value = alt ? 1 : 0;
      UNI.uTint.value.set(alt ? 0.8 : field ? 0.6 : 1, alt ? 0.55 : field ? 0.5 : 1, alt ? 1.25 : field ? 1.3 : 1);
      this.skyMat.uniforms.uField.value = field ? 1 : 0;
      City.setRuin(ruin);
      this.envT = 99;
      G.dimension = name;
      if (ruin) {
        this.setTime(17.8);
        this.setWeather(1, true);
      }
      if (alt) {
        this.setTime(22.5);
        this.setWeather(0, true);
      }
      if (field) {
        this.setTime(2);
        this.setWeather(0, true);
      }
    },
    update(dt, cam, player) {
      UNI.uTime.value += dt;
      this.waterNormal.offset.x += dt * 4e-3;
      this.waterNormal.offset.y += dt * 25e-4;
      if (!this.freezeTime && G.state !== "menu") this.hour = (this.hour + this.timeRate * dt) % 24;
      else if (G.state === "menu") this.hour = (this.hour + this.timeRate * 0.5 * dt) % 24;
      this.envT += dt;
      this.weatherT -= dt;
      if (this.weatherT <= 0 && !this.stormLock && G.state === "play" && !G.interior) {
        this.weatherT = rnd(90, 240);
        this.targetWeather = pick([0, 0, 1, 2, 3, 0, 1]);
      }
      this.weather = damp(this.weather, this.targetWeather, 0.35, dt);
      const sm = this.sample(this.hour), wc = sat(this.weather / 3) * 0.8 + (this.weather > 0.5 ? 0.15 : 0), cloud = clamp(this.weather / 2, 0, 1), rain = sat((this.weather - 1.2) / 1.2);
      const grey = (a, k) => {
        const m = (a[0] + a[1] + a[2]) / 3 * 0.8;
        return [lerp(a[0], m, k), lerp(a[1], m, k), lerp(a[2], m, k)];
      };
      const top = grey(sm.top, wc).map((v) => v * (1 - wc * 0.3)), hor = grey(sm.hor, wc).map((v) => v * (1 - wc * 0.25)), fog = grey(sm.fog, wc).map((v) => v * (1 - wc * 0.25));
      const u = this.skyMat.uniforms;
      u.uTop.value.setRGB(...top);
      u.uHor.value.setRGB(...hor);
      u.uCloud.value = clamp(0.25 + cloud * 0.7, 0, 1);
      const ang = (this.hour - 6) / 12 * Math.PI, el2 = Math.sin(ang);
      const az = 0.6;
      const sx = Math.cos(ang) * Math.cos(az), sz = Math.cos(ang) * Math.sin(az);
      this.sunDir.set(sx, Math.max(el2, -0.3), sz).normalize();
      if (this.hour < 6 || this.hour > 18) this.sunDir.set(-sx * 0.5 + 0.3, 0.7, -sz * 0.5 + 0.2).normalize();
      u.uSun.value.copy(this.sunDir);
      const night = sat((-el2 + 0.05) * 6 + (this.hour < 6 || this.hour > 18 ? 1 : 0));
      UNI.uNight.value = night;
      u.uNight.value = night;
      u.uSunCol.value.setRGB(1, lerp(0.55, 0.95, sat(el2 * 2)), lerp(0.3, 0.85, sat(el2 * 2.2)));
      const isNight = night > 0.5;
      this.sun.color.copy(isNight ? new C3(0.45, 0.55, 0.95) : new C3(1, lerp(0.62, 0.95, sat(el2 * 2)), lerp(0.4, 0.88, sat(el2 * 2))));
      this.sun.intensity = (isNight ? 0.95 : sm.sun) * (1 - wc * 0.65) * (this.dimension === "field" ? 0.5 : 1);
      this.hemi.intensity = sm.amb * (this.interiorGroup ? 0.2 : 1) * (1 - wc * 0.1) * 1.1;
      this.hemi.color.setRGB(top[0] * 2 + 0.1, top[1] * 2 + 0.1, top[2] * 2 + 0.15);
      this.hemi.groundColor.setRGB(0.12, 0.12, 0.14);
      const fogc = new C3(fog[0], fog[1], fog[2]);
      this.scene.fog.color.copy(fogc);
      this.scene.fog.density = (55e-5 + wc * 16e-4 + night * 3e-4) * (this.dimension === "ruin" ? 2.2 : 1) * (this.interiorGroup ? 0.2 : 1);
      this.scene.background = null;
      this.skyMesh.position.copy(cam.position);
      if (this.weather > 2.2 && !this.interiorGroup) {
        this.lightningT -= dt;
        if (this.lightningT <= 0) {
          this.lightningT = rnd(3, 11);
          this.strike(player);
        }
      }
      this.flash = Math.max(0, this.flash - dt * 3.2);
      u.uFlash.value = this.flash * 0.9;
      this.hemi.intensity += this.flash * 3;
      UNI.uWet.value = damp(UNI.uWet.value, rain > 0.1 ? 1 : 0, 0.08, dt);
      this.rainLines.visible = rain > 0.05 && !this.interiorGroup;
      if (this.rainLines.visible) {
        this.rainLines.material.opacity = 0.15 + rain * 0.3;
        const p = this.rainLines.geometry.attributes.position.array, sp = (40 + rain * 20) * dt, wind = 6 * dt;
        for (let i = 0; i < p.length; i += 6) {
          p[i + 1] -= sp;
          p[i + 4] -= sp;
          p[i] -= wind;
          p[i + 3] -= wind;
          if (p[i + 1] < -2) {
            const x = rnd(-40, 40), z = rnd(-40, 40), y = 38 + rnd(0, 4);
            p[i] = x;
            p[i + 1] = y;
            p[i + 2] = z;
            p[i + 3] = x + 0.3;
            p[i + 4] = y - 1.4;
            p[i + 5] = z;
          }
        }
        this.rainLines.geometry.attributes.position.needsUpdate = true;
        this.rainLines.position.set(cam.position.x, cam.position.y - 10, cam.position.z);
      }
      this.rain = rain;
      const pp = player ? player.pos : cam.position;
      this.sun.target.position.set(Math.round(pp.x / 4) * 4, 0, Math.round(pp.z / 4) * 4);
      this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 280);
      if (this.playerLight && player) {
        this.playerLight.position.set(pp.x, pp.y + 1.5, pp.z);
      }
      this.updateEnv(false);
    },
    strike(player) {
      this.flash = 1;
      if (Settings.flashing === false) this.flash = 0.35;
      const p = player ? player.pos : this.camera.position;
      const a = rnd(0, TAU), d = rnd(150, 900);
      const top = new V3(p.x + Math.cos(a) * d, 320, p.z + Math.sin(a) * d), bot = new V3(top.x + rnd(-30, 30), 0, top.z + rnd(-30, 30));
      FX.bolt(top, bot, 14544639, 0.3, 14);
      FX.bolt(top, bot.clone().add(new V3(rnd(-40, 40), 0, rnd(-40, 40))), 11193599, 0.22, 20);
      Timers.after(d / 340 * 0.6, () => Snd.sfx("thunder", clamp(1.2 - d / 1e3, 0.3, 1)));
    }
  };
  const PAL = {
    downtown: [9082792, 7307157, 10726840, 5662588, 10135218, 8227481, 12042697, 5070712],
    old: [9194042, 10119754, 11569754, 8015936, 10514520, 7170658, 9067592],
    industrial: [7040882, 8088149, 5922662, 9080723, 7627340],
    harbor: [5992064, 9267790, 7240583, 8293012],
    heights: [15130836, 14208960, 13489624, 15789284, 14272688],
    horizon: [14674414, 11916508, 13227741, 15266034]
  };
  class Inst {
    constructor(geo2, mat, max, shadow = true) {
      this.mesh = new T.InstancedMesh(geo2, mat, max);
      this.mesh.count = 0;
      this.max = max;
      this.mesh.castShadow = shadow;
      this.mesh.receiveShadow = true;
      this.mesh.frustumCulled = false;
      this.m = new T.Matrix4();
      this.q = new Q4();
      this.e = new T.Euler();
      this.s = new V3();
      this.p = new V3();
    }
    add(x, y, z, sx, sy, sz, ry = 0, color = 16777215) {
      if (this.mesh.count >= this.max) return -1;
      const i = this.mesh.count++;
      this.e.set(0, ry, 0);
      this.q.setFromEuler(this.e);
      this.m.compose(this.p.set(x, y, z), this.q, this.s.set(sx, sy, sz));
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, new C3(color));
      return i;
    }
    done() {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }
  const City = {
    rng: null,
    blds: [],
    lampMat: null,
    doors: [],
    neonMats: [],
    bounds: [],
    r() {
      return this.rng();
    },
    rr(a, b) {
      return a + this.rng() * (b - a);
    },
    rp(arr) {
      return arr[Math.floor(this.rng() * arr.length)];
    },
    blocked(x, z, r) {
      const l = Col.near(x, z, r + 1, []);
      for (const b of l) {
        if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y0 < 6) return true;
      }
      return false;
    },
    add(o) {
      o.y = o.y ?? 0;
      o.style = o.style ?? 0;
      o.seed = o.seed ?? this.r() * 100;
      o.ruinF = o.h < 14 ? 0.7 + this.r() * 0.3 : 0.35 + this.r() * 0.5;
      if (o.collide !== false) {
        o.col = Col.box(o.x, o.z, o.w, o.d, o.y, o.y + o.h, { kind: "bld", solid: !!o.solid, phase: !!o.phase, hy1: o.y + o.h });
      }
      this.blds.push(o);
      return o;
    },
    makeBuildingMaterial() {
      const mat = new T.MeshStandardMaterial({ color: 16777215, roughness: 0.78, metalness: 0.08 });
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { uNight: UNI.uNight, uRuin: UNI.uRuin, uTime: UNI.uTime, uGlitch: UNI.uGlitch, uTint: UNI.uTint, uWet: UNI.uWet });
        sh.vertexShader = `attribute vec4 iInfo; varying vec3 vOP; varying vec3 vON; flat varying vec3 vSz; flat varying vec4 vInfo; uniform float uGlitch; uniform float uTime;
` + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vOP=position; vON=normal; vInfo=iInfo; vSz=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        transformed.x += uGlitch*0.02*sin(uTime*6.+transformed.y*2.5+iInfo.y)*step(0.8,fract(iInfo.y*0.37+uTime*0.05));`);
        sh.fragmentShader = `varying vec3 vOP; varying vec3 vON; flat varying vec3 vSz; flat varying vec4 vInfo; uniform float uNight,uRuin,uTime,uWet; uniform vec3 uTint;
      float bh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
` + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        float winMask=0.; float shopMask=0.;
        {
          vec3 n=normalize(vON); vec3 sz=vSz; float style=vInfo.x; float seed=vInfo.y; float height=vOP.y*sz.y;
          float topCut=sz.y*mix(1.,vInfo.z,uRuin);
          if(uRuin>0.5){ float ju=(abs(n.x)>0.5?vOP.z*sz.z:vOP.x*sz.x); topCut-=7.*bh(vec2(floor(ju/2.4),seed))*step(0.5,sz.y-12.); if(height>topCut) discard; }
          if(abs(n.y)<0.5){
            float u=(abs(n.x)>0.5?vOP.z*sz.z:vOP.x*sz.x)+seed*13.7+sz.x*0.5;
            bool curtain=style>0.5&&style<1.5; bool ind=style>1.5&&style<2.5;
            float cw=curtain?2.4:(ind?6.5:3.4), ch=curtain?3.7:(ind?5.5:3.9);
            vec2 cell=vec2(floor(u/cw),floor(height/ch)); vec2 f=vec2(fract(u/cw),fract(height/ch));
            float wx=curtain?smoothstep(0.03,0.07,f.x)*(1.-smoothstep(0.93,0.97,f.x)):smoothstep(0.16,0.2,f.x)*(1.-smoothstep(0.8,0.84,f.x));
            float wy=curtain?smoothstep(0.08,0.12,f.y)*(1.-smoothstep(0.88,0.92,f.y)):smoothstep(0.2,0.25,f.y)*(1.-smoothstep(0.78,0.83,f.y));
            if(ind){ wy*=smoothstep(0.55,0.6,f.y); wx*=step(0.35,f.x)*step(f.x,0.65)*3.; }
            float inside=step(3.6,height)*step(height,sz.y-1.6);
            winMask=wx*wy*inside*(style>2.5?0.85:1.);
            float sf=step(0.7,height)*step(height,3.4); float swx=smoothstep(0.05,0.09,fract(u/5.))*(1.-smoothstep(0.88,0.93,fract(u/5.)));
            shopMask=sf*swx*step(style,2.5)*step(0.3,bh(vec2(floor(u/5.),seed)))*step(sz.y,200.)*(1.-step(1.5,style)*step(style,2.5));
            float h1=bh(cell+seed*7.3); float prob=mix(0.04,0.6,uNight)*(0.45+0.55*fract(seed*3.17)); float lit=step(h1,prob);
            float fwA=max(fwidth(u/cw),fwidth(height/ch)); float aaF=1.-smoothstep(0.18,0.5,fwA); winMask=mix(0.5*inside,winMask,aaF); lit=mix(prob,lit,aaF);
            if(uRuin>0.5){ if(winMask>0.5&&bh(cell*1.7+seed)<0.45) discard; lit*=0.1; }
            vec3 glass=mix(vec3(0.03,0.055,0.085),vec3(0.14,0.22,0.3),f.y*0.7+0.15);
            diffuseColor.rgb=mix(diffuseColor.rgb*(0.8+0.2*smoothstep(0.,30.,height)),glass,clamp(winMask+shopMask*0.8,0.,1.));
            vec3 warm=mix(vec3(1.0,0.74,0.4),vec3(0.62,0.82,1.0),step(0.72,fract(h1*9.1))); warm=mix(warm,vec3(0.9,0.5,1.0),step(0.94,fract(h1*5.3)));
            totalEmissiveRadiance+=warm*(lit*winMask*1.05+shopMask*(0.4+uNight*1.1)*step(0.25,bh(vec2(floor(u/5.),seed+3.))))*(0.25+0.75*uNight+0.35*step(h1,0.04));
            float panel=step(0.97,f.x)+step(0.985,f.y)*0.5; diffuseColor.rgb*=1.-0.12*panel*(1.-winMask);
          } else if(n.y>0.5){ diffuseColor.rgb*=0.62; }
          diffuseColor.rgb*=uTint; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(0.33)))*vec3(0.85,0.7,0.65),uRuin*0.8);
        }`).replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,0.07,clamp(winMask+shopMask,0.,1.)); roughnessFactor=mix(roughnessFactor,roughnessFactor*0.6,uWet*0.5);").replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,0.7,winMask);");
      };
      return mat;
    },
    generate() {
      this.rng = mulberry32(20240607);
      const g = new T.Group();
      this.group = g;
      World.cityGroup.add(g);
      const box = new T.BoxGeometry(1, 1, 1);
      box.translate(0, 0.5, 0);
      const cyl = new T.CylinderGeometry(1, 1, 1, 14);
      cyl.translate(0, 0.5, 0);
      this.bmat = this.makeBuildingMaterial();
      this.pBox = new Inst(box, new T.MeshStandardMaterial({ color: 16777215, roughness: 0.8, metalness: 0.1 }), 9e3);
      this.pCyl = new Inst(cyl, new T.MeshStandardMaterial({ color: 16777215, roughness: 0.7, metalness: 0.3 }), 800);
      this.lampMat = new T.MeshBasicMaterial({ color: new C3(1, 0.8, 0.5) });
      this.pLamp = new Inst(box, this.lampMat, 3500, false);
      this.trunk = new Inst(cyl, new T.MeshStandardMaterial({ color: 5914410, roughness: 1 }), 4500, true);
      const ic = new T.IcosahedronGeometry(1, 1);
      ic.translate(0, 0, 0);
      this.canopy = new Inst(ic, new T.MeshStandardMaterial({ color: 16777215, roughness: 0.95, flatShading: true }), 4500, true);
      this.emBox = new Inst(box, new T.MeshBasicMaterial({ color: 16777215 }), 1500, false);
      for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) this.block(i, j);
      this.landmarks();
      this.rail();
      this.streetFurniture();
      this.finalize();
      this.makePOIs();
      this.signs();
    },
    finalize() {
      const n = this.blds.length, geo2 = new T.BoxGeometry(1, 1, 1);
      geo2.translate(0, 0.5, 0);
      const info = new Float32Array(n * 4);
      const mesh = new T.InstancedMesh(geo2, this.bmat, n);
      const m = new T.Matrix4(), q = new Q4(), p = new V3(), s = new V3();
      this.blds.forEach((b, i) => {
        m.compose(p.set(b.x, b.y, b.z), q, s.set(b.w, b.h, b.d));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, new C3(b.color));
        info.set([b.style, b.seed, b.ruinF, 0], i * 4);
      });
      geo2.setAttribute("iInfo", new T.InstancedBufferAttribute(info, 4));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.bmesh = mesh;
      this.group.add(mesh);
      for (const o of [this.pBox, this.pCyl, this.pLamp, this.trunk, this.canopy, this.emBox]) {
        o.done();
        this.group.add(o.mesh);
      }
    },
    setRuin(on) {
      for (const b of this.blds) if (b.col) b.col.y1 = on ? b.y + b.h * b.ruinF : b.y + b.h;
    },
    tower(cx, cz, w, d, H, pal, style = 1, dy = 0) {
      const c = this.rp(pal), tiers = H > 120 ? 3 : H > 60 ? 2 : 1;
      let cw = w, cd = d, y = dy, hh = H;
      if (tiers === 1) {
        this.add({ x: cx, z: cz, w, d, h: H, y, color: c, style });
        return;
      }
      const h1 = this.rr(8, 16);
      this.add({ x: cx, z: cz, w, d, h: h1, y, color: this.rp(pal), style: 0 });
      y += h1;
      cw = w * this.rr(0.62, 0.8);
      cd = d * this.rr(0.62, 0.8);
      const h2 = tiers === 3 ? (H - h1) * this.rr(0.55, 0.7) : H - h1;
      this.add({ x: cx, z: cz, w: cw, d: cd, h: h2, y, color: c, style });
      y += h2;
      if (tiers === 3) {
        cw *= 0.6;
        cd *= 0.6;
        const h3 = H - h1 - h2;
        this.add({ x: cx, z: cz, w: cw, d: cd, h: h3, y, color: this.rp(pal), style: 1 });
        y += h3;
      }
      if (H > 100) {
        this.pCyl.add(cx, y, cz, 0.5, this.rr(14, 34), 0.5, 0, 10066329);
        this.blink(cx, y + 22, cz);
      }
    },
    blink(x, y, z) {
      this.emBox.add(x, y, z, 0.7, 0.7, 0.7, 0, 16719904);
    },
    block(i, j) {
      const d = districtOf(i, j);
      const cx = bc(i), cz = bc(j);
      const k = i + "," + j;
      if (d === "water" || d === "park") {
        if (d === "park") this.parkTrees(i, j);
        return;
      }
      if (this.special(i, j, d, cx, cz)) return;
      const R = this.rr.bind(this), P = PAL[d] || PAL.downtown;
      const S2 = 44;
      if (d === "downtown") {
        const dc = Math.hypot(i - 12, j - 12), tall = clamp(1.25 - dc / 7, 0.1, 1);
        const pat = this.r();
        if (pat < 0.18) {
          this.add({ x: cx + R(-14, 14), z: cz + R(-14, 14), w: R(26, 40), d: R(26, 40), h: R(14, 40) * (0.5 + tall), color: this.rp(P), style: 1 });
          for (let t = 0; t < 6; t++) {
            const tx = cx + R(-36, 36), tz = cz + R(-36, 36);
            if (!this.blocked(tx, tz, 3)) this.tree(tx, tz, 0.9);
          }
        } else if (pat < 0.45) {
          this.tower(cx, cz, R(60, 84), R(60, 84), R(60, 230) * (0.45 + tall), P, 1);
        } else if (pat < 0.75) {
          const sp = this.r() < 0.5;
          for (let a = 0; a < 2; a++) {
            const w = sp ? 40 : 84, dd = sp ? 84 : 40;
            this.tower(cx + (sp ? a ? 22 : -22 : 0), cz + (sp ? 0 : a ? 22 : -22), w - 2, dd - 2, R(24, 170) * (0.4 + tall), P, this.r() < 0.7 ? 1 : 0);
          }
        } else {
          for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) this.tower(cx + (a ? 22 : -22), cz + (b ? 22 : -22), R(34, 41), R(34, 41), R(18, 120) * (0.4 + tall), P, this.r() < 0.6 ? 1 : 0);
        }
      } else if (d === "old") {
        const suburb = i <= 7 && j <= 8;
        if (suburb) {
          for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
            const x = cx - 30 + a * 30 + R(-2, 2), z = cz - 30 + b * 30 + R(-2, 2);
            if (this.r() < 0.12) {
              this.tree(x, z, 1.2);
              continue;
            }
            const hh = R(6.5, 9.5);
            this.add({ x, z, w: R(13, 19), d: R(13, 19), h: hh, color: this.rp([14206888, 12175052, 13216140, 14866372, 10465440, 12099728]), style: 3 });
            this.add({ x, z, w: 11, d: 11, h: 1.5, y: hh, color: 4864565, style: 3, collide: false });
            this.tree(x + R(-10, 10), z + R(-12, 12), 1);
          }
        } else {
          const n = 3;
          for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
            const x = cx - 29 + a * 29 + R(-1, 1), z = cz - 29 + b * 29 + R(-1, 1);
            const r = this.r();
            if (r < 0.07) {
              continue;
            }
            const hh = R(12, 34) * (i > 5 ? 1.2 : 1);
            this.add({ x, z, w: R(22, 26), d: R(22, 26), h: hh, color: this.rp(P), style: 0 });
            if (this.r() < 0.4) this.add({ x, z, w: 8, d: 8, h: 3, y: hh, color: 5920080, style: 2, collide: false });
          }
          if (this.r() < 0.5) this.tree(cx + R(-40, 40), cz + R(-40, 40), 1);
        }
      } else if (d === "industrial") {
        const pat = this.r();
        if (pat < 0.5) {
          for (let a = 0; a < 2; a++) this.add({ x: cx + (a ? 22 : -22), z: cz + R(-6, 6), w: R(36, 42), d: R(70, 84), h: R(10, 18), color: this.rp(P), style: 2 });
          for (let t = 0; t < 3; t++) this.crate(cx + R(-40, 40), cz + R(-40, 40));
        } else if (pat < 0.8) {
          this.add({ x: cx, z: cz - 14, w: 84, d: 52, h: R(12, 20), color: this.rp(P), style: 2 });
          this.tank(cx - 26, cz + 32, 8, 16);
          this.tank(cx + 2, cz + 32, 8, 14);
          this.tank(cx + 28, cz + 32, 8, 18);
        } else {
          this.add({ x: cx - 20, z: cz, w: 30, d: 60, h: 14, color: this.rp(P), style: 2 });
          this.stack(cx + 22, cz - 20, 3.2, R(55, 80));
          this.stack(cx + 22, cz + 20, 2.6, R(40, 60));
        }
      } else if (d === "harbor") {
        const pat = this.r();
        if (pat < 0.55) this.containerYard(cx, cz);
        else if (pat < 0.8) {
          this.add({ x: cx, z: cz - 12, w: 86, d: 56, h: R(10, 15), color: this.rp(P), style: 2 });
          this.crate(cx + 20, cz + 38);
          this.crate(cx - 20, cz + 38);
        } else {
          this.add({ x: cx - 18, z: cz, w: 34, d: 80, h: R(14, 40), color: this.rp(P), style: 0 });
          this.add({ x: cx + 24, z: cz, w: 30, d: 80, h: R(10, 26), color: this.rp(P), style: 0 });
        }
      } else if (d === "heights") {
        const base = groundHeight(cx, cz);
        const hh = R(7, 10);
        this.add({ x: cx, z: cz - 6, w: R(30, 40), d: R(20, 28), h: hh + 4, y: base - 4, color: this.rp(P), style: 3 });
        this.add({ x: cx + 22, z: cz + 14, w: 18, d: 18, h: hh * 0.7 + 4, y: base - 4, color: this.rp(P), style: 3 });
        this.add({ x: cx, z: cz - 6, w: 34, d: 24, h: 1.2, y: base + hh, color: 3879984, style: 3, collide: false });
        for (let t = 0; t < 18; t++) {
          const x = cx + R(-44, 44), z = cz + R(-44, 44);
          if (!this.blocked(x, z, 4)) this.tree(x, z, R(1.1, 1.8), groundHeight(x, z));
        }
      } else if (d === "horizon") {
        const pat = this.r();
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) this.add({ x: cx + (a ? 22 : -22), z: cz + (b ? 22 : -22), w: R(32, 40), d: R(32, 40), h: R(14, 46), color: this.rp(P), style: 1 });
      }
    },
    tree(x, z, s = 1, y = 0) {
      const h = this.rr(3, 4.5) * s;
      this.trunk.add(x, y, z, 0.28 * s, h, 0.28 * s, 0, 5914410);
      const g = this.rp([3107631, 3832373, 2776624, 4749882, 5933626, 8030773]);
      const r = this.rr(2.2, 3.2) * s;
      this.canopy.add(x, y + h + r * 0.6, z, r, r * this.rr(0.9, 1.25), r, this.r() * 6, g);
    },
    parkTrees(i, j) {
      const cx = bc(i), cz = bc(j);
      for (let t = 0; t < 34; t++) {
        const x = cx + this.rr(-50, 50), z = cz + this.rr(-50, 50);
        const dx = (x - LAKE.x) / (LAKE.rx + 12), dz = (z - LAKE.z) / (LAKE.rz + 12);
        if (dx * dx + dz * dz < 1) continue;
        if (Math.abs(((x + 540) % 120 + 120) % 120 - 60) > 54 && false) continue;
        this.tree(x, z, this.rr(1, 1.7));
      }
    },
    crate(x, z) {
      const s = this.rr(1.6, 2.6);
      const c = this.rp([8018490, 4876922, 9062970, 5925450]);
      this.pBox.add(x, 0, z, s, s, s, this.r() * 3, c);
      Col.box(x, z, s, s, 0, s, { kind: "crate", noStand: false });
    },
    tank(x, z, r, h) {
      this.pCyl.add(x, 0, z, r, h, r, 0, 11580600);
      Col.box(x, z, r * 2, r * 2, 0, h, { kind: "tank" });
      this.pCyl.add(x, h, z, r * 0.9, 0.6, r * 0.9, 0, 8948880);
    },
    stack(x, z, r, h) {
      this.pCyl.add(x, 0, z, r, h, r, 0, 9136730);
      this.pCyl.add(x, h - 4, z, r * 1.05, 1.2, r * 1.05, 0, 11149858);
      Col.box(x, z, r * 2, r * 2, 0, h, { kind: "stack" });
      this.blink(x, h + 1, z);
    },
    containerYard(cx, cz) {
      const cols = [11680298, 3104655, 13804074, 3832394, 9079434, 8010378, 12741162];
      for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) {
        if (this.r() < 0.12) continue;
        const x = cx - 28 + a * 28, z = cz - 36 + b * 24, st = rndiSeed(this, 1, 4);
        const c = this.rp(cols);
        for (let s = 0; s < st; s++) {
          this.pBox.add(x, s * 2.6, z, 6.1, 2.6, 24, 0, this.rp(cols));
        }
        Col.box(x, z, 6.1, 24, 0, st * 2.6, { kind: "container" });
        this.pBox.add(x + 6.4, 0, z, 6.1, 2.6, 24, 0, c);
        Col.box(x + 6.4, z, 6.1, 24, 0, 2.6, { kind: "container" });
      }
    },
    special(i, j, d, cx, cz) {
      const R = this.rr.bind(this);
      if (i === 5 && j === 12) {
        this.add({ x: cx, z: cz, w: 44, d: 44, h: 38, color: 9194042, style: 0, solid: false });
        this.add({ x: cx, z: cz, w: 14, d: 14, h: 4, y: 38, color: 4868680, style: 2, collide: false });
        this.add({ x: cx - 40, z: cz + 6, w: 12, d: 28, h: 15, color: 10514520, style: 0 });
        this.add({ x: cx + 40, z: cz - 6, w: 12, d: 30, h: 22, color: 7170658, style: 0 });
        return true;
      }
      if (i === 3 && j === 10) {
        this.add({ x: cx - 18, z: cz + 12, w: 26, d: 40, h: 9, color: 5917290, style: 0 });
        this.add({ x: cx + 22, z: cz + 12, w: 28, d: 40, h: 16, color: 9071178, style: 0 });
        this.add({ x: cx, z: cz - 28, w: 80, d: 24, h: 20, color: 10119754, style: 0 });
        return true;
      }
      if (i === 6 && j === 10) {
        this.add({ x: cx, z: cz, w: 22, d: 22, h: 62, color: 11573882, style: 0 });
        this.add({ x: cx, z: cz, w: 28, d: 28, h: 6, y: 52, color: 8415824, style: 0, collide: false });
        this.pCyl.add(cx, 50, cz - 11.5, 6, 0.8, 6, 0, 15789272);
        this.emBox.add(cx, 56, cz - 11.6, 8, 8, 0.3, 0, 16773312);
        this.pBox.add(cx, 62, cz, 18, 14, 18, 0, 6965818);
        for (const [x, z] of [[-30, -30], [30, 30], [-30, 30], [30, -30]]) this.add({ x: cx + x, z: cz + z, w: 24, d: 24, h: R(14, 24), color: this.rp(PAL.old), style: 0 });
        return true;
      }
      if (i === 10 && j === 10) {
        this.add({ x: cx, z: cz, w: 76, d: 56, h: 38, color: 14673642, style: 0, solid: false });
        this.add({ x: cx + 22, z: cz - 10, w: 30, d: 30, h: 18, y: 38, color: 14673642, style: 0 });
        this.emBox.add(cx, 30, cz + 28.3, 10, 2.4, 0.3, 0, 16724016);
        this.emBox.add(cx, 30, cz + 28.3, 2.4, 10, 0.3, 0, 16724016);
        this.add({ x: cx - 16, z: cz, w: 26, d: 26, h: 0.5, y: 76, color: 3355443, collide: false });
        return true;
      }
      if (i === 12 && j === 11) {
        this.add({ x: cx, z: cz - 6, w: 64, d: 48, h: 24, color: 13616816, style: 0, solid: false });
        for (let c = -3; c <= 3; c++) {
          this.pBox.add(cx + c * 8.5, 0, cz + 20, 2, 14, 2, 0, 15261900);
        }
        this.add({ x: cx, z: cz + 20, w: 64, d: 4, h: 3, y: 14, color: 13616816, style: 0, collide: false });
        this.emBox.add(cx, 18, cz + 22.2, 20, 2.2, 0.3, 0, 16765040);
        return true;
      }
      if (i === 12 && j === 12) {
        this.pCyl.add(cx, 0, cz, 9, 1, 9, 0, 6982298);
        this.pCyl.add(cx, 1, cz, 1.2, 4, 1.2, 0, 10136250);
        Col.box(cx, cz, 18, 18, 0, 1.2, { kind: "fountain" });
        for (let a = 0; a < 5; a++) {
          const an = a / 5 * TAU;
          const x = cx + Math.cos(an) * 34, z = cz + Math.sin(an) * 34;
          this.tree(x, z, 1.1);
        }
        this.add({ x: cx - 36, z: cz - 36, w: 16, d: 16, h: 10, color: 12042697, style: 1 });
        this.add({ x: cx + 36, z: cz + 36, w: 16, d: 16, h: 12, color: 10726840, style: 1 });
        return true;
      }
      if (i === 17 && j === 7) {
        this.add({ x: cx, z: cz, w: 84, d: 84, h: 20, color: 15266034, style: 1, solid: false });
        this.add({ x: cx, z: cz, w: 52, d: 52, h: 150, y: 20, color: 13231854, style: 1 });
        this.add({ x: cx, z: cz, w: 34, d: 34, h: 60, y: 170, color: 11064544, style: 1 });
        this.pCyl.add(cx, 230, cz, 0.7, 30, 0.7, 0, 13421772);
        this.blink(cx, 260, cz);
        this.emBox.add(cx, 150, cz + 26.2, 24, 5, 0.4, 0, 5627391);
        this.emBox.add(cx, 150, cz - 26.2, 24, 5, 0.4, 0, 5627391);
        return true;
      }
      if (i === 16 && j === 5) {
        const ring = 18;
        for (let a = 0; a < ring; a++) {
          const an = a / ring * TAU, rr = 26 + this.r() * 6;
          const x = cx + Math.cos(an) * rr, z = cz + Math.sin(an) * rr, h = R(5, 15);
          this.pBox.add(x, 0, z, R(4, 8), h, R(4, 8), an + this.r(), 3947584);
          Col.box(x, z, 6, 6, 0, h, { kind: "debris" });
        }
        this.emBox.add(cx, 0.2, cz, 22, 0.3, 22, 0, 9059839);
        this.pCyl.add(cx, 0, cz, 9, 12, 9, 0, 1708064);
        Col.box(cx, cz, 18, 18, 0, 12, { kind: "engine" });
        this.engineCore = new V3(cx, 8, cz);
        this.add({ x: cx - 40, z: cz - 40, w: 14, d: 10, h: 9, color: 6974064, style: 2 });
        this.add({ x: cx + 40, z: cz + 38, w: 14, d: 10, h: 12, color: 6974064, style: 2 });
        return true;
      }
      if (i === 5 && j === 19) {
        for (const [x, z] of [[-40, -40], [40, -40], [-40, 40], [40, 40]]) {
          this.pBox.add(cx + x, 0, cz + z, 8, 7, 8, 0, 5925466);
          Col.box(cx + x, cz + z, 8, 8, 0, 7, { kind: "xfmr" });
          this.emBox.add(cx + x, 7, cz + z, 5, 0.4, 5, 0, 6737151);
        }
        this.add({ x: cx, z: cz - 40, w: 30, d: 12, h: 10, color: 7040882, style: 2 });
        for (let a = 0; a < 6; a++) {
          const x = cx - 30 + a * 12;
          this.pCyl.add(x, 0, cz + 6, 0.6, 14, 0.6, 0, 8947848);
          this.pBox.add(x, 12, cz + 6, 5, 0.5, 0.5, 0, 8947848);
        }
        this.substation = new V3(cx, 0, cz);
        return true;
      }
      if (i === 2 && j === 20) {
        for (const [x, z] of [[-22, -20], [22, -20], [0, 26]]) {
          const g = new T.CylinderGeometry(1, 1.5, 1, 20, 1, true);
          this.pCyl.add(cx + x, 0, cz + z, 14, 46, 14, 0, 12105904);
          Col.box(cx + x, cz + z, 26, 26, 0, 46, { kind: "tower" });
          this.smokeSrc = this.smokeSrc || [];
          this.smokeSrc.push(new V3(cx + x, 48, cz + z));
        }
        return true;
      }
      if (i === 14 && j === 19) {
        this.add({ x: cx - 20, z: cz - 14, w: 44, d: 52, h: 14, color: 7240583, style: 2 });
        this.crane(cx + 30, cz + 20);
        this.crane(cx + 30, cz - 20);
        return true;
      }
      if (i === 22 && j === 1) {
        const base = groundHeight(cx, cz);
        for (let a = 0; a < 3; a++) this.add({ x: cx + (a - 1) * 24, z: cz - 26 + a * 4, w: 18, d: 20, h: 8 + 4, y: base - 4, color: this.rp(PAL.heights), style: 3 });
        Col.box(cx, cz + 32, 40, 8, base - 2, base + 1.2, { kind: "overlook" });
        this.pBox.add(cx, base - 2, cz + 32, 40, 3.2, 8, 0, 9079428);
        this.overlook = new V3(cx, base + 1.3, cz + 32);
        for (let t = 0; t < 14; t++) {
          const x = cx + R(-44, 44), z = cz + R(-44, 10);
          if (!this.blocked(x, z, 4)) this.tree(x, z, R(1.2, 1.8), groundHeight(x, z));
        }
        return true;
      }
      if (d === "harbor" && i === 17 && j === 21) {
        return false;
      }
      return false;
    },
    crane(x, z) {
      const h = 40;
      for (const [a, b] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) this.pBox.add(x + a, 0, z + b, 1, h, 1, 0, 13804074);
      this.pBox.add(x, h, z, 14, 1.2, 60, 0, 13804074);
      Col.box(x, z, 12, 10, 0, h, { kind: "crane" });
    },
    landmarks() {
      for (let a = 0; a < 6; a++) {
        const x = -60 + a * 110, z = 1260;
        this.pBox.add(x, 0, z, 9, 0.9, 140, 0, 6969928);
        Col.box(x, z, 9, 140, 0, 0.9, { kind: "pier" });
      }
      for (let a = 0; a < 3; a++) {
        const x = 1020 + a * 120, z = 960 + a * 60;
        this.ship(x, z, a * 0.2);
      }
      this.ship(340, 1340, 0);
      this.ship(700, 1300, Math.PI);
      this.pBox.add(980, 0, 780, 60, 0.9, 10, 0, 6969928);
      Col.box(980, 780, 60, 10, 0, 0.9, { kind: "pier" });
      for (const sx of [RIVER.x0 - 40, RIVER.x1 + 40]) for (const sz of [-9, 9]) {
        this.pBox.add(sx, 0, sz, 5, 95, 5, 0, 12597547);
        Col.box(sx, sz, 5, 5, 0, 95, { kind: "btower" });
      }
      for (const sx of [RIVER.x0 - 40, RIVER.x1 + 40]) {
        this.pBox.add(sx, 70, 0, 6, 3, 24, 0, 12597547);
        this.pBox.add(sx, 40, 0, 6, 3, 24, 0, 12597547);
      }
      for (const bz of BRIDGE_Z) {
        this.pBox.add((RIVER.x0 + RIVER.x1) / 2, 0.02, bz, RIVER.x1 - RIVER.x0 + 60, 0.5, 24, 0, 2763568);
        Col.box((RIVER.x0 + RIVER.x1) / 2, bz, RIVER.x1 - RIVER.x0 + 60, 24, 0, 0.5, { kind: "bridge", noBlock: true });
        for (const s of [-12, 12]) {
          this.pBox.add((RIVER.x0 + RIVER.x1) / 2, 0.4, bz + s, RIVER.x1 - RIVER.x0 + 60, 1.1, 0.4, 0, 7830400);
          Col.box((RIVER.x0 + RIVER.x1) / 2, bz + s, RIVER.x1 - RIVER.x0 + 60, 0.6, 0, 1.3, { kind: "rail" });
        }
      }
      for (const sz of [-9, 9]) for (let a = 0; a < 18; a++) {
        const f = a / 17, x = lerp(RIVER.x0 - 40, RIVER.x1 + 40, f), y = 12 + Math.pow(Math.abs(f - 0.5) * 2, 2) * 80;
        this.pBox.add(x, y, sz, 7, 0.4, 0.4, 0, 12597547);
        if (a % 3 === 0) this.pBox.add(x, 0.5, sz, 0.2, y, 0.2, 0, 11184810);
      }
      this.mountainRoad = [];
      for (let a = 0; a <= 40; a++) {
        const f = a / 40;
        const x = 990 + f * 380 + Math.sin(f * 18) * 40, z = -140 - f * 1150;
        this.mountainRoad.push(new V3(x, groundHeight(x, z) + 0.15, z));
      }
      const mr = this.mountainRoad;
      for (let a = 0; a < mr.length - 1; a++) {
        const p = mr[a], q = mr[a + 1], len = p.distanceTo(q), ang = Math.atan2(q.x - p.x, q.z - p.z);
        const slope = Math.atan2(q.y - p.y, len);
        const idx = this.pBox.add((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, 9, 0.3, len + 1, ang, 2763568);
      }
      for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
        this.pBox.add(-60 + x * 1.2, 0, -760 + z * 1.2, 1, 5, 1, 0, 15261900);
      }
      this.pBox.add(-60, 5, -760, 18, 0.6, 18, 0, 10111546);
    },
    ship(x, z, ry) {
      const L = 120, W = 22;
      this.pBox.add(x, -2, z, W, 8, L, ry, 2767434);
      Col.box(x, z, W, L, -2, 6, { kind: "ship", ry });
      this.pBox.add(x, 6, z + 40, 14, 14, 18, ry, 15263976);
      const cols = [11680298, 3104655, 13804074, 3832394];
      for (let a = 0; a < 5; a++) for (let s = 0; s < 3; s++) this.pBox.add(x + (s - 1) * 6.3, 6, z - 40 + a * 14 - 10, 6.1, 2.6 * (1 + (a + s) % 3), 12, ry, cols[(a + s) % 4]);
    },
    rail() {
      const X0 = -600, X1 = 600, Z0 = -240, Z1 = 840, y = 13;
      this.railPath = [new V3(X0, y + 1.5, Z0), new V3(X1, y + 1.5, Z0), new V3(X1, y + 1.5, Z1), new V3(X0, y + 1.5, Z1)];
      const seg = (x0, z0, x1, z1) => {
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = Math.abs(x1 - x0) + 6, d = Math.abs(z1 - z0) + 6;
        this.pBox.add(cx, y, cz, w, 1.2, d, 0, 5593438);
        Col.box(cx, cz, w, d, y, y + 1.2, { kind: "rail", noBlock: false });
        const len = Math.abs(x1 - x0) + Math.abs(z1 - z0);
        for (let s = 60; s < len; s += 60) {
          const f = s / len, px = lerp(x0, x1, f), pz = lerp(z0, z1, f);
          const mx = (px % 120 + 120) % 120, mz = (pz % 120 + 120) % 120;
          if ((mx < 14 || mx > 106) && (mz < 14 || mz > 106)) continue;
          this.pBox.add(px, 0, pz, 1.8, y, 1.8, 0, 6975090);
          Col.box(px, pz, 1.8, 1.8, 0, y, { kind: "pillar" });
        }
      };
      seg(X0, Z0, X1, Z0);
      seg(X1, Z0, X1, Z1);
      seg(X1, Z1, X0, Z1);
      seg(X0, Z1, X0, Z0);
      for (const [x, z] of [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]]) {
        this.pBox.add(x, y + 1.2, z, 16, 0.4, 16, 0, 8948880);
        this.emBox.add(x, y + 6, z, 4, 0.6, 0.4, 0, 5627391);
      }
      this.railLen = [2 * (X1 - X0), 2 * (Z1 - Z0)];
    },
    railPos(s) {
      const P = this.railPath, lens = [P[1].x - P[0].x, P[2].z - P[1].z, P[2].x - P[3].x, P[3].z - P[0].z];
      let t = (s % (2 * (lens[0] + lens[1])) + 2 * (lens[0] + lens[1])) % (2 * (lens[0] + lens[1]));
      if (t < lens[0]) return { pos: new V3(P[0].x + t, P[0].y, P[0].z), dir: new V3(1, 0, 0) };
      t -= lens[0];
      if (t < lens[1]) return { pos: new V3(P[1].x, P[1].y, P[1].z + t), dir: new V3(0, 0, 1) };
      t -= lens[1];
      if (t < lens[2]) return { pos: new V3(P[2].x - t, P[2].y, P[2].z), dir: new V3(-1, 0, 0) };
      t -= lens[2];
      return { pos: new V3(P[3].x, P[3].y, P[3].z - t), dir: new V3(0, 0, -1) };
    },
    streetFurniture() {
      for (let kz = -12; kz <= 12; kz++) for (let kx = -12; kx <= 12; kx++) {
        const x = kx * BS, z = kz * BS;
        if (waterAt(x, z) || Math.abs(x) > 1430 || Math.abs(z) > 1430) continue;
        const i = kx + 12, j = kz + 12;
        if (x > PARK_RECT.x0 && x < PARK_RECT.x1 && z > PARK_RECT.z0 && z < PARK_RECT.z1) continue;
        const gy = groundHeight(x, z);
        if (this.r() < 0.45) continue;
        for (const [sx, sz] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          if (this.r() < 0.5) continue;
          const lx = x + sx * 13.8, lz = z + sz * 13.8;
          if (this.blocked(lx, lz, 1)) continue;
          this.pLamp.add(lx, gy, lz, 0.22, 8.2, 0.22, 0, 5593696);
          this.pLamp.add(lx - sx * 0.7, gy + 8.1, lz, 1.5, 0.22, 0.45, 0, 16769184);
        }
      }
      for (let a = 0; a < 700; a++) {
        const kx = rndiSeed(this, -11, 11), kz = rndiSeed(this, -11, 11);
        const axis = this.r() < 0.5;
        const t = this.rr(16, 104);
        const x = axis ? kx * BS + (this.r() < 0.5 ? -13.8 : 13.8) : kx * BS + t, z = axis ? kz * BS + t : kz * BS + (this.r() < 0.5 ? -13.8 : 13.8);
        if (waterAt(x, z) || x > PARK_RECT.x0 && x < PARK_RECT.x1 && z > PARK_RECT.z0 && z < PARK_RECT.z1 || this.blocked(x, z, 1)) continue;
        const gy = groundHeight(x, z);
        this.pLamp.add(x, gy, z, 0.22, 8.2, 0.22, 0, 5593696);
        this.pLamp.add(x, gy + 8.1, z, 1.2, 0.22, 0.45, 0, 16769184);
      }
      for (let a = 0; a < 600; a++) {
        const kx = rndiSeed(this, -12, 11), kz = rndiSeed(this, -12, 11);
        const axis = this.r() < 0.5;
        const t = this.rr(16, 104);
        const side = this.r() < 0.5 ? -14.2 : 14.2;
        const x = axis ? kx * BS + side : kx * BS + t, z = axis ? kz * BS + t : kz * BS + side;
        const d = districtOf(bidx(x), bidx(z));
        if (d !== "old" && d !== "heights" && d !== "downtown") continue;
        if (waterAt(x, z) || this.blocked(x, z, 2)) continue;
        this.tree(x, z, this.rr(0.8, 1.2), groundHeight(x, z));
      }
      this.props = [];
      const kinds = ["barrel", "bench", "bin", "crate2", "cone"];
      for (let a = 0; a < 420; a++) {
        const kx = rndiSeed(this, -11, 11), kz = rndiSeed(this, -11, 11);
        const axis = this.r() < 0.5;
        const t = this.rr(16, 104);
        const side = this.r() < 0.5 ? -13.2 : 13.2;
        const x = axis ? kx * BS + side : kx * BS + t, z = axis ? kz * BS + t : kz * BS + side;
        if (waterAt(x, z) || this.blocked(x, z, 1.5) || Math.abs(x) > 1400 || Math.abs(z) > 1400) continue;
        const k = this.rp(kinds);
        this.props.push({ kind: k, x, z, y: groundHeight(x, z), alive: true });
      }
    },
    propMeshes() {
      const geo2 = { barrel: new T.CylinderGeometry(0.45, 0.45, 1, 10), bench: new T.BoxGeometry(1.8, 0.8, 0.6), bin: new T.CylinderGeometry(0.4, 0.35, 0.9, 8), crate2: new T.BoxGeometry(1, 1, 1), cone: new T.ConeGeometry(0.3, 0.8, 8) };
      const colr = { barrel: 3825546, bench: 6965802, bin: 3815998, crate2: 9071162, cone: 16738842 };
      for (const p of this.props) {
        const m = new T.Mesh(geo2[p.kind], new T.MeshStandardMaterial({ color: colr[p.kind], roughness: 0.8 }));
        const h = p.kind === "cone" ? 0.4 : p.kind === "bench" ? 0.4 : p.kind === "barrel" ? 0.5 : p.kind === "bin" ? 0.45 : 0.5;
        m.position.set(p.x, p.y + h, p.z);
        m.castShadow = true;
        m.rotation.y = rnd(0, 3);
        this.group.add(m);
        p.mesh = m;
        p.col = Col.box(p.x, p.z, p.kind === "bench" ? 1.8 : 1, p.kind === "bench" ? 0.7 : 1, p.y, p.y + h * 2, { kind: "prop", prop: p });
      }
    },
    signs() {
      const words = ["HORIZON", "MERIDIAN TRUST", "NOODLE BAR", "ARCADE", "PIZZA", "VOLT COLA", "HOTEL", "METRO NEWS", "KARAOKE", "RECORDS", "DINER 24", "ELECTRONICS", "CINEMA", "SUSHI", "PHARMACY", "BOOKS"];
      const colors = ["#ff3a7a", "#3affd0", "#ffd23a", "#3aa0ff", "#b03aff", "#ff7a3a"];
      for (let a = 0; a < 46; a++) {
        const o = this.blds[Math.floor(this.r() * this.blds.length)];
        if (!o || o.h < 14 || o.style === 2) continue;
        const w = this.rr(5, 9), c = colors[a % colors.length], txt = words[a % words.length];
        const tex = canvasTex(256, 96, (g, W, H) => {
          g.fillStyle = "#05060a";
          g.fillRect(0, 0, W, H);
          g.strokeStyle = c;
          g.lineWidth = 6;
          g.strokeRect(6, 6, W - 12, H - 12);
          g.fillStyle = c;
          g.font = "bold 40px Impact, Arial Black, sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.shadowColor = c;
          g.shadowBlur = 14;
          g.fillText(txt, W / 2, H / 2 + 2);
        });
        const m = new T.Mesh(new T.PlaneGeometry(w, w * 0.375), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
        m.material.color.setScalar(1.6);
        const face = Math.floor(this.r() * 4);
        const ox = face === 0 ? o.w / 2 + 0.1 : face === 1 ? -o.w / 2 - 0.1 : 0, oz = face === 2 ? o.d / 2 + 0.1 : face === 3 ? -o.d / 2 - 0.1 : 0;
        m.position.set(o.x + ox, o.y + Math.min(o.h * 0.5, this.rr(7, 22)), o.z + oz);
        m.rotation.y = face === 0 ? Math.PI / 2 : face === 1 ? -Math.PI / 2 : face === 2 ? 0 : Math.PI;
        this.group.add(m);
      }
    },
    doorPt(i, j, side, off = 0) {
      const cx = bc(i), cz = bc(j);
      const m = { S: [cx + off, cz + 46.5], N: [cx + off, cz - 46.5], E: [cx + 46.5, cz + off], W: [cx - 46.5, cz + off] }[side];
      return new V3(m[0], groundHeight(m[0], m[1]), m[1]);
    },
    makePOIs() {
      const P = World.pois, add = (k, pos, label, icon, extra) => {
        P[k] = Object.assign({ key: k, pos, label, icon, district: DISTRICTS[districtOf(bidx(pos.x), bidx(pos.z))]?.name }, extra);
      };
      add("apartment", this.doorPt(5, 12, "S"), "Your Apartment", "\u{1F3E0}", { door: "apartment" });
      add("nexus", this.doorPt(3, 10, "N", 20), "The Nexus (HQ)", "\u26A1", { door: "nexus" });
      add("hospital", this.doorPt(10, 10, "S"), "Meridian General Hospital", "\u271A", { door: "hospital" });
      add("bank", this.doorPt(12, 11, "S"), "Meridian Trust Bank", "$", {});
      add("horizon", this.doorPt(17, 7, "W"), "Horizon Dynamics HQ", "H", { door: "lab" });
      add("engine", new V3(bc(16), 0, bc(5) + 52), "Meridian Engine Site", "\u2622", {});
      add("horizonLab", this.doorPt(17, 9, "S", 0), "Horizon Sub-Lab Entrance", "\u25BC", { door: "ruinlab" });
      add("substation", new V3(bc(5), 0, bc(19) + 52), "Meridian Power Substation", "\u03DE", {});
      add("plaza", new V3(bc(12), 0, bc(12) + 52), "Founders Plaza", "\u25C9", {});
      add("clock", this.doorPt(6, 10, "S"), "Old Meridian Clock Tower", "\u25F7", {});
      add("docks", new V3(bc(14), 0, bc(19) + 52), "Harbor Docks", "\u2693", {});
      add("bridge", new V3(RIVER.x0 - 30, 0.5, 0), "Meridian Bridge", "\u2248", {});
      add("overlook", this.overlook ? this.overlook.clone().add(new V3(0, 0, 8)) : new V3(1200, 30, -1200), "Heights Overlook", "\u25B2", {});
      add("lake", new V3(LAKE.x + LAKE.rx + 20, 0, LAKE.z), "Central Park Lake", "~", {});
      add("industrial", new V3(bc(3), 0, bc(19) + 52), "Foundry Row", "\u2699", {});
      for (const [k, i, j, l] of [["sub_old", 7, 12, "Old Meridian Station"], ["sub_down", 11, 14, "Founders Station"], ["sub_ind", 4, 18, "Foundry Station"], ["sub_harbor", 15, 17, "Harbor Station"], ["sub_park", 12, 1, "Park Gate Station"]]) add(k, this.doorPt(i, j, "N", -20), l, "M", { door: "underground" });
      World.doors = [];
      for (const k in P) if (P[k].door) World.doors.push({ key: k, pos: P[k].pos, to: P[k].door, label: P[k].label });
    }
  };
  function rndiSeed(c, a, b) {
    return Math.floor(a + c.rng() * (b - a + 1));
  }
  City.generate_ = City.generate;
  City.generate = function() {
    this.generate_();
    this.propMeshes();
  };
  const SKINS = ["#f6d9c3", "#efc3a0", "#d9a37c", "#b9805a", "#8d5a3b", "#5e3a26", "#3d2417"];
  const HAIR_STYLES = ["Bald", "Buzz Cut", "Short", "Swept", "Long", "Mohawk", "Curly", "Ponytail"];
  const FACE_NAMES = ["Classic", "Angular", "Round", "Strong Jaw", "Soft"];
  const BODY_NAMES = ["Slim", "Average", "Athletic", "Heavy"];
  const FACIAL_NAMES = ["None", "Stubble", "Mustache", "Goatee", "Full Beard"];
  const OUTFIT_NAMES = ["Tee & Jeans", "Hoodie", "Jacket", "Lab Coat", "Business Suit", "Tracksuit"];
  const VOICE_NAMES = ["Calm", "Bold", "Youthful", "Gravelly"];
  const SUIT_NAMES = ["Classic", "Sleek Split", "Armored", "Retro Band", "Stealth Lines", "Prime Bolt"];
  const EMBLEM_NAMES = ["Bolt", "Ring Bolt", "V-Mark", "Star", "Hex", "Wings", "Flame", "Atom", "Shield", "Hourglass"];
  const MASK_NAMES = ["None", "Domino", "Cowl", "Helmet", "Visor", "Full Mask"];
  const BOOT_NAMES = ["Sprinter Boots", "Armored Boots", "Winged Boots", "Sneakers"];
  const GLOVE_NAMES = ["Gauntlets", "Gloves", "Bare Hands"];
  const TRAIL_NAMES = ["Lightning Streak", "Afterimage", "Spark Ribbon", "Plasma Wake", "Ember Stream"];
  const RUNFX_NAMES = ["Static Sparks", "Shock Rings", "Footfall Flames", "Dust Burst", "None"];
  const DEFAULT_APP = {
    name: "Alex Mercer",
    alias: "Velocity",
    voice: 0,
    face: 0,
    skin: 2,
    body: 2,
    height: 0.5,
    hair: 2,
    hairColor: "#2b1a10",
    eye: "#5a3a1a",
    facial: 0,
    outfit: 0,
    outfitCol: "#3f6aa0",
    bottomCol: "#2a2f3d",
    suit: 0,
    c1: "#c8102e",
    c2: "#ffc61a",
    emblem: 0,
    emblemCol: "#ffffff",
    mask: 2,
    boots: 0,
    bootsCol: "#d9a617",
    gloves: 0,
    glovesCol: "#d9a617",
    lightning: "#66ddff",
    trail: 0,
    eyeGlow: "#66ddff",
    runfx: 0,
    costumes: []
  };
  const GEO = {};
  const geo = (k, f) => GEO[k] || (GEO[k] = f());
  const _emblemCache = {};
  const _suitCache = {};
  function emblemTex(kind, col, c2) {
    const key = kind + col + c2;
    if (_emblemCache[key]) return _emblemCache[key];
    const t = canvasTex(128, 128, (g, w, h) => {
      g.translate(w / 2, h / 2);
      g.fillStyle = col;
      g.strokeStyle = col;
      g.lineWidth = 7;
      g.lineJoin = "round";
      g.shadowColor = col;
      g.shadowBlur = 6;
      const poly = (pts) => {
        g.beginPath();
        pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
        g.closePath();
        g.fill();
      };
      const bolt = () => poly([[8, -54], [-26, 6], [-4, 6], [-12, 54], [26, -10], [4, -10]]);
      switch (kind) {
        case 0:
          bolt();
          break;
        case 1:
          g.beginPath();
          g.arc(0, 0, 50, 0, TAU);
          g.stroke();
          g.scale(0.7, 0.7);
          bolt();
          break;
        case 2:
          poly([[-48, -40], [-26, -40], [0, 20], [26, -40], [48, -40], [0, 52]]);
          break;
        case 3: {
          const p = [];
          for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 52;
            p.push([Math.cos(a) * r, Math.sin(a) * r]);
          }
          poly(p);
          break;
        }
        case 4: {
          const p = [];
          for (let i = 0; i < 6; i++) p.push([Math.cos(i * Math.PI / 3) * 52, Math.sin(i * Math.PI / 3) * 52]);
          g.beginPath();
          p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]));
          g.closePath();
          g.stroke();
          g.scale(0.55, 0.55);
          bolt();
          break;
        }
        case 5:
          poly([[0, -10], [-56, -34], [-40, 6], [-8, 14], [0, 40], [8, 14], [40, 6], [56, -34]]);
          break;
        case 6:
          poly([[0, -56], [30, -10], [40, 20], [20, 50], [0, 38], [-20, 50], [-40, 20], [-26, -10]]);
          break;
        case 7:
          g.beginPath();
          g.ellipse(0, 0, 52, 20, 0, 0, TAU);
          g.stroke();
          g.beginPath();
          g.ellipse(0, 0, 52, 20, 1.05, 0, TAU);
          g.stroke();
          g.beginPath();
          g.ellipse(0, 0, 52, 20, -1.05, 0, TAU);
          g.stroke();
          g.beginPath();
          g.arc(0, 0, 9, 0, TAU);
          g.fill();
          break;
        case 8:
          poly([[-46, -48], [46, -48], [46, 6], [0, 56], [-46, 6]]);
          g.fillStyle = c2;
          g.scale(0.55, 0.55);
          bolt();
          break;
        case 9:
          poly([[-36, -52], [36, -52], [6, 0], [36, 52], [-36, 52], [-6, 0]]);
          break;
      }
    });
    _emblemCache[key] = t;
    return t;
  }
  function suitTex(design, c1, c2) {
    const key = design + c1 + c2;
    if (_suitCache[key]) return _suitCache[key];
    const t = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = c1;
      g.fillRect(0, 0, w, h);
      if (design === 1) {
        g.fillStyle = c2;
        g.fillRect(w / 2, 0, w / 2, h);
      }
      if (design === 3) {
        g.fillStyle = c2;
        g.fillRect(0, h * 0.3, w, h * 0.18);
        g.fillRect(0, h * 0.62, w, 6);
      }
      if (design === 4) {
        g.fillStyle = "rgba(0,0,0,0.55)";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = c2;
        g.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.moveTo(i * 24 + 6, 0);
          g.lineTo(i * 24 - 8, h);
          g.stroke();
        }
        g.beginPath();
        g.moveTo(0, h / 2);
        g.lineTo(w, h / 2);
        g.stroke();
      }
      if (design === 5) {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, c1);
        gr.addColorStop(1, c2);
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "rgba(255,255,255,0.7)";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(10, 10);
        g.lineTo(60, 50);
        g.lineTo(40, 55);
        g.lineTo(100, 118);
        g.stroke();
      }
      if (design === 2) {
        g.strokeStyle = "rgba(0,0,0,0.5)";
        g.lineWidth = 3;
        for (let y = 0; y < h; y += 32) {
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(w, y);
          g.stroke();
        }
      }
      if (design === 0) {
        g.fillStyle = c2;
        g.fillRect(0, h * 0.88, w, h * 0.12);
      }
    }, true);
    _suitCache[key] = t;
    return t;
  }
  const _gs = (t) => Math.exp(-t * t);
  const _sm = (a, b, x) => {
    x = clamp((x - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };
  function _smoothArr(a, passes) {
    for (let p = 0; p < passes; p++) {
      const o = a.slice();
      for (let i = 1; i < a.length - 1; i++) a[i] = (o[i - 1] + o[i] * 2 + o[i + 1]) / 4;
    }
  }
  function ringsFrom(keys, N) {
    const out = [], F = ["rx", "rz", "cx", "cz"];
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1) * (keys.length - 1), k = Math.min(keys.length - 2, Math.floor(f)), u = f - k, a = keys[k], b = keys[k + 1];
      const r = { y: lerp(a.y, b.y, u) };
      for (const fl of F) r[fl] = lerp(a[fl] || 0, b[fl] || 0, u);
      out.push(r);
    }
    for (const fl of F) {
      const arr = out.map((r) => r[fl]);
      _smoothArr(arr, 2);
      out.forEach((r, i) => r[fl] = arr[i]);
    }
    return out;
  }
  function loft(rings, seg, pw = 2.4) {
    const n = rings.length, pos = [], uv = [], idx = [], ex = 2 / pw;
    let ymin = 1e9, ymax = -1e9;
    for (const r of rings) {
      ymin = Math.min(ymin, r.y);
      ymax = Math.max(ymax, r.y);
    }
    for (let i = 0; i < n; i++) {
      const r = rings[i];
      for (let j = 0; j <= seg; j++) {
        const th = j / seg * TAU, s = Math.sin(th), c = Math.cos(th);
        pos.push((r.cx || 0) + r.rx * Math.sign(s) * Math.pow(Math.abs(s), ex), r.y, (r.cz || 0) + r.rz * Math.sign(c) * Math.pow(Math.abs(c), ex));
        uv.push(j / seg, (r.y - ymin) / (ymax - ymin || 1));
      }
    }
    const flip = rings[0].y < rings[n - 1].y;
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nr = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      const a = i * (seg + 1), b = a + seg;
      const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
      nr.setXYZ(a, x / l, y / l, z / l);
      nr.setXYZ(b, x / l, y / l, z / l);
    }
    return g;
  }
  function limbGeo(len, prof, seg, rzK = 0.93, pw = 2.2) {
    const N = prof.length * 3, keys = prof.map(([t, r]) => ({ y: -t * len, rx: r, rz: r * rzK }));
    return loft(ringsFrom(keys, N), seg, pw);
  }
  const _HP = [{ jaw: 0.22, cheek: 0.03, chin: 0.06, brow: 0.04, nose: 0.15 }, { jaw: 0.3, cheek: 0.07, chin: 0.08, brow: 0.06, nose: 0.17 }, { jaw: 0.12, cheek: 0, chin: 0.03, brow: 0.02, nose: 0.12 }, { jaw: 0.1, cheek: 0.03, chin: 0.1, brow: 0.06, nose: 0.16 }, { jaw: 0.2, cheek: 0.01, chin: 0.04, brow: 0.02, nose: 0.11 }];
  function headGeo(face, lod) {
    return geo("head" + face + lod, () => {
      const ws = lod ? 40 : 20, hs = lod ? 30 : 14;
      const g = new T.SphereGeometry(1, ws, hs), p = g.attributes.position, P = _HP[face % 5];
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const front = _sm(-0.15, 0.55, z), ax = Math.abs(x);
        const low = _sm(0.12, -0.95, y);
        x *= 1 - P.jaw * low;
        if (z > 0) z *= 1 - 0.1 * low;
        else z *= 1 - 0.04 * low;
        if (y < -0.35 && z > 0) z += P.chin * _sm(-0.35, -0.85, y) * 0.5;
        x *= 1 + P.cheek * _gs(y / 0.28) * front;
        z += P.brow * _gs((y - 0.26) / 0.09) * _sm(0.35, 0.85, z) * (1 - 0.45 * ax);
        z -= 0.05 * _gs((ax - 0.36) / 0.13) * _gs((y - 0.12) / 0.11) * front;
        z += P.nose * _gs(x / 0.095) * _gs((y + 0.16) / 0.17) * _sm(0.55, 0.95, z);
        z += 0.045 * _gs((ax - 0.11) / 0.05) * _gs((y + 0.28) / 0.06) * front;
        z += 0.03 * _gs((y + 0.56) / 0.06) * _gs(x / 0.26) * front;
        z -= 0.04 * _gs((y + 0.7) / 0.05) * _gs(x / 0.2) * front;
        z -= 0.05 * _sm(0.4, 0.95, y) * front;
        p.setXYZ(i, x, y, z);
      }
      g.computeVertexNormals();
      const nr = g.attributes.normal;
      for (let iy = 0; iy <= hs; iy++) {
        const a = iy * (ws + 1), b = a + ws;
        const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
        nr.setXYZ(a, x / l, y / l, z / l);
        nr.setXYZ(b, x / l, y / l, z / l);
      }
      return g;
    });
  }
  const _faceCache = {};
  function faceTex(app, W) {
    const skin = SKINS[app.skin % SKINS.length] || app.skinHex || "#d9a37c";
    const key = [skin, app.eye, app.hairColor, app.facial, app.face, W].join("|");
    if (_faceCache[key]) return _faceCache[key];
    const H = W / 2, U = W / TAU, s = W / 512;
    const hc = new C3(app.hairColor);
    const t = canvasTex(W, H, (g) => {
      const px = (x, y) => {
        const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
        return [Math.atan2(z, -x) / TAU * W, Math.acos(clamp(y, -1, 1)) / Math.PI * H];
      };
      g.fillStyle = skin;
      g.fillRect(0, 0, W, H);
      const blob = (x, y, rx, ry, col, blur, rot = 0) => {
        const [cx, cy] = px(x, y);
        g.save();
        g.filter = `blur(${blur * s}px)`;
        g.fillStyle = col;
        g.beginPath();
        g.ellipse(cx, cy, rx * U, ry * U, rot, 0, TAU);
        g.fill();
        g.restore();
      };
      for (const sd of [-1, 1]) {
        blob(sd * 0.52, -0.22, 0.16, 0.1, "rgba(210,100,90,0.20)", 5);
        blob(sd * 0.36, 0.12, 0.2, 0.1, "rgba(70,35,30,0.30)", 4);
        blob(sd * 0.36, 0.2, 0.2, 0.05, "rgba(60,30,30,0.25)", 3);
        blob(sd * 0.17, -0.2, 0.035, 0.18, "rgba(60,30,25,0.22)", 3);
        blob(sd * 0.09, -0.3, 0.03, 0.02, "rgba(30,10,10,0.85)", 1);
        const [ex, ey] = px(sd * 0.36, 0.12);
        g.save();
        g.fillStyle = "#f1efe9";
        g.beginPath();
        g.ellipse(ex, ey, 0.085 * U, 0.042 * U, 0, 0, TAU);
        g.fill();
        g.fillStyle = app.eye;
        g.beginPath();
        g.arc(ex, ey, 0.037 * U, 0, TAU);
        g.fill();
        g.fillStyle = "#080606";
        g.beginPath();
        g.arc(ex, ey, 0.018 * U, 0, TAU);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.9)";
        g.beginPath();
        g.arc(ex - 0.012 * U, ey - 0.014 * U, 8e-3 * U, 0, TAU);
        g.fill();
        g.strokeStyle = "rgba(25,12,10,0.85)";
        g.lineWidth = 2.2 * s;
        g.beginPath();
        g.ellipse(ex, ey, 0.09 * U, 0.046 * U, 0, Math.PI * 1.05, Math.PI * 1.95);
        g.stroke();
        g.restore();
        const [b0x, b0y] = px(sd * 0.14, 0.33), [b1x, b1y] = px(sd * 0.36, 0.4), [b2x, b2y] = px(sd * 0.58, 0.33);
        g.save();
        g.strokeStyle = "#" + hc.clone().multiplyScalar(0.8).getHexString();
        g.globalAlpha = 0.92;
        g.lineCap = "round";
        g.lineWidth = (0.045 + (app.face === 1 || app.face === 3 ? 0.012 : 0)) * U;
        g.beginPath();
        g.moveTo(b0x, b0y + 3 * s);
        g.quadraticCurveTo(b1x, b1y - 4 * s, b2x, b2y + 2 * s);
        g.stroke();
        g.restore();
      }
      const [mx, my] = px(0, -0.56);
      g.save();
      g.fillStyle = "#" + new C3(skin).lerp(new C3("#a8484e"), 0.5).getHexString();
      g.beginPath();
      g.ellipse(mx, my - 4e-3 * U, 0.12 * U, 0.02 * U, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#" + new C3(skin).lerp(new C3("#b85a5c"), 0.55).getHexString();
      g.beginPath();
      g.ellipse(mx, my + 0.022 * U, 0.1 * U, 0.024 * U, 0, 0, TAU);
      g.fill();
      g.strokeStyle = "rgba(50,15,15,0.8)";
      g.lineWidth = 1.6 * s;
      g.beginPath();
      g.moveTo(mx - 0.12 * U, my);
      g.quadraticCurveTo(mx, my + 0.012 * U, mx + 0.12 * U, my);
      g.stroke();
      g.restore();
      const hairCol = "#" + hc.getHexString();
      const dots = (x0, x1, y0, y1, n, a) => {
        g.save();
        g.fillStyle = hairCol;
        for (let i = 0; i < n; i++) {
          const x = rnd(x0, x1), y = rnd(y0, y1);
          if (x * x + y * y > 0.96) continue;
          const [qx, qy] = px(x, y);
          g.globalAlpha = a * rnd(0.5, 1);
          g.fillRect(qx, qy, 1.6 * s, 1.6 * s);
        }
        g.restore();
      };
      const poly = (pts, a, blur) => {
        g.save();
        g.filter = `blur(${blur * s}px)`;
        g.globalAlpha = a;
        g.fillStyle = hairCol;
        g.beginPath();
        pts.forEach(([x, y], i) => {
          const [qx, qy] = px(x, y);
          i ? g.lineTo(qx, qy) : g.moveTo(qx, qy);
        });
        g.closePath();
        g.fill();
        g.restore();
      };
      const f = app.facial;
      if (f === 1) dots(-0.7, 0.7, -0.95, -0.3, 2600 * s * s, 0.45);
      if (f === 2 || f === 3) poly([[-0.2, -0.45], [0, -0.48], [0.2, -0.45], [0.26, -0.5], [0.14, -0.5], [0, -0.51], [-0.14, -0.5], [-0.26, -0.5]], 0.95, 1);
      if (f === 3) {
        poly([[-0.1, -0.68], [0.1, -0.68], [0.13, -0.88], [0, -0.98], [-0.13, -0.88]], 0.92, 1.5);
      }
      if (f === 4) {
        poly([[-0.75, 0], [-0.68, -0.4], [-0.5, -0.78], [-0.2, -1], [0.2, -1], [0.5, -0.78], [0.68, -0.4], [0.75, 0], [0.6, -0.32], [0.3, -0.45], [0.16, -0.52], [0.13, -0.6], [0.2, -0.62], [-0.2, -0.62], [-0.13, -0.6], [-0.16, -0.52], [-0.3, -0.45], [-0.6, -0.32]], 0.94, 1.2);
        dots(-0.8, 0.8, -1, -0.1, 1500 * s * s, 0.6);
        const [lx, ly] = px(0, -0.57);
        g.save();
        g.fillStyle = "#" + new C3(skin).lerp(new C3("#a8484e"), 0.45).getHexString();
        g.beginPath();
        g.ellipse(lx, ly, 0.1 * U, 0.025 * U, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    });
    _faceCache[key] = t;
    return t;
  }
  let _hairTex = null;
  function hairTex() {
    return _hairTex || (_hairTex = (() => {
      const t = canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = "#b8b8b8";
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 260; i++) {
          const v = rndi(110, 255);
          g.strokeStyle = `rgb(${v},${v},${v})`;
          g.lineWidth = rnd(0.6, 1.8);
          const x = rnd(0, w);
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x + rnd(-3, 3), h);
          g.stroke();
        }
      }, true);
      t.repeat.set(3, 1);
      return t;
    })());
  }
  const UG = {};
  function ug() {
    if (UG.sph) return UG;
    UG.sph = new T.SphereGeometry(1, 16, 11);
    UG.sphL = new T.SphereGeometry(1, 9, 6);
    UG.box = new T.BoxGeometry(1, 1, 1);
    UG.cyl = new T.CylinderGeometry(1, 1, 1, 10, 1);
    UG.cone = new T.ConeGeometry(1, 1, 8, 1);
    return UG;
  }
  const _mx = new T.Matrix4();
  const _q = new T.Quaternion();
  const _e = new T.Euler();
  const _p = new V3();
  const _sc = new V3();
  function MX(x, y, z, rx, ry, rz, sx, sy, sz) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _sc.set(sx, sy, sz);
    return _mx.compose(_p, _q, _sc).clone();
  }
  function Parts() {
    const m = /* @__PURE__ */ new Map();
    return { add(j, g, mat, mx) {
      let jm = m.get(j);
      if (!jm) m.set(j, jm = /* @__PURE__ */ new Map());
      let l = jm.get(mat);
      if (!l) jm.set(mat, l = []);
      const c = g.clone();
      if (mx) c.applyMatrix4(mx);
      l.push(c);
    }, flush() {
      m.forEach((jm, j) => jm.forEach((l, mat) => {
        let g = l.length === 1 ? l[0] : PP.mergeGeometries(l, false);
        if (!g) {
          for (const x of l) {
            const me2 = new T.Mesh(x, mat);
            me2.castShadow = true;
            j.add(me2);
          }
          return;
        }
        const me = new T.Mesh(g, mat);
        me.castShadow = true;
        j.add(me);
      }));
    } };
  }
  const BODY = [{ w: 0.36, t: 0.2, lr: 0.075, ar: 0.045 }, { w: 0.42, t: 0.22, lr: 0.085, ar: 0.05 }, { w: 0.48, t: 0.24, lr: 0.092, ar: 0.058 }, { w: 0.56, t: 0.3, lr: 0.105, ar: 0.062 }];
  const Char = {
    mat(color, rough = 0.7, metal = 0.05, extra) {
      const m = new T.MeshStandardMaterial(Object.assign({ color: new C3(color), roughness: rough, metalness: metal }, extra));
      return this.rim(m);
    },
    // Fresnel rim light: separates characters from the dark city and gives silhouettes volume (stronger at night)
    rim(m) {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = UNI.uNight;
        sh.fragmentShader = "uniform float uNight;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float rf=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),2.6); totalEmissiveRadiance += vec3(0.30,0.42,0.7)*rf*(0.22+0.55*uNight); }`);
      };
      m.customProgramCacheKey = () => "charrim";
      return m;
    },
    limb(len, r0, r1, mat) {
      const g = geo("limb" + len.toFixed(2) + r0.toFixed(3) + r1.toFixed(3), () => {
        const x = new T.CylinderGeometry(r0, r1, len, 10, 1);
        x.translate(0, -len / 2, 0);
        return x;
      });
      const m = new T.Mesh(g, mat);
      m.castShadow = true;
      return m;
    },
    ball(r, mat, sx = 1, sy = 1, sz = 1) {
      const m = new T.Mesh(geo("ball", () => new T.SphereGeometry(1, 14, 10)), mat);
      m.scale.set(r * sx, r * sy, r * sz);
      m.castShadow = true;
      return m;
    },
    boxm(w, h, d, mat) {
      const m = new T.Mesh(geo("box", () => new T.BoxGeometry(1, 1, 1)), mat);
      m.scale.set(w, h, d);
      m.castShadow = true;
      return m;
    },
    build(app, o = {}) {
      app = Object.assign({}, DEFAULT_APP, app || {});
      const hero = !!o.hero, detail = o.detail !== false;
      const B = BODY[app.body] || BODY[1];
      ug();
      const root = new T.Group();
      const scale = lerp(0.92, 1.08, app.height) * (o.scale || 1);
      const h = { group: root, app, hero, a: { mode: "idle", phase: Math.random() * 6, spd: 0, spdN: 0, atkT: 0, atkKind: 0, hit: 0, pitch: 0, aim: 0, fight: false }, cur: {}, mats: {} };
      const SEG = detail ? 18 : 10, skinHex = SKINS[app.skin % SKINS.length] || app.skinHex || "#d9a37c";
      const skin = this.mat(skinHex, 0.58, 0, { emissive: new C3(skinHex).multiplyScalar(0.06) }), hairM = this.mat(app.hairColor, 0.45, 0.12, { map: hairTex(), bumpMap: hairTex(), bumpScale: 0.6 });
      const suitMap = hero ? suitTex(app.suit, app.c1, app.c2) : null;
      const fab = { roughness: 0.62, metalness: 0.12 };
      const topM = hero ? this.mat(16777215, 0.42, 0.28, { map: suitMap }) : this.mat(app.outfitCol, 0.88), botM = hero ? this.mat(16777215, 0.42, 0.28, { map: suitMap }) : this.mat(app.bottomCol, 0.85);
      const bootM = this.mat(hero ? app.bootsCol : o.shoe || "#2a2a2a", 0.45, hero ? 0.45 : 0.1), gloveM = this.mat(hero ? app.glovesCol : skinHex, 0.5, hero ? 0.35 : 0);
      const accM = hero ? this.mat(app.c2, 0.35, 0.55) : null, glowM = hero ? new T.MeshBasicMaterial({ color: new C3(app.lightning).multiplyScalar(2.2), toneMapped: false }) : null;
      h.mats = { skin, hair: hairM, top: topM, bot: botM };
      const J = (p, x, y, z) => {
        const g = new T.Group();
        g.position.set(x, y, z);
        p.add(g);
        return g;
      };
      const pelvis = J(root, 0, 0.93, 0);
      h.pelvis = pelvis;
      const spine = J(pelvis, 0, 0.04, 0);
      h.spine = spine;
      const P = Parts(), add = (j, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => P.add(j, g, m, MX(x, y, z, rx, ry, rz, sx, sy, sz));
      const sph = (j, m, r, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => add(j, detail ? UG.sph : UG.sphL, m, x, y, z, rx, ry, rz, r * sx, r * sy, r * sz), bx = (j, m, w, hh, d, x, y, z, rx, ry, rz) => add(j, UG.box, m, x, y, z, rx || 0, ry || 0, rz || 0, w, hh, d);
      const tk = [{ y: -0.12, rx: B.w * 0.4, rz: B.t * 0.47 }, { y: 0.04, rx: B.w * 0.385, rz: B.t * 0.44 }, { y: 0.18, rx: B.w * 0.44, rz: B.t * 0.49 }, { y: 0.33, rx: B.w * 0.53, rz: B.t * 0.56 }, { y: 0.44, rx: B.w * 0.56, rz: B.t * 0.5 }, { y: 0.51, rx: B.w * 0.42, rz: B.t * 0.4 }, { y: 0.555, rx: B.w * 0.2, rz: B.t * 0.28 }, { y: 0.585, rx: 0.025, rz: 0.025 }];
      const tr = ringsFrom(tk, 20);
      P.add(spine, loft(tr.slice().reverse(), SEG, 2.5), topM);
      const rzAt = (y) => {
        for (let i = 0; i < tr.length - 1; i++) {
          if (y >= tr[i].y && y <= tr[i + 1].y) return lerp(tr[i].rz, tr[i + 1].rz, (y - tr[i].y) / (tr[i + 1].y - tr[i].y));
        }
        return B.t * 0.5;
      };
      const rxAt = (y) => {
        for (let i = 0; i < tr.length - 1; i++) {
          if (y >= tr[i].y && y <= tr[i + 1].y) return lerp(tr[i].rx, tr[i + 1].rx, (y - tr[i].y) / (tr[i + 1].y - tr[i].y));
        }
        return B.w * 0.5;
      };
      const hk = [{ y: 0.07, rx: B.w * 0.41, rz: B.t * 0.45 }, { y: 0, rx: B.w * 0.45, rz: B.t * 0.5, cz: -8e-3 }, { y: -0.09, rx: B.w * 0.46, rz: B.t * 0.52, cz: -0.01 }, { y: -0.16, rx: B.w * 0.4, rz: B.t * 0.45 }, { y: -0.2, rx: B.w * 0.18, rz: B.t * 0.22 }, { y: -0.215, rx: 0.02, rz: 0.02 }];
      P.add(pelvis, loft(ringsFrom(hk, 14), SEG, 2.4), botM);
      const neck = J(spine, 0, 0.55, 0);
      const headJ = J(neck, 0, 0.06, 0);
      h.head = headJ;
      const hood = hero && app.mask >= 2;
      P.add(neck, loft(ringsFrom([{ y: 0.12, rx: 0.045, rz: 0.045 }, { y: 0.04, rx: 0.05, rz: 0.052 }, { y: -0.04, rx: 0.056, rz: 0.06 }], 6), 10, 2.2), hood ? topM : skin);
      const shW = B.w / 2 + B.ar + 0.015, shY = 0.47;
      const sleeveLong = hero || app.outfit !== 0;
      const ar = B.ar;
      const uaP = [[0, ar * 1.05], [0.3, ar * 1.16], [0.7, ar * 0.96], [1, ar * 0.86]], faP = [[0, ar * 0.88], [0.22, ar * 0.95], [0.6, ar * 0.76], [1, ar * 0.6]];
      const uaG = limbGeo(0.3, uaP, detail ? 12 : 8), faG = limbGeo(0.27, faP, detail ? 12 : 8), uaS = limbGeo(0.16, [[0, ar * 1.14], [0.5, ar * 1.26], [1, ar * 1.22]], detail ? 12 : 8);
      const mkArm = (s) => {
        const sh = J(spine, s * shW, shY, 0);
        sph(sh, topM, ar * 1.12, 0, 5e-3, 0, 1, 0.95, 1);
        P.add(sh, uaG, sleeveLong ? topM : skin);
        if (!sleeveLong) P.add(sh, uaS, topM);
        const el2 = J(sh, 0, -0.3, 0);
        sph(el2, sleeveLong ? hero ? botM : topM : skin, ar * 0.9, 0, 0, 0);
        P.add(el2, faG, hero ? botM : sleeveLong ? topM : skin);
        const hm = hero ? gloveM : skin;
        const hand = J(el2, 0, -0.3, 0);
        sph(hand, hm, 0.045, 0, -0.03, 0, 0.85, 1.15, 0.55);
        if (detail) {
          for (let i = 0; i < 4; i++) {
            add(hand, UG.cyl, hm, (i - 1.5) * 0.0165, -0.088, 0.012, 0.35, 0, 0, 85e-4, 0.056, 85e-4);
          }
          add(hand, UG.cyl, hm, s * -0.034, -0.045, 0.02, 0.4, 0, s * -0.7, 95e-4, 0.045, 95e-4);
        } else sph(hand, hm, 0.04, 0, -0.07, 0.01, 0.9, 1.1, 0.6);
        if (hero && app.gloves === 0) {
          P.add(el2, limbGeo(0.12, [[0, ar * 0.7], [0.6, ar * 0.78], [1, ar * 0.9]], 10), gloveM, MX(0, -0.17, 0, 0, 0, 0, 1, 1, 1));
        }
        if (hero && app.suit === 2) {
          sph(sh, accM, 0.095, s * 0.015, 0.025, 0, 1, 0.65, 1.05);
          bx(el2, accM, 0.1, 0.12, 0.1, 0, -0.08, 0.01);
        }
        if (hero && glowM && app.suit !== 4) {
          const pts = [];
          for (let i = 0; i <= 8; i++) {
            const t = i / 8;
            pts.push(new V3(s * (ar * (1 + 0.1 * Math.sin(t * 3)) + 4e-3), -0.3 * t, 0));
          }
          P.add(sh, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 8, 55e-4, 4, false), glowM);
          const pts2 = [];
          for (let i = 0; i <= 6; i++) {
            const t = i / 6;
            pts2.push(new V3(s * (ar * (0.9 - 0.25 * t) + 4e-3), -0.27 * t, 0));
          }
          P.add(el2, new T.TubeGeometry(new T.CatmullRomCurve3(pts2), 6, 5e-3, 4, false), glowM);
        }
        return { sh, el: el2, hand };
      };
      h.aL = mkArm(-1);
      h.aR = mkArm(1);
      const lr = B.lr;
      const thP = [[0, lr * 1.22], [0.25, lr * 1.18], [0.7, lr * 0.95], [1, lr * 0.8]], shP = [[0, lr * 0.8], [0.2, lr * 0.88], [0.55, lr * 0.68], [1, lr * 0.52]];
      const thG = limbGeo(0.46, thP, detail ? 12 : 8, 0.95), shG = limbGeo(0.44, shP, detail ? 12 : 8, 0.95);
      const mkLeg = (s) => {
        const hp = J(pelvis, s * B.w * 0.26, -0.06, 0);
        P.add(hp, thG, botM);
        sph(hp, botM, lr * 1.1, 0, 0.01, 0);
        const kn = J(hp, 0, -0.46, 0);
        sph(kn, botM, lr * 0.82, 0, 0, 5e-3);
        P.add(kn, shG, botM);
        const sole = hero || app.boots !== 3 ? bootM : this.mat("#e8e8e8", 0.6);
        const bt = hero ? app.boots : 3;
        const fk = [{ y: -0.08, rx: 0.036, rz: 0.04 }, { y: -0.03, rx: 0.046, rz: 0.044 }, { y: 0.07, rx: 0.052, rz: 0.04 }, { y: 0.15, rx: 0.05, rz: 0.028 }, { y: 0.215, rx: 0.036, rz: 0.017 }, { y: 0.235, rx: 0.016, rz: 8e-3 }];
        const fg = loft(ringsFrom(fk, 10), 10, 2.6);
        fg.rotateX(Math.PI / 2);
        P.add(kn, fg, bootM, MX(0, -0.455, -0.02, 0, 0, 0, bt === 1 ? 1.12 : 1, bt === 1 ? 1.12 : 1, 1.02));
        if (bt !== 3 || true) bx(kn, sole, 0.1, 0.018, 0.27, 0, -0.5, 0.06);
        if (hero && bt <= 2) {
          P.add(kn, limbGeo(0.22, [[0, lr * 0.86], [0.5, lr * 0.74], [1, lr * 0.66]].map(([t, r]) => [t, r * (bt === 1 ? 1.12 : 1.04)]), 12, 0.95), bootM, MX(0, -0.22, 0, 0, 0, 0, 1, 1, 1));
          bx(kn, accM, lr * 1.55, 0.02, lr * 1.55, 0, -0.225, 0);
        }
        if (bt === 2 && hero) {
          bx(kn, accM, 0.014, 0.1, 0.2, s * 0.085, -0.3, -0.05, 0.4);
        }
        if (hero && app.suit === 2) {
          bx(kn, accM, 0.13, 0.13, 0.08, 0, 0, lr * 0.85);
        }
        if (hero && glowM && app.suit !== 4) {
          const pts = [];
          for (let i = 0; i <= 8; i++) {
            const t = i / 8;
            pts.push(new V3(s * (lr * lerp(1.15, 0.8, t) + 4e-3), -0.46 * t, 0));
          }
          P.add(hp, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 8, 55e-4, 4, false), glowM);
          const p2 = [];
          for (let i = 0; i <= 6; i++) {
            const t = i / 6;
            p2.push(new V3(s * (lr * lerp(0.82, 0.55, t) + 4e-3), -0.2 * t - 0.02, 0));
          }
          P.add(kn, new T.TubeGeometry(new T.CatmullRomCurve3(p2), 6, 5e-3, 4, false), glowM);
        }
        return { hp, kn };
      };
      h.lL = mkLeg(-1);
      h.lR = mkLeg(1);
      if (!hero) {
        const white = this.mat("#f2f4f6", 0.8);
        if (app.outfit === 3) {
          const ck = [{ y: 0.02, rx: B.w * 0.5, rz: B.t * 0.58 }, { y: -0.25, rx: B.w * 0.56, rz: B.t * 0.62 }, { y: -0.55, rx: B.w * 0.6, rz: B.t * 0.64 }, { y: -0.6, rx: B.w * 0.6, rz: B.t * 0.64 }];
          P.add(pelvis, loft(ringsFrom(ck, 8), SEG, 2.4), white);
          bx(spine, white, 0.07, 0.4, 0.02, -0.07, 0.3, rzAt(0.3) + 4e-3, 0, 0, 0.35);
          bx(spine, white, 0.07, 0.4, 0.02, 0.07, 0.3, rzAt(0.3) + 4e-3, 0, 0, -0.35);
        }
        if (app.outfit === 1) {
          sph(neck, topM, 0.13, 0, 0, -0.07, 1.1, 0.8, 0.9);
          bx(spine, this.mat("#d8d8d8", 0.9), 8e-3, 0.13, 6e-3, -0.03, 0.4, rzAt(0.4) + 4e-3);
          bx(spine, this.mat("#d8d8d8", 0.9), 8e-3, 0.13, 6e-3, 0.03, 0.4, rzAt(0.4) + 4e-3);
          sph(spine, topM, 1, 0, 0.12, rzAt(0.12) + 4e-3, 0.14, 0.06, 0.012);
        }
        if (app.outfit === 2 || app.outfit === 4) {
          const lap = this.mat(app.outfit === 4 ? "#22262e" : app.outfitCol, 0.8);
          bx(spine, this.mat("#e8e8e8", 0.8), 0.1, 0.3, 0.012, 0, 0.38, rzAt(0.38) + 6e-3);
          bx(spine, lap, 0.09, 0.34, 0.016, -0.075, 0.37, rzAt(0.37) + 0.012, 0, 0, 0.32);
          bx(spine, lap, 0.09, 0.34, 0.016, 0.075, 0.37, rzAt(0.37) + 0.012, 0, 0, -0.32);
          if (app.outfit === 4) bx(spine, this.mat(app.outfitCol, 0.5), 0.028, 0.26, 0.012, 0, 0.32, rzAt(0.32) + 0.016);
          if (app.outfit === 2) bx(spine, lap, B.w * 1, 0.05, B.t * 1, 0, -0.02, 0);
        }
        if (app.outfit === 0) bx(spine, topM, 0.1, 0.012, 0.01, 0, 0.5, rzAt(0.5) + 2e-3);
        if (app.outfit === 5) bx(spine, white, 0.012, 0.5, 0.012, 0, 0.28, rzAt(0.28) + 4e-3);
        bx(pelvis, this.mat("#2a1c14", 0.6, 0.2), B.w * 0.86, 0.035, B.t * 0.9, 0, 0, 0);
      }
      if (hero) {
        const em = new T.Mesh(geo("plane", () => new T.PlaneGeometry(1, 1)), new T.MeshBasicMaterial({ map: emblemTex(app.emblem, app.emblemCol, app.c2), transparent: true, toneMapped: false }));
        em.material.color.setScalar(1.4);
        em.scale.set(0.2, 0.2, 1);
        em.position.set(0, 0.34, rzAt(0.34) + 0.016);
        spine.add(em);
        P.add(pelvis, loft(ringsFrom([{ y: 0.075, rx: B.w * 0.43, rz: B.t * 0.455 }, { y: 0.05, rx: B.w * 0.44, rz: B.t * 0.465 }, { y: 0, rx: B.w * 0.45, rz: B.t * 0.47 }, { y: -0.01, rx: B.w * 0.44, rz: B.t * 0.46 }], 4), SEG, 2.4), accM);
        bx(pelvis, glowM, 0.045, 0.035, 0.012, 0, 0.03, B.t * 0.47 + 4e-3);
        if (app.suit === 2) {
          const pl = this.mat(app.c2, 0.4, 0.6);
          bx(spine, pl, B.w * 0.92, 0.2, 0.02, 0, 0.36, rzAt(0.36) + 6e-3);
          em.position.z += 0.012;
          for (const sd of [-1, 1]) sph(spine, pl, 1, sd * (shW - 0.01), shY + 0.02, 0, 0.085, 0.045, 0.085);
        }
        if (glowM && app.suit !== 4) for (const sd of [-1, 1]) {
          const pts = [];
          for (let i = 0; i <= 8; i++) {
            const y = lerp(0.46, 0.05, i / 8), th = 1.05, sn = Math.sin(th), cs = Math.cos(th);
            pts.push(new V3(sd * (rxAt(y) * Math.pow(sn, 0.83) + 4e-3), y, rzAt(y) * Math.pow(cs, 0.83) + 4e-3));
          }
          P.add(spine, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 6e-3, 4, false), glowM);
        }
      }
      const fv = [[1, 1, 1], [0.94, 1.06, 0.98], [1.06, 0.97, 1.04], [1, 1, 1.06], [1.04, 0.98, 1]][app.face % 5];
      h.fv = fv;
      const faceMat = hood ? skin : new T.MeshStandardMaterial({ map: faceTex(app, detail ? 1024 : 512), roughness: 0.58, metalness: 0, emissive: new C3(skinHex).multiplyScalar(0.06) });
      const head = new T.Mesh(headGeo(app.face, detail ? 1 : 0), faceMat);
      head.scale.set(0.118 * fv[0], 0.134 * fv[1], 0.118 * fv[2]);
      head.position.y = 0.11;
      head.castShadow = true;
      headJ.add(head);
      h.headMesh = head;
      const eyeY = 0.125, hide = hood;
      if (!hide) for (const sd of [-1, 1]) {
        if (detail) sph(headJ, skin, 0.012, sd * 0.113 * fv[0], 0.105, -5e-3, 0.5, 1.4, 1, 0, 0, sd * 0.2);
      }
      if (detail && !hide) {
        const white = this.mat("#f1efe9", 0.3), iris = this.mat(app.eye, 0.25, 0.1), glow = hero && app.mask >= 1 ? new T.MeshBasicMaterial({ color: new C3(app.eyeGlow).multiplyScalar(2.2), toneMapped: false }) : null, pup = new T.MeshBasicMaterial({ color: 328451 }), shine = new T.MeshBasicMaterial({ color: 16777215 });
        if (!(hero && app.mask >= 4)) for (const sd of [-1, 1]) {
          const ex = sd * 0.04 * fv[0], ez = 0.089 * fv[2];
          sph(headJ, white, 0.0205, ex, eyeY, ez, 1, 0.95, 0.9);
          sph(headJ, glow || iris, 0.0125, ex, eyeY, ez + 0.0125, 1, 1, 0.5);
          if (!glow) {
            sph(headJ, pup, 6e-3, ex, eyeY, ez + 0.0195, 1, 1, 0.4);
            sph(headJ, shine, 28e-4, ex - 45e-4, eyeY + 5e-3, ez + 0.0205, 1, 1, 0.5);
          }
          sph(headJ, skin, 0.0235, ex, eyeY + 45e-4, ez - 12e-4, 1.06, 0.7, 1.02, -0.5);
        }
      }
      if (!hide) {
        const hs = app.hair;
        const R = 0.118;
        const cap = (sc, thMax, tilt = 0.18, sy = 1, ox = 0, oy = 0.11, oz = 0) => {
          const g = geo("hcap" + thMax, () => new T.SphereGeometry(1, 22, 12, 0, TAU, 0, Math.PI * thMax));
          add(headJ, g, hairM, ox, oy, oz, -tilt, 0, 0, R * sc * fv[0], R * sc * 1.14 * fv[1] * sy, R * sc * fv[2]);
        };
        const bl = (w, hh, d, x, y, z, rx = 0, ry = 0, rz = 0) => sph(headJ, hairM, 1, x, y, z, w, hh, d, rx, ry, rz);
        if (hs === 1) cap(1.015, 0.46, 0.3);
        else if (hs === 2) {
          cap(1.06, 0.48, 0.36);
          bl(0.085, 0.035, 0.07, 0, 0.215, 0.06, 0.4);
        } else if (hs === 3) {
          cap(1.06, 0.49, 0.38);
          bl(0.11, 0.04, 0.09, 0.025, 0.225, 0.06, 0.3, 0, -0.3);
          bl(0.06, 0.03, 0.05, 0.07, 0.2, 0.095, 0.2, 0, -0.5);
        } else if (hs === 4) {
          cap(1.08, 0.5, 0.4);
          P.add(headJ, loft(ringsFrom([{ y: 0.12, rx: 0.13, rz: 0.05, cz: -0.1 }, { y: 0, rx: 0.135, rz: 0.06, cz: -0.1 }, { y: -0.14, rx: 0.12, rz: 0.055, cz: -0.095 }, { y: -0.26, rx: 0.085, rz: 0.04, cz: -0.09 }, { y: -0.3, rx: 0.02, rz: 0.015, cz: -0.09 }], 10), 14, 2.2), hairM);
          for (const sd of [-1, 1]) bl(0.026, 0.12, 0.09, sd * 0.118 * fv[0], 0.07, -0.02, 0, 0, sd * 0.06);
        } else if (hs === 5) {
          cap(1, 0.36, 0);
          for (let i = 0; i < 7; i++) {
            const t = i / 6, ang = lerp(-0.7, 0.8, t);
            add(headJ, UG.cone, hairM, 0, 0.11 + Math.cos(ang) * 0.14, Math.sin(ang) * 0.12 - 0.01, ang * 0.9, 0, 0, 0.026, 0.085, 0.026);
          }
        } else if (hs === 6) {
          cap(1.04, 0.46, 0.3);
          for (let i = 0; i < 16; i++) {
            const a = i / 16 * TAU, rr = 0.088 + i % 3 * 8e-3, yy = 0.2 + i % 2 * 0.02 - Math.abs(Math.sin(a)) * 0.01;
            bl(0.034, 0.034, 0.034, Math.cos(a) * rr * fv[0], yy, Math.sin(a) * rr * fv[2]);
          }
          for (let i = 0; i < 5; i++) bl(0.04, 0.04, 0.04, (i - 2) * 0.035, 0.23, i % 2 * 0.04 - 0.01);
        } else if (hs === 7) {
          cap(1.06, 0.48, 0.36);
          bl(0.04, 0.04, 0.04, 0, 0.17, -0.125);
          const pts = [new V3(0, 0.15, -0.13), new V3(0, 0.06, -0.19), new V3(0, -0.05, -0.2), new V3(0, -0.15, -0.17)];
          P.add(headJ, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 0.027, 8, false), hairM);
        }
      }
      if (hero && app.mask > 0) {
        const c1 = this.mat(app.c1, 0.35, 0.3, { map: null }), c2 = this.mat(app.c2, 0.35, 0.4), eyeM = new T.MeshBasicMaterial({ color: new C3(app.eyeGlow).multiplyScalar(2.4), toneMapped: false });
        const hb = (sx, sy, sz, ph, y = 0.11) => {
          const g = geo("hm" + ph, () => new T.SphereGeometry(1, 20, 14, 0, TAU, 0, Math.PI * ph));
          add(headJ, g, c1, 0, y, 0, 0, 0, 0, 0.112 * fv[0] * sx, 0.128 * fv[1] * sy, 0.112 * fv[2] * sz);
        };
        if (app.mask === 1) {
          bx(headJ, c1, 0.236 * fv[0], 0.052, 0.215 * fv[2], 0, eyeY, 0.012);
          for (const sd of [-1, 1]) bx(headJ, eyeM, 0.042, 0.02, 0.01, sd * 0.042, eyeY + 1e-3, 0.116);
        } else if (app.mask === 2) {
          hb(1.07, 1.06, 1.1, 0.78);
          sph(headJ, c1, 1, 0, 0.022, 5e-3, 0.105 * fv[0], 0.06, 0.1 * fv[2]);
          for (const sd of [-1, 1]) {
            bx(headJ, eyeM, 0.05, 0.018, 0.01, sd * 0.04, eyeY, 0.113, 0, 0, sd * 0.12);
          }
          bx(headJ, c2, 0.02, 0.06, 0.02, 0, 0.255, 0.04, 0.6);
        } else if (app.mask === 3 || app.mask === 5) {
          hb(1.07, 1.08, 1.1, 1);
          sph(headJ, c1, 1, 0, 0.035, 0, 0.11 * fv[0], 0.1, 0.105 * fv[2]);
          bx(headJ, eyeM, 0.19, app.mask === 3 ? 0.065 : 0.034, 0.05, 0, eyeY, 0.088);
          if (app.mask === 3) {
            bx(headJ, c2, 0.02, 0.14, 0.15, 0, 0.23, -0.01);
          } else {
            for (const sd of [-1, 1]) bx(headJ, c2, 0.012, 0.07, 0.1, sd * 0.118, 0.1, 0.02);
          }
        } else if (app.mask === 4) {
          bx(headJ, eyeM, 0.21, 0.045, 0.1, 0, eyeY, 0.078);
          bx(headJ, c1, 0.235 * fv[0], 0.06, 0.22 * fv[2], 0, eyeY, 0);
        }
      }
      P.flush();
      root.scale.setScalar(scale);
      h.scale = scale;
      h.shoW = shW;
      h.B = B;
      root.traverse((m) => {
        if (m.isMesh) m.castShadow = true;
      });
      return h;
    },
    // pose targets
    animate(h, dt) {
      const a = h.a, c = h.cur;
      a.phase += dt;
      const T0 = {};
      const set = (k2, v) => T0[k2] = v;
      const B = h.B;
      const mode = a.mode;
      let bob = 0, rootPitch = 0, rootRoll = 0, rootYaw = 0, rootY = 0, k = 16;
      const spdN = a.spdN, freq = 2.2 + a.spd * 0.55;
      const ph = a.runPh = (a.runPh || 0) + dt * (mode === "run" ? clamp(freq, 2.2, 15) : 0) * Math.PI * 2 * 0.5;
      const sw = Math.sin(ph), co = Math.cos(ph);
      const br = Math.sin(a.phase * 1.8) * 0.02;
      T0.pelvisX = 0;
      T0.spineX = br;
      T0.spineY = 0;
      T0.headX = -br;
      T0.aLsx = 0.1 + br * 2;
      T0.aLsz = 0.13;
      T0.aRsx = 0.06 - br * 2;
      T0.aRsz = -0.13;
      T0.aLe = -0.38 - br * 3;
      T0.aRe = -0.46 + br * 3;
      T0.spineZ = Math.sin(a.phase * 0.55) * 0.022;
      T0.headY = Math.sin(a.phase * 0.37) * 0.12;
      T0.lLh = 0;
      T0.lRh = 0;
      T0.lLk = 0;
      T0.lRk = 0;
      T0.aLsy = 0;
      T0.aRsy = 0;
      if (a.fight && mode === "idle") {
        T0.aLsx = -1.1;
        T0.aRsx = -1;
        T0.aLsz = 0.2;
        T0.aRsz = -0.2;
        T0.aLe = -1.7;
        T0.aRe = -1.8;
        T0.lLh = -0.35;
        T0.lRh = 0.35;
        T0.lLk = 0.4;
        T0.lRk = 0.4;
        T0.spineX = 0.18;
        rootY = -0.06;
      }
      if (mode === "run" || mode === "walk") {
        const run = mode === "run", n = a.spdN, sprint = h.hero && n > 0.55;
        const amp = run ? 0.55 + n * 0.6 : 0.35;
        T0.lLh = sw * amp;
        T0.lRh = -sw * amp;
        T0.lLk = Math.max(0, -co * (run ? 1.3 : 0.5) + (run ? 0.3 : 0)) * (0.7 + n * 0.5);
        T0.lRk = Math.max(0, co * (run ? 1.3 : 0.5) + (run ? 0.3 : 0)) * (0.7 + n * 0.5);
        if (sprint) {
          const q = clamp((n - 0.55) / 0.45, 0, 1);
          T0.lLh = sw * (0.9 + q * 0.5) - 0.2;
          T0.lRh = -sw * (0.9 + q * 0.5) - 0.2;
          T0.lLk = 0.9 + Math.max(0, -co) * 1.5;
          T0.lRk = 0.9 + Math.max(0, co) * 1.5;
          T0.aLsx = 1.15 + q * 0.5;
          T0.aRsx = 1.15 + q * 0.5;
          T0.aLsz = 0.15;
          T0.aRsz = -0.15;
          T0.aLe = -0.25;
          T0.aRe = -0.25;
          T0.spineX = 0.55 + q * 0.6;
          T0.headX = -0.4 - q * 0.45;
          rootPitch = 0;
          bob = 0.03;
        } else {
          T0.aLsx = -sw * amp * 0.9;
          T0.aRsx = sw * amp * 0.9;
          T0.aLe = -0.3 - (run ? 0.9 : 0.1) * (0.5 + n);
          T0.aRe = -0.3 - (run ? 0.9 : 0.1) * (0.5 + n);
          T0.spineX = run ? 0.12 + n * 0.3 : 0.03;
          T0.spineY = sw * (run ? 0.15 : 0.06);
          bob = Math.abs(co) * (run ? 0.06 : 0.02);
        }
      } else if (mode === "air") {
        const up = a.vy > 0;
        T0.lLh = up ? -0.9 : -0.4;
        T0.lRh = up ? 0.4 : 0.5;
        T0.lLk = up ? 1.1 : 0.4;
        T0.lRk = up ? 0.3 : 0.6;
        T0.aLsz = 0.9;
        T0.aRsz = -0.9;
        T0.aLsx = up ? -0.3 : 0.2;
        T0.aRsx = up ? -0.3 : 0.2;
        T0.spineX = a.spdN > 0.5 ? 0.6 : 0.1;
        if (h.hero && a.spdN > 0.55) {
          T0.aLsx = 1.2;
          T0.aRsx = 1.2;
          T0.aLsz = 0.15;
          T0.aRsz = -0.15;
          T0.lLh = 0.2;
          T0.lRh = -0.5;
          T0.lLk = 0.8;
          T0.lRk = 0.5;
          T0.spineX = 0.9;
        }
      } else if (mode === "slide") {
        rootY = -0.45;
        T0.spineX = -0.55;
        T0.lLh = -1.35;
        T0.lRh = -1.1;
        T0.lLk = 0.1;
        T0.lRk = 0.5;
        T0.aLsx = 0.9;
        T0.aRsx = 0.9;
        T0.aLsz = 0.4;
        T0.aRsz = -0.4;
        T0.aLe = -0.4;
        T0.aRe = -0.4;
      } else if (mode === "wallrun") {
        T0.lLh = sw * 0.9;
        T0.lRh = -sw * 0.9;
        T0.lLk = 0.5 + Math.max(0, -co);
        T0.lRk = 0.5 + Math.max(0, co);
        T0.aLsx = 1.6;
        T0.aRsx = 1.6;
        T0.aLe = -0.5;
        T0.aRe = -0.5;
        T0.spineX = 0.1;
      } else if (mode === "dodge") {
        rootY = -0.2;
        T0.spineZ = a.side * 0.7;
        T0.spineX = 0.35;
        T0.aLsx = -0.9;
        T0.aRsx = -0.9;
        T0.aLe = -1.3;
        T0.aRe = -1.3;
        T0.lLh = -0.5;
        T0.lRh = 0.6;
        T0.lLk = 0.8;
        T0.lRk = 0.4;
      } else if (mode === "crash") {
        rootPitch = Math.sin(a.phase * 14) * 0.15;
        T0.spineX = 0.3;
        T0.aLsz = 1.2;
        T0.aRsz = -1.2;
        T0.lLh = -0.8;
        T0.lRh = 0.6;
        T0.lLk = 1;
        T0.lRk = 0.4;
        rootY = -0.35;
      } else if (mode === "ko") {
        rootPitch = -Math.PI / 2 * 0.98;
        rootY = 0.1;
        T0.aLsz = 0.5;
        T0.aRsz = -0.5;
        T0.lLh = 0.2;
        T0.lRh = -0.2;
        k = 10;
      } else if (mode === "cheer") {
        const w = Math.sin(a.phase * 8);
        T0.aLsx = -2.7 + w * 0.2;
        T0.aRsx = -2.7 - w * 0.2;
        T0.aLsz = 0.3;
        T0.aRsz = -0.3;
        T0.aLe = -0.3;
        T0.aRe = -0.3;
        rootY = Math.abs(Math.sin(a.phase * 5)) * 0.05;
      } else if (mode === "photo") {
        T0.aLsx = -1.35;
        T0.aRsx = -1.35;
        T0.aLe = -1.9;
        T0.aRe = -1.9;
        T0.aLsz = 0.15;
        T0.aRsz = -0.15;
        T0.headX = 0.1;
      } else if (mode === "phone") {
        T0.aRsx = -1.7;
        T0.aRe = -1.9;
        T0.aRsz = -0.2;
        T0.headY = 0.2;
      } else if (mode === "tied") {
        T0.aLsx = 0.6;
        T0.aRsx = 0.6;
        T0.aLsz = 0.1;
        T0.aRsz = -0.1;
        T0.aLe = -0.2;
        T0.aRe = -0.2;
        T0.spineX = 0.2;
        T0.headX = 0.3;
        rootY = -0.2;
        T0.lLh = -1.3;
        T0.lRh = -1.3;
        T0.lLk = 1.4;
        T0.lRk = 1.4;
      } else if (mode === "help") {
        const w = Math.sin(a.phase * 7);
        T0.aLsx = -2.6 + w * 0.3;
        T0.aRsx = -2.6 - w * 0.3;
        T0.aLsz = 0.4;
        T0.aRsz = -0.4;
        T0.aLe = -0.2;
        T0.aRe = -0.2;
      } else if (mode === "flee") {
        T0.lLh = sw * 0.8;
        T0.lRh = -sw * 0.8;
        T0.lLk = Math.max(0, -co) * 1.3;
        T0.lRk = Math.max(0, co) * 1.3;
        T0.aLsx = -1.2 + sw * 0.5;
        T0.aRsx = -1.2 - sw * 0.5;
        T0.aLe = -1.4;
        T0.aRe = -1.4;
        T0.spineX = 0.2;
        bob = Math.abs(co) * 0.05;
      } else if (mode === "cast") {
        T0.aRsx = -1.55;
        T0.aRe = -0.05;
        T0.aLsx = 0.6;
        T0.aLsz = 0.5;
        T0.spineY = -0.4;
        T0.spineX = 0.15;
      } else if (mode === "tornado") {
        T0.aLsz = 1.5;
        T0.aRsz = -1.5;
        T0.aLsx = 0;
        T0.aRsx = 0;
        rootYaw = a.phase * 18;
        T0.spineX = 0.1;
      } else if (mode === "talk") {
        const g1 = Math.sin(a.phase * 3.1);
        T0.aRsx = -0.7 + g1 * 0.3;
        T0.aRe = -1.2 + g1 * 0.4;
        T0.aLsx = -0.3;
        T0.aLe = -0.8;
        T0.headY = Math.sin(a.phase * 1.3) * 0.12;
      } else if (mode === "sleep") {
        rootPitch = -Math.PI / 2;
        rootY = 0.15;
        T0.aLsz = 0.1;
        T0.aRsz = -0.1;
      } else if (mode === "hold") {
        T0.aLsx = -0.9;
        T0.aRsx = -0.9;
        T0.aLe = -1.2;
        T0.aRe = -1.2;
      }
      if (a.atkT > 0) {
        const dur = a.atkDur || 0.35, f = 1 - a.atkT / dur, s = Math.sin(Math.min(1, f) * Math.PI);
        a.atkT -= dt;
        const kind = a.atkKind;
        if (kind === 0 || kind === 1) {
          const R = kind === 0;
          T0[R ? "aRsx" : "aLsx"] = -1.55 * s - 0.2;
          T0[R ? "aRe" : "aLe"] = -0.1;
          T0[R ? "aLsx" : "aRsx"] = -1;
          T0[R ? "aLe" : "aRe"] = -1.7;
          T0.spineY = (R ? -1 : 1) * 0.9 * s;
          T0.spineX = 0.25;
          T0.lLh = -0.4;
          T0.lRh = 0.4;
          T0.lLk = 0.3;
          T0.lRk = 0.3;
        } else if (kind === 2) {
          T0.lRh = -1.6 * s;
          T0.lRk = 0.2;
          T0.spineX = -0.25 * s;
          T0.aLsx = -0.9;
          T0.aRsx = -0.9;
          T0.aLe = -1.5;
          T0.aRe = -1.5;
          T0.lLk = 0.5;
        } else if (kind === 3) {
          const up = f < 0.4 ? f / 0.4 : 1, dn = f < 0.4 ? 0 : (f - 0.4) / 0.6;
          T0.aLsx = T0.aRsx = -2.6 * (1 - dn) - 0.3 * dn;
          T0.aLe = T0.aRe = -0.2;
          T0.spineX = -0.3 * up + 0.9 * dn;
          T0.lLk = T0.lRk = 0.4 * dn;
          rootY = -0.15 * dn;
        } else if (kind === 4) {
          T0.aRsx = -1.6;
          T0.aRe = 0;
          T0.aLsx = 1.2;
          T0.spineY = -0.5;
          T0.spineX = 0.9;
          T0.lLh = 0.9;
          T0.lRh = -0.9;
          T0.lLk = 0.6;
          T0.lRk = 0.2;
        }
      }
      if (a.hit > 0) {
        a.hit -= dt;
        T0.spineX = (T0.spineX || 0) - 0.5 * clamp(a.hit * 4, 0, 1);
        T0.headX = (T0.headX || 0) - 0.4 * clamp(a.hit * 4, 0, 1);
      }
      for (const key in T0) c[key] = c[key] === void 0 ? T0[key] : damp(c[key], T0[key], k, dt);
      h.pelvis.position.y = 0.93 + rootY * 0.9 - bob * 0 + bob * 0.5;
      h.pelvis.rotation.x = c.pelvisX || 0;
      h.spine.rotation.set(c.spineX, c.spineY, c.spineZ);
      h.head.rotation.set(c.headX, c.headY, 0);
      h.aL.sh.rotation.set(c.aLsx, c.aLsy, c.aLsz);
      h.aR.sh.rotation.set(c.aRsx, c.aRsy, c.aRsz);
      h.aL.el.rotation.x = c.aLe;
      h.aR.el.rotation.x = c.aRe;
      h.lL.hp.rotation.x = c.lLh;
      h.lR.hp.rotation.x = c.lRh;
      h.lL.kn.rotation.x = c.lLk;
      h.lR.kn.rotation.x = c.lRk;
      if (mode === "slide" || mode === "crash") {
        h.pelvis.position.y = 0.55;
      }
      h.group.rotation.x = damp(h.group.rotation.x, rootPitch + a.pitch, 14, dt);
      h.group.rotation.z = damp(h.group.rotation.z, rootRoll + (a.roll || 0), 10, dt);
      h.inner = h.inner || 0;
      h.group.position.y += 0;
      if (rootYaw) h.spine.rotation.y += rootYaw;
    },
    ghostMat: {},
    ghost(h, color = 6737151, opacity = 0.5) {
      const key = color + ":" + opacity;
      const gm = this.ghostMat[key] || (this.ghostMat[key] = new T.MeshBasicMaterial({ color: new C3(color).multiplyScalar(1.6), transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
      const g = h.group.clone(true);
      g.traverse((m) => {
        if (m.isMesh) {
          m.material = gm;
          m.castShadow = false;
        }
      });
      return g;
    }
  };
  function randomNPCApp(kind) {
    const outf = kind === "cop" ? "cop" : null;
    const pal = ["#3f6aa0", "#a04040", "#4a8a5a", "#8a6a3a", "#6a4a8a", "#c9c9c9", "#2a2a2a", "#d0a030", "#4a9aaa"];
    return { skin: rndi(0, 6), body: rndi(0, 3), height: Math.random(), hair: rndi(0, 7), hairColor: pick(["#1a1008", "#3a2414", "#6a4a2a", "#b08a4a", "#c8c8c8", "#8a2a1a", "#0a0a0a"]), eye: pick(["#3a2a1a", "#2a4a7a", "#3a6a3a"]), facial: Math.random() < 0.2 ? rndi(1, 4) : 0, face: rndi(0, 4), outfit: rndi(0, 5), outfitCol: pick(pal), bottomCol: pick(["#2a2f3d", "#3a3a3a", "#4a3a2a", "#1a1a22", "#5a6a8a"]), voice: rndi(0, 3) };
  }
  const TIERS = [
    { name: "Awakening", cap: 34, mph: 80, accel: 20 },
    { name: "Developing", cap: 56, mph: 200, accel: 32 },
    { name: "Enhanced", cap: 82, mph: 500, accel: 52 },
    { name: "Supersonic", cap: 112, mph: 767, accel: 90 },
    { name: "Advanced", cap: 142, mph: 2300, accel: 1e4 },
    { name: "Elite", cap: 172, mph: 7670, accel: 1e4 },
    { name: "Legendary", cap: 205, mph: 38350, accel: 1e4 },
    { name: "Velocity Master", cap: 245, mph: 0, accel: 1e4 }
  ];
  const Cam = {
    yaw: 0,
    pitch: 0.15,
    pos: new V3(),
    dir: new V3(0, 0, -1),
    dist: 6,
    fp: false,
    shakeV: new V3(),
    tgt: new V3(),
    override: null,
    fov: 70,
    roll: 0,
    lookOverride: null,
    update(dt, P) {
      const cam = G.camera, m = Input.mouse;
      if (G.state === "play" && !P.locked) {
        let dx = m.dx * 22e-4 * Settings.sens, dy = m.dy * 22e-4 * Settings.sens * (Settings.invertY ? -1 : 1);
        if (Input.freelook && !Input.locked) {
          const cx = innerWidth / 2, cy2 = innerHeight / 2, ox = (m.x - cx) / cx, oy = (m.y - cy2) / cy2;
          const dz = (v) => Math.abs(v) < 0.18 ? 0 : v - Math.sign(v) * 0.18;
          dx = dz(ox) * 2.4 * dt * Settings.sens;
          dy = dz(oy) * 1.6 * dt * Settings.sens;
        }
        dx += Input.pad.rx * 2.6 * dt * Settings.sens;
        dy += Input.pad.ry * 1.8 * dt * Settings.sens;
        let kx = 0, ky = 0;
        if (Input.keys.ArrowLeft) kx -= 1;
        if (Input.keys.ArrowRight) kx += 1;
        if (Input.keys.ArrowUp) ky -= 1;
        if (Input.keys.ArrowDown) ky += 1;
        dx += kx * 2.2 * dt;
        dy += ky * 1.5 * dt;
        this.yaw -= dx;
        this.pitch = clamp(this.pitch + dy, -1.15, 1.35);
        if (!this.fp && P.sprinting && P.speed > 14 && Math.abs(dx) + Math.abs(dy) < 5e-4 && P.mode !== "wallrun") {
          const ty = Math.atan2(-P.vel.x, -P.vel.z);
          this.yaw = dampAng(this.yaw, ty, 1.1 * Math.min(1, P.speed / 60), dt);
        }
      }
      const sN = P.speedN, tgt = this.tgt.set(P.pos.x, P.pos.y + (P.sliding ? 0.9 : 1.5), P.pos.z);
      this.fov = damp(this.fov, Settings.fov + sN * 26 + (P.vision ? -8 : 0) + (P.mode === "wallrun" ? 6 : 0), 6, dt);
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
      const cy = Math.cos(this.pitch), fwd = new V3(-Math.sin(this.yaw) * cy, -Math.sin(this.pitch), -Math.cos(this.yaw) * cy);
      this.dir.copy(fwd);
      if (this.override) {
        cam.position.copy(this.override.pos);
        cam.lookAt(this.override.look);
        if (this.override.roll) cam.rotateZ(this.override.roll);
        this.pos.copy(cam.position);
        return;
      }
      let pos;
      if (this.fp) {
        pos = new V3(P.pos.x, P.pos.y + (P.sliding ? 0.7 : 1.62), P.pos.z).addScaledVector(fwd, 0.15);
      } else {
        const want = 5.2 + sN * 3.4 + (P.vision ? -1 : 0), back = fwd.clone().multiplyScalar(-1);
        const right = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const origin = tgt.clone().addScaledVector(right, 0.7 * Math.min(1, want / 5));
        let d = want;
        const hitD = Col.ray(origin.x, origin.y, origin.z, back.x, back.y, back.z, want + 0.5, (b) => b.kind === "rail" || b.noBlock);
        if (hitD >= 0) d = Math.max(0.6, hitD - 0.4);
        const gy = groundHeight(origin.x + back.x * d, origin.z + back.z * d);
        pos = origin.clone().addScaledVector(back, d);
        if (pos.y < gy + 0.4) pos.y = gy + 0.4;
        this.dist = damp(this.dist, d, d < this.dist ? 30 : 6, dt);
        pos = origin.clone().addScaledVector(back, this.dist);
        if (pos.y < gy + 0.4) pos.y = gy + 0.4;
      }
      if (!this.pos.lengthSq() || P.justTeleported) this.pos.copy(pos);
      else this.pos.lerp(pos, 1 - Math.exp(-(this.fp ? 60 : 18 + sN * 20) * dt));
      cam.position.copy(this.pos);
      if (FX.shake > 1e-3) {
        const s = FX.shake * 0.35;
        cam.position.x += rnd(-s, s);
        cam.position.y += rnd(-s, s);
        cam.position.z += rnd(-s, s);
      }
      const look = this.lookOverride || cam.position.clone().add(fwd);
      cam.lookAt(look);
      this.roll = damp(this.roll, P.mode === "dodge" ? P.dodgeSide * 0.12 : P.sliding ? 0.05 : 0, 8, dt);
      cam.rotateZ(this.roll + (P.mode === "crash" ? Math.sin(G.time * 30) * 0.05 : 0));
    }
  };
  const Player = {
    pos: new V3(0, 0, 0),
    vel: new V3(),
    yaw: 0,
    hum: null,
    hero: false,
    mode: "normal",
    grounded: true,
    speed: 0,
    speedN: 0,
    throttle: 1,
    sprinting: false,
    sliding: false,
    hp: 100,
    maxHp: 100,
    en: 100,
    maxEn: 100,
    h: 1.8,
    r: 0.42,
    locked: false,
    vision: false,
    coyote: 0,
    airDash: false,
    wallN: null,
    wallBox: null,
    wallT: 0,
    dodgeT: 0,
    dodgeAge: 9,
    dodgeSide: 0,
    dodgeCd: 0,
    atkCd: 0,
    combo: 0,
    comboT: 0,
    counterT: 0,
    phaseT: 0,
    cd: {},
    invuln: 0,
    noDmgT: 0,
    lastHurt: 99,
    afterT: 0,
    trailT: 0,
    stepT: 0,
    crashT: 0,
    dashT: 0,
    dashDir: new V3(),
    dashHit: /* @__PURE__ */ new Set(),
    swim: false,
    justTeleported: false,
    hist: [],
    histT: 0,
    rewinding: 0,
    stunT: 0,
    clones: [],
    tornado: null,
    healHold: false,
    prevMph: 0,
    koT: 0,
    downed: false,
    castT: 0,
    fightT: 0,
    lastGround: 0,
    ghosts: [],
    suppress: 0,
    prog() {
      return G.prog;
    },
    tier() {
      return Math.min(7, G.prog.tier || 0);
    },
    sk(k) {
      return !!G.prog.skills[k];
    },
    has(a) {
      return !!G.prog.abilities[a];
    },
    stats() {
      const t = TIERS[this.tier()], sk = (k) => this.sk(k), cap = t.cap * (1 + (sk("v1") ? 0.06 : 0) + (sk("v6") ? 0.08 : 0) + (sk("v7") ? 0.1 : 0) + (G.prog.postSpeed || 0) * 0.04) * (this.capMul === void 0 ? 1 : this.capMul);
      return { cap, accel: t.accel * (sk("v2") ? 1.3 : 1), brake: 38 * (sk("v3") ? 1.35 : 1), grip: 3 + (sk("v5") ? 1.6 : 0) + this.tier() * 0.25, dmg: (1 + (sk("c1") ? 0.15 : 0) + (sk("l7") ? 0.2 : 0)) * (Settings.difficulty === "easy" ? 1.3 : Settings.difficulty === "hard" ? 0.85 : 1), enCost: (sk("v4") ? 0.8 : 1) * (sk("l5") ? 0.75 : 1), cdMul: sk("t7") ? 0.65 : 1, lDmg: 1 + (sk("l1") ? 0.2 : 0) + (sk("l7") ? 0.3 : 0), regen: 7 + (sk("l7") ? 4 : 0) };
    },
    init() {
      this.maxHp = 100 + (this.sk("c6") ? 25 : 0) + G.prog.level * 3;
      this.hp = this.maxHp;
      this.maxEn = 100 + G.prog.level * 2;
      this.en = this.maxEn;
      this.rebuild();
      G.player = this;
    },
    rebuild() {
      if (this.hum) {
        G.scene.remove(this.hum.group);
        this.hum.group.traverse((m) => {
          if (m.isMesh && m.material && !m.material.__shared) {
          }
        });
      }
      const app = G.prog.app;
      this.hum = Char.build(app, { hero: this.hero && !!G.prog.flags.suit, detail: true });
      G.scene.add(this.hum.group);
      this.hum.group.position.copy(this.pos);
      this.hum.group.visible = !Cam.fp;
      this.h = 1.8 * this.hum.scale;
      this.r = 0.42;
    },
    setHero(v, silent) {
      if (this.hero === v) return;
      this.hero = v;
      this.rebuild();
      if (!silent) {
        FX.burst(this.pos.clone().add(new V3(0, 1, 0)), 6741503, 30, 6, 0.2, 0.5);
        Snd.sfx("zap");
      }
    },
    teleport(p, yaw) {
      this.pos.copy(p);
      this.vel.set(0, 0, 0);
      if (yaw !== void 0) {
        this.yaw = yaw;
        Cam.yaw = yaw;
      }
      this.justTeleported = true;
      this.mode = "normal";
      this.grounded = false;
      this.wallN = null;
      this.hist.length = 0;
      Cam.pos.set(0, 0, 0);
    },
    mph() {
      const t = TIERS[this.tier()], st = this.stats();
      if (t.mph === 0) return 0.2 + 0.79 * clamp(this.speed / st.cap, 0, 1.2);
      return t.mph * (this.speed / st.cap);
    },
    speedLabel() {
      const t = TIERS[this.tier()];
      const m = this.mph();
      if (t.mph === 0) return { v: (m * 100).toFixed(1), u: "% c" };
      if (m >= 767) return { v: (m / 767).toFixed(m / 767 < 10 ? 1 : 0), u: "MACH" };
      return { v: Math.round(m), u: "MPH" };
    },
    // ------------------------------------------------------------------
    hurt(dmg, src, kind = "hit", opts = {}) {
      if (this.downed || this.invuln > 0 || G.state === "cutscene" && !opts.force) return false;
      if (this.dodgeT > 0) {
        if (this.dodgeAge < 0.26 && !opts.noPerfect) this.perfectDodge(src);
        return false;
      }
      if (this.phaseT > 0 && !opts.force) return false;
      if (this.mode === "dash") return false;
      const d = Settings.difficulty, mul = d === "easy" ? 0.6 : d === "hard" ? 1.4 : 1;
      dmg *= mul * (this.sk("c6") ? 0.9 : 1);
      if (opts.cap) dmg = Math.min(dmg, Math.max(0, this.hp - this.maxHp * 0.1));
      this.hp -= dmg;
      this.lastHurt = 0;
      this.noDmgT = 0;
      this.hum.a.hit = 0.25;
      FX.addShake(clamp(dmg / 25, 0.15, 0.7));
      FX.flashScreen(0.1);
      Snd.sfx("hit");
      G.hurtFlash = 1;
      Bus.emit("hurt", dmg);
      if (src && kind !== "fall") {
        const k = new V3().subVectors(this.pos, src).setY(0).normalize().multiplyScalar(opts.knock || 4);
        this.vel.x += k.x;
        this.vel.z += k.z;
      }
      if (this.hp <= 0) {
        this.hp = 0;
        this.down();
      }
      return true;
    },
    perfectDodge(src) {
      if (this.counterT > 0) return;
      this.counterT = 1.4 + (this.sk("t6") ? 0.8 : 0);
      Snd.sfx("perfect");
      FX.text(this.pos.clone().add(new V3(0, 2.2, 0)), "PERFECT DODGE", "#7ff", 24);
      Game.slowmo(0.28, 0.9 + (this.sk("t6") ? 0.6 : 0));
      FX.ring(this.pos, 6741503, 4, 0.5);
      G.stats.perfect = (G.stats.perfect || 0) + 1;
      this.en = Math.min(this.maxEn, this.en + 20);
    },
    down() {
      if (this.downed) return;
      this.downed = true;
      this.koT = 0;
      this.hum.a.mode = "ko";
      Snd.sfx("crash");
      G.stats.defeats = (G.stats.defeats || 0) + 1;
      UI.fade(true, 0.8);
      Timers.after(1.6, () => {
        this.respawn();
      }, true);
      UI.toast("KNOCKED OUT", "Regroup and try again.", "bad");
    },
    respawn() {
      this.downed = false;
      const cp = G.checkpoint || { pos: World.pois.apartment.pos.clone(), interior: null };
      this.hp = this.maxHp;
      this.en = this.maxEn;
      this.mode = "normal";
      this.invuln = 2;
      this.vel.set(0, 0, 0);
      if (cp.interior && !G.interior) World.enterInterior(cp.interior);
      else if (!cp.interior && G.interior) World.exitInterior();
      this.teleport(cp.pos.clone().add(new V3(0, 0.5, 0)), cp.yaw || 0);
      Missions.onRespawn && Missions.onRespawn();
      UI.fade(false, 0.8);
    },
    // ------------------------------------------------------------------
    update(dtRaw) {
      const dt = dtRaw * G.playerScale;
      const inp = G.state === "play" && !this.downed && !this.locked;
      const st = this.stats();
      const hero = this.hero;
      this.invuln = Math.max(0, this.invuln - dt);
      this.dodgeT = Math.max(0, this.dodgeT - dt);
      this.dodgeAge += dt;
      this.dodgeCd = Math.max(0, this.dodgeCd - dt);
      this.counterT = Math.max(0, this.counterT - dt);
      this.atkCd = Math.max(0, this.atkCd - dt);
      this.comboT -= dt;
      this.lastHurt += dt;
      this.stunT = Math.max(0, this.stunT - dt);
      this.fightT = Math.max(0, this.fightT - dt);
      this.suppress = Math.max(0, this.suppress - dt);
      for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
      if (this.comboT <= 0) this.combo = 0;
      const kf = inp && Input.down("forward") ? 1 : 0, kb = inp && Input.down("back") ? 1 : 0, kl = inp && Input.down("left") ? 1 : 0, kr = inp && Input.down("right") ? 1 : 0;
      let ix = kr - kl + (inp ? Input.pad.lx : 0), iz = kb - kf + (inp ? Input.pad.ly : 0);
      const il = Math.hypot(ix, iz);
      if (il > 1) {
        ix /= il;
        iz /= il;
      }
      const sy = Math.sin(Cam.yaw), cyw = Math.cos(Cam.yaw);
      const wish = new V3(ix * cyw + iz * sy, 0, -ix * sy + iz * cyw);
      const wl = wish.length();
      const moving = wl > 0.05;
      if (inp && Input.wheel) {
        this.throttle = clamp(this.throttle - Input.wheel * 0.08, 0.12, 1);
      }
      const tired = this.en < 4;
      this.sprinting = inp && Input.down("sprint") && moving && !this.stunT;
      if (inp) this.abilityInput(st);
      this.movement(dt, st, wish, wl, inp);
      const spdFrac = this.speed / st.cap;
      if (this.sprinting && hero && spdFrac > 0.45) this.en -= dt * (2 + spdFrac * spdFrac * 4) * st.enCost * (this.tier() >= 4 ? 0.5 : 1);
      else this.en += dt * st.regen * (this.vision ? 0 : 1);
      this.en = clamp(this.en, 0, this.maxEn);
      if (this.vision) {
        this.en -= dt * 7 * st.enCost;
        if (this.en <= 0.5) this.setVision(false);
      }
      if (hero || true) {
        if (this.lastHurt > (this.sk("c6") ? 3 : 5) && this.hp < this.maxHp && !G.combatActive) this.hp = Math.min(this.maxHp, this.hp + dt * (hero ? 4 : 1.5));
        if (this.healHold && this.has("healing")) {
          this.hp = Math.min(this.maxHp, this.hp + dt * 18);
          this.en -= dt * 6;
          if (Math.random() < dt * 20) FX.burst(this.pos.clone().add(new V3(rnd(-0.4, 0.4), rnd(0.2, 1.8), rnd(-0.4, 0.4))), 6750105, 1, 0.5, 0.12, 0.6, 1.5);
        }
      }
      this.updateModel(dt);
      this.updateEffects(dt, st);
      this.recordHistory(dtRaw);
      this.justTeleported = false;
    },
    abilityInput(st) {
      const hero = this.hero;
      const cdm = st.cdMul;
      if (Input.pressed("view")) {
        Cam.fp = !Cam.fp;
        this.hum.group.visible = !Cam.fp;
      }
      if (Input.pressed("jump")) this.jumpReq = 0.12;
      if (Input.pressed("dodge") && hero && this.dodgeCd <= 0 && !this.sliding) this.startDodge(st);
      if (Input.mouse.lp) this.attack(st, false);
      if (Input.mouse.rp) this.attack(st, true);
      this.healHold = Input.down("heal") && this.has("healing") && this.speed < 3;
      if (!hero) return;
      if (Input.pressed("vision") && this.has("vision")) this.setVision(!this.vision);
      if (this.suppress > 0) {
        if (Input.pressed("lightning") || Input.pressed("phase")) {
          UI.toast("SUPPRESSED", "Powers disabled in the suppression field", "bad");
        }
        return;
      }
      const use = (name, cost, cd, fn) => {
        if (!this.has(name)) return;
        if ((this.cd[name] || 0) > 0) return;
        if (this.en < cost * st.enCost) {
          if (!this.noEnMsg) {
            UI.toast("NOT ENOUGH ENERGY", "", "bad");
          }
          return;
        }
        this.en -= cost * st.enCost;
        this.cd[name] = cd * cdm;
        fn();
      };
      if (Input.pressed("lightning")) use("lightning", 14, 0.6, () => this.lightning(st));
      if (Input.pressed("storm")) use("storm", 40, 8, () => this.storm(st));
      if (Input.pressed("phase")) use("phase", 22, 5, () => this.phase(st));
      if (Input.pressed("tornado")) use("tornado", 35, 12, () => this.makeTornado(st));
      if (Input.pressed("clones")) use("clones", 24, 8, () => this.makeClones(st));
      if (Input.pressed("mirage")) use("mirage", 38, 14, () => this.mirage(st));
      if (Input.pressed("disarm")) use("disarm", 16, 6, () => this.disarm(st));
      if (Input.pressed("time")) {
        if (this.has("rewind") && (this.cd.rewind || 0) <= 0 && this.hist.length > 5 && !this.rewinding) {
          this.cd.rewind = 22 * cdm;
          this.startRewind();
        }
      }
      if (Input.pressed("temporal") && this.has("temporal")) Missions.temporalKey && Missions.temporalKey();
    },
    setVision(on) {
      if (on && this.en < 8) return;
      if (this.vision === on) return;
      this.vision = on;
      G.timeScale = on ? this.sk("t1") ? 0.14 : 0.2 : 1;
      G.playerScale = on ? 0.55 : 1;
      Snd.sfx(on ? "freeze" : "rewind", 0.6);
      FX.ring(this.pos, 6728447, 6, 0.6);
    },
    jumpReq: 0,
    movement(dt, st, wish, wl, inp) {
      const hero = this.hero, v = this.vel, p = this.pos;
      this.jumpReq = Math.max(0, this.jumpReq - dt);
      if (this.mode === "crash") {
        this.crashT -= dt;
        v.x = damp(v.x, 0, 3, dt);
        v.z = damp(v.z, 0, 3, dt);
        if (this.crashT <= 0) {
          this.mode = "normal";
        }
      }
      if (this.mode === "ko") return;
      const brake = inp && Input.down("brake");
      const wasGrounded = this.grounded;
      const hs = Math.hypot(v.x, v.z);
      let target = 0;
      const jog = hero ? 11 : 6.2, walk = hero ? 6 : 3.4;
      const sprintMax = hero ? st.cap * this.throttle : 8.5 * (this.sprinting ? 1 : 0);
      if (wl > 0.05) {
        if (this.sprinting && hero && this.en > 0.5) target = Math.max(jog, sprintMax);
        else if (this.sprinting) target = 8.5;
        else target = wl > 0.55 ? jog * (hero ? 1 : 0.9) : walk;
        if (!hero && !this.sprinting) target = wl > 0.7 ? 5.2 : 3.2;
      }
      if (this.stunT > 0 || this.locked) target = 0;
      if (this.en <= 0.5 && hero) target = Math.min(target, st.cap * 0.45);
      const water = this.swim;
      if (water) target = Math.min(target, 4.5);
      if (this.tier() < 1 && G.prog.mission < 3 && hero) target = Math.min(target, st.cap * 0.65);
      if (this.mode === "dash") {
        this.dashT -= dt;
        v.x = this.dashDir.x * this.dashSpeed;
        v.z = this.dashDir.z * this.dashSpeed;
        v.y = this.dashDir.y * this.dashSpeed;
        this.dashStrike(st);
        if (this.dashT <= 0) {
          this.mode = "normal";
          v.multiplyScalar(0.35);
          this.atkCd = 0.2;
        }
      } else if (this.dodgeT > 0 && this.mode === "dodge") {
        v.x = this.dodgeDir.x * 15;
        v.z = this.dodgeDir.z * 15;
        if (this.dodgeT <= 0.02) this.mode = "normal";
      } else if (this.mode === "wallrun") this.wallrun(dt, st, wish, wl, inp);
      else if (this.mode !== "crash") {
        this.sliding = this.grounded && brake && hs > 6;
        if (this.sliding) {
          const k = 0.9 + (this.sk("v3") ? 0.5 : 0);
          v.x = damp(v.x, 0, k, dt);
          v.z = damp(v.z, 0, k, dt);
          this.slideDrift(wish, wl, dt);
        } else if (brake && this.grounded) {
          const k = st.brake * 0.35;
          v.x = damp(v.x, 0, k * 0.2, dt);
          v.z = damp(v.z, 0, k * 0.2, dt);
        } else {
          const grip = this.grounded ? this.sprinting && hs > 30 ? st.grip : Math.max(8, st.grip * 2.2) : 1.6;
          const tv = wish.clone().multiplyScalar(target);
          const diff = tv.clone().sub(v).setY(0);
          let dl = diff.length();
          const maxAcc = (target > hs ? st.accel : st.brake) * dt * (this.grounded ? 1 : 0.4);
          const kk = 1 - Math.exp(-grip * dt);
          let step = diff.clone().multiplyScalar(Math.max(kk, 0));
          if (target > hs && st.accel < 1e3) {
            const sl = step.length();
            if (sl > maxAcc) step.multiplyScalar(maxAcc / sl);
          }
          if (this.tier() >= 4 && target > hs) {
            step = diff.clone().multiplyScalar(Math.min(1, 12 * dt));
          }
          v.x += step.x;
          v.z += step.z;
          if (wl < 0.05 && this.grounded) {
            v.x = damp(v.x, 0, 9, dt);
            v.z = damp(v.z, 0, 9, dt);
          }
          if (this.grounded && hs > 24 && wl > 0.1) {
            const lat = Math.abs(v.x * wish.z - v.z * wish.x) / Math.max(1, hs);
            if (lat > 0.5 && Math.random() < dt * 40) FX.spark(p.clone().add(new V3(0, 0.1, 0)), 16764006, 2, 4, 0.12, 0.3);
          }
        }
      }
      const gh = Col.groundAt(p.x, p.z, p.y, this.r, 0.75);
      if (this.mode !== "wallrun" && this.mode !== "dash") {
        if (!this.grounded) v.y -= 30 * dt * (this.vision ? 0.6 : 1);
      }
      this.coyote = this.grounded ? 0.1 : this.coyote - dt;
      if (this.jumpReq > 0 && (this.grounded || this.coyote > 0) && this.mode !== "crash" && !this.swim) {
        v.y = (hero ? 11.5 : 8.5) + Math.hypot(v.x, v.z) * 0.045;
        this.grounded = false;
        this.coyote = 0;
        this.jumpReq = 0;
        this.sliding = false;
        this.airDash = false;
        Snd.sfx("jump", 0.6);
        if (this.hero && hs > 20) FX.ring(p, 6741503, 3, 0.35);
      } else if (this.jumpReq > 0 && !this.grounded && hero && !this.airDash && (this.tier() >= 1 || this.sk("v2")) && this.mode !== "wallrun" && this.mode !== "crash") {
        this.airDash = true;
        v.y = Math.max(v.y, 9);
        const f = wl > 0.1 ? wish : new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const sp = Math.max(hs, 18) * 1.1;
        v.x = f.x * sp;
        v.z = f.z * sp;
        this.jumpReq = 0;
        Snd.sfx("whoosh", 0.6);
        FX.ring(p.clone().add(new V3(0, 0.9, 0)), 10088191, 2.5, 0.3, 0);
      }
      const total = new V3(v.x, v.y, v.z).multiplyScalar(dt);
      const n = Math.max(1, Math.ceil(total.length() / 1.1));
      const sub = dt / n;
      let wallHit = null;
      const phase = this.phaseT > 0;
      const hgt = this.sliding ? 0.9 : this.h;
      for (let i = 0; i < n; i++) {
        p.x += v.x * sub;
        p.z += v.z * sub;
        p.y += v.y * sub;
        const r = Col.resolve(p, this.r, hgt, 0.55, phase);
        if (r.hit) {
          wallHit = r;
        }
        if (v.y > 0) {
          const c = Col.ceilingAt(p.x, p.z, p.y, hgt, this.r * 0.8);
          if (p.y + hgt > c) {
            p.y = c - hgt;
            v.y = Math.min(0, v.y);
          }
        }
        const g = phase ? groundHeight(p.x, p.z) : Col.groundAt(p.x, p.z, p.y, this.r, 0.75);
        if (p.y <= g + 0.02 && v.y <= 0 && this.mode !== "wallrun") {
          if (!this.grounded && v.y < -18) this.land(-v.y);
          p.y = g;
          v.y = 0;
          this.grounded = true;
          this.lastGround = 0;
        } else if (this.grounded && p.y > g + 0.65) {
          this.grounded = false;
        } else if (this.grounded && p.y > g + 0.02 && v.y <= 0) {
          p.y = Math.max(g, p.y - 14 * sub);
          if (p.y - g < 0.05) p.y = g;
        }
      }
      this.swim = false;
      if (waterAt(p.x, p.z) && p.y < 0.5 && !G.interior) {
        const sp = Math.hypot(v.x, v.z);
        if (sp > 20 && (this.has("waterrun") || hero && this.tier() >= 1 || hero && sp > 24)) {
          p.y = 0.1;
          v.y = 0;
          this.grounded = true;
          if (Math.random() < dt * 40) {
            FX.spark(p, 10083839, 2, 3, 0.2, 0.5);
          }
          if (Math.random() < dt * 10) FX.ring(p, 11197951, 3, 0.5, 0.08);
        } else {
          this.swim = true;
          p.y = -0.9;
          v.y = 0;
          this.grounded = true;
          if (Math.random() < dt * 6) FX.ring(p, 11197951, 1.5, 0.6, 0.9);
          if (Math.random() < dt * 20) FX.spark(new V3(p.x, 0.1, p.z), 11197951, 2, 2, 0.15, 0.5);
        }
      }
      const B = HALFW + 40;
      if (!G.interior && G.dimension !== "field") {
        if (Math.abs(p.x) > B) {
          p.x = Math.sign(p.x) * B;
          v.x = 0;
        }
        if (Math.abs(p.z) > B) {
          p.z = Math.sign(p.z) * B;
          v.z = 0;
        }
      }
      if (p.y < -60) {
        p.set(p.x, 2, p.z);
        v.set(0, 0, 0);
        this.hurt(10, null, "fall", { cap: true, force: true });
        if (G.interior) {
          const sp = G.interior.spawn;
          p.copy(sp);
        } else p.y = groundHeight(p.x, p.z) + 1;
      }
      if (wallHit && this.mode !== "crash" && this.mode !== "wallrun" && this.mode !== "dash") this.wallContact(wallHit, hs, wish, wl, inp, st);
      this.speed = Math.hypot(v.x, v.z);
      this.speedN = hero ? clamp(this.speed / st.cap, 0, 1) : clamp(this.speed / 12, 0, 0.5);
      if (this.speed > 1) this.yawTarget = Math.atan2(-v.x, -v.z);
      if (this.fightT > 0 && this.fightFace !== void 0 && this.speed < 18) this.yaw = dampAng(this.yaw, this.fightFace, 14, dt);
      else if (this.speed > 0.8 && this.mode !== "dodge") this.yaw = dampAng(this.yaw, this.yawTarget, this.sprinting ? 10 : 14, dt);
      else if (inp && (Input.mouse.l || Input.mouse.r)) this.yaw = dampAng(this.yaw, Cam.yaw, 14, dt);
      const mph = this.mph();
      if (hero && this.prevMph < 767 && mph >= 767 && this.tier() >= 3) {
        this.boom();
      }
      this.prevMph = mph;
    },
    slideDrift(wish, wl, dt) {
      if (wl > 0.1) {
        const v = this.vel, s = Math.hypot(v.x, v.z);
        const nx = damp(v.x, wish.x * s, 1.2, dt), nz = damp(v.z, wish.z * s, 1.2, dt);
        const l = Math.hypot(nx, nz) || 1;
        v.x = nx / l * s;
        v.z = nz / l * s;
      }
      if (Math.random() < dt * 60) FX.spark(this.pos.clone().add(new V3(0, 0.1, 0)), 16765056, 2, 5, 0.12, 0.35);
    },
    land(spd) {
      Snd.sfx("land", clamp(spd / 40, 0.3, 1));
      if (spd > 26) {
        FX.ring(this.pos, 16777215, clamp(spd / 6, 3, 9), 0.5);
        FX.debris(this.pos, 8947848, 12);
        FX.addShake(clamp(spd / 80, 0.1, 0.5));
        if (spd > 60 && !this.hero) this.hurt(spd * 0.2, null, "fall", { cap: true });
      }
    },
    wallContact(r, hs, wish, wl, inp, st) {
      const v = this.vel;
      const n = new V3(r.nx, 0, r.nz);
      const vd = new V3(v.x, 0, v.z);
      const sp = vd.length();
      const into = -vd.dot(n);
      if (into < 4) {
        if (into > 0) {
          v.x += n.x * into;
          v.z += n.z * into;
        }
        return;
      }
      const facing = sp > 0.1 ? -vd.clone().normalize().dot(n) : 0;
      const box = r.box;
      const tall = box && box.y1 - this.pos.y > 3.5 && box.kind !== "prop" && box.kind !== "car";
      if (box && box.kind === "prop" && box.prop && box.prop.alive) {
        if (sp > 13) {
          World.breakProp(box.prop, this.pos);
          v.x *= 0.85;
          v.z *= 0.85;
          return;
        }
      }
      if (this.hero && this.has("wallrun") !== false && tall && sp > 13 && facing > 0.5 && wl > 0.1 && (inp ? Input.down("forward") || wl > 0.3 : false) && !this.sliding) {
        this.mode = "wallrun";
        this.wallN = n.clone();
        this.wallBox = box;
        this.wallT = 0;
        this.grounded = false;
        Snd.sfx("whoosh", 0.7);
        this.wallSpeed = Math.max(sp * 0.95, 16);
        v.x = 0;
        v.z = 0;
        this.hum.a.mode = "wallrun";
        return;
      }
      if (sp > 28 && into > 18) {
        this.crash(into, n, box);
        return;
      }
      v.x += n.x * into * 1;
      v.z += n.z * into * 1;
    },
    crash(spd, n, box) {
      this.mode = "crash";
      this.crashT = clamp(0.6 + spd / 90, 0.7, 1.6);
      this.sliding = false;
      const v = this.vel;
      v.x = n.x * 8;
      v.z = n.z * 8;
      v.y = 4;
      this.grounded = false;
      this.hurt(clamp(spd * 0.14, 4, 28), null, "crash", { cap: true, force: true, knock: 0 });
      FX.addShake(clamp(spd / 60, 0.3, 1));
      FX.debris(this.pos.clone().add(new V3(0, 1, 0)), 10066329, 20);
      FX.ring(this.pos.clone().add(new V3(0, 1, 0)), 16777215, 6, 0.4);
      Snd.sfx("crash");
      this.hum.a.mode = "crash";
      G.stats.crashes = (G.stats.crashes || 0) + 1;
      if (spd > 36 && box && box.kind === "bld") World.damageWall && World.damageWall(this.pos);
    },
    wallrun(dt, st, wish, wl, inp) {
      const v = this.vel, n = this.wallN;
      this.wallT += dt;
      const up = this.wallSpeed;
      v.y = up * (inp && Input.down("forward") ? 1 : 0.4);
      this.wallSpeed = Math.max(10, this.wallSpeed - dt * 3);
      const tang = new V3(-n.z, 0, n.x);
      const side = wish.dot(tang);
      v.x = tang.x * side * 8 - n.x * 3;
      v.z = tang.z * side * 8 - n.z * 3;
      this.yaw = Math.atan2(- -n.x, - -n.z);
      this.grounded = false;
      this.hum.a.mode = "wallrun";
      if (Math.random() < dt * 50) FX.spark(this.pos.clone().add(new V3(0, 0.1, 0)), 10083839, 1, 3, 0.12, 0.3);
      this.en -= dt * 2;
      const box = this.wallBox;
      const top = box ? box.y1 : 1e9;
      if (Input.pressed("jump") || this.jumpReq > 0) {
        v.x = n.x * 16;
        v.z = n.z * 16;
        v.y = 13;
        this.mode = "normal";
        this.jumpReq = 0;
        this.airDash = false;
        Snd.sfx("jump");
        return;
      }
      if (this.pos.y > top - 0.1 || !inp || this.en < 1 || !Input.down("forward") && this.wallT > 0.3 || this.wallSpeed < 9.5 || this.wallT > 0.15 && !this.touchingWall(n)) {
        if (this.pos.y > top - 1.2) {
          v.x = -n.x * 10;
          v.z = -n.z * 10;
          v.y = 9;
          Snd.sfx("whoosh", 0.6);
        } else {
          v.x = n.x * 2;
          v.z = n.z * 2;
        }
        this.mode = "normal";
        this.wallN = null;
      }
    },
    touchingWall(n) {
      const p = this.pos;
      const probe = p.clone().addScaledVector(n, -(this.r + 0.25));
      const l = Col.near(probe.x, probe.z, 0.4, Col.tmp);
      for (const b of l) if (probe.x > b.x0 - 0.1 && probe.x < b.x1 + 0.1 && probe.z > b.z0 - 0.1 && probe.z < b.z1 + 0.1 && p.y < b.y1 + 0.2 && !b.noBlock) return true;
      return false;
    },
    boom() {
      FX.ring(this.pos.clone().add(new V3(0, 1, 0)), 16777215, 28, 0.9, 0);
      FX.ring(this.pos.clone().add(new V3(0, 1, 0)), 10083839, 40, 1.1, 0);
      FX.addShake(0.7);
      FX.flashScreen(0.18);
      Snd.sfx("boom");
      G.stats.booms = (G.stats.booms || 0) + 1;
      for (const c of G.cars) if (c.pos.distanceTo(this.pos) < 30) c.knock(this.pos, 10);
      for (const n of G.npcs) if (n.pos.distanceTo(this.pos) < 25) n.startle(this.pos);
    },
    // ------------------ combat --------------------------------------------------
    nearestFoe(range, cone) {
      let best = null, bd = range;
      const f = new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      if (Input.mouse.l || Input.mouse.r) f.set(-Math.sin(Cam.yaw), 0, -Math.cos(Cam.yaw));
      for (const e of G.enemies) {
        if (e.ko || e.removed) continue;
        const d = e.pos.distanceTo(this.pos);
        if (d > bd) continue;
        if (cone) {
          const to = new V3().subVectors(e.pos, this.pos).setY(0).normalize();
          if (to.dot(f) < cone) continue;
        }
        best = e;
        bd = d;
      }
      return best;
    },
    startDodge(st) {
      const f = new V3(-Math.sin(Cam.yaw), 0, -Math.cos(Cam.yaw)), r = new V3(Math.cos(Cam.yaw), 0, -Math.sin(Cam.yaw));
      let d = new V3();
      if (Input.down("left")) d.addScaledVector(r, -1);
      if (Input.down("right")) d.addScaledVector(r, 1);
      if (Input.down("forward")) d.addScaledVector(f, 1);
      if (Input.down("back")) d.addScaledVector(f, -1);
      if (d.lengthSq() < 0.01) d.copy(f).multiplyScalar(-1);
      d.normalize();
      this.dodgeDir = d;
      this.dodgeSide = clamp(d.dot(r), -1, 1) || 1;
      this.dodgeT = 0.38;
      this.dodgeAge = 0;
      this.dodgeCd = this.sk("c3") ? 0.45 : 0.75;
      this.mode = "dodge";
      this.hum.a.side = this.dodgeSide;
      Snd.sfx("dodge");
      for (let i = 0; i < 3; i++) this.addGhost(6741503, 0.4 - i * 0.1, i * 0.04);
      Timers.after(0.38, () => {
        if (this.mode === "dodge") this.mode = "normal";
      });
    },
    attack(st, heavy) {
      if (!this.hero || this.atkCd > 0 || this.mode === "crash" || this.mode === "dash" || this.downed || this.stunT > 0) return;
      const nearest = this.nearestFoe(14, 0.2);
      this.fightT = 1.2;
      if (nearest) this.fightFace = Math.atan2(-(nearest.pos.x - this.pos.x), -(nearest.pos.z - this.pos.z));
      if (this.counterT > 0 && nearest) {
        this.counterStrike(nearest, st);
        return;
      }
      const spdOK = this.speed > st.cap * 0.38 && this.sprinting && this.has("speedpunch") && this.en > 8;
      if (spdOK && !heavy) {
        this.speedPunch(st);
        return;
      }
      if (heavy) {
        this.atkCd = 0.75;
        this.hum.a.atkKind = 3;
        this.hum.a.atkT = this.hum.a.atkDur = 0.7;
        this.fightFace = nearest ? this.fightFace : Cam.yaw;
        Timers.after(0.38, () => {
          this.meleeHit(3.6, 1.35, 30 * st.dmg, "heavy", 9, 1.2);
          FX.ring(this.pos, 16755268, 5, 0.4);
          FX.addShake(0.4);
        });
        Snd.sfx("whoosh");
        return;
      }
      const maxC = this.sk("c2") ? 5 : 3;
      this.combo = this.combo % maxC + 1;
      this.comboT = 0.9;
      const kind = [0, 1, 2, 0, 4][this.combo - 1] ?? 0;
      this.hum.a.atkKind = kind;
      this.hum.a.atkT = this.hum.a.atkDur = 0.3;
      this.atkCd = 0.26;
      if (nearest && nearest.pos.distanceTo(this.pos) < 7) {
        const to = new V3().subVectors(nearest.pos, this.pos).setY(0);
        if (to.length() > 1.4) {
          to.normalize();
          this.vel.x += to.x * 9;
          this.vel.z += to.z * 9;
        }
      }
      Timers.after(0.1, () => {
        this.meleeHit(2.6, 1, (kind === 2 || this.combo >= 4 ? 16 : 11) * st.dmg, "light", this.combo === maxC ? 7 : 2.5, this.combo === maxC ? 0.5 : 0);
      });
      Snd.sfx("whoosh", 0.5);
    },
    meleeHit(range, half, dmg, kind, knock, stun) {
      const f = this.fightFace !== void 0 && this.fightT > 0 ? this.fightFace : this.yaw;
      const fv = new V3(-Math.sin(f), 0, -Math.cos(f));
      let hit = 0;
      for (const e of G.enemies.slice()) {
        if (e.ko || e.removed) continue;
        const to = new V3().subVectors(e.pos, this.pos).setY(0);
        const d = to.length();
        if (d > range + e.radius) continue;
        if (d > 0.5 && to.clone().normalize().dot(fv) < Math.cos(half * 1.3)) continue;
        if (Foes.hurt(e, dmg, kind, this.pos, { knock, stun })) hit++;
      }
      if (World.hitProps) World.hitProps(this.pos.clone().addScaledVector(fv, 1.5), 2.2, kind === "heavy");
      for (const c of G.cars) if (c.pos.distanceTo(this.pos) < range + 2 && kind === "heavy") c.knock(this.pos, 6);
      if (hit) {
        this.combo > 0 && FX.text(this.pos.clone().add(new V3(0, 2.3, 0)), this.combo > 1 ? this.combo + " HIT" : "", "#ffd", 18);
        G.stats.hits = (G.stats.hits || 0) + hit;
        this.en = Math.min(this.maxEn, this.en + 2 * hit);
        G.comboN = this.combo;
      }
    },
    speedPunch(st) {
      const t = this.nearestFoe(40, 0.5);
      const f = t ? new V3().subVectors(t.pos, this.pos).setY(0).normalize() : new V3(this.vel.x, 0, this.vel.z).normalize();
      if (!f.lengthSq()) return;
      this.en -= 8 * st.enCost;
      this.mode = "dash";
      this.dashT = 0.32;
      this.dashDir.copy(f);
      this.dashSpeed = Math.max(this.speed * 1.25, 46);
      this.dashHit.clear();
      this.hum.a.atkKind = 0;
      this.hum.a.atkT = this.hum.a.atkDur = 0.4;
      this.yaw = Math.atan2(-f.x, -f.z);
      this.atkCd = 0.5;
      Snd.sfx("whoosh");
      this.dashDmg = Math.min(150, 28 + this.speed * 0.9) * st.dmg;
      if (this.sk("c7")) this.dashDmg *= 1.3;
    },
    dashStrike(st) {
      for (const e of G.enemies.slice()) {
        if (e.ko || this.dashHit.has(e)) continue;
        if (e.pos.distanceTo(this.pos) < 2.3 + e.radius) {
          this.dashHit.add(e);
          Foes.hurt(e, this.dashDmg, "speedpunch", this.pos, { knock: 16, stun: 1 });
          FX.ring(e.pos, 16777215, 6, 0.35, 1);
          FX.addShake(0.6);
          Game.slowmo(0.4, 0.18);
          if (this.sk("c7")) {
            this.dashT += 0.12;
          }
        }
      }
      for (const c of G.cars) if (!c.thrown && c.pos.distanceTo(this.pos) < 3.2) {
        c.knock(this.pos, 22);
        FX.addShake(0.5);
      }
      if (World.hitProps) World.hitProps(this.pos, 3, true);
    },
    counterStrike(e, st) {
      this.counterT = 0;
      const dir = new V3(-Math.sin(e.yaw || 0), 0, -Math.cos(e.yaw || 0));
      const dest = e.pos.clone().addScaledVector(dir, -1.8);
      for (let i = 0; i < 4; i++) this.addGhost(6741503, 0.5, i * 0.03);
      FX.bolt(this.pos.clone().add(new V3(0, 1, 0)), dest.clone().add(new V3(0, 1, 0)), 10088191, 0.2);
      this.pos.x = dest.x;
      this.pos.z = dest.z;
      this.yaw = Math.atan2(-(e.pos.x - dest.x), -(e.pos.z - dest.z));
      this.fightFace = this.yaw;
      this.hum.a.atkKind = 4;
      this.hum.a.atkT = this.hum.a.atkDur = 0.4;
      this.atkCd = 0.4;
      Foes.hurt(e, 55 * st.dmg * (this.sk("c4") ? 1.8 : 1), "counter", this.pos, { knock: 10, stun: 1.4 });
      FX.ring(e.pos, 16777215, 5, 0.4, 1);
      FX.addShake(0.5);
      Snd.sfx("heavy");
      G.stats.counters = (G.stats.counters || 0) + 1;
    },
    // ------------------ powers ----------------------------------------------------
    lightning(st) {
      const from = this.pos.clone().add(new V3(0, 1.4, 0));
      const aim = Cam.dir.clone();
      this.hum.a.mode === "run" ? 0 : 0;
      this.castT = 0.3;
      this.hum.a.atkKind = -1;
      let target = null, bd = 60;
      for (const e of G.enemies) {
        if (e.ko) continue;
        const to = new V3().subVectors(e.pos, from);
        const d = to.length();
        if (d > bd) continue;
        if (to.clone().normalize().dot(aim) > 0.93) {
          target = e;
          bd = d;
        }
      }
      const col = new C3(G.prog.app.lightning).getHex();
      let end;
      if (target) {
        end = target.pos.clone().add(new V3(0, 1.2, 0));
      } else {
        const t = Col.ray(from.x, from.y, from.z, aim.x, aim.y, aim.z, 60);
        end = from.clone().addScaledVector(aim, t > 0 ? t : 60);
      }
      FX.bolt(from, end, col, 0.22, 0.8);
      FX.bolt(from, end, 16777215, 0.12, 0.4);
      FX.spark(end, col, 14, 8, 0.2, 0.5);
      Snd.sfx("zap");
      const dmg = 26 * st.lDmg * st.dmg;
      if (target) {
        Foes.hurt(target, dmg, "lightning", this.pos, { knock: 4, stun: 0.6 });
        let last = target, hits = [target];
        const chain = this.sk("l2") ? 4 : 2;
        for (let i = 0; i < chain; i++) {
          let nx = null, nd = 12;
          for (const e of G.enemies) if (!e.ko && !hits.includes(e)) {
            const d = e.pos.distanceTo(last.pos);
            if (d < nd) {
              nd = d;
              nx = e;
            }
          }
          if (!nx) break;
          FX.bolt(last.pos.clone().add(new V3(0, 1.2, 0)), nx.pos.clone().add(new V3(0, 1.2, 0)), col, 0.2, 0.6);
          Foes.hurt(nx, dmg * 0.7, "lightning", last.pos, { stun: 0.4 });
          hits.push(nx);
          last = nx;
        }
      }
      for (const c of G.cars) if (c.pos.distanceTo(end) < 4) c.knock(from, 8);
      if (World.hitProps) World.hitProps(end, 2.5, true);
      World.lightningAt && World.lightningAt(end);
      FX.addShake(0.15);
    },
    storm(st) {
      const R = 16 * (this.sk("l3") ? 1.4 : 1), col = new C3(G.prog.app.lightning).getHex();
      FX.ring(this.pos, col, R, 0.7);
      FX.ring(this.pos, 16777215, R * 0.6, 0.5);
      FX.explosionLite && 0;
      FX.addShake(0.8);
      FX.flashScreen(0.25);
      Snd.sfx("storm");
      Snd.sfx("thunder", 0.7);
      this.hum.a.mode;
      this.castT = 0.5;
      for (let i = 0; i < 14; i++) {
        const a = rnd(0, TAU), d = rnd(2, R);
        const e = this.pos.clone().add(new V3(Math.cos(a) * d, 0, Math.sin(a) * d));
        FX.bolt(e.clone().add(new V3(0, 30, 0)), e, i % 2 ? col : 16777215, 0.35, 3);
        FX.spark(e, col, 6, 6, 0.2, 0.5);
      }
      for (const e of G.enemies.slice()) if (!e.ko && e.pos.distanceTo(this.pos) < R + e.radius) Foes.hurt(e, 42 * st.lDmg * st.dmg, "storm", this.pos, { knock: 12, stun: 1.8 });
      for (const c of G.cars) if (c.pos.distanceTo(this.pos) < R) c.knock(this.pos, 12);
      if (World.hitProps) World.hitProps(this.pos, R, true);
      for (const n of G.npcs) if (n.pos.distanceTo(this.pos) < R) n.startle(this.pos);
    },
    phase(st) {
      this.phaseT = 2.4 + (this.sk("t3") ? 1.4 : 0);
      Snd.sfx("phase");
      FX.ring(this.pos, 11193599, 4, 0.5);
      G.phaseTint = 1;
    },
    makeTornado(st) {
      const f = new V3(-Math.sin(Cam.yaw), 0, -Math.cos(Cam.yaw));
      const pos = this.pos.clone().addScaledVector(f, 9);
      pos.y = groundHeight(pos.x, pos.z);
      this.castT = 0.4;
      this.hum.a.mode;
      const dur = 6 + (this.sk("l4") ? 3 : 0), R = 11 + (this.sk("l4") ? 4 : 0);
      Tornadoes.spawn(pos, R, dur);
      Snd.sfx("whoosh", 1);
      FX.addShake(0.3);
    },
    makeClones(st) {
      Snd.sfx("clone");
      const n = this.sk("t2") ? 5 : 3, dur = this.sk("t2") ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const a = this.yaw + (i - (n - 1) / 2) * 0.8;
        const g = Char.ghost(this.hum, new C3(G.prog.app.lightning).getHex(), 0.45);
        g.position.copy(this.pos);
        g.rotation.y = a;
        G.scene.add(g);
        this.clones.push({ g, pos: this.pos.clone(), vel: new V3(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(14 + this.speed * 0.4), t: dur, taunt: true });
      }
    },
    mirage(st) {
      Snd.sfx("clone");
      Snd.sfx("zap");
      const targets = G.enemies.filter((e) => !e.ko && e.pos.distanceTo(this.pos) < 40).slice(0, this.sk("t5") ? 10 : 6);
      const col = new C3(G.prog.app.lightning).getHex();
      if (!targets.length) {
        this.makeClones(st);
        return;
      }
      targets.forEach((e, i) => {
        Timers.after(i * 0.1, () => {
          if (e.ko) return;
          const a = rnd(0, TAU), p = e.pos.clone().add(new V3(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8));
          const g = Char.ghost(this.hum, col, 0.6);
          g.position.copy(p);
          g.rotation.y = Math.atan2(-(e.pos.x - p.x), -(e.pos.z - p.z));
          G.scene.add(g);
          FX.bolt(this.pos.clone().add(new V3(0, 1, 0)), p.clone().add(new V3(0, 1, 0)), col, 0.15);
          Foes.hurt(e, 24 * st.dmg * st.lDmg, "mirage", p, { knock: 6, stun: 0.5 });
          Timers.after(0.45, () => G.scene.remove(g));
        });
      });
    },
    disarm(st) {
      const t = G.enemies.filter((e) => !e.ko && e.armed && e.pos.distanceTo(this.pos) < 22).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos));
      if (!t.length) {
        this.cd.disarm = 0.5;
        UI.toast("NO ARMED TARGETS", "", "bad");
        return;
      }
      for (const e of t.slice(0, 4)) {
        const d = new V3().subVectors(e.pos, this.pos).setY(0);
        FX.bolt(this.pos.clone().add(new V3(0, 1, 0)), e.pos.clone().add(new V3(0, 1.2, 0)), 16777215, 0.12);
        Foes.disarm(e);
      }
      const f = t[0];
      const to = new V3().subVectors(f.pos, this.pos).setY(0).normalize();
      this.pos.x = f.pos.x - to.x * 1.8;
      this.pos.z = f.pos.z - to.z * 1.8;
      Snd.sfx("zap");
    },
    startRewind() {
      this.rewinding = 0.9;
      Snd.sfx("rewind");
      G.rewindFx = 1;
      this.rewindFrom = this.hist.length - 1;
      const keep = Math.min(this.hist.length - 1, Math.floor((this.sk("t4") ? 8 : 5) / 0.1));
      this.rewindTarget = Math.max(0, this.hist.length - 1 - keep);
      this.rewindStart = this.hist.length - 1;
      Missions.onRewind && Missions.onRewind(this.sk("t4") ? 8 : 5);
    },
    addGhost(color, op, delay = 0) {
      Timers.after(delay, () => {
        const g = Char.ghost(this.hum, color, op);
        g.position.copy(this.hum.group.position);
        g.rotation.copy(this.hum.group.rotation);
        G.scene.add(g);
        this.ghosts.push({ g, t: 0.4 });
      });
    },
    recordHistory(dtRaw) {
      if (this.rewinding > 0) {
        this.rewinding -= dtRaw;
        const f = 1 - clamp(this.rewinding / 0.9, 0, 1);
        const idx = Math.floor(lerp(this.rewindStart, this.rewindTarget, f));
        const s = this.hist[idx];
        if (s) {
          this.pos.copy(s.pos);
          this.hp = Math.max(this.hp, s.hp);
          this.vel.set(0, 0, 0);
          for (const r of s.foes) if (!r.e.removed && !r.e.ko) {
            r.e.pos.copy(r.pos);
            r.e.hp = Math.max(r.e.hp, r.hp);
          }
        }
        if (this.rewinding <= 0) {
          this.hist.length = this.rewindTarget + 1;
          G.rewindFx = 0;
          this.invuln = 1;
          FX.ring(this.pos, 16777215, 6, 0.4);
        }
        return;
      }
      this.histT -= dtRaw;
      if (this.histT <= 0) {
        this.histT = 0.1;
        this.hist.push({ pos: this.pos.clone(), hp: this.hp, foes: G.enemies.filter((e) => !e.ko && e.pos.distanceTo(this.pos) < 60).slice(0, 12).map((e) => ({ e, pos: e.pos.clone(), hp: e.hp })) });
        if (this.hist.length > 90) this.hist.shift();
      }
    },
    updateModel(dt) {
      const h = this.hum, a = h.a, g = h.group;
      g.position.copy(this.pos);
      g.rotation.y = this.yaw;
      a.spd = this.speed;
      a.spdN = this.speedN;
      a.vy = this.vel.y;
      let mode = "idle";
      if (this.downed) mode = "ko";
      else if (this.mode === "crash") mode = "crash";
      else if (this.mode === "wallrun") mode = "wallrun";
      else if (this.mode === "dodge") mode = "dodge";
      else if (this.sliding) mode = "slide";
      else if (!this.grounded) mode = "air";
      else if (this.speed > (this.hero ? 6.5 : 4.2)) mode = "run";
      else if (this.speed > 0.8) mode = "walk";
      else if (this.castT > 0) mode = "cast";
      if (this.castT > 0) {
        this.castT -= dt;
        if (mode === "idle" || mode === "walk") mode = "cast";
      }
      if (this.tornado && this.tornado.t > 0) mode = "idle";
      if (this.forceMode) mode = this.forceMode;
      if (this.swim) mode = this.speed > 1 ? "walk" : "idle";
      a.mode = mode;
      a.fight = this.fightT > 0 && this.hero;
      a.pitch = this.mode === "wallrun" ? -Math.PI / 2 * 0 : 0;
      if (this.mode === "wallrun") {
        a.pitch = 0;
      }
      this.hum.group.visible = !Cam.fp || this.mode === "ko";
      this.hum.group.position.y = this.pos.y - (this.swim ? 0.3 : 0);
      if (this.phaseT > 0) {
        this.hum.group.traverse((m) => {
          if (m.isMesh && m.material && m.material.transparent !== void 0) {
          }
        });
      }
      Char.animate(h, dt);
      if (this.phaseT > 0) this.phaseT -= dt;
    },
    updateEffects(dt, st) {
      const p = this.pos, hero = this.hero, col = new C3(G.prog.app.lightning).getHex();
      if (this.speed > 3 && this.grounded && !this.sliding && !this.swim) {
        this.stepT -= dt * Math.max(1, this.speed * 0.12);
        if (this.stepT <= 0) {
          this.stepT = 0.34;
          Snd.sfx("step", clamp(this.speed / 20, 0.3, 0.8));
        }
      }
      if (hero) {
        const sN = this.speedN;
        if (sN > 0.2) {
          this.trailT -= dt;
          const rate = 0.02;
          while (this.trailT <= 0) {
            this.trailT += rate;
            const tr = G.prog.app.trail;
            FX.trail(p, this.vel, col, 0.18 + sN * 0.25, 0.3 + sN * 0.3);
            if (tr === 2 || tr === 3) FX.trail(p, this.vel, tr === 3 ? 16738047 : col, 0.2, 0.5);
            if (tr === 4) FX.trail(p, this.vel, 16746547, 0.25, 0.5);
          }
          if (sN > 0.4 && Math.random() < dt * 14 * sN) {
            const a = p.clone().add(new V3(rnd(-0.5, 0.5), rnd(0.2, 1.6), rnd(-0.5, 0.5))), b = a.clone().add(new V3(rnd(-1.5, 1.5), rnd(-0.8, 0.8), rnd(-1.5, 1.5)));
            FX.bolt(a, b, col, 0.1, 0.2);
          }
          if (G.prog.app.trail === 1 && sN > 0.35 && (this.afterT -= dt) <= 0) {
            this.afterT = 0.07;
            this.addGhost(col, 0.35);
          }
          if (this.grounded && sN > 0.3) {
            const fx = G.prog.app.runfx;
            if (fx === 0 && Math.random() < dt * 20) FX.spark(p, col, 1, 3, 0.1, 0.3);
            if (fx === 1 && Math.random() < dt * 4) FX.ring(p, col, 2.2, 0.35, 0.05);
            if (fx === 2 && Math.random() < dt * 30) FX.burst(p, 16742178, 1, 1, 0.25, 0.4, 1);
            if (fx === 3 && Math.random() < dt * 20) FX.smoke(p, 1, 0.8, 10061926, 0.8);
          }
        }
        this.playerLight = World.playerLight;
        World.playerLight.color.set(col);
        World.playerLight.intensity = lerp(World.playerLight.intensity, sN * 120 + (this.castT > 0 ? 200 : 0), 10 * dt);
      }
      for (let i = this.ghosts.length - 1; i >= 0; i--) {
        const o = this.ghosts[i];
        o.t -= dt;
        o.g.traverse((m) => {
          if (m.isMesh) m.visible = o.t > 0;
        });
        if (o.t <= 0) {
          G.scene.remove(o.g);
          this.ghosts.splice(i, 1);
        }
      }
      for (let i = this.clones.length - 1; i >= 0; i--) {
        const c = this.clones[i];
        c.t -= dt;
        c.pos.addScaledVector(c.vel, dt);
        const g = Col.groundAt(c.pos.x, c.pos.z, c.pos.y + 1, 0.3, 1);
        c.pos.y = g;
        c.g.position.copy(c.pos);
        c.g.rotation.y += 0;
        if (Math.random() < dt * 8) FX.spark(c.pos.clone().add(new V3(0, 1, 0)), col, 1, 2, 0.12, 0.3);
        c.vel.multiplyScalar(1 - dt * 0.2);
        if (c.t <= 0) {
          G.scene.remove(c.g);
          FX.burst(c.pos.clone().add(new V3(0, 1, 0)), col, 10, 3, 0.15, 0.4);
          this.clones.splice(i, 1);
        }
      }
      if (this.phaseT > 0) {
        if (Math.random() < dt * 40) FX.spark(p.clone().add(new V3(rnd(-0.3, 0.3), rnd(0.2, 1.7), rnd(-0.3, 0.3))), 11193599, 1, 1, 0.1, 0.4);
        G.phaseTint = damp(G.phaseTint || 0, 1, 8, dt);
      } else {
        G.phaseTint = damp(G.phaseTint || 0, 0, 6, dt);
      }
      this.hum.group.traverse((m) => {
        if (m.isMesh && m.material) {
        }
      });
      if (this.phaseT > 0 !== this._ph) {
        this._ph = this.phaseT > 0;
        this.hum.group.traverse((m) => {
          if (m.isMesh) {
            const ms = Array.isArray(m.material) ? m.material : [m.material];
            for (const mm of ms) {
              mm.transparent = this._ph;
              mm.opacity = this._ph ? 0.35 : 1;
            }
          }
        });
        if (!this._ph) this.ejectFromSolids();
      }
      if (this.vision && Math.random() < dt * 10) FX.spark(p.clone().add(new V3(rnd(-1, 1), rnd(0, 2), rnd(-1, 1))), 8961023, 1, 0.5, 0.1, 0.6);
      if (this.tornado) {
      }
    },
    ejectFromSolids() {
      const r = Col.resolve(this.pos, this.r, this.h, 0.55, false);
      if (r.hit) {
        FX.ring(this.pos, 16777215, 3, 0.3);
        this.hurt(6, null, "phase", { cap: true, force: true });
      }
    }
  };
  const ETYPES = {
    thug: { name: "Street Thug", hp: 55, speed: 5.6, melee: true, dmg: 8, xp: 18, scale: 1, outfit: 1, col: ["#3a2a2a", "#222"], radius: 0.5 },
    gangster: { name: "Gangster", hp: 48, speed: 4.6, ranged: true, dmg: 6, armed: true, xp: 22, outfit: 2, col: ["#2a2a3a", "#1c1c24"], radius: 0.5, fire: 1.5 },
    merc: { name: "Armored Mercenary", hp: 130, speed: 5, ranged: true, burst: 3, dmg: 6, armed: true, armor: 0.35, adapt: true, xp: 42, outfit: 5, col: ["#2e3a2e", "#1a221a"], radius: 0.55, fire: 2.2 },
    shield: { name: "Riot Mercenary", hp: 150, speed: 4.4, melee: true, dmg: 12, shield: true, armor: 0.3, adapt: true, xp: 45, outfit: 5, col: ["#2a3040", "#1a1e28"], radius: 0.6 },
    scientist: { name: "Rogue Scientist", hp: 50, speed: 4, caster: true, dmg: 14, xp: 30, outfit: 3, col: ["#e8eef0", "#2a2a34"], radius: 0.5, fire: 3 },
    drone: { name: "Combat Drone", hp: 42, speed: 9, ranged: true, fly: true, dmg: 5, xp: 22, radius: 0.7, fire: 1.8, mech: true },
    enhanced: { name: "Enhanced Human", hp: 230, speed: 5.5, charge: true, dmg: 18, adapt: true, xp: 70, scale: 1.28, outfit: 0, col: ["#5a2a6a", "#1a1a1a"], radius: 0.8, glow: 16737843 },
    speedster: { name: "Rogue Speedster", hp: 170, speed: 15, blink: true, melee: true, dmg: 10, adapt: true, xp: 95, hero: true, outfit: 0, radius: 0.5, glow: 16755234 }
  };
  const Foes = {
    tokens: 0,
    lastKills: 0,
    spawn(type, pos, o = {}) {
      const d = Object.assign({}, ETYPES[type] || ETYPES.thug, o.override || {});
      const e = { type, def: d, name: o.name || d.name, pos: pos.clone(), vel: new V3(), yaw: rnd(0, TAU), hp: d.hp * (o.hpMul || 1) * (Settings.difficulty === "hard" ? 1.25 : Settings.difficulty === "easy" ? 0.8 : 1), state: "idle", t: rnd(0, 1), radius: d.radius || 0.5, armed: !!d.armed, stun: 0, ko: false, removed: false, dazed: 0, adapt: { last: "", n: 0, res: {} }, cd: rnd(0.5, 2), flash: 0, team: "foe", group: o.group, hover: 0, shieldUp: !!d.shield, aware: !!o.aware, charge: null, boss: o.boss || null, xp: o.xp ?? d.xp, noXp: o.noXp, anchor: pos.clone(), patrol: o.patrol };
      e.maxHp = e.hp;
      e.height = 1.8 * (d.scale || 1);
      if (d.mech) {
        e.mesh = this.droneMesh();
        e.hum = null;
        e.hover = rnd(5, 8);
        e.pos.y = groundHeight(pos.x, pos.z) + e.hover;
      } else {
        const app = o.app || this.appFor(type, d);
        e.hum = Char.build(app, { hero: !!d.hero || !!o.hero, scale: d.scale || 1, detail: true });
        e.mesh = e.hum.group;
        this.decorate(e, type);
      }
      e.mesh.position.copy(e.pos);
      G.scene.add(e.mesh);
      G.enemies.push(e);
      if (e.armed) this.giveGun(e);
      return e;
    },
    appFor(type, d) {
      const base = randomNPCApp();
      base.outfit = d.outfit ?? 1;
      base.outfitCol = d.col ? d.col[0] : "#333";
      base.bottomCol = d.col ? d.col[1] : "#222";
      base.hairColor = pick(["#111", "#2a1a10", "#555"]);
      if (type === "speedster") {
        Object.assign(base, { c1: "#2a2a3a", c2: "#ffaa22", suit: 1, emblem: 0, mask: 3, lightning: "#ffaa22", eyeGlow: "#ffaa22" });
      }
      return base;
    },
    decorate(e, type) {
      const h = e.hum;
      if (!h) return;
      const B = h.B;
      if (type === "merc" || type === "shield") {
        const vest = Char.boxm(B.w * 1.15, 0.42, B.t * 1.2, Char.mat("#202820", 0.7));
        vest.position.y = 0.3;
        h.spine.add(vest);
        const helm = Char.ball(0.13, Char.mat("#1c241c", 0.5, 0.3), 1, 1, 1.05);
        helm.position.y = 0.14;
        h.head.add(helm);
        const vis = Char.boxm(0.17, 0.045, 0.06, new T.MeshBasicMaterial({ color: new C3(16729122).multiplyScalar(2) }));
        vis.position.set(0, 0.125, 0.1);
        h.head.add(vis);
      }
      if (type === "thug") {
        const band = Char.boxm(0.23, 0.04, 0.23, Char.mat("#a02020", 0.8));
        band.position.y = 0.2;
        h.head.add(band);
      }
      if (type === "shield") {
        const sh = Char.boxm(0.9, 1.3, 0.08, Char.mat("#3a4a5a", 0.4, 0.6));
        sh.position.set(0, -0.2, 0.3);
        h.aL.el.add(sh);
        e.shieldMesh = sh;
      }
      if (type === "enhanced") {
        const g = new T.MeshBasicMaterial({ color: new C3(16737843).multiplyScalar(2.5) });
        for (const s of [-1, 1]) {
          const v = Char.boxm(0.03, 0.35, 0.02, g);
          v.position.set(s * 0.1, 0.3, B.t / 2 + 0.01);
          h.spine.add(v);
        }
      }
      if (type === "scientist") {
        const gg = Char.boxm(0.2, 0.05, 0.05, new T.MeshBasicMaterial({ color: new C3(6750105).multiplyScalar(2) }));
        gg.position.set(0, 0.125, 0.1);
        h.head.add(gg);
      }
    },
    giveGun(e) {
      if (!e.hum) return;
      const g = Char.boxm(0.07, 0.1, 0.32, Char.mat("#222", 0.4, 0.6));
      g.position.set(0, -0.3, 0.12);
      e.hum.aR.el.add(g);
      e.gun = g;
    },
    droneMesh() {
      const g = new T.Group();
      const body = Char.ball(0.45, Char.mat("#3a4048", 0.4, 0.7));
      g.add(body);
      const eye = Char.ball(0.16, new T.MeshBasicMaterial({ color: new C3(16720418).multiplyScalar(2.5) }));
      eye.position.z = 0.38;
      g.add(eye);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const arm = Char.boxm(0.7, 0.05, 0.06, Char.mat("#2a2e34", 0.5, 0.6));
        arm.position.set(Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4);
        arm.rotation.y = -a;
        g.add(arm);
        const rot = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 0.02, 12), Char.mat("#667", 0.5, 0.4, { transparent: true, opacity: 0.5 }));
        rot.position.set(Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75);
        g.add(rot);
      }
      return g;
    },
    disarm(e) {
      if (!e.armed) return;
      e.armed = false;
      if (e.gun) {
        e.gun.parent.remove(e.gun);
        const p = e.pos.clone().add(new V3(rnd(-2, 2), 1, rnd(-2, 2)));
        FX.spark(p, 16777215, 8, 5, 0.12, 0.5);
        FX.text(e.pos.clone().add(new V3(0, 2.4, 0)), "DISARMED", "#fe8", 20);
      }
      e.def = Object.assign({}, e.def, { ranged: false, melee: true, burst: 0 });
      e.state = "approach";
      e.stun = Math.max(e.stun, 0.6);
    },
    alive() {
      return G.enemies.filter((e) => !e.ko && !e.removed);
    },
    countAlive(group) {
      let c = 0;
      for (const e of G.enemies) if (!e.ko && !e.removed && (!group || e.group === group)) c++;
      return c;
    },
    clear(group, fast) {
      for (const e of G.enemies.slice()) if (!group || e.group === group) this.remove(e);
    },
    remove(e) {
      e.removed = true;
      G.scene.remove(e.mesh);
      const i = G.enemies.indexOf(e);
      if (i >= 0) G.enemies.splice(i, 1);
    },
    hurt(e, dmg, kind, from, o = {}) {
      if (e.ko || e.removed || e.immune) return false;
      const P = Player;
      let mul = 1;
      const def = e.def;
      if (e.boss && Bosses.onHurt && Bosses.onHurt(e, dmg, kind, from, o) === false) return false;
      if (e.state === "blinking" && !e.dazed) return false;
      if (def.shield && e.shieldUp && (kind === "light" || kind === "mirage") && from) {
        const to = new V3().subVectors(from, e.pos).setY(0).normalize();
        const fw = new V3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw));
        if (to.dot(fw) > 0.3) {
          FX.spark(e.pos.clone().add(new V3(0, 1.2, 0)).addScaledVector(fw, 0.6), 16777215, 6, 4, 0.1, 0.3);
          Snd.sfx("hit", 0.5);
          FX.text(e.pos.clone().add(new V3(0, 2.2, 0)), "BLOCKED", "#aaf", 16);
          return false;
        }
      }
      if (kind === "heavy" || kind === "speedpunch" || kind === "storm" || kind === "counter") e.shieldUp = false, setTimeout(() => e.shieldUp = !!def.shield, 3e3);
      if (def.speedster || e.type === "speedster") {
        if (!e.dazed && !o.noDodge && Math.random() < 0.3 && e.state !== "windup" && kind === "light") {
          this.blink(e, 5);
          FX.text(e.pos.clone().add(new V3(0, 2.2, 0)), "DODGED", "#fc6", 16);
          return false;
        }
      }
      if (def.adapt && !e.boss || e.boss && e.boss.adapt) {
        const a = e.adapt;
        if (kind === a.last) a.n++;
        else {
          a.last = kind;
          a.n = 1;
        }
        if (a.res[kind] > 0) {
          mul *= 0.35;
          FX.text(e.pos.clone().add(new V3(0, 2.6, 0)), "RESISTED", "#c9a", 15);
        } else if (a.n >= 3) {
          a.res[kind] = 9;
          a.n = 0;
          FX.text(e.pos.clone().add(new V3(0, 2.6, 0)), "ADAPTED: " + kind.toUpperCase(), "#f8a", 17);
        }
      }
      if (def.armor && (kind === "light" || kind === "mirage")) mul *= 1 - def.armor;
      if (def.mech && (kind === "lightning" || kind === "storm")) mul *= 3;
      if (e.type === "enhanced" && kind === "lightning") mul *= 0.6;
      if (e.dazed > 0) mul *= 1.4;
      dmg *= mul;
      e.hp -= dmg;
      e.flash = 0.15;
      Snd.sfx(kind === "heavy" || kind === "speedpunch" || kind === "counter" ? "heavy" : "punch", 0.8);
      e.aggro = true;
      e.aware = true;
      P.fightT = 1.5;
      G.combatT = 6;
      const hp = e.pos.clone().add(new V3(0, 1.3 * (e.def.scale || 1), 0));
      FX.spark(hp, kind === "lightning" || kind === "storm" ? 6737151 : 16772778, 8, 6, 0.14, 0.35);
      FX.text(hp.clone().add(new V3(0, 0.6, 0)), String(Math.round(dmg)), kind === "speedpunch" || kind === "counter" ? "#ffd23a" : "#fff", clamp(14 + dmg * 0.25, 14, 30));
      if (from && o.knock !== 0) {
        const k = new V3().subVectors(e.pos, from).setY(0);
        if (k.lengthSq() < 0.01) k.set(rnd(-1, 1), 0, rnd(-1, 1));
        k.normalize().multiplyScalar((o.knock ?? 3) * (e.def.scale > 1.2 ? 0.5 : 1) * (e.boss ? 0.4 : 1));
        e.vel.x += k.x;
        e.vel.z += k.z;
        if (o.knock > 9 && !e.boss) e.vel.y = 6;
      }
      if (o.stun && !e.boss) {
        e.stun = Math.max(e.stun, o.stun * (e.def.scale > 1.2 ? 0.6 : 1));
        e.state = "stagger";
        e.hum && (e.hum.a.hit = 0.3);
        if (e.state === "windup") e.charge = null;
      } else if (e.hum) e.hum.a.hit = 0.2;
      if (e.hp <= 0) {
        this.ko(e, kind);
        return true;
      }
      if (!e.boss && e.hp < e.maxHp * 0.22 && e.dazed <= 0 && !def.mech) {
        e.dazed = 4;
        e.state = "dazed";
        FX.text(e.pos.clone().add(new V3(0, 2.9, 0)), "DAZED  [E] TAKEDOWN", "#ff8", 15);
      }
      if (e.boss) Bosses.afterHurt && Bosses.afterHurt(e);
      return true;
    },
    ko(e, kind, silent) {
      e.ko = true;
      e.state = "ko";
      e.koT = 0;
      if (e.hum) e.hum.a.mode = "ko";
      G.stats.kos = (G.stats.kos || 0) + 1;
      e.hp = 0;
      if (!silent) {
        if (!e.noXp) Prog.addXP(e.xp || 20, e.pos.clone().add(new V3(0, 2, 0)));
      }
      if (e.def.mech) {
        FX.explosion(e.pos, 0.35);
        e.mesh.visible = false;
        e.vel.set(0, 0, 0);
      } else {
        FX.burst(e.pos.clone().add(new V3(0, 1, 0)), 16777215, 8, 3, 0.12, 0.4);
      }
      Bus.emit("foeKO", e);
      if (!e.boss && Math.random() < 0.25 && !silent) Pickups.drop(e.pos, Math.random() < 0.6 ? "health" : "energy");
    },
    blink(e, r, toPos) {
      const from = e.pos.clone().add(new V3(0, 1, 0));
      const a = rnd(0, TAU);
      const p = toPos ? toPos.clone() : e.pos.clone().add(new V3(Math.cos(a) * r, 0, Math.sin(a) * r));
      const col = e.hum ? e.hum.app.lightning : "#ffaa22";
      const c = new C3(e.boss ? e.boss.col : col).getHex();
      FX.bolt(from, p.clone().add(new V3(0, 1, 0)), c, 0.18, 0.8);
      FX.burst(from, c, 10, 3, 0.15, 0.3);
      e.pos.x = p.x;
      e.pos.z = p.z;
      e.pos.y = Col.groundAt(p.x, p.z, p.y + 2, 0.4, 3);
      e.vel.set(0, 0, 0);
      FX.burst(e.pos.clone().add(new V3(0, 1, 0)), c, 10, 3, 0.15, 0.3);
      Snd.sfx("zap", 0.6);
    },
    takedown(e) {
      if (!e || e.ko || e.dazed <= 0) return false;
      Game.slowmo(0.2, 0.7);
      const P = Player;
      const from = P.pos.clone();
      const to = new V3().subVectors(e.pos, from).setY(0).normalize();
      P.pos.x = e.pos.x - to.x * 1.4;
      P.pos.z = e.pos.z - to.z * 1.4;
      P.yaw = Math.atan2(-to.x, -to.z);
      P.hum.a.atkKind = 4;
      P.hum.a.atkT = P.hum.a.atkDur = 0.5;
      Cam.finisher = 0.7;
      FX.ring(e.pos, 16777215, 6, 0.5, 1);
      FX.addShake(0.6);
      Snd.sfx("heavy");
      FX.text(e.pos.clone().add(new V3(0, 2.4, 0)), "TAKEDOWN", "#ffd23a", 24);
      this.ko(e, "takedown");
      P.hp = Math.min(P.maxHp, P.hp + (P.sk("c5") ? 15 : 6));
      G.stats.takedowns = (G.stats.takedowns || 0) + 1;
      return true;
    },
    los(from, to) {
      const d = new V3().subVectors(to, from);
      const L = d.length();
      if (L < 1) return true;
      d.divideScalar(L);
      const t = Col.ray(from.x, from.y, from.z, d.x, d.y, d.z, L, (b) => b.kind === "prop" || b.kind === "rail");
      return t < 0;
    },
    target(e) {
      let best = Player, bd = Player.pos.distanceTo(e.pos);
      for (const c of Player.clones) {
        if (!c.taunt) continue;
        const d = c.pos.distanceTo(e.pos);
        if (d < bd + 8) {
          best = c;
          bd = d;
        }
      }
      return best;
    },
    update(dt) {
      const P = Player, list = G.enemies;
      let melee = 0;
      let combat = false;
      for (const e of list) if (!e.ko && e.state === "attack" && e.def.melee) melee++;
      this.tokens = melee;
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (e.removed) continue;
        for (const k in e.adapt.res) if (e.adapt.res[k] > 0) e.adapt.res[k] -= dt;
        if (e.ko) {
          e.koT += dt;
          if (e.hum && !e.def.mech) {
            e.hum.a.mode = "ko";
            e.mesh.position.copy(e.pos);
            Char.animate(e.hum, dt);
          }
          if (e.koT > (e.boss ? 1e9 : 6) && !e.boss) {
            this.remove(e);
          } else if (e.koT > 4.5 && !e.boss && e.mesh) {
            e.mesh.visible = Math.floor(e.koT * 12) % 2 === 0;
          }
          continue;
        }
        const dist = e.pos.distanceTo(P.pos);
        if (dist > 220 && !e.boss && !e.mission) {
          if (dist > 300) this.remove(e);
          continue;
        }
        e.mesh.visible = dist < 260;
        if (e.flash > 0) {
          e.flash -= dt;
        }
        this.ai(e, dt, P, dist);
        if (!e.ko && e.aware && dist < 70) combat = true;
        e.mesh.position.set(e.pos.x, e.pos.y, e.pos.z);
        if (e.hum) {
          e.mesh.rotation.y = e.yaw;
          Char.animate(e.hum, dt);
        } else {
          e.mesh.rotation.y = e.yaw;
          e.mesh.children.forEach((c, k) => {
            if (c.geometry && c.geometry.type === "CylinderGeometry") c.rotation.y += dt * 40;
          });
          e.mesh.position.y += Math.sin(G.time * 3 + i) * 0.15;
        }
      }
      G.combatActive = combat || G.combatT > 0;
      G.combatT = Math.max(0, (G.combatT || 0) - dt);
    },
    ai(e, dt, P, dist) {
      const d = e.def;
      const tgt = this.target(e), tpos = tgt.pos || P.pos;
      const toT = new V3().subVectors(tpos, e.pos).setY(0);
      const dT = toT.length();
      if (dT > 0.01) toT.divideScalar(dT);
      e.t += dt;
      e.cd -= dt;
      e.dazed = Math.max(0, e.dazed - dt);
      if (e.dazed > 0 && e.state !== "dazed") e.state = "dazed";
      if (e.vel.lengthSq() > 0.01 || e.pos.y > groundHeight(e.pos.x, e.pos.z) + 0.05) {
        e.pos.addScaledVector(e.vel, dt);
        if (!d.fly) {
          e.vel.y -= 28 * dt;
          const g = Col.groundAt(e.pos.x, e.pos.z, e.pos.y, e.radius, 0.6);
          if (e.pos.y < g) {
            e.pos.y = g;
            e.vel.y = 0;
          }
        }
        e.vel.x = damp(e.vel.x, 0, 6, dt);
        e.vel.z = damp(e.vel.z, 0, 6, dt);
        Col.resolve(e.pos, e.radius, 1.7, 0.5, false);
      } else if (!d.fly) {
        e.pos.y = Col.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.5, e.radius, 0.8);
      }
      if (d.fly) {
        const gy = Col.groundAt(e.pos.x, e.pos.z, e.pos.y, 0.5, 40);
        e.pos.y = damp(e.pos.y, gy + e.hover + Math.sin(G.time * 2 + e.t) * 0.5, 2, dt);
      }
      if (e.stun > 0) {
        e.stun -= dt;
        if (e.stun <= 0 && e.state === "stagger") e.state = "approach";
        return;
      }
      if (e.state === "dazed") {
        if (e.hum) e.hum.a.mode = "idle";
        e.hum && (e.hum.a.fight = false);
        if (e.dazed <= 0) e.state = "approach";
        return;
      }
      if (e.boss) {
        Bosses.update(e, dt, P, tgt, tpos, toT, dT);
        return;
      }
      if (!e.aware) {
        if (dist < (d.fly ? 40 : 30) && (dist < 10 || this.los(e.pos.clone().add(new V3(0, 1.5, 0)), P.pos.clone().add(new V3(0, 1.5, 0))))) {
          e.aware = true;
          e.state = "approach";
          if (e.group) {
            for (const o of G.enemies) if (o.group === e.group && !o.ko) o.aware = true;
          }
        } else {
          if (e.hum) {
            e.hum.a.mode = e.patrol ? "walk" : "idle";
            e.hum.a.spd = 1.5;
          }
          if (e.patrol) {
            e.t += 0;
            const a = e.t * 0.3;
            const tp = e.anchor.clone().add(new V3(Math.cos(a) * 4, 0, Math.sin(a) * 4));
            const dd = new V3().subVectors(tp, e.pos).setY(0);
            if (dd.length() > 0.3) {
              dd.normalize();
              e.pos.addScaledVector(dd, 1.4 * dt);
              e.yaw = dampAng(e.yaw, Math.atan2(-dd.x, -dd.z), 6, dt);
            }
          }
          return;
        }
      }
      const face = (k = 10) => {
        e.yaw = dampAng(e.yaw, Math.atan2(-toT.x, -toT.z), k, dt);
      };
      const moveTo = (dir, spd) => {
        const mv = dir.clone().multiplyScalar(spd * dt);
        e.pos.add(mv);
        Col.resolve(e.pos, e.radius, 1.6, 0.5, false);
        if (e.hum) {
          e.hum.a.mode = "run";
          e.hum.a.spd = spd;
          e.hum.a.spdN = spd / 12;
        }
      };
      if (e.hum) {
        e.hum.a.fight = true;
      }
      switch (e.state) {
        case "idle":
        case "stagger":
          e.state = "approach";
          break;
        case "approach": {
          face();
          const spd = d.speed * (Settings.difficulty === "hard" ? 1.1 : 1);
          if (d.melee) {
            if (dT > 2) {
              const side = new V3(-toT.z, 0, toT.x).multiplyScalar(Math.sin(e.t * 1.5 + e.pos.x) * 0.3);
              moveTo(toT.clone().add(side).normalize(), spd);
            } else if (this.tokens < (Settings.difficulty === "hard" ? 3 : 2) && e.cd <= 0) {
              e.state = "windup";
              e.t = 0;
              e.windT = d.blink ? 0.3 : 0.55;
              this.tokens++;
            } else {
              e.hum && (e.hum.a.mode = "walk", e.hum.a.spd = 2);
              moveTo(new V3(-toT.z, 0, toT.x), 2.2);
            }
            if (d.blink && e.cd <= 0 && dT > 6 && Math.random() < dt * 1.2) {
              this.blink(e, 0, tpos.clone().addScaledVector(toT, -2.5 + 0));
              e.state = "windup";
              e.t = 0;
              e.windT = 0.25;
            }
            if (d.charge && dT > 7 && dT < 22 && e.cd <= 0) {
              e.state = "windup";
              e.t = 0;
              e.windT = 0.9;
              e.charge = { dir: toT.clone(), t: 0 };
              Tele.line(e.pos, toT, 24, 2.2, 0.9, 0, 16733474);
            }
          } else if (d.ranged) {
            const want = d.fly ? 12 : 11;
            if (dT < want - 3) moveTo(toT.clone().multiplyScalar(-1), spd * 0.8);
            else if (dT > want + 5) moveTo(toT, spd);
            else {
              moveTo(new V3(-toT.z, 0, toT.x).multiplyScalar(Math.sin(e.t * 0.7 + e.pos.z) > 0 ? 1 : -1), 3);
            }
            if (e.cd <= 0 && dT < 38 && this.los(e.pos.clone().add(new V3(0, 1.5, 0)), tpos.clone().add(new V3(0, 1.4, 0)))) {
              e.state = "windup";
              e.t = 0;
              e.windT = (e.def.burst ? 0.9 : 0.8) * (Settings.difficulty === "hard" ? 0.8 : 1);
              e.shots = d.burst || 1;
            }
          } else if (d.caster) {
            if (dT < 9) moveTo(toT.clone().multiplyScalar(-1), spd);
            else if (dT > 16) moveTo(toT, spd);
            if (e.cd <= 0 && dT < 30) {
              e.state = "windup";
              e.t = 0;
              e.windT = 1;
              Tele.circle(tpos.clone(), 4.2, 1.2, d.dmg, 6750156, e);
            }
          }
          break;
        }
        case "windup": {
          face(14);
          const w = e.windT;
          if (e.hum) {
            e.hum.a.mode = "idle";
            if (d.melee) {
              e.hum.a.atkKind = e.def.charge ? 3 : 0;
              e.hum.a.atkT = Math.max(e.hum.a.atkT, 0.05);
              e.hum.a.atkDur = 0.5;
            }
          }
          if (e.charge) e.charge.t += dt;
          if (d.ranged && e.gun) {
            e.laser = true;
          }
          if (Math.random() < dt * 20 && d.melee) FX.spark(e.pos.clone().add(new V3(0, 1.6, 0)), 16729122, 1, 1, 0.1, 0.3, 0);
          if (e.t >= w) {
            e.state = "attack";
            e.t = 0;
            e.laser = false;
            this.doAttack(e, P, tgt, tpos, toT, dT);
          }
          break;
        }
        case "attack": {
          if (e.charge) {
            const c = e.charge;
            e.pos.addScaledVector(c.dir, 24 * dt);
            const rr = Col.resolve(e.pos, e.radius, 1.6, 0.5, false);
            if (e.hum) {
              e.hum.a.mode = "run";
              e.hum.a.spdN = 1;
              e.hum.a.spd = 20;
            }
            if (!c.hit && e.pos.distanceTo(P.pos) < 1.8) {
              c.hit = true;
              P.hurt(d.dmg * 1.4, e.pos, "charge", { knock: 12 });
            }
            for (const o of G.enemies) if (o !== e && !o.ko && o.pos.distanceTo(e.pos) < 1.4) {
              o.vel.x += c.dir.x * 6;
              o.vel.z += c.dir.z * 6;
            }
            if (rr.hit && e.t > 0.15) {
              e.state = "dazed";
              e.dazed = 2.6;
              e.charge = null;
              FX.explosion(e.pos.clone().add(new V3(0, 1, 0)), 0.4);
              e.hp -= 30;
              FX.text(e.pos.clone().add(new V3(0, 3, 0)), "STUNNED  [E] TAKEDOWN", "#ff8", 15);
              if (e.hp <= 0) this.ko(e, "wall");
              return;
            }
            if (e.t > 0.8) {
              e.charge = null;
              e.state = "approach";
              e.cd = rnd(2.5, 4);
            }
          } else if (e.shots > 0 && d.ranged) {
            if (e.t >= (d.burst ? 0.14 : 0.01) && e.shots > 0) {
              e.shots--;
              e.t = 0;
              this.fire(e, tpos, d);
              if (e.shots <= 0) {
                e.state = "approach";
                e.cd = d.fire * rnd(0.8, 1.4);
              }
            }
          } else if (e.t > 0.3) {
            e.state = "approach";
            e.cd = d.blink ? rnd(0.4, 1) : rnd(0.9, 1.6);
          }
          break;
        }
      }
    },
    doAttack(e, P, tgt, tpos, toT, dT) {
      const d = e.def;
      if (d.melee && !e.charge) {
        if (e.hum) {
          e.hum.a.atkKind = Math.floor(rnd(0, 3));
          e.hum.a.atkT = e.hum.a.atkDur = 0.3;
        }
        const hits = d.blink ? 3 : 1;
        for (let i = 0; i < hits; i++) Timers.after(0.1 + i * 0.22, () => {
          if (e.ko || e.stun > 0 || e.removed) return;
          if (d.blink && i > 0) {
            e.pos.x += (Player.pos.x - e.pos.x) * 0.3;
            e.pos.z += (Player.pos.z - e.pos.z) * 0.3;
          }
          const dd = e.pos.distanceTo(P.pos);
          if (dd < 2.7 + e.radius) {
            if (P.dodgeT <= 0 || P.dodgeAge > 0.3) {
              if (P.hurt(d.dmg, e.pos, "melee", { knock: 3 })) {
                FX.spark(P.pos.clone().add(new V3(0, 1.3, 0)), 16746564, 6, 4, 0.12, 0.3);
              }
            } else P.hurt(d.dmg, e.pos, "melee");
          } else if (dd < 6 && P.dodgeT > 0 && P.dodgeAge < 0.3) {
            P.hurt(0, e.pos, "melee");
          }
          if (d.adapt && false) {
          }
        });
      }
      if (d.caster) {
        e.shots = 0;
        e.state = "approach";
        e.cd = d.fire;
      }
      if (d.charge) {
        e.charge = e.charge || { dir: toT.clone(), t: 0 };
      }
    },
    fire(e, tpos, d) {
      const from = e.pos.clone().add(new V3(0, d.fly ? 0 : 1.45, 0)).addScaledVector(new V3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)), 0.5);
      const tp = tpos.clone().add(new V3(0, 1.3, 0));
      const spread = (d.burst ? 0.05 : 0.025) * (Settings.difficulty === "easy" ? 1.6 : 1);
      const dir = tp.sub(from).normalize();
      dir.x += rnd(-spread, spread);
      dir.y += rnd(-spread, spread);
      dir.z += rnd(-spread, spread);
      dir.normalize();
      Proj.spawn({ pos: from, vel: dir.multiplyScalar(d.fly ? 34 : 42), dmg: d.dmg, color: d.fly ? 16724770 : 16763972, owner: e, life: 3 });
      Snd.sfx(d.fly ? "drone" : "shot", 0.5);
      FX.spark(from, 16768392, 3, 3, 0.1, 0.15, 0);
    }
  };
  const Proj = {
    list: [],
    geo: null,
    spawn(o) {
      if (!this.geo) {
        this.geo = new T.SphereGeometry(0.14, 8, 6);
        this.geo.scale(1, 1, 3);
      }
      const m = new T.Mesh(this.geo, new T.MeshBasicMaterial({ color: new C3(o.color).multiplyScalar(2.2), toneMapped: false }));
      m.position.copy(o.pos);
      G.scene.add(m);
      o.mesh = m;
      o.t = 0;
      this.list.push(o);
      return o;
    },
    update(dt) {
      const P = Player;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const b = this.list[i];
        b.t += dt;
        const step = b.vel.clone().multiplyScalar(dt);
        const L = step.length();
        b.mesh.lookAt(b.pos.clone().add(b.vel));
        let dead = b.t > b.life;
        const d = step.clone().normalize();
        const hit = !dead && L > 0 ? Col.ray(b.pos.x, b.pos.y, b.pos.z, d.x, d.y, d.z, L, (bb) => bb.kind === "rail" || bb.noBlock || bb === b.ignore) : -1;
        if (hit >= 0) {
          dead = true;
          FX.spark(b.pos.clone().addScaledVector(d, hit), 16764006, 6, 4, 0.1, 0.3);
        }
        b.pos.add(step);
        b.mesh.position.copy(b.pos);
        if (!dead && b.owner !== P) {
          const toP = P.pos.clone().add(new V3(0, 1, 0));
          const dist = b.pos.distanceTo(toP);
          if (P.vision && dist < 2.8 && !b.reflected) {
            b.vel.multiplyScalar(-1.4);
            b.reflected = true;
            b.owner = P;
            b.dmg *= 3;
            FX.text(b.pos, "CAUGHT", "#7ff", 16);
            Snd.sfx("perfect", 0.5);
          } else if (dist < 0.85 + (P.sliding ? -0.2 : 0.2) && P.phaseT <= 0 && P.mode !== "dash") {
            if (P.hurt(b.dmg, b.pos.clone().sub(b.vel), "shot", { knock: 1.5 })) {
              dead = true;
            } else if (P.dodgeT > 0) {
            }
          }
          for (const c of P.clones) if (b.pos.distanceTo(c.pos.clone().add(new V3(0, 1, 0))) < 1) {
            dead = true;
            c.t -= 0.5;
          }
        } else if (!dead && b.reflected) {
          for (const e of G.enemies) if (!e.ko && e.pos.distanceTo(b.pos.clone().setY(e.pos.y)) < e.radius + 0.8 && Math.abs(b.pos.y - e.pos.y - 1) < 1.5) {
            Foes.hurt(e, b.dmg, "reflect", b.pos, { knock: 4, stun: 0.5 });
            dead = true;
            break;
          }
        }
        if (b.homing && !dead) {
          const dir = P.pos.clone().add(new V3(0, 1, 0)).sub(b.pos).normalize();
          b.vel.lerp(dir.multiplyScalar(b.vel.length()), dt * b.homing);
        }
        if (!dead && Math.random() < 0.5) FX.emit(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, ...new C3(b.color).toArray(), 0.8, 0.2, 0.2, 0);
        if (dead) {
          G.scene.remove(b.mesh);
          b.mesh.material.dispose();
          this.list.splice(i, 1);
        }
      }
    },
    clear() {
      for (const b of this.list) {
        G.scene.remove(b.mesh);
      }
      this.list.length = 0;
    }
  };
  const Tele = {
    list: [],
    cg: null,
    bg: null,
    circle(pos, r, dur, dmg, color = 16724770, owner, cb) {
      return this.add({ kind: "c", pos: pos.clone().setY(groundHeight(pos.x, pos.z) + 0.15), r, dur, dmg, color, owner, cb });
    },
    line(pos, dir, len, width, dur, dmg, color = 16724770, owner, cb) {
      return this.add({ kind: "l", pos: pos.clone().setY(groundHeight(pos.x, pos.z) + 0.15), dir: dir.clone().setY(0).normalize(), len, width, dur, dmg, color, owner, cb });
    },
    add(o) {
      o.t = 0;
      if (o.kind === "c") {
        const g = this.cg || (this.cg = new T.CircleGeometry(1, 40));
        o.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
        o.mesh.rotation.x = -Math.PI / 2;
        o.mesh.scale.set(o.r, o.r, 1);
        o.fill = new T.Mesh(g, new T.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
        o.fill.rotation.x = -Math.PI / 2;
        o.fill.position.y = 0.02;
        o.mesh.add(o.fill);
        o.fill.scale.set(0.01, 0.01, 1);
        o.mesh.position.copy(o.pos);
      } else {
        const g = this.bg || (this.bg = (() => {
          const q = new T.PlaneGeometry(1, 1);
          q.rotateX(-Math.PI / 2);
          return q;
        })());
        o.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
        o.mesh.scale.set(o.width, 1, o.len);
        o.mesh.position.copy(o.pos).addScaledVector(o.dir, o.len / 2);
        o.mesh.rotation.y = Math.atan2(o.dir.x, o.dir.z);
        o.fill = new T.Mesh(g, new T.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
        o.fill.position.y = 0.02;
        o.fill.scale.set(1, 1, 0.01);
        o.mesh.add(o.fill);
      }
      G.scene.add(o.mesh);
      this.list.push(o);
      return o;
    },
    update(dt) {
      const P = Player;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const o = this.list[i];
        o.t += dt;
        const f = clamp(o.t / o.dur, 0, 1);
        if (o.owner && o.owner.ko) {
          o.dead = true;
        }
        if (o.follow) {
          o.pos.copy(o.follow());
          o.mesh.position.copy(o.pos);
        }
        if (o.kind === "c") o.fill.scale.set(f, f, 1);
        else {
          o.fill.scale.set(1, 1, Math.max(0.01, f));
          o.fill.position.z = -0.5 + f / 2;
        }
        if (f >= 1 && !o.dead) {
          let hit = false;
          const pp = P.pos;
          if (o.kind === "c") {
            hit = dist2(pp.x, pp.z, o.pos.x, o.pos.z) < o.r && pp.y < o.pos.y + 2.4;
            FX.ring(o.pos, o.color, o.r, 0.4, 0.2);
            FX.spark(o.pos, o.color, 20, 10, 0.2, 0.5);
            FX.addShake(0.25, o.pos);
            Snd.sfx("explosion", 0.4);
          } else {
            const rel = new V3(pp.x - o.pos.x, 0, pp.z - o.pos.z);
            const along = rel.dot(o.dir), side = Math.abs(rel.x * o.dir.z - rel.z * o.dir.x);
            hit = along > 0 && along < o.len && side < o.width / 2 + 0.4;
            FX.bolt(o.pos.clone().add(new V3(0, 1, 0)), o.pos.clone().addScaledVector(o.dir, o.len).add(new V3(0, 1, 0)), o.color, 0.2, 0.5);
          }
          if (hit && o.dmg > 0) P.hurt(o.dmg, o.pos, "area", { knock: 7 });
          if (o.cb) o.cb(hit);
          o.dead = true;
        }
        if (o.dead) {
          G.scene.remove(o.mesh);
          o.mesh.material.dispose();
          this.list.splice(i, 1);
        }
      }
    },
    clear() {
      for (const o of this.list) G.scene.remove(o.mesh);
      this.list.length = 0;
    }
  };
  const Tornadoes = {
    list: [],
    spawn(pos, R, dur) {
      const g = new T.Group();
      const mats = [];
      for (let i = 0; i < 6; i++) {
        const r = 1 + i * (R / 7);
        const m = new T.Mesh(new T.CylinderGeometry(r * 1.15, r * 0.55, R * 0.55, 16, 1, true), new T.MeshBasicMaterial({ color: 13625087, transparent: true, opacity: 0.1 + 0.03 * (6 - i), side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
        m.position.y = R * 0.55 * (0.5 + i * 0.5);
        g.add(m);
      }
      g.position.copy(pos);
      G.scene.add(g);
      this.list.push({ g, pos: pos.clone(), R, t: 0, dur, tick: 0 });
      Snd.sfx("whoosh");
      FX.ring(pos, 13625087, R, 0.8);
    },
    update(dt) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const o = this.list[i];
        o.t += dt;
        o.tick += dt;
        o.g.children.forEach((m, k) => {
          m.rotation.y += dt * (6 - k * 0.5);
        });
        o.pos.addScaledVector(new V3(Math.sin(o.t * 0.7), 0, Math.cos(o.t * 0.9)), dt * 2);
        o.g.position.copy(o.pos);
        if (Math.random() < dt * 80) {
          const a = rnd(0, TAU), r = rnd(1, o.R);
          FX.emit(o.pos.x + Math.cos(a) * r, o.pos.y + rnd(0.5, 3), o.pos.z + Math.sin(a) * r, -Math.sin(a) * 12, rnd(3, 9), Math.cos(a) * 12, 0.8, 0.9, 1, 0.5, 0.3, 0.7, 0);
        }
        for (const e of G.enemies) {
          if (e.ko) continue;
          const d = new V3().subVectors(o.pos, e.pos).setY(0);
          const L = d.length();
          if (L < o.R * 1.5) {
            d.normalize();
            if (!e.boss) {
              e.vel.x += d.x * 18 * dt;
              e.vel.z += d.z * 18 * dt;
              e.vel.y = Math.max(e.vel.y, 5);
              e.stun = Math.max(e.stun, 0.3);
              e.state = "stagger";
            }
            if (L < o.R && o.tick > 0.5) Foes.hurt(e, 9 * (Player.sk("l4") ? 1.4 : 1), "tornado", o.pos, { knock: 0 });
          }
        }
        for (const c of G.cars) if (c.pos.distanceTo(o.pos) < o.R) {
          c.vel.y = Math.max(c.vel.y, 6);
          c.knock(o.pos, 4);
        }
        for (const n of G.npcs) if (n.pos.distanceTo(o.pos) < o.R * 1.2) n.startle(o.pos);
        if (FX.extinguishNear(o.pos, o.R * 1.1)) {
          Bus.emit("fireOut");
          FX.addShake(0.1);
        }
        if (o.tick > 0.5) o.tick = 0;
        if (World.hitProps) World.hitProps(o.pos, o.R * 0.7, true);
        if (o.t > o.dur) {
          G.scene.remove(o.g);
          this.list.splice(i, 1);
        }
      }
    }
  };
  const Pickups = {
    list: [],
    drop(pos, kind) {
      const m = new T.Mesh(new T.OctahedronGeometry(0.28), new T.MeshBasicMaterial({ color: new C3(kind === "health" ? 4521864 : 5623039).multiplyScalar(2) }));
      m.position.copy(pos).add(new V3(0, 0.8, 0));
      G.scene.add(m);
      this.list.push({ m, kind, t: 0 });
    },
    update(dt) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const o = this.list[i];
        o.t += dt;
        o.m.rotation.y += dt * 3;
        o.m.position.y += Math.sin(o.t * 4) * 4e-3;
        const d = o.m.position.distanceTo(Player.pos.clone().add(new V3(0, 1, 0)));
        if (d < 3.5) o.m.position.lerp(Player.pos.clone().add(new V3(0, 1, 0)), 0.2);
        if (d < 1.2) {
          if (o.kind === "health") Player.hp = Math.min(Player.maxHp, Player.hp + 22);
          else Player.en = Math.min(Player.maxEn, Player.en + 35);
          Snd.sfx("pickup", 0.6);
          FX.burst(o.m.position, o.kind === "health" ? 4521864 : 5623039, 8, 2, 0.15, 0.4);
          G.scene.remove(o.m);
          this.list.splice(i, 1);
        } else if (o.t > 20) {
          G.scene.remove(o.m);
          this.list.splice(i, 1);
        }
      }
    }
  };
  const BOSS_DEFS = {
    overload: { name: "OVERLOAD", title: "The Living Capacitor", hp: 900, scale: 1.35, col: "#ff7a1a", speed: 5.4, range: 3.2, phases: [1, 0.62, 0.3], moves: [["slam", "arc", "charge"], ["slam", "arc", "charge", "nova"], ["arc", "nova", "charge", "overcharge"]], app: { outfit: 0, suit: 2, c1: "#2a1a1a", c2: "#ff7a1a", mask: 4, lightning: "#ff9a3a", eyeGlow: "#ff9a3a", emblem: 3 }, immune: ["lightning", "storm"] },
    frostbite: { name: "FROSTBITE", title: "Cryo-Speedster", hp: 800, scale: 1.1, col: "#8fdcff", speed: 11, range: 3, phases: [1, 0.6, 0.3], moves: [["dash", "shards", "freeze"], ["dash", "shards", "freeze", "blizzard"], ["blizzard", "shards", "dash", "freezeall"]], app: { outfit: 0, suit: 1, c1: "#0e2a44", c2: "#aee8ff", mask: 3, lightning: "#aeeaff", eyeGlow: "#aeeaff", emblem: 5 }, weak: ["lightning", "storm"], blinks: true },
    gravitas: { name: "GRAVITAS", title: "Mass Manipulator", hp: 1e3, scale: 1.4, col: "#b06aff", speed: 4.2, range: 3.5, phases: [1, 0.65, 0.33], moves: [["well", "crush", "toss"], ["well", "crush", "toss", "orbit"], ["well", "crush", "orbit", "collapse"]], app: { outfit: 0, suit: 0, c1: "#241238", c2: "#b06aff", mask: 5, lightning: "#c28aff", eyeGlow: "#c28aff", emblem: 6 } },
    mirage: { name: "MIRAGE", title: "Illusionist", hp: 700, scale: 1, col: "#ff4ad8", speed: 9, range: 2.8, phases: [1, 0.55, 0.3], moves: [["decoys", "dash", "shards"], ["decoys", "dash", "shards", "vanish"], ["decoys", "vanish", "shards", "dash"]], app: { outfit: 0, suit: 3, c1: "#2a0a2a", c2: "#ff4ad8", mask: 4, lightning: "#ff7ae8", eyeGlow: "#ff7ae8", emblem: 2 }, blinks: true, adaptive: true },
    rupture: { name: "RUPTURE", title: "Seismic Brute", hp: 1100, scale: 1.55, col: "#ffb23a", speed: 4.6, range: 3.6, phases: [1, 0.6, 0.3], moves: [["slam", "quake", "pillars"], ["slam", "quake", "pillars", "charge"], ["quake", "pillars", "charge", "nova"]], app: { outfit: 0, suit: 2, c1: "#3a2a10", c2: "#ffb23a", mask: 1, lightning: "#ffc66a", eyeGlow: "#ffc66a", emblem: 4 } },
    deadlock: { name: "DEADLOCK", title: "Chrono-Mercenary", hp: 1e3, scale: 1.15, col: "#3affc8", speed: 8, range: 3, phases: [1, 0.6, 0.3], moves: [["stasis", "dash", "shards"], ["stasis", "dash", "slowfield", "shards"], ["stasis", "slowfield", "freezeall", "dash"]], app: { outfit: 0, suit: 1, c1: "#0a2a24", c2: "#3affc8", mask: 3, lightning: "#6affd8", eyeGlow: "#6affd8", emblem: 1 }, blinks: true },
    null: { name: "THE NULL", title: "Speed Eater", hp: 1500, scale: 1.25, col: "#aab4c4", speed: 13, range: 3, phases: [1, 0.66, 0.33], moves: [["drain", "dash", "shards"], ["drain", "nullfield", "dash", "vanish"], ["drain", "nullfield", "blizzard", "vanish", "collapse"]], app: { outfit: 0, suit: 0, c1: "#101218", c2: "#8a94a8", mask: 5, lightning: "#cfd6e6", eyeGlow: "#ffffff", emblem: 7 }, blinks: true, adaptive: true },
    architect: { name: "THE ARCHITECT", title: "Author of the Field", hp: 2200, scale: 1.2, col: "#ffe14a", speed: 12, range: 3, phases: [1, 0.75, 0.5, 0.25], moves: [["dash", "shards", "stasis", "orbit"], ["decoys", "nullfield", "shards", "well"], ["quake", "blizzard", "stasis", "vanish", "nova"], ["collapse", "freezeall", "nova", "drain", "vanish"]], app: { outfit: 0, suit: 3, c1: "#1a1608", c2: "#ffe14a", mask: 3, lightning: "#fff0a0", eyeGlow: "#ffffff", emblem: 0 }, blinks: true, adaptive: true }
  };
  const Bosses = {
    cur: null,
    spawn(id, pos, o = {}) {
      const d = BOSS_DEFS[id];
      const hpMul = o.hpMul || 1;
      const e = Foes.spawn("enhanced", pos, { boss: { id, phase: 0, cd: 2.5, busy: 0, t: 0, col: d.col, adapt: !!d.adaptive, exposed: 0, trans: 0, move: null, decoys: [], field: null, drainT: 0, nullT: 0 }, name: d.name, hero: true, noXp: true, hpMul: d.hp * hpMul / 230, override: { name: d.name, hp: 230, speed: d.speed, scale: d.scale, dmg: 16, glow: 0, adapt: false, charge: false, radius: 0.7 + d.scale * 0.15 }, app: Object.assign(randomNPCApp(), d.app, { name: d.name }) });
      e.boss.def = d;
      e.aware = true;
      e.state = "approach";
      e.xp = 400;
      e.maxHp = e.hp = d.hp * hpMul * (Settings.difficulty === "hard" ? 1.2 : Settings.difficulty === "easy" ? 0.8 : 1);
      e.shieldUp = false;
      e.name = d.name;
      this.cur = e;
      G.boss = e;
      Snd.music("boss");
      UI.bossBar(e);
      Bus.emit("bossSpawn", e);
      return e;
    },
    clear() {
      if (this.cur) {
        Foes.remove(this.cur);
        if (this.cur.boss && this.cur.boss.field) G.scene.remove(this.cur.boss.field.mesh);
      }
      P_resetCaps();
      this.cur = null;
      G.boss = null;
      UI.bossBar(null);
      Tele.clear();
    },
    // ---- hooks used by Foes ----
    onHurt(e, dmg, kind, from, o) {
      const b = e.boss, d = b.def;
      if (b.trans > 0 || e.immune) return false;
      if (d.immune && d.immune.includes(kind)) {
        FX.text(e.pos.clone().add(new V3(0, 3, 0)), "ABSORBED", "#fa6", 18);
        e.hp = Math.min(e.maxHp, e.hp + dmg * 0.3);
        return false;
      }
      if (b.id === "mirage" || b.mirageReal === false) {
      }
      if (d.weak && d.weak.includes(kind)) e.hp -= dmg * 0.6;
      if (b.exposed > 0) e.hp -= dmg * 0.5;
      if (b.id === "mirage" && b.hidden) return false;
      if (b.id === "null" && b.nullT > 0 && (kind === "light" || kind === "heavy")) e.hp += dmg * 0.4;
      return true;
    },
    afterHurt(e) {
      const b = e.boss, d = b.def, f = e.hp / e.maxHp;
      UI.bossBar(e);
      if (b.phase + 1 < d.phases.length && f < d.phases[b.phase + 1]) this.nextPhase(e);
    },
    nextPhase(e) {
      const b = e.boss;
      b.phase++;
      b.trans = 2.4;
      b.busy = 2.4;
      e.immune = true;
      b.exposed = 0;
      Tele.clear();
      Proj.clear();
      FX.ring(e.pos, new C3(b.col).getHex(), 18, 1, 0.1);
      FX.burst(e.pos.clone().add(new V3(0, 1.5, 0)), new C3(b.col).getHex(), 40, 12, 0.25, 0.9);
      FX.addShake(0.8);
      Snd.sfx("boom", 0.8);
      Game.slowmo(0.3, 0.8);
      FX.text(e.pos.clone().add(new V3(0, 3.6, 0)), "PHASE " + (b.phase + 1), "#" + new C3(b.col).getHexString(), 30);
      Timers.after(2.4, () => {
        e.immune = false;
        b.trans = 0;
      });
      Bus.emit("bossPhase", e, b.phase);
      UI.bossBar(e);
      if (b.id === "mirage") this.decoys(e, 3);
      for (const x of b.decoys) {
      }
    },
    // ---- main AI ----
    update(e, dt, P, tgt, tpos, toT, dT) {
      const b = e.boss, d = b.def;
      const colHex = new C3(b.col).getHex();
      b.t += dt;
      b.exposed = Math.max(0, b.exposed - dt);
      b.nullT = Math.max(0, b.nullT - dt);
      b.drainT = Math.max(0, b.drainT - dt);
      e.yaw = dampAng(e.yaw, Math.atan2(-toT.x, -toT.z), b.busy > 0 ? 6 : 10, dt);
      if (e.hum) {
        e.hum.a.fight = true;
      }
      if (b.trans > 0) {
        b.trans -= dt;
        if (e.hum) e.hum.a.mode = "cast";
        e.pos.y = Col.groundAt(e.pos.x, e.pos.z, e.pos.y + 1, e.radius, 2) + Math.sin(b.t * 12) * 0.05;
        if (Math.random() < dt * 40) FX.spark(e.pos.clone().add(new V3(rnd(-1, 1), rnd(0, 3), rnd(-1, 1))), colHex, 1, 3, 0.15, 0.4);
        return;
      }
      if (b.hidden) {
        e.mesh.visible = false;
        b.hiddenT -= dt;
        if (b.hiddenT <= 0) {
          b.hidden = false;
          e.mesh.visible = true;
        }
        return;
      }
      if (Math.random() < dt * 25) FX.emit(e.pos.x + rnd(-0.5, 0.5), e.pos.y + rnd(0.3, 2.2), e.pos.z + rnd(-0.5, 0.5), 0, 1.2, 0, ...new C3(b.col).toArray(), 1, 0.35, 0.3, 0);
      if (b.id === "null" && b.nullT > 0) {
        P.en = Math.max(0, P.en - 18 * dt);
        P.capMul = 0.4;
      } else if (P.capMul !== void 0 && b.id === "null") P.capMul = 1;
      if (b.drainT > 0) {
        P.en = Math.max(0, P.en - 25 * dt);
        if (Math.random() < dt * 30) FX.bolt(P.pos.clone().add(new V3(0, 1, 0)), e.pos.clone().add(new V3(0, 1.5, 0)), colHex, 0.1, 0.3);
        e.hp = Math.min(e.maxHp, e.hp + 4 * dt);
      }
      if (b.field) {
        b.field.t -= dt;
        const f = b.field;
        if (dist2(P.pos.x, P.pos.z, f.pos.x, f.pos.z) < f.r) {
          if (f.kind === "slow") {
            P.vel.x *= Math.exp(-3.5 * dt);
            P.vel.z *= Math.exp(-3.5 * dt);
            P.slowed = 0.2;
          }
          if (f.kind === "pull") {
            const dd = new V3().subVectors(f.pos, P.pos).setY(0);
            const L = dd.length();
            dd.normalize();
            P.vel.x += dd.x * 34 * dt;
            P.vel.z += dd.z * 34 * dt;
            if (L < 2.5) P.hurt(6 * dt * 4, f.pos, "gravity", { knock: 0, cap: true });
          }
        }
        if (f.t <= 0) {
          G.scene.remove(f.mesh);
          b.field = null;
        } else {
          f.mesh.rotation.z += dt * (f.kind === "pull" ? 3 : 0.5);
          f.mesh.material.opacity = 0.14 + Math.sin(b.t * 6) * 0.04;
        }
      }
      if (b.busy > 0) {
        b.busy -= dt;
        if (e.hum && !e.hum.a.atkT) e.hum.a.mode = "idle";
        if (b.moving) {
          b.moving(dt);
        }
        if (b.busy <= 0) {
          b.moving = null;
          b.cd = rnd(0.5, 1.1) * (b.def.speed > 9 ? 0.7 : 1) * (Settings.difficulty === "hard" ? 0.8 : 1);
        }
        return;
      }
      b.cd -= dt;
      const want = d.range;
      if (dT > want + 0.5) {
        const sp = d.speed * (Settings.difficulty === "hard" ? 1.1 : 1);
        e.pos.addScaledVector(toT, sp * dt);
        Col.resolve(e.pos, e.radius, 1.8, 0.5, false);
        if (e.hum) {
          e.hum.a.mode = "run";
          e.hum.a.spd = sp;
          e.hum.a.spdN = sp / 12;
        }
      } else if (e.hum) {
        e.hum.a.mode = "idle";
      }
      e.pos.y = Col.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.5, e.radius, 0.8);
      if (dT < want + 1 && (b.swingCd = (b.swingCd || 0) - dt) <= 0) {
        b.swingCd = 1.6;
        if (e.hum) {
          e.hum.a.atkKind = rndi(0, 2);
          e.hum.a.atkT = e.hum.a.atkDur = 0.35;
        }
        Timers.after(0.28, () => {
          if (e.ko || b.trans > 0) return;
          if (e.pos.distanceTo(P.pos) < want + 1.6) P.hurt(14, e.pos, "melee", { knock: 6 });
        });
      }
      if (b.cd <= 0 && dT < 55) {
        const list = d.moves[Math.min(b.phase, d.moves.length - 1)];
        let m = pick(list);
        if (m === b.last) m = pick(list);
        b.last = m;
        this.doMove(e, m, P, tpos, toT, dT);
      }
      if (d.blinks && dT > 14 && Math.random() < dt * 0.8) Foes.blink(e, 0, tpos.clone().add(new V3(rnd(-6, 6), 0, rnd(-6, 6))));
    },
    field(e, kind, pos, r, dur, color) {
      const b = e.boss;
      if (b.field) G.scene.remove(b.field.mesh);
      const m = new T.Mesh(new T.RingGeometry(r * 0.2, r, 48, 1), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(pos).setY(groundHeight(pos.x, pos.z) + 0.2);
      G.scene.add(m);
      b.field = { kind, pos: pos.clone(), r, t: dur, mesh: m };
    },
    decoys(e, n) {
      const b = e.boss;
      for (const x of b.decoys) {
        if (x && !x.removed) Foes.remove(x);
      }
      b.decoys = [];
      for (let i = 0; i < n; i++) {
        const a = rnd(0, TAU);
        const p = Player.pos.clone().add(new V3(Math.cos(a) * 9, 0, Math.sin(a) * 9));
        const x = Foes.spawn("speedster", p, { noXp: true, hero: true, override: { hp: 24, name: "Mirage (illusion)", dmg: 6, speed: 12 }, app: e.hum.app });
        x.aware = true;
        x.aggro = true;
        x.decoy = true;
        x.mesh.traverse((m) => {
          if (m.material && m.material.transparent !== void 0) {
          }
        });
        b.decoys.push(x);
        Foes.blink(x, 0, p);
      }
      if (b.decoys.length) FX.text(e.pos.clone().add(new V3(0, 3, 0)), "ILLUSIONS", "#ff7ae8", 22);
      Snd.sfx("clone");
    },
    doMove(e, m, P, tpos, toT, dT) {
      const b = e.boss, d = b.def, col = new C3(b.col).getHex();
      const dmg = (n) => n * (1 + b.phase * 0.12);
      const self = e.pos.clone();
      const T0 = (x, f) => FX.text(e.pos.clone().add(new V3(0, 3.4, 0)), x, "#" + new C3(b.col).getHexString(), 18);
      const cast = (dur) => {
        b.busy = dur;
        if (e.hum) {
          e.hum.a.mode = "cast";
        }
      };
      switch (m) {
        case "slam": {
          cast(1.4);
          T0("SLAM");
          const p = e.pos.clone().addScaledVector(toT, 3);
          Tele.circle(p, 6.5, 0.9, dmg(24), col, e);
          Tele.circle(e.pos, 4, 0.9, dmg(18), col, e);
          Timers.after(0.9, () => {
            FX.ring(p, col, 9, 0.5);
            FX.addShake(0.5);
            Snd.sfx("heavy");
            b.exposed = 1.2;
          });
          break;
        }
        case "arc": {
          cast(1.6);
          T0("ARC LIGHTNING");
          for (let i = -2; i <= 2; i++) {
            const dir = toT.clone().applyAxisAngle(new V3(0, 1, 0), i * 0.22);
            Tele.line(e.pos, dir, 28, 2.2, 0.9 + Math.abs(i) * 0.08, dmg(14), col, e);
          }
          break;
        }
        case "charge": {
          cast(1.8);
          T0("CHARGE");
          const dir = toT.clone();
          Tele.line(e.pos, dir, 32, 3.2, 0.9, dmg(26), col, e, () => {
          });
          b.moving = /* @__PURE__ */ (() => {
            let t = 0;
            return (dt) => {
              t += dt;
              if (t > 0.9 && t < 1.5) {
                const sp = 36;
                e.pos.addScaledVector(dir, sp * dt);
                Col.resolve(e.pos, e.radius, 1.8, 0.5, false);
                if (e.hum) {
                  e.hum.a.mode = "run";
                  e.hum.a.spdN = 1;
                }
                if (e.pos.distanceTo(P.pos) < 2.4 && !b.hitCharge) {
                  b.hitCharge = true;
                  P.hurt(dmg(24), e.pos, "charge", { knock: 14 });
                }
                FX.trail && FX.trail(e.pos.clone().add(new V3(0, 1, 0)), col);
              }
              if (t > 1.5) {
                b.hitCharge = false;
                b.exposed = 1.6;
              }
            };
          })();
          break;
        }
        case "nova": {
          cast(2);
          T0("NOVA");
          for (const r of [6, 12, 18]) Tele.circle(e.pos, r, 1.6, 0, col, e);
          Timers.after(1.6, () => {
            FX.ring(e.pos, col, 22, 0.8);
            FX.addShake(0.8);
            Snd.sfx("boom", 0.7);
            const dd = dist2(P.pos.x, P.pos.z, e.pos.x, e.pos.z);
            if (dd < 22 && !(P.pos.y > e.pos.y + 3.5) && !(P.phaseT > 0)) P.hurt(dmg(30), e.pos, "nova", { knock: 12 });
            b.exposed = 2;
          });
          break;
        }
        case "overcharge": {
          cast(3.2);
          T0("OVERCHARGE");
          e.immune = true;
          const s = Timers.every ? null : null;
          for (let i = 0; i < 6; i++) Timers.after(0.4 + i * 0.4, () => {
            const a = rnd(0, TAU);
            const p = P.pos.clone().add(new V3(Math.cos(a) * rnd(0, 5), 0, Math.sin(a) * rnd(0, 5)));
            Tele.circle(p, 3.2, 0.7, dmg(16), col, e);
          });
          Timers.after(3.2, () => {
            e.immune = false;
            b.exposed = 3.5;
            FX.text(e.pos.clone().add(new V3(0, 3, 0)), "EXHAUSTED \u2014 ATTACK!", "#ffd23a", 24);
            e.dazed = 0;
          });
          break;
        }
        case "dash": {
          cast(1.1);
          T0("DASH");
          const to = tpos.clone().add(new V3(rnd(-3, 3), 0, rnd(-3, 3)));
          Tele.circle(to, 3, 0.55, dmg(16), col, e);
          Timers.after(0.5, () => {
            if (e.ko) return;
            Foes.blink(e, 0, to);
          });
          break;
        }
        case "shards": {
          cast(1.5);
          T0("SHARDS");
          const n = 7 + b.phase * 2;
          for (let i = 0; i < n; i++) Timers.after(0.4 + i * 0.07, () => {
            if (e.ko) return;
            const dir = new V3().subVectors(P.pos.clone().add(new V3(rnd(-3, 3), 1.2, rnd(-3, 3))), e.pos.clone().add(new V3(0, 1.6, 0))).normalize();
            Proj.spawn({ pos: e.pos.clone().add(new V3(0, 1.6, 0)), vel: dir.multiplyScalar(36), dmg: dmg(8), color: col, owner: e, life: 3, homing: b.phase >= 2 ? 1.2 : 0 });
            Snd.sfx("shot", 0.4);
          });
          break;
        }
        case "freeze": {
          cast(1.5);
          T0("FLASH FREEZE");
          Tele.circle(P.pos.clone(), 5, 1, dmg(14), col, e, (hit) => {
            if (hit) {
              P.stunT = 1.1;
              P.vel.set(0, 0, 0);
              FX.text(P.pos.clone().add(new V3(0, 2, 0)), "FROZEN", "#aef", 22);
              G.frozenFx = 1.1;
            }
          });
          break;
        }
        case "blizzard": {
          cast(2.4);
          T0("BLIZZARD");
          this.field(e, "slow", P.pos, 14, 9, col);
          for (let i = 0; i < 5; i++) Timers.after(0.4 + i * 0.35, () => {
            Tele.circle(P.pos.clone().add(new V3(rnd(-6, 6), 0, rnd(-6, 6))), 3.4, 0.9, dmg(12), col, e);
          });
          break;
        }
        case "freezeall": {
          cast(2.4);
          T0("ABSOLUTE ZERO");
          for (let i = 0; i < 8; i++) {
            const a = i * TAU / 8 + b.t;
            Tele.line(e.pos, new V3(Math.cos(a), 0, Math.sin(a)), 24, 3, 1.4, dmg(16), col, e);
          }
          Timers.after(1.6, () => {
            b.exposed = 2.2;
          });
          break;
        }
        case "well": {
          cast(2.2);
          T0("GRAVITY WELL");
          const p = P.pos.clone().add(new V3(rnd(-8, 8), 0, rnd(-8, 8)));
          this.field(e, "pull", p, 14, 6, col);
          Tele.circle(p, 2.5, 3, dmg(26), col, e);
          break;
        }
        case "crush": {
          cast(1.6);
          T0("CRUSH");
          Tele.circle(P.pos.clone(), 4.5, 1.2, dmg(26), col, e, () => {
            b.exposed = 1;
          });
          Timers.after(0.5, () => {
            Tele.circle(P.pos.clone().add(new V3(rnd(-5, 5), 0, rnd(-5, 5))), 4.5, 1, dmg(26), col, e);
          });
          break;
        }
        case "toss": {
          cast(1.8);
          T0("DEBRIS");
          const cars = G.cars.filter((c) => c.pos.distanceTo(e.pos) < 40 && !c.thrown).slice(0, 3);
          for (let i = 0; i < 3; i++) {
            const c = cars[i];
            Timers.after(0.3 + i * 0.5, () => {
              const tp = P.pos.clone();
              if (c && !c.removed) {
                c.thrown = true;
                const dir = new V3().subVectors(tp, c.pos);
                const L = dir.length();
                dir.normalize();
                c.vel.set(dir.x * 36, 14 + L * 0.12, dir.z * 36);
                c.spin.set(rnd(-1, 1) * 3, 2, rnd(-1, 1) * 3);
                Tele.circle(tp, 4, 0.9, dmg(24), col, e);
              } else {
                Tele.circle(tp, 4, 0.9, dmg(20), col, e);
                FX.debris(tp.clone().add(new V3(0, 8, 0)), 7829367, 10);
              }
            });
          }
          break;
        }
        case "orbit": {
          cast(2.4);
          T0("ORBITAL STRIKE");
          for (let i = 0; i < 7; i++) Timers.after(i * 0.28, () => {
            if (e.ko) return;
            const a = i * 0.9 + b.t;
            const p = P.pos.clone().add(P.vel.clone().multiplyScalar(0.5)).add(new V3(Math.cos(a) * 3.5, 0, Math.sin(a) * 3.5));
            Tele.circle(p, 3, 0.9, dmg(16), col, e);
          });
          break;
        }
        case "collapse": {
          cast(3);
          T0("COLLAPSE");
          const p = P.pos.clone();
          this.field(e, "pull", p, 18, 3.2, col);
          Tele.circle(p, 7, 3, dmg(34), col, e, () => {
            b.exposed = 2.5;
          });
          break;
        }
        case "quake": {
          cast(2.2);
          T0("FAULT LINE");
          for (let i = 0; i < 5; i++) {
            const dir = toT.clone().applyAxisAngle(new V3(0, 1, 0), (i - 2) * 0.35);
            Timers.after(i * 0.12, () => Tele.line(e.pos, dir, 34, 2.6, 1, dmg(20), col, e));
          }
          break;
        }
        case "pillars": {
          cast(2);
          T0("RUPTURE");
          for (let i = 0; i < 9; i++) {
            const a = i * TAU / 9;
            const p = e.pos.clone().add(new V3(Math.cos(a) * (6 + i % 3 * 4), 0, Math.sin(a) * (6 + i % 3 * 4)));
            Timers.after(i * 0.12, () => Tele.circle(p, 2.8, 0.9, dmg(18), col, e, () => {
              FX.debris(p, 9075290, 12);
            }));
          }
          Tele.circle(P.pos.clone(), 3, 1.2, dmg(22), col, e);
          break;
        }
        case "stasis": {
          cast(1.8);
          T0("STASIS");
          const p = P.pos.clone();
          Tele.circle(p, 4.5, 1.1, dmg(10), col, e, (hit) => {
            if (hit && P.phaseT <= 0) {
              P.stunT = 1.4;
              P.vel.set(0, 0, 0);
              G.stasisFx = 1.4;
              FX.text(P.pos.clone().add(new V3(0, 2, 0)), "TIME-LOCKED", "#6fd", 22);
              Timers.after(0.4, () => {
                if (!e.ko) {
                  Foes.blink(e, 0, P.pos.clone().add(new V3(3, 0, 0)));
                  P.hurt(dmg(22), e.pos, "stasis", { knock: 8, noPerfect: true });
                }
              });
            }
          });
          break;
        }
        case "slowfield": {
          cast(1.8);
          T0("TEMPORAL FIELD");
          this.field(e, "slow", P.pos.clone().add(new V3(rnd(-6, 6), 0, rnd(-6, 6))), 13, 8, col);
          break;
        }
        case "decoys": {
          cast(1.4);
          this.decoys(e, 2 + b.phase);
          break;
        }
        case "vanish": {
          cast(2);
          T0("VANISH");
          FX.burst(e.pos.clone().add(new V3(0, 1, 0)), col, 20, 6, 0.2, 0.5);
          b.hidden = true;
          b.hiddenT = 1.4;
          const a = rnd(0, TAU);
          const behind = P.pos.clone().add(new V3(Math.cos(a) * 7, 0, Math.sin(a) * 7));
          e.pos.x = behind.x;
          e.pos.z = behind.z;
          e.pos.y = Col.groundAt(behind.x, behind.z, P.pos.y + 3, 0.5, 4);
          Tele.circle(e.pos, 5, 1.5, dmg(20), col, e, () => {
            b.exposed = 1.8;
          });
          break;
        }
        case "drain": {
          cast(2.6);
          T0("SPEED DRAIN");
          b.drainT = 2.6;
          FX.text(P.pos.clone().add(new V3(0, 2.4, 0)), "ENERGY DRAIN \u2014 BREAK LINE OF SIGHT", "#ccd", 16);
          break;
        }
        case "nullfield": {
          cast(2);
          T0("NULL FIELD");
          b.nullT = 8;
          this.field(e, "slow", e.pos.clone(), 20, 8, col);
          FX.text(P.pos.clone().add(new V3(0, 2.4, 0)), "SPEED SUPPRESSED", "#ccd", 18);
          break;
        }
        default:
          cast(1);
      }
    },
    onKO(e) {
      const b = e.boss;
      if (!b) return;
      for (const x of b.decoys) if (x && !x.removed) Foes.remove(x);
      if (b.field) {
        G.scene.remove(b.field.mesh);
        b.field = null;
      }
      Tele.clear();
      Proj.clear();
      P_resetCaps();
      Snd.music("calm");
      Game.slowmo(0.2, 1.8);
      FX.explosion(e.pos.clone().add(new V3(0, 1.5, 0)), 1.2);
      FX.ring(e.pos, new C3(b.col).getHex(), 30, 1.2);
      FX.addShake(1);
      UI.bossBar(null);
      G.boss = null;
      this.cur = null;
      Prog.addXP(450, e.pos.clone().add(new V3(0, 3, 0)));
      Bus.emit("bossDown", b.id);
    }
  };
  function P_resetCaps() {
    Player.capMul = 1;
    Player.slowed = 0;
    Player.stunT = 0;
  }
  Bus.on("foeKO", (e) => {
    if (e.boss) Bosses.onKO(e);
  });
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  function segValid(kx, kz, dir) {
    const nx = kx + DIRS[dir][0], nz = kz + DIRS[dir][1];
    if (Math.abs(nx) > 12 || Math.abs(nz) > 12) return false;
    const mx = (kx + nx) * 60, mz = (kz + nz) * 60;
    if (mx > PARK_RECT.x0 + 1 && mx < PARK_RECT.x1 - 1 && mz > PARK_RECT.z0 + 1 && mz < PARK_RECT.z1 - 1) return false;
    if (waterAt(mx, mz) && !onBridge(mx, mz)) return false;
    if (waterAt(kx * 120, kz * 120) || waterAt(nx * 120, nz * 120)) {
      if (!onBridge(mx, mz)) return false;
    }
    return true;
  }
  function nearestNode(x, z) {
    return { kx: clamp(Math.round(x / 120), -12, 12), kz: clamp(Math.round(z / 120), -12, 12) };
  }
  const Rep = {
    tiers: ["Unknown", "Local Rumor", "Neighborhood Hero", "City Guardian", "Icon of Meridian", "Living Legend"],
    tierName() {
      const r = G.prog.rep;
      return this.tiers[r < 8 ? 0 : r < 25 ? 1 : r < 45 ? 2 : r < 65 ? 3 : r < 85 ? 4 : 5];
    },
    add(v, why) {
      const p = G.prog;
      const before = this.tierName();
      p.rep = clamp(p.rep + v, -100, 100);
      if (v > 0) p.trust = clamp(p.trust + v * 0.6, 0, 100);
      else p.trust = clamp(p.trust + v * 1.2, 0, 100);
      if (this.tierName() !== before && v > 0) {
        UI.toast("REPUTATION: " + this.tierName().toUpperCase(), "The city is starting to notice.", "good");
      }
      if (why && Math.abs(v) >= 1) UI.feed((v > 0 ? "+" : "") + v.toFixed(1) + " reputation \xB7 " + why);
    }
  };
  const News = {
    log: [],
    push(head, body) {
      this.log.unshift({ head, body, t: Date.now() });
      if (this.log.length > 40) this.log.pop();
      UI.news(head, body);
      G.prog.newsLog = this.log.slice(0, 40);
    }
  };
  const Interact = {
    items: [],
    cur: null,
    add(o) {
      o.radius = o.radius || 3;
      o.enabled = o.enabled || (() => true);
      this.items.push(o);
      return o;
    },
    remove(o) {
      const i = this.items.indexOf(o);
      if (i >= 0) this.items.splice(i, 1);
      if (o.marker) {
        G.scene.remove(o.marker);
      }
    },
    clear(tag) {
      for (const o of this.items.slice()) if (!tag || o.tag === tag) this.remove(o);
    },
    update(dt) {
      const P = Player;
      let best = null, bd = 1e9;
      if (G.state !== "play" || P.downed) {
        this.cur = null;
        UI.prompt(null);
        return;
      }
      for (const o of this.items) {
        if (!o.enabled()) {
          if (o.marker) o.marker.visible = false;
          continue;
        }
        const p = o.pos || o.npc && o.npc.pos;
        const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z) + Math.abs(p.y - P.pos.y) * 0.3;
        if (o.marker) {
          o.marker.visible = d < 220;
          o.marker.position.set(p.x, p.y + (o.my ?? 2.6) + Math.sin(G.time * 3) * 0.12, p.z);
          o.marker.rotation.y += dt * 2;
        }
        if (d < o.radius + 0.5 && d < bd) {
          best = o;
          bd = d;
        }
      }
      let dz = null, dzd = 3.4;
      for (const e of G.enemies) if (!e.ko && e.dazed > 0 && !e.boss) {
        const d = e.pos.distanceTo(P.pos);
        if (d < dzd) {
          dz = e;
          dzd = d;
        }
      }
      if (dz) {
        UI.prompt("Takedown", "interact");
        if (Input.pressed("interact")) Foes.takedown(dz);
        this.cur = null;
        return;
      }
      this.cur = best;
      UI.prompt(best ? best.label : null, "interact");
      if (best && Input.pressed("interact")) {
        Snd.sfx("ui");
        best.onUse(best);
      }
    },
    beacon(pos, color = 16765498, h = 2.6) {
      const g = new T.Group();
      const m = new T.Mesh(new T.OctahedronGeometry(0.35), new T.MeshBasicMaterial({ color: new C3(color).multiplyScalar(2.2), toneMapped: false }));
      m.scale.y = 1.6;
      g.add(m);
      G.scene.add(g);
      return g;
    }
  };
  const NPCs = {
    targetCount: 34,
    spawnT: 0,
    named: {},
    barks: { cheer: ["It's Velocity!", "Thank you!", "My hero!", "Go get em!", "We love you!", "Amazing!"], neutral: ["Whoa, was that a person?", "Did you see that?!", "Too fast...", "Wow!", "Hey, slow down!"], bad: ["Watch it!", "Reckless!", "Hey! My car!", "Somebody stop him!", "Menace!"], early: ["What was that?", "A blur... ", "Freak!"] },
    make(app, o = {}) {
      const h = Char.build(app, { hero: false, detail: o.detail ?? false });
      const n = { hum: h, mesh: h.group, pos: new V3(), vel: new V3(), yaw: rnd(0, TAU), state: "walk", t: rnd(0, 6), mode: "walk", kx: 0, kz: 0, dir: 0, prog: 0, side: rnd() < 0.5 ? 1 : -1, speed: rnd(1.1, 1.6), type: o.type || "civ", flee: 0, bark: rnd(6, 20), kind: o.kind || "civ", name: o.name, startle(from) {
        if (this.locked || this.kind === "cop" && Math.random() < 0.7) return;
        this.flee = rnd(3, 5);
        this.fleeFrom = from.clone();
        this.mode = "flee";
      }, ko: false };
      G.scene.add(h.group);
      return n;
    },
    spawnPed(near) {
      const P = Player;
      let x, z;
      for (let k = 0; k < 8; k++) {
        const a = rnd(0, TAU), d = rnd(35, 150);
        x = P.pos.x + Math.cos(a) * d;
        z = P.pos.z + Math.sin(a) * d;
        const nd = nearestNode(x, z);
        const dir = rndi(0, 3);
        if (!segValid(nd.kx, nd.kz, dir)) continue;
        const dis = districtOf(bidx(x), bidx(z));
        if (dis === "water") continue;
        if (dis === "industrial" && Math.random() < 0.6) continue;
        if (dis === "heights" && Math.random() < 0.7) continue;
        const n = this.make(randomNPCApp(), { detail: false });
        n.kx = nd.kx;
        n.kz = nd.kz;
        n.dir = dir;
        n.prog = rnd(0, 120);
        n.mode = Math.random() < 0.08 ? "idle" : "walk";
        this.place(n);
        n.mesh.position.copy(n.pos);
        G.npcs.push(n);
        return n;
      }
      return null;
    },
    place(n) {
      const d = DIRS[n.dir], px = n.kx * 120 + d[0] * n.prog, pz = n.kz * 120 + d[1] * n.prog;
      const rx = -d[1], rz = d[0];
      const off = 13.5 * n.side;
      n.pos.set(px + rx * off, 0, pz + rz * off);
      n.pos.y = Col.groundAt(n.pos.x, n.pos.z, 2, 0.3, 3);
      n.yaw = Math.atan2(-d[0], -d[1]);
    },
    update(dt) {
      const P = Player;
      this.spawnT -= dt;
      if (this.spawnT <= 0 && G.npcs.length < this.targetCount * (Settings.quality === "low" ? 0.5 : 1) && !G.interior && G.dimension === "city") {
        this.spawnT = 0.15;
        this.spawnPed();
      }
      const hero = P.hero, rep = G.prog.rep;
      for (let i = G.npcs.length - 1; i >= 0; i--) {
        const n = G.npcs[i];
        if (n.removed) {
          G.npcs.splice(i, 1);
          continue;
        }
        const dist = n.pos.distanceTo(P.pos);
        if (!n.persistent && (dist > 230 || G.interior && !n.interior)) {
          G.scene.remove(n.mesh);
          G.npcs.splice(i, 1);
          continue;
        }
        n.mesh.visible = dist < 190;
        if (dist > 120 && !n.persistent && n.mode !== "flee") {
          continue;
        }
        n.t += dt;
        n.bark -= dt;
        if (n.ko) {
          n.hum.a.mode = "ko";
          Char.animate(n.hum, dt);
          n.mesh.position.copy(n.pos);
          n.mesh.rotation.y = n.yaw;
          continue;
        }
        if (n.kind !== "story" && !n.locked) {
          const sp = P.speed;
          if (hero && dist < 4 && sp > 25 && n.mode !== "flee") {
            n.startle(P.pos);
            if (dist < 1.6) {
              n.vel.set(n.pos.x - P.pos.x, 0, n.pos.z - P.pos.z).normalize().multiplyScalar(6);
              n.vel.y = 3;
              n.hum.a.hit = 0.4;
              if (n.bumpT === void 0 || G.time - n.bumpT > 3) {
                n.bumpT = G.time;
                Rep.add(-0.6, "Knocked into a civilian");
                G.stats.bumps = (G.stats.bumps || 0) + 1;
              }
            }
          }
          if (hero && n.mode !== "flee" && dist < 28 && n.mode !== "cheer" && n.mode !== "photo" && n.bark < 0 && !G.combatActive) {
            n.bark = rnd(10, 22);
            if (rep > 14) {
              n.mode = Math.random() < 0.5 ? "photo" : "cheer";
              n.modeT = rnd(3, 5);
              if (Math.random() < 0.6) this.say(n, pick(this.barks.cheer));
            } else if (rep < -10) {
              this.say(n, pick(this.barks.bad));
            } else if (dist < 14) {
              this.say(n, pick(rep < 8 ? this.barks.early : this.barks.neutral));
            }
          }
          if (G.combatActive && dist < 45 && n.mode !== "flee" && n.mode !== "help") n.startle(P.pos);
        }
        if (n.modeT !== void 0) {
          n.modeT -= dt;
          if (n.modeT <= 0) {
            n.modeT = void 0;
            if (n.mode === "cheer" || n.mode === "photo") n.mode = "walk";
          }
        }
        let mode = n.mode;
        const h = n.hum.a;
        if (n.vel.lengthSq() > 0.1) {
          n.pos.addScaledVector(n.vel, dt);
          n.vel.multiplyScalar(Math.exp(-4 * dt));
          n.vel.y -= 20 * dt;
          const g = Col.groundAt(n.pos.x, n.pos.z, n.pos.y + 1, 0.3, 2);
          if (n.pos.y <= g) {
            n.pos.y = g;
            n.vel.y = 0;
          }
        }
        if (mode === "walk") {
          n.prog += n.speed * dt;
          h.mode = "walk";
          h.spd = n.speed;
          if (n.prog >= 120) {
            n.kx += DIRS[n.dir][0];
            n.kz += DIRS[n.dir][1];
            n.prog = 0;
            const opts = [];
            for (let d = 0; d < 4; d++) if (d !== (n.dir + 2) % 4 && segValid(n.kx, n.kz, d)) opts.push(d);
            if (!opts.length) {
              for (let d = 0; d < 4; d++) if (segValid(n.kx, n.kz, d)) opts.push(d);
            }
            if (!opts.length) {
              n.removed = true;
              continue;
            }
            const nd = Math.random() < 0.7 && opts.includes(n.dir) ? n.dir : pick(opts);
            if (nd !== n.dir) n.side = Math.random() < 0.5 ? 1 : -1;
            n.dir = nd;
          }
          const old = n.pos.clone();
          this.place(n);
          n.mesh.rotation.y = n.yaw;
          n.pos.y = Math.max(n.pos.y, old.y * 0 + n.pos.y);
        } else if (mode === "flee") {
          n.flee -= dt;
          const a = new V3().subVectors(n.pos, n.fleeFrom || P.pos).setY(0).normalize();
          n.pos.addScaledVector(a, 5.2 * dt);
          n.yaw = Math.atan2(-a.x, -a.z);
          h.mode = "flee";
          Col.resolve(n.pos, 0.4, 1.7, 0.5, false);
          n.pos.y = Col.groundAt(n.pos.x, n.pos.z, n.pos.y + 1, 0.3, 2);
          if (n.flee <= 0) {
            n.mode = "walk";
            const nd = nearestNode(n.pos.x, n.pos.z);
            n.kx = nd.kx;
            n.kz = nd.kz;
            n.prog = 0;
            n.dir = rndi(0, 3);
            let tries = 0;
            while (!segValid(n.kx, n.kz, n.dir) && tries++ < 5) n.dir = rndi(0, 3);
          }
        } else if (mode === "idle" || mode === "talk") {
          h.mode = mode === "talk" ? "talk" : "idle";
        } else if (mode === "cheer" || mode === "photo" || mode === "help" || mode === "tied" || mode === "phone" || mode === "hold") {
          h.mode = mode;
          const to = new V3().subVectors(P.pos, n.pos);
          if (mode !== "tied") n.yaw = dampAng(n.yaw, Math.atan2(-to.x, -to.z), 6, dt);
        } else if (mode === "face") {
          h.mode = "idle";
          const to = new V3().subVectors(P.pos, n.pos);
          n.yaw = dampAng(n.yaw, Math.atan2(-to.x, -to.z), 5, dt);
        }
        n.mesh.position.copy(n.pos);
        n.mesh.rotation.y = n.yaw;
        if (dist < 60 || n.persistent) Char.animate(n.hum, dt);
        if (n.kind === "cop" && dist < 20 && hero && n.mode === "idle") {
          n.yaw = dampAng(n.yaw, Math.atan2(-(P.pos.x - n.pos.x), -(P.pos.z - n.pos.z)), 4, dt);
          if (G.prog.trust < 25) {
            h.mode = "hold";
          } else if (G.prog.trust > 60) h.mode = "cheer";
        }
      }
    },
    say(n, txt, color = "#fff") {
      FX.text(n.pos.clone().add(new V3(0, 2.2, 0)), txt, color, 15);
    },
    spawnNamed(id, pos, app, o = {}) {
      const n = this.make(Object.assign(randomNPCApp(), app), { detail: true, name: o.name || id, kind: "story" });
      n.pos.copy(pos);
      n.persistent = true;
      n.mode = o.mode || "idle";
      n.yaw = o.yaw || 0;
      n.interior = o.interior;
      n.locked = true;
      n.id = id;
      n.mesh.position.copy(pos);
      n.mesh.scale.multiplyScalar(o.scale || 1);
      G.npcs.push(n);
      this.named[id] = n;
      return n;
    },
    civilian(pos, mode = "help", o = {}) {
      const n = this.make(randomNPCApp(), { detail: true, kind: "civ" });
      n.pos.copy(pos);
      n.persistent = true;
      n.mode = mode;
      n.locked = true;
      n.mesh.position.copy(pos);
      n.tag = o.tag;
      G.npcs.push(n);
      return n;
    },
    removeNamed(id) {
      const n = this.named[id];
      if (n) {
        G.scene.remove(n.mesh);
        n.removed = true;
        delete this.named[id];
      }
    },
    clearTag(tag) {
      for (const n of G.npcs) if (n.tag === tag) {
        G.scene.remove(n.mesh);
        n.removed = true;
      }
    },
    clearAll(keepNamed) {
      for (const n of G.npcs) if (!(keepNamed && n.persistent)) {
        G.scene.remove(n.mesh);
        n.removed = true;
      }
      G.npcs = G.npcs.filter((n) => !n.removed);
    },
    cop(pos, yaw = 0) {
      const app = randomNPCApp();
      Object.assign(app, { outfit: 2, outfitCol: "#1d2d52", bottomCol: "#12203a", hair: 2, hairColor: "#222" });
      const n = this.make(app, { kind: "cop", detail: false });
      n.pos.copy(pos);
      n.yaw = yaw;
      n.mode = "idle";
      n.persistent = true;
      n.mesh.position.copy(pos);
      const cap = Char.boxm(0.25, 0.06, 0.26, Char.mat("#101a30", 0.5));
      cap.position.set(0, 0.24, 0);
      n.hum.head.add(cap);
      G.npcs.push(n);
      return n;
    }
  };
  const CAR_COLORS = [11676202, 2771610, 15263976, 1710622, 14196768, 4880970, 9079442, 6957690, 15231514];
  const Cars = {
    glass: new T.MeshStandardMaterial({ color: 659992, roughness: 0.05, metalness: 0.8 }),
    tail: null,
    head: null,
    wheelM: new T.MeshStandardMaterial({ color: 1118481, roughness: 0.9 }),
    make(type = "car", color) {
      this.tail = this.tail || new T.MeshBasicMaterial({ color: new C3(16716049).multiplyScalar(1.4) });
      this.head = this.head || new T.MeshBasicMaterial({ color: new C3(16772812).multiplyScalar(2.2) });
      const g = new T.Group();
      const col = color ?? pick(CAR_COLORS);
      const bm = new T.MeshStandardMaterial({ color: col, roughness: 0.3, metalness: 0.6 });
      const L = type === "truck" ? 7.5 : type === "van" ? 5.2 : 4.4, W = 1.95, H = type === "truck" ? 2.8 : type === "van" ? 1.5 : 0.85;
      const body = Char.boxm(W, H, L, bm);
      body.position.y = 0.35 + H / 2;
      g.add(body);
      if (type === "car" || type === "police") {
        const cab = Char.boxm(W * 0.9, 0.62, L * 0.5, this.glass);
        cab.position.set(0, 0.35 + H + 0.31, -0.2);
        g.add(cab);
        const roof = Char.boxm(W * 0.88, 0.06, L * 0.46, bm);
        roof.position.set(0, 0.35 + H + 0.64, -0.2);
        g.add(roof);
      } else if (type === "van") {
        const win = Char.boxm(W * 1.01, 0.5, 1.4, this.glass);
        win.position.set(0, 1.55, L * 0.25);
        g.add(win);
      } else if (type === "truck") {
        const cab = Char.boxm(W, 1.4, 2, bm);
        cab.position.set(0, 1.3, L / 2 - 1.1);
        g.add(cab);
        body.scale.z = L - 2.4;
        body.position.z = -1.2;
      }
      for (const s of [-1, 1]) {
        const hl = Char.boxm(0.4, 0.18, 0.06, this.head);
        hl.position.set(s * 0.65, 0.65, L / 2);
        g.add(hl);
        const tl = Char.boxm(0.4, 0.18, 0.06, this.tail);
        tl.position.set(s * 0.65, 0.7, -L / 2);
        g.add(tl);
        for (const z of [-1, 1]) {
          const w = new T.Mesh(geo("wheel", () => {
            const q = new T.CylinderGeometry(0.36, 0.36, 0.28, 12);
            q.rotateZ(Math.PI / 2);
            return q;
          }), this.wheelM);
          w.position.set(s * (W / 2 - 0.05), 0.36, z * L * 0.32);
          g.add(w);
        }
      }
      if (type === "police") {
        const bar1 = Char.boxm(0.5, 0.14, 0.3, new T.MeshBasicMaterial({ color: new C3(16720418).multiplyScalar(2.5) })), bar2 = Char.boxm(0.5, 0.14, 0.3, new T.MeshBasicMaterial({ color: new C3(2245887).multiplyScalar(2.5) }));
        bar1.position.set(-0.3, 1.95, -0.2);
        bar2.position.set(0.3, 1.95, -0.2);
        g.add(bar1, bar2);
        g.userData.bars = [bar1, bar2];
        const stripe = Char.boxm(W * 1.01, 0.3, L * 0.9, Char.mat("#f4f4f4", 0.4));
        stripe.position.y = 0.75;
        g.add(stripe);
      }
      g.traverse((m) => {
        if (m.isMesh) m.castShadow = true;
      });
      return { g, L, W, H, type };
    },
    spawn(near, type) {
      const P = Player;
      for (let k = 0; k < 10; k++) {
        const a = rnd(0, TAU), d = rnd(60, 220);
        const x = P.pos.x + Math.cos(a) * d, z = P.pos.z + Math.sin(a) * d;
        const nd = nearestNode(x, z);
        const dir = rndi(0, 3);
        if (!segValid(nd.kx, nd.kz, dir)) continue;
        const dis = districtOf(bidx(x), bidx(z));
        if (dis === "water") continue;
        const t = type || (Math.random() < 0.08 ? "police" : Math.random() < 0.12 ? "van" : Math.random() < 0.05 ? "truck" : "car");
        const m = this.make(t);
        const c = { g: m.g, type: t, L: m.L, W: m.W, kx: nd.kx, kz: nd.kz, dir, prog: rnd(0, 110), lane: rnd() < 0.5 ? 3.5 : 8.5, speed: 0, maxSpeed: rnd(9, 15) * (t === "police" ? 1.2 : 1), pos: new V3(), vel: new V3(), yaw: 0, thrown: false, wreck: 0, hp: 60, spin: new V3(), target: null, honk: 0, rect: {} };
        this.attach(c);
        this.place(c, true);
        G.scene.add(c.g);
        G.cars.push(c);
        return c;
      }
      return null;
    },
    attach(c) {
      c.knock = (from, force) => this.knock(c, from, force);
      c.height = 1.5;
    },
    place(c, snap) {
      const d = DIRS[c.dir], px = c.kx * 120 + d[0] * c.prog, pz = c.kz * 120 + d[1] * c.prog;
      const rx = -d[1], rz = d[0];
      const off = c.lane;
      const tx = px - rx * off * -1, tz = pz - rz * off * -1;
      const want = new V3(px + rx * off * -1 * -1, 0, pz + rz * off * -1 * -1);
      want.set(px + rx * off, 0, pz + rz * off);
      if (snap) c.pos.copy(want);
      else {
        c.pos.x = damp(c.pos.x, want.x, 6, G.dt);
        c.pos.z = damp(c.pos.z, want.z, 6, G.dt);
      }
      c.pos.y = groundHeight(c.pos.x, c.pos.z) + (onBridge(c.pos.x, c.pos.z) ? 0.5 : 0);
      c.yawT = Math.atan2(d[0], d[1]);
      if (snap) c.yaw = c.yawT;
    },
    knock(c, from, force) {
      if (c.type === "train") return;
      const away = new V3().subVectors(c.pos, from).setY(0);
      if (away.lengthSq() < 0.01) away.set(rnd(-1, 1), 0, rnd(-1, 1));
      away.normalize();
      c.thrown = true;
      c.vel.x = away.x * force * 1.4;
      c.vel.z = away.z * force * 1.4;
      c.vel.y = force * 0.55;
      c.spin.set(rnd(-1, 1) * force * 0.1, rnd(-1, 1) * force * 0.15, rnd(-1, 1) * force * 0.1);
      c.hp -= force * 3;
      if (!c.hurtT || G.time - c.hurtT > 4) {
        c.hurtT = G.time;
        Rep.add(-0.5, "Property damage");
        G.stats.cars = (G.stats.cars || 0) + 1;
      }
      Snd.sfx("crash", clamp(force / 20, 0.3, 0.9));
      FX.debris(c.pos.clone().add(new V3(0, 1, 0)), 7829367, 8);
      FX.addShake(0.2, c.pos);
      if (force > 14 && Math.random() < 0.35) {
        c.fire = FX.fireAt(c.pos.clone().add(new V3(0, 0.8, 0)), 0.8);
      }
      for (const n of G.npcs) if (n.pos.distanceTo(c.pos) < 30) n.startle(c.pos);
    },
    update(dt) {
      const P = Player;
      const cap = Settings.quality === "low" ? 10 : 24;
      if (G.cars.length < cap && !G.interior && G.dimension === "city" && Math.random() < dt * 4) this.spawn();
      for (let i = G.cars.length - 1; i >= 0; i--) {
        const c = G.cars[i];
        const dist = c.pos.distanceTo(P.pos);
        if (dist > 320 && !c.persistent) {
          G.scene.remove(c.g);
          G.cars.splice(i, 1);
          continue;
        }
        c.g.visible = dist < 280;
        if (c.removed) {
          G.scene.remove(c.g);
          G.cars.splice(i, 1);
          continue;
        }
        if (c.thrown) {
          c.vel.y -= 26 * dt;
          c.pos.addScaledVector(c.vel, dt);
          const g = Col.groundAt(c.pos.x, c.pos.z, c.pos.y + 1, 1, 2);
          if (c.pos.y < g) {
            c.pos.y = g;
            if (c.vel.y < -4) {
              Snd.sfx("crash", 0.4);
              FX.debris(c.pos, 7829367, 6);
            }
            c.vel.y *= -0.3;
            c.vel.x *= 0.7;
            c.vel.z *= 0.7;
            c.spin.multiplyScalar(0.6);
          }
          Col.resolve(c.pos, 1.3, 1.2, 0.3, false);
          c.yaw += c.spin.y * dt;
          c.g.rotation.x += c.spin.x * dt;
          c.g.rotation.z += c.spin.z * dt;
          if (c.vel.lengthSq() < 0.6 && c.pos.y <= groundHeight(c.pos.x, c.pos.z) + 0.2) {
            c.thrown = false;
            c.wreck = 25;
            c.persistent = false;
            c.g.rotation.x = 0;
            c.g.rotation.z = (Math.random() < 0.3 ? Math.PI : 0) * 0 + c.g.rotation.z * 0.3;
            c.speed = 0;
          }
        } else if (c.wreck > 0) {
          c.wreck -= dt;
          if (Math.random() < dt * 4) FX.smoke(c.pos.clone().add(new V3(0, 1, 0)), 1, 1, 3355443, 1.5);
          if (c.fire && c.wreck < 3) c.fire.on = false;
          if (c.wreck <= 0) {
            if (c.fire) c.fire.on = false;
            G.scene.remove(c.g);
            G.cars.splice(i, 1);
            continue;
          }
        } else if (c.mode === "scripted") {
          c.scripted && c.scripted(c, dt);
        } else {
          let blocked = false;
          const fd = new V3(Math.sin(c.yaw), 0, Math.cos(c.yaw));
          for (const o of G.cars) {
            if (o === c || o.thrown) continue;
            const to = new V3().subVectors(o.pos, c.pos);
            const along = to.dot(fd);
            if (along > 0 && along < 13 && Math.abs(to.x * fd.z - to.z * fd.x) < 2.6) {
              blocked = true;
              break;
            }
          }
          const toP = new V3().subVectors(P.pos, c.pos);
          const alP = toP.dot(fd);
          if (alP > 0 && alP < 9 && Math.abs(toP.x * fd.z - toP.z * fd.x) < 2.2 && Math.abs(P.pos.y - c.pos.y) < 2 && P.speed < 6) {
            blocked = true;
            if (c.honk <= 0) {
              c.honk = 3;
              Snd.tone(300, 0.2, "square", 0.04);
            }
          }
          c.honk -= dt;
          for (const n of G.npcs) if (!n.ko) {
            const to = new V3().subVectors(n.pos, c.pos);
            const al = to.dot(fd);
            if (al > 0 && al < 7 && Math.abs(to.x * fd.z - to.z * fd.x) < 2) {
              blocked = true;
              break;
            }
          }
          const want = blocked ? 0 : c.maxSpeed;
          c.speed = damp(c.speed, want, blocked ? 3 : 0.9, dt);
          c.prog += c.speed * dt;
          if (c.prog >= 120) {
            c.kx += DIRS[c.dir][0];
            c.kz += DIRS[c.dir][1];
            c.prog = 0;
            const opts = [];
            for (let d = 0; d < 4; d++) if (d !== (c.dir + 2) % 4 && segValid(c.kx, c.kz, d)) opts.push(d);
            if (!opts.length) {
              c.dir = (c.dir + 2) % 4;
              if (!segValid(c.kx, c.kz, c.dir)) {
                G.scene.remove(c.g);
                G.cars.splice(i, 1);
                continue;
              }
            } else {
              c.dir = Math.random() < 0.65 && opts.includes(c.dir) ? c.dir : pick(opts);
            }
          }
          this.place(c, false);
          c.yaw = dampAng(c.yaw, c.yawT, 5, dt);
          if (c.target) {
          }
        }
        c.g.position.copy(c.pos);
        c.g.rotation.y = c.yaw;
        if (!c.thrown && c.wreck <= 0 || c.wreck > 0) {
          const rel = new V3().subVectors(P.pos, c.pos);
          if (rel.y > -2 && Math.abs(rel.y) < 2.2) {
            const loc = new V3(rel.x * Math.cos(c.yaw) - rel.z * Math.sin(c.yaw), 0, rel.x * Math.sin(c.yaw) + rel.z * Math.cos(c.yaw));
            if (Math.abs(loc.x) < c.W / 2 + 0.5 && Math.abs(loc.z) < c.L / 2 + 0.5 && P.pos.y < c.pos.y + 1.6) {
              if (P.speed > 14 && P.hero) {
                if (!c.thrown) {
                  c.knock(P.pos, clamp(P.speed * 0.35, 6, 40));
                  P.vel.x *= 0.6;
                  P.vel.z *= 0.6;
                  P.hurt(2, null, "crash", { cap: true, knock: 0 });
                }
              } else {
                const push = rel.setY(0).normalize();
                P.pos.x = c.pos.x + push.x * (Math.max(c.W, c.L) / 2 + 0.5) * 0.75 + (P.pos.x - c.pos.x) * 0.25;
                P.pos.z = c.pos.z + push.z * (Math.max(c.W, c.L) / 2 + 0.5) * 0.75 + (P.pos.z - c.pos.z) * 0.25;
              }
            } else if (P.pos.y <= c.pos.y + 1.8 && P.pos.y > c.pos.y + 1 && Math.abs(loc.x) < c.W / 2 && Math.abs(loc.z) < c.L / 2 && P.vel.y <= 0) {
              P.pos.y = c.pos.y + 1.7;
              P.vel.y = 0;
              P.grounded = true;
            }
          }
        }
        if (c.type === "police" && c.g.userData.bars) {
          const f = Math.floor(G.time * 6) % 2;
          c.g.userData.bars[0].visible = f === 0;
          c.g.userData.bars[1].visible = f === 1;
        }
        if (c.g.rotation.x && !c.thrown) {
          c.g.rotation.x = damp(c.g.rotation.x, 0, 3, dt);
          c.g.rotation.z = damp(c.g.rotation.z, 0, 3, dt);
        }
      }
    }
  };
  const Train = {
    s: 0,
    speed: 22,
    cars: [],
    group: null,
    runaway: false,
    braking: false,
    stopped: false,
    active: true,
    brakeProg: 0,
    init() {
      this.group = new T.Group();
      const bm = Char.mat("#cfd8e0", 0.3, 0.5), wm = new T.MeshBasicMaterial({ color: new C3(11197951).multiplyScalar(0.9) });
      for (let i = 0; i < 4; i++) {
        const c = new T.Group();
        const b = Char.boxm(3.4, 3.1, 14, bm);
        b.position.y = 1.55;
        c.add(b);
        const w = Char.boxm(3.45, 0.9, 12.5, wm);
        w.position.y = 2;
        c.add(w);
        const st = Char.boxm(3.5, 0.2, 14.1, Char.mat("#c8102e", 0.4));
        st.position.y = 0.7;
        c.add(st);
        c.userData.len = 15;
        this.group.add(c);
        this.cars.push(c);
      }
      G.scene.add(this.group);
      City.trainRef = this;
    },
    update(dt) {
      if (!this.group) return;
      if (this.stopped) {
        this.speed = damp(this.speed, 0, 3, dt);
      } else if (this.braking) {
        this.speed = Math.max(0, this.speed - this.brakeRate * dt);
        if (this.speed <= 0.5) {
          this.speed = 0;
          this.stopped = true;
          Bus.emit("trainStopped");
        }
      } else if (this.runaway) {
        this.speed = Math.min(78, this.speed + 2.4 * dt);
      }
      this.s += this.speed * dt;
      this.cars.forEach((c, i) => {
        const r = City.railPos(this.s - i * 15);
        c.position.copy(r.pos).add(new V3(0, 0.6, 0));
        c.rotation.y = Math.atan2(r.dir.x, r.dir.z);
      });
      this.front = City.railPos(this.s).pos;
    }
  };
  const Police = {
    respond(pos, n = 2) {
      for (let i = 0; i < n; i++) {
        const c = Cars.spawn(null, "police");
        if (!c) continue;
        const nd = nearestNode(pos.x + rnd(-80, 80), pos.z + rnd(-80, 80));
        c.kx = nd.kx;
        c.kz = nd.kz;
        c.prog = 40;
        c.persistent = false;
      }
    }
  };
  World.breakProp = function(p, from) {
    if (!p || !p.alive) return;
    p.alive = false;
    p.mesh.visible = false;
    if (p.col) p.col.dead = true;
    const pos = new V3(p.x, p.y + 0.6, p.z);
    const col = { barrel: 3825546, bench: 6965802, bin: 3815998, crate2: 9071162, cone: 16738842 }[p.kind] || 7829367;
    FX.debris(pos, col, 10);
    Snd.sfx("crash", 0.35);
    G.stats.props = (G.stats.props || 0) + 1;
    if (p.kind === "barrel" && Math.random() < 0.5) {
      FX.explosion(pos, 0.7);
      FX.fireAt && FX.fireAt(pos, 0.8);
      for (const e of G.enemies) if (!e.ko && e.pos.distanceTo(pos) < 6) Foes.hurt(e, 28, "explosion", pos, { knock: 8, stun: 0.8 });
      if (Player.pos.distanceTo(pos) < 5) Player.hurt(10, pos, "explosion", { knock: 8, cap: true });
      for (const n of G.npcs) if (n.pos.distanceTo(pos) < 20) n.startle(pos);
      Rep.add(-0.3);
    }
    Timers.after(40, () => {
      p.alive = true;
      p.mesh.visible = true;
      if (p.col) p.col.dead = false;
    });
  };
  World.hitProps = function(pos, r, strong) {
    if (!City.props) return;
    for (const p of City.props) {
      if (!p.alive) continue;
      const dx = p.x - pos.x, dz = p.z - pos.z;
      if (dx * dx + dz * dz < r * r && Math.abs(p.y - pos.y) < 4) {
        World.breakProp(p, pos);
      }
    }
  };
  World.damageWall = function(pos) {
    if (Math.random() < 0.5) {
      FX.debris(pos.clone().add(new V3(0, 1, 0)), 10066329, 6);
      FX.addShake(0.2, pos);
    }
  };
  World.lightningAt = function(pos) {
    for (const p of City.props || []) {
      if (p.alive && p.kind === "barrel" && Math.hypot(p.x - pos.x, p.z - pos.z) < 3) World.breakProp(p, pos);
    }
  };
  const IM = (c, r = 0.8, m = 0, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, o || {}));
  const Interiors = {
    built: {},
    active: null,
    items: [],
    idx: 0,
    specs: {
      apartment: { size: [18, 12, 4], floor: "#5a4a3a", wall: "#8a8478", accent: "#ff9a3a", label: "Your Apartment", entry: [0, 4.5], music: "calm" },
      nexus: { size: [44, 34, 8], floor: "#1a2028", wall: "#2a3340", accent: "#3ad0ff", label: "The Nexus", entry: [0, 14], music: "calm", high: true },
      hospital: { size: [34, 22, 4], floor: "#c8d0d4", wall: "#e4ecee", accent: "#46d0a8", label: "Meridian General", entry: [0, 8], music: "calm" },
      lab: { size: [40, 30, 9], floor: "#cfd4d8", wall: "#dfe4e8", accent: "#3a8aff", label: "Horizon Dynamics", entry: [0, 12], music: "calm", high: true },
      ruinlab: { size: [54, 34, 10], floor: "#2a2a2e", wall: "#3a3a40", accent: "#ff6a2a", label: "Sub-Lab (Ruined)", entry: [0, 14], music: "ruin", high: true, ruin: true },
      underground: { size: [64, 20, 6], floor: "#2a2a30", wall: "#4a4a52", accent: "#ffd23a", label: "Underground Network", entry: [-26, 0], music: "night" },
      base: { size: [46, 34, 9], floor: "#202428", wall: "#2c3238", accent: "#3affc8", label: "Deadlock Compound", entry: [0, 14], music: "action", high: true }
    },
    origin(name) {
      const i = Object.keys(this.specs).indexOf(name);
      return new V3(6e3 + i * 200, 0, 0);
    },
    build(name) {
      if (this.built[name]) return this.built[name];
      const s = this.specs[name];
      const O = this.origin(name);
      const [W, D, H] = s.size;
      const g = new T.Group();
      g.position.copy(O);
      G.scene.add(g);
      g.visible = false;
      const I = { name, g, O, spec: s, cols: [], pts: {}, W, D, H };
      const fm = IM(s.floor, 0.5, 0.1), wm = IM(s.wall, 0.9), am = new T.MeshBasicMaterial({ color: new C3(s.accent).multiplyScalar(2.4), toneMapped: false });
      const box = (w, h, d, x, y, z, mat, solid = true, kind = "bld") => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
        m.position.set(x, y + h / 2, z);
        m.castShadow = m.receiveShadow = true;
        g.add(m);
        if (solid) {
          const c = Col.box(O.x + x, O.z + z, w, d, y, y + h, { kind });
          I.cols.push(c);
        }
        return m;
      };
      I.box = box;
      box(W, 0.4, D, 0, -0.4, 0, fm, true);
      box(W + 2, 1, D + 2, 0, H, 0, wm, true);
      const wh = H + 1;
      box(W + 2, wh, 1, 0, 0, -D / 2 - 0.5, wm);
      box(W + 2, wh, 1, 0, 0, D / 2 + 0.5, wm);
      box(1, wh, D, -W / 2 - 0.5, 0, 0, wm);
      box(1, wh, D, W / 2 + 0.5, 0, 0, wm);
      box(W, 0.12, 0.12, 0, H - 0.3, -D / 2 + 0.2, am, false);
      box(W, 0.12, 0.12, 0, H - 0.3, D / 2 - 0.2, am, false);
      const nl = Math.max(2, Math.round(W / 14));
      for (let i = 0; i < nl; i++) {
        const x = (i + 0.5) / nl * W - W / 2;
        const pl = new T.PointLight(new C3(s.accent).lerp(new C3(1, 1, 1), 0.65), s.high ? 90 : 55, s.high ? 34 : 22, 1.6);
        pl.position.set(x, H - 1.2, 0);
        g.add(pl);
        box(2.4, 0.08, 1.2, x, H - 0.12, 0, new T.MeshBasicMaterial({ color: new C3(1, 0.97, 0.9).multiplyScalar(2.4), toneMapped: false }), false);
      }
      const ex = s.entry[0], ez = s.entry[1];
      I.pts.entry = new V3(O.x + ex, 0.5, O.z + ez * 0.55);
      I.pts.exit = new V3(O.x + ex, 0.5, O.z + (ez >= 0 ? D / 2 - 1.6 : -D / 2 + 1.6));
      if (name === "underground") I.pts.exit = new V3(O.x - W / 2 + 2, 0.5, O.z);
      box(3.2, 3, 0.1, ex, 0, name === "underground" ? 0 : ez >= 0 ? D / 2 - 0.1 : -D / 2 + 0.1, am, false);
      if (this["dress_" + name]) this["dress_" + name](I, box, am, wm, O, W, D, H);
      if (s.ruin) {
        g.traverse((m) => {
          if (m.material && m.material.color && m.isMesh && m.material !== am) m.material.color.multiplyScalar(0.7);
        });
        for (let i = 0; i < 14; i++) box(rnd(1, 3), rnd(0.5, 3), rnd(1, 3), rnd(-W / 2 + 3, W / 2 - 3), 0, rnd(-D / 2 + 3, D / 2 - 3), IM("#3a3632", 1), true);
      }
      this.built[name] = I;
      return I;
    },
    desk(I, x, z, w, mat) {
      return I.box(w, 0.9, 1.6, x, 0, z, mat);
    },
    dress_apartment(I, box, am, wm, O, W, D) {
      const wood = IM("#6a4a2e"), cloth = IM("#3a4a6a"), grey = IM("#2e2e34");
      box(4, 0.7, 2.2, -6, 0, -3.6, cloth);
      box(4, 0.2, 2.2, -6, 0.7, -3.6, IM("#d8d0c0"));
      box(1, 0.4, 0.8, -8.6, 0.7, -3.6, IM("#f0f0f0"), false);
      I.pts.bed = new V3(O.x - 6, 0.5, O.z - 1.8);
      box(2.2, 2.6, 0.9, 6.8, 0, -5.2, wood);
      I.pts.wardrobe = new V3(O.x + 6.8, 0.5, O.z - 4);
      box(5, 0.9, 1.8, 2, 0, 4.6, grey);
      box(3.6, 0.7, 0.12, 2, 1.1, 5.3, new T.MeshBasicMaterial({ color: new C3(0.6, 0.8, 1).multiplyScalar(1.8), toneMapped: false }), false);
      I.pts.tv = new V3(O.x + 2, 0.5, O.z + 3.2);
      box(2.4, 0.8, 1.2, 4.5, 0, 0.5, wood);
      box(1.6, 0.05, 0.8, -1, 0.8, 0.5, IM("#2a2a30"), false);
      I.pts.desk = new V3(O.x + 4.5, 0.5, O.z + 1.8);
      const win = new T.Mesh(new T.PlaneGeometry(6, 2.4), new T.MeshBasicMaterial({ color: new C3(0.12, 0.2, 0.4).multiplyScalar(1.4), toneMapped: false }));
      win.position.set(-8.9, 2, 1);
      win.rotation.y = Math.PI / 2;
      I.g.add(win);
      I.pts.window = new V3(O.x - 7.4, 0.5, O.z + 1);
    },
    dress_nexus(I, box, am, wm, O, W, D, H) {
      const m = IM("#3a4350", 0.4, 0.6), gl = new T.MeshBasicMaterial({ color: new C3(0.2, 0.7, 1).multiplyScalar(2), toneMapped: false });
      const st = (k, x, z, label) => {
        box(3.2, 1, 1.6, x, 0, z, m);
        box(3, 1.8, 0.1, x, 1, z - 0.6, gl, false);
        I.pts[k] = new V3(O.x + x, 0.5, O.z + z + 2.2);
      };
      st("suit", -14, -12);
      st("skills", -5, -12);
      st("board", 5, -12);
      st("archive", 14, -12);
      st("sim", -16, 4);
      st("news", 16, 4);
      box(4, 5, 4, 0, 0, 0, IM("#10242e", 0.2, 0.8), true);
      const core = new T.Mesh(new T.IcosahedronGeometry(1.2, 1), new T.MeshBasicMaterial({ color: new C3(0.3, 0.8, 1).multiplyScalar(3), toneMapped: false }));
      core.position.set(0, 5.8, 0);
      I.g.add(core);
      I.core = core;
      I.pts.core = new V3(O.x, 0.5, O.z + 3.4);
      box(0.4, 2, 0.4, -17, 0, 12, m);
      box(14, 0.15, 0.4, 0, 3.5, -16.6, gl, false);
    },
    dress_hospital(I, box, am, wm, O) {
      const bm = IM("#e8eef0"), cm = IM("#3a8a9a");
      for (let i = 0; i < 4; i++) {
        box(2.2, 0.7, 1.1, -12 + i * 8, 0, -8.5, bm);
        box(2.2, 0.15, 1.1, -12 + i * 8, 0.7, -8.5, cm);
        box(0.4, 1.4, 0.3, -12 + i * 8 + 1.4, 0, -8.5, IM("#999aa4", 0.4, 0.6), false);
      }
      I.pts.bed = new V3(O.x - 12, 0.5, O.z - 6.8);
      box(6, 1, 1.4, 6, 0, 2, IM("#6a7a80"));
      I.pts.desk = new V3(O.x + 6, 0.5, O.z + 3.8);
      box(0.15, 3, 12, 2, 0, -2, IM("#aab8bc"), false);
      I.pts.window = new V3(O.x + 14, 0.5, O.z - 2);
      I.pts.cross = new V3(O.x - 7.5, 0.5, O.z - 6.5);
    },
    dress_lab(I, box, am, wm, O) {
      const m = IM("#9aa4ac", 0.4, 0.5), gl = new T.MeshBasicMaterial({ color: new C3(0.2, 0.55, 1).multiplyScalar(2), toneMapped: false });
      box(10, 1, 10, 0, 0, -2, IM("#dde2e6", 0.5, 0.2));
      const ring = new T.Mesh(new T.TorusGeometry(3.4, 0.35, 12, 40), gl);
      ring.position.set(0, 4, -2);
      I.g.add(ring);
      I.ring = ring;
      const core = new T.Mesh(new T.SphereGeometry(1.1, 20, 14), new T.MeshBasicMaterial({ color: new C3(0.4, 0.8, 1).multiplyScalar(3), toneMapped: false }));
      core.position.set(0, 4, -2);
      I.g.add(core);
      I.core = core;
      I.pts.engine = new V3(O.x, 1.4, O.z + 4);
      for (let i = -1; i <= 1; i += 2) for (let j = 0; j < 3; j++) box(2.4, 1, 1.4, i * 12, 0, -8 + j * 5, m);
      I.pts.console = new V3(O.x + 12, 0.5, O.z - 3);
      I.pts.elena = new V3(O.x - 6, 0.5, O.z + 4);
      I.pts.marcus = new V3(O.x + 6, 0.5, O.z + 4);
    },
    dress_ruinlab(I, box, am, wm, O) {
      const gl = new T.MeshBasicMaterial({ color: new C3(1, 0.4, 0.15).multiplyScalar(2), toneMapped: false });
      const core = new T.Mesh(new T.IcosahedronGeometry(1.3, 1), gl);
      core.position.set(0, 3, -4);
      I.g.add(core);
      I.core = core;
      I.pts.engine = new V3(O.x, 1.4, O.z - 0.6);
      for (let i = 0; i < 8; i++) box(0.6, rnd(2, 6), 0.6, rnd(-22, 22), 0, rnd(-14, 6), IM("#2a2a2e", 1), true);
      I.pts.arena = new V3(O.x, 0.5, O.z - 4);
    },
    dress_underground(I, box, am, wm, O, W, D) {
      const rail = IM("#6a5a4a", 0.5, 0.6);
      box(W - 2, 0.15, 0.2, 0, 0, -2, rail, false);
      box(W - 2, 0.15, 0.2, 0, 0, 2, rail, false);
      for (let i = 0; i < 9; i++) box(0.8, 5.6, 0.8, -28 + i * 7, 0, -6.5, IM("#5a5a64"), true);
      I.pts.hub = new V3(O.x + 22, 0.5, O.z + 6);
      box(5, 1, 2, 22, 0, 8, IM("#2a3040", 0.4, 0.5));
      I.pts.market = new V3(O.x + 10, 0.5, O.z + 6);
      box(3, 1.2, 1.5, 10, 0, 8, IM("#4a3a2a"));
      I.pts.arena = new V3(O.x, 0.5, O.z);
    },
    dress_base(I, box, am, wm, O) {
      const m = IM("#262b32", 0.5, 0.5), gl = new T.MeshBasicMaterial({ color: new C3(0.2, 1, 0.8).multiplyScalar(2), toneMapped: false });
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU;
        const x = Math.cos(a) * 10, z = Math.sin(a) * 8 - 2;
        box(1.2, 4, 1.2, x, 0, z, m);
        box(0.2, 3.4, 0.2, x, 0.3, z + 0.65, gl, false);
      }
      I.pts.arena = new V3(O.x, 0.5, O.z - 2);
      I.pts.deadlock = new V3(O.x, 0.5, O.z - 10);
      const c = new T.Mesh(new T.TorusGeometry(2.5, 0.12, 8, 40), gl);
      c.position.set(0, 4, -2);
      I.g.add(c);
      I.ring = c;
    },
    // ---- enter / leave ----
    populate(I) {
      const O = I.O, add = (o) => {
        o.tag = "int";
        o.marker = Interact.beacon(o.pos);
        o.marker.visible = false;
        G.scene.add(o.marker);
        return Interact.add(o);
      };
      add({ pos: I.pts.exit.clone().setY(1), label: "Exit", radius: 3.2, onUse: () => World.exitInterior(), my: 1.6 });
      for (const f of Interiors.hooks[I.name] || []) f(I, add);
      Bus.emit("interior", I.name, I, add);
    },
    hooks: {},
    update(dt) {
      const I = this.active;
      if (!I) return;
      if (I.core) {
        I.core.rotation.y += dt;
        I.core.rotation.x += dt * 0.6;
        I.core.scale.setScalar(1 + Math.sin(G.time * 3) * 0.06);
      }
      if (I.ring) {
        I.ring.rotation.y += dt * 1.5;
        I.ring.rotation.x += dt * 0.7;
      }
      if (I.spec.ruin && Math.random() < dt * 5) FX.spark(I.O.clone().add(new V3(rnd(-20, 20), rnd(3, 8), rnd(-14, 14))), 16746564, 1, 2, 0.1, 0.5, 1);
    }
  };
  World.enterInterior = function(name, spawn) {
    const I = Interiors.build(name);
    if (G.interior === name) return I;
    if (G.interior) {
      Interiors.leave();
    }
    G.interiorReturn = G.interior ? G.interiorReturn : World.pois[name] ? World.pois[name].pos.clone() : Player.pos.clone();
    if (!G.interior) G.preInteriorPos = Player.pos.clone();
    G.interior = name;
    Interiors.active = I;
    I.g.visible = true;
    World.cityGroup.visible = false;
    World.group.visible = false;
    if (World.interiorLit) World.interiorLit(true);
    NPCs.clearAll(true);
    Cars.clearAll && Cars.clearAll();
    for (const c of G.cars.slice()) {
      G.scene.remove(c.g);
    }
    G.cars.length = 0;
    Player.teleport((spawn || I.pts.entry).clone().setY(I.O.y + 0.6), Math.PI);
    Interiors.populate(I);
    Snd.music(I.spec.music);
    UI.zone && UI.zone(I.spec.label);
    Bus.emit("enterInterior", name);
    return I;
  };
  Interiors.leave = function() {
    const I = this.active;
    if (!I) return;
    I.g.visible = false;
    Interact.clear("int");
    this.active = null;
  };
  World.exitInterior = function() {
    const I = Interiors.active;
    if (!I) return;
    const name = G.interior;
    Interiors.leave();
    G.interior = null;
    World.cityGroup.visible = true;
    World.group.visible = true;
    if (World.interiorLit) World.interiorLit(false);
    const door = World.pois[name] ? World.pois[name].pos.clone() : G.interiorReturn || G.preInteriorPos || World.pois.apartment.pos.clone();
    const back = World.pois[name] ? door.clone().add(new V3(0, 0.5, 0)) : door;
    const ps = World.pois[name];
    if (ps) {
      const c = new V3(bc(bidx(door.x)), 0, bc(bidx(door.z)));
      const out = new V3().subVectors(door, c).setY(0).normalize();
      back.addScaledVector(out, 3);
      back.y = groundHeight(back.x, back.z) + 0.5;
    }
    Player.teleport(back, Math.atan2(0, 1));
    Snd.music(G.musicTheme || "city");
    Bus.emit("exitInterior", name);
    UI.zone && UI.zone(null);
  };
  const ABILITIES = [
    { id: "wallrun", name: "Wall Run", key: "sprint", desc: "Sprint into walls to run up them." },
    { id: "waterrun", name: "Water Running", key: "sprint", desc: "Run across water at speed." },
    { id: "vision", name: "Speed Vision", key: "vision", desc: "Slow time and see attacks coming. Catch bullets." },
    { id: "lightning", name: "Lightning Throw", key: "lightning", desc: "Hurl chain lightning at enemies." },
    { id: "healing", name: "Rapid Healing", key: "heal", desc: "Hold still to regenerate." },
    { id: "speedpunch", name: "Speed Punch", key: "rmb", desc: "Right-click at speed for a devastating dash strike." },
    { id: "phase", name: "Phasing", key: "phase", desc: "Become intangible; pass through walls and attacks." },
    { id: "storm", name: "Lightning Storm", key: "storm", desc: "Call down lightning on everything nearby." },
    { id: "clones", name: "Speed Clones", key: "clones", desc: "Leave afterimage clones that fight for you." },
    { id: "disarm", name: "Instant Disarm", key: "disarm", desc: "Strip weapons from every armed enemy in range." },
    { id: "tornado", name: "Tornado", key: "tornado", desc: "Run in circles to spawn a tornado." },
    { id: "mirage", name: "Speed Mirage", key: "mirage", desc: "Strike many targets in one blur." },
    { id: "rewind", name: "Time Reversal", key: "time", desc: "Rewind yourself a few seconds." },
    { id: "temporal", name: "Temporal Travel", key: "temporal", desc: "Cross into other times and dimensions." }
  ];
  const SKILLS = {
    velocity: { name: "VELOCITY", color: "#ffd23a", nodes: [
      ["v1", "Quick Start", "+6% top speed", 1],
      ["v2", "Burst Acceleration", "+30% acceleration", 1],
      ["v3", "Hard Brake", "+35% braking power", 1],
      ["v4", "Efficient Stride", "-20% energy cost of powers", 2],
      ["v5", "Sure Footing", "Much tighter grip when turning at speed", 2],
      ["v6", "Overdrive", "+8% top speed", 3],
      ["v7", "Terminal Velocity", "+10% top speed", 4]
    ] },
    combat: { name: "COMBAT", color: "#ff5a4a", nodes: [
      ["c1", "Heavy Hands", "+15% melee damage", 1],
      ["c2", "Chain Strikes", "Combos extend to five hits", 1],
      ["c3", "Quick Roll", "Dodge recovers faster", 1],
      ["c4", "Counter Master", "Counters hit harder and daze", 2],
      ["c5", "Finisher Vigor", "Takedowns heal more", 2],
      ["c6", "Iron Will", "+25 max health, -10% damage taken", 3],
      ["c7", "Momentum Breaker", "Speed punch damage scales higher", 4]
    ] },
    lightning: { name: "LIGHTNING", color: "#5ad0ff", nodes: [
      ["l1", "Charged Fists", "+20% lightning damage", 1],
      ["l2", "Chain Lightning", "Lightning arcs to four targets", 1],
      ["l3", "Voltaic Reach", "Lightning storm covers more ground", 1],
      ["l4", "Tornado Surge", "Tornadoes hit harder", 2],
      ["l5", "Conductive", "-25% energy cost", 2],
      ["l6", "Static Field", "Sparks surround you at speed", 3],
      ["l7", "Thunder God", "+30% lightning, faster energy regen", 4]
    ] },
    temporal: { name: "TEMPORAL", color: "#c78aff", nodes: [
      ["t1", "Bullet Time", "Speed Vision slows time further", 1],
      ["t2", "Clone Army", "5 clones that last longer", 1],
      ["t3", "Phase Mastery", "Phasing lasts longer", 1],
      ["t4", "Deep Rewind", "Rewind 8 seconds", 2],
      ["t5", "Mirage Swarm", "Mirage strikes 10 targets", 2],
      ["t6", "Perfect Counter", "Perfect dodge window and counter last longer", 3],
      ["t7", "Time Dilation", "Cooldowns reduced 35%", 4]
    ] }
  };
  const Prog = {
    blank() {
      return { v: 1, app: Object.assign({}, DEFAULT_APP), level: 1, xp: 0, sp: 0, tier: 0, skills: {}, abilities: {}, mission: 0, step: 0, done: [], rep: 0, trust: 10, stats: {}, collected: {}, newsLog: [], flags: {}, choices: {}, ending: null, postSpeed: 0, playtime: 0, hour: 19.5, ng: 0, crimesDone: 0, costumes: [], kills: 0, created: false, seen: {}, bossesDown: {}, activities: {}, bestTimes: {} };
    },
    need(l) {
      return Math.round(90 + l * 70 + l * l * 6);
    },
    addXP(n, pos) {
      const p = G.prog;
      if (!p || !n) return;
      n = Math.round(n * (1 + p.ng * 0.25));
      p.xp += n;
      if (pos) FX.text(pos, "+" + n + " XP", "#ffd23a", 15);
      while (p.xp >= this.need(p.level) && p.level < 60) {
        p.xp -= this.need(p.level);
        p.level++;
        p.sp += 1 + (p.level % 5 === 0 ? 1 : 0);
        Player.maxHp = 100 + (Player.sk("c6") ? 25 : 0) + p.level * 3;
        Player.maxEn = 100 + p.level * 2;
        Player.hp = Player.maxHp;
        Player.en = Player.maxEn;
        Snd.sfx("levelup");
        UI.toast("LEVEL " + p.level, "Skill point earned \u2014 press Tab", "good");
        FX.ring(Player.pos, 16765498, 10, 0.8, 0);
      }
      UI.xpBar && UI.xpBar();
    },
    grant(id, silent) {
      const p = G.prog;
      if (p.abilities[id]) return;
      p.abilities[id] = true;
      const a = ABILITIES.find((x) => x.id === id);
      if (!silent && a) {
        UI.toast("NEW POWER: " + a.name.toUpperCase(), a.desc, "good");
        Snd.sfx("levelup");
      }
    },
    setTier(t, silent) {
      const p = G.prog;
      if (t <= p.tier && !silent) return;
      p.tier = t;
      if (!silent) {
        UI.toast("SPEED TIER: " + TIERS[t].name.toUpperCase(), "Your top speed has increased dramatically.", "good");
        Snd.sfx("levelup");
      }
    },
    nodeOf(id) {
      for (const k in SKILLS) for (let i = 0; i < SKILLS[k].nodes.length; i++) if (SKILLS[k].nodes[i][0] === id) return { tree: k, idx: i, n: SKILLS[k].nodes[i] };
      return null;
    },
    canBuy(id) {
      const p = G.prog, o = this.nodeOf(id);
      if (!o || p.skills[id]) return false;
      if (p.sp < o.n[3]) return false;
      if (o.idx > 0 && !p.skills[SKILLS[o.tree].nodes[o.idx - 1][0]]) return false;
      return true;
    },
    buy(id) {
      if (!this.canBuy(id)) return false;
      const o = this.nodeOf(id);
      G.prog.sp -= o.n[3];
      G.prog.skills[id] = true;
      Snd.sfx("levelup");
      if (id === "c6") {
        Player.maxHp += 25;
        Player.hp += 25;
      }
      return true;
    },
    reset() {
      const p = G.prog;
      let refund = 0;
      for (const id in p.skills) refund += this.nodeOf(id).n[3];
      p.skills = {};
      p.sp += refund;
      Player.maxHp = 100 + p.level * 3;
      Player.hp = Math.min(Player.hp, Player.maxHp);
    },
    // ---- saving ----
    slotKey(i) {
      return "vats_save_" + i;
    },
    snapshot() {
      const p = G.prog;
      return { v: 1, ts: Date.now(), prog: p, pos: [Player.pos.x, Player.pos.y, Player.pos.z], yaw: Player.yaw, interior: G.interior, dimension: G.dimension, hour: World.hour, weather: World.targetWeather, hero: Player.hero, hp: Player.hp, en: Player.en, checkpoint: G.checkpoint ? { pos: G.checkpoint.pos.toArray(), interior: G.checkpoint.interior || null, yaw: G.checkpoint.yaw || 0 } : null, meta: { name: p.app.name, alias: p.app.alias, level: p.level, mission: Missions.title(p.mission), tier: TIERS[p.tier].name, playtime: p.playtime, ng: p.ng } };
    },
    save(slot = 0, silent) {
      try {
        Store.set(this.slotKey(slot), JSON.stringify(this.snapshot()));
        if (!silent) UI.toast("GAME SAVED", slot === 0 ? "Autosave" : "Slot " + slot, "good");
        return true;
      } catch (e) {
        UI.toast("SAVE FAILED", String(e), "bad");
        return false;
      }
    },
    read(slot) {
      try {
        const s = Store.get(this.slotKey(slot));
        return s ? JSON.parse(s) : null;
      } catch (e) {
        return null;
      }
    },
    meta(slot) {
      const d = this.read(slot);
      return d ? Object.assign({ ts: d.ts }, d.meta) : null;
    },
    latestSlot() {
      let best = -1, bt = 0;
      for (let i = 0; i <= 3; i++) {
        const d = this.read(i);
        if (d && d.ts > bt) {
          bt = d.ts;
          best = i;
        }
      }
      return best;
    },
    erase(slot) {
      Store.del(this.slotKey(slot));
    }
  };
  const v3 = (x, y, z) => new V3(x, y, z);
  const addI = (o) => {
    o.tag = o.tag || "step";
    o.marker = Interact.beacon(o.pos);
    G.scene.add(o.marker);
    return Interact.add(o);
  };
  const NPC_APPS = {
    marcus: { name: "Marcus Reed", skin: 3, body: 2, height: 0.6, hair: 3, hairColor: "#111", outfit: 1, outfitCol: "#c89a30", bottomCol: "#2a2f3d", facial: 2, face: 3 },
    cross: { name: "Dr. Elena Cross", skin: 1, body: 0, height: 0.4, hair: 7, hairColor: "#2a1a10", outfit: 3, outfitCol: "#e8eef0", bottomCol: "#2a2a34", facial: 0, face: 4 },
    maya: { name: "Det. Maya Torres", skin: 2, body: 1, height: 0.45, hair: 4, hairColor: "#0a0a0a", outfit: 2, outfitCol: "#4a3a2a", bottomCol: "#22262e", facial: 0, face: 1 },
    vale: { name: "Adrian Vale", skin: 0, body: 1, height: 0.7, hair: 3, hairColor: "#b8b8c0", outfit: 4, outfitCol: "#20242e", bottomCol: "#16181e", facial: 3, face: 1 }
  };
  const COL = { marcus: "#ffcf5a", cross: "#7fe3ff", maya: "#ff9a7a", vale: "#c8b8ff", null: "#aab4c4", player: "#ffffff", arch: "#ffe14a", news: "#ff7a7a", sys: "#9fe" };
  const Cut = {
    active: false,
    q: [],
    done: null,
    camFn: null,
    prevHero: false,
    begin() {
      if (this.active) return;
      this.active = true;
      G.state = "cutscene";
      Player.locked = true;
      UI.cinema(true);
      UI.prompt(null);
    },
    end() {
      this.active = false;
      this.camFn = null;
      Cam.override = null;
      Cam.lookOverride = null;
      UI.cinema(false);
      Player.locked = false;
      if (G.state === "cutscene") G.state = "play";
    },
    cam(p, l) {
      Cam.override = { pos: p.clone ? p.clone() : v3(p[0], p[1], p[2]), look: l.clone ? l.clone() : v3(l[0], l[1], l[2]) };
    },
    camAround(target, r, h, speed = 0.15, a0 = 0) {
      let a = a0;
      this.camFn = (dt) => {
        a += dt * speed;
        const t = target.pos ? target.pos : target;
        Cam.override = { pos: v3(t.x + Math.cos(a) * r, t.y + h, t.z + Math.sin(a) * r), look: v3(t.x, t.y + 1.4, t.z) };
      };
    },
    camFace(npc, d = 3.2, h = 1.7) {
      this.camFn = null;
      const p = npc.pos || npc;
      const y = npc.yaw || 0;
      const f = v3(-Math.sin(y), 0, -Math.cos(y));
      this.cam(v3(p.x + f.x * d + f.z * 0.8, p.y + h, p.z + f.z * d - f.x * 0.8), v3(p.x, p.y + 1.45, p.z));
    },
    camTwo(a, b, off = 4.5) {
      this.camFn = null;
      const pa = a.pos || a, pb = b.pos || b;
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      const d = pb.clone().sub(pa).setY(0);
      const n = v3(-d.z, 0, d.x).normalize();
      this.cam(mid.clone().addScaledVector(n, off + d.length() * 0.5).add(v3(0, 1.8, 0)), mid.clone().add(v3(0, 1.4, 0)));
    },
    play(list, done) {
      this.begin();
      this.q = list.slice();
      this.done = done;
      this.next();
    },
    next() {
      const it = this.q.shift();
      if (!it) {
        const d = this.done;
        this.done = null;
        this.end();
        d && d();
        return;
      }
      const k = it[0];
      if (k === "say") {
        UI.dialogue([{ who: it[1], text: it[2], c: it[3] || COL.sys }], () => this.next());
      } else if (k === "cam") {
        this.camFn = null;
        this.cam(it[1], it[2]);
        this.next();
      } else if (k === "fn") {
        it[1]();
        this.next();
      } else if (k === "wait") {
        Timers.after(it[1], () => this.next(), true);
      } else if (k === "fade") {
        UI.fade(it[1], it[2] || 0.8);
        Timers.after(it[2] || 0.8, () => this.next(), true);
      } else if (k === "title") {
        UI.showBanner(it[1], it[2], it[3] || 3e3);
        Timers.after((it[3] || 3e3) / 1e3, () => this.next(), true);
      } else this.next();
    },
    update(dt) {
      if (this.camFn) this.camFn(dt);
    }
  };
  const S = {
    goto(pos, title, o = {}) {
      const p = typeof pos === "function" ? pos : () => pos;
      return { text: title, desc: o.desc || "", enter() {
        this.p = p();
        G.waypoints = [{ pos: this.p, color: "#ffd23a" }];
        if (o.enter) o.enter(this);
      }, update() {
        if (o.interior !== void 0 && G.interior !== o.interior) return false;
        const d = Math.hypot(Player.pos.x - this.p.x, Player.pos.z - this.p.z);
        if (d < (o.r || 6) && Math.abs(Player.pos.y - this.p.y) < (o.dy || 25)) {
          return true;
        }
        return false;
      }, exit() {
        G.waypoints = [];
        o.exit && o.exit();
      } };
    },
    cut(list, o = {}) {
      return { text: o.text || "", enter() {
        if (o.pre) o.pre();
        Cut.play(typeof list === "function" ? list() : list, () => {
          this.fin = true;
        });
      }, update() {
        return !!this.fin;
      } };
    },
    fn(f, text) {
      return { text: text || "", enter() {
        f();
        this.fin = true;
      }, update() {
        return true;
      } };
    },
    wait(sec) {
      return { text: "", enter() {
        this.t = sec;
      }, update(dt) {
        this.t -= dt;
        return this.t <= 0;
      } };
    },
    fight(title, spawns, o = {}) {
      return { text: title, desc: o.desc || "Defeat the enemies", enter() {
        this.group = "m" + Math.random();
        const base = o.at ? o.at() : null;
        this.list = [];
        for (const s of spawns) {
          const n = s[3] || 1;
          for (let i = 0; i < n; i++) {
            const p = (base || v3(0, 0, 0)).clone().add(v3(s[1] + rnd(-3, 3), 0, s[2] + rnd(-3, 3)));
            p.y = groundHeight(p.x, p.z);
            const e = Foes.spawn(s[0], p, { group: this.group, aware: o.aware !== false });
            this.list.push(e);
          }
        }
        G.waypoints = base ? [{ pos: base, color: "#ff5a4a" }] : [];
        if (o.enter) o.enter(this);
      }, update() {
        return Foes.countAlive(this.group) === 0;
      }, exit() {
        G.waypoints = [];
        o.exit && o.exit();
      } };
    },
    boss(id, at, o = {}) {
      return { text: o.text || "Defeat " + BOSS_DEFS[id].name, desc: o.desc || "Watch for telegraphed attacks and weak points", enter() {
        const p = typeof at === "function" ? at() : at;
        this.e = Bosses.spawn(id, p, { hpMul: o.hpMul });
        G.waypoints = [{ pos: p, color: "#ff3a3a" }];
        this.fin = false;
        this.off = Bus.on("bossDown", (b) => {
          if (b === id) this.fin = true;
        });
        if (o.enter) o.enter(this);
      }, update(dt) {
        if (o.upd) o.upd(this, dt);
        return this.fin;
      }, exit() {
        G.waypoints = [];
        G.prog.bossesDown[id] = true;
        o.exit && o.exit();
      } };
    },
    custom(o) {
      return o;
    }
  };
  const Missions = {
    defs: [],
    idx: 0,
    si: 0,
    steps: [],
    step: null,
    active: false,
    banner: 0,
    completedNow: false,
    define(d) {
      this.defs.push(d);
    },
    title(i) {
      return this.defs[i] ? "M" + (i + 1) + ": " + this.defs[i].title : i >= this.defs.length ? "Open World" : "Prologue";
    },
    reset() {
      if (this.step && this.step.exit) {
        try {
          this.step.exit();
        } catch (e) {
        }
      }
      this.step = null;
      this.steps = [];
      this.active = false;
      Interact.clear("step");
      for (const id of Object.keys(NPCs.named)) NPCs.removeNamed(id);
      NPCs.clearTag("m");
      this.timerFn = null;
      UI.timer(null);
      Races.stop && Races.stop();
      G.waypoints = [];
      Crimes.clear();
      Cut.active = false;
      Cut.camFn = null;
      UI.objective(null);
      UI.cinema(false);
      this.postgame = false;
    },
    start(i) {
      G.prog.mission = i;
      G.prog.step = 0;
      this.run(i, 0, true);
    },
    resume() {
      const p = G.prog;
      this.idx = p.mission;
      if (p.mission >= this.defs.length) {
        this.postgame = true;
        this.active = false;
        UI.objective("FREE ROAM", "The city is yours. Crimes will keep happening.");
        Missions.enterOpen();
        return;
      }
      this.run(p.mission, p.step, false);
    },
    run(i, s, fresh) {
      this.reset();
      const d = this.defs[i];
      this.idx = i;
      this.active = true;
      this.def = d;
      if (fresh) {
        UI.showBanner("MISSION " + (i + 1), d.title.toUpperCase(), 3600);
      }
      if (d.setup) d.setup(!fresh);
      this.steps = d.steps();
      this.si = s;
      G.checkpoint = G.checkpoint || null;
      this.enter(this.si);
    },
    enter(i) {
      const st = this.steps[i];
      this.step = st;
      G.prog.step = i;
      if (!st) return;
      UI.objective(st.text, st.desc || "");
      if (st.enter) st.enter();
      if (st.text) {
        if (!st.quiet) Snd.sfx("ui", 0.4);
      }
      if (i > 0 && st.save !== false) {
        G.checkpoint = { pos: Player.pos.clone(), interior: G.interior, yaw: Player.yaw };
      }
    },
    next() {
      const st = this.step;
      if (st && st.exit) st.exit();
      Interact.clear("step");
      if (st && st.text) {
        Snd.sfx("levelup", 0.5);
        FX.text(Player.pos.clone().add(v3(0, 2.6, 0)), "OBJECTIVE COMPLETE", "#ffd23a", 20);
      }
      this.si++;
      if (this.si >= this.steps.length) return this.complete();
      this.enter(this.si);
    },
    complete() {
      const d = this.def, p = G.prog;
      Prog.addXP(d.xp || 250);
      Rep.add(d.rep || 4);
      if (d.reward) d.reward();
      p.done.push(this.idx);
      UI.toast("MISSION COMPLETE", d.title, "good");
      News.push(d.news ? d.news[0] : d.title, d.news ? d.news[1] : "");
      this.step = null;
      this.active = false;
      UI.objective(null);
      Snd.sfx("levelup");
      p.mission = this.idx + 1;
      p.step = 0;
      Prog.save(0, true);
      Prog.save(0, true);
      if (p.mission >= this.defs.length) {
        this.postgame = true;
        this.enterOpen();
        return;
      }
      const nx = p.mission;
      Timers.after(4, () => {
        if ((G.state === "play" || G.state === "cutscene") && !this.active && p.mission === nx && nx < this.defs.length) this.start(nx);
      });
    },
    enterOpen() {
      UI.objective("FREE ROAM", "Stop crimes, race, collect shards, explore");
      Crimes.nextT = 15;
    },
    update(dt, raw) {
      Cut.update(raw);
      Doors.update(dt);
      Collect.update(dt);
      Crimes.update(dt);
      Races.update(dt);
      if (this.step && this.step.update && G.state !== "paused") {
        try {
          if (this.step.update(dt) === true) this.next();
        } catch (e) {
          console.error("step error", e);
          this.next();
        }
      }
      const P = Player;
      if (P.hero) {
        G.stats.dist = (G.stats.dist || 0) + P.speed * dt;
        G.stats.top = Math.max(G.stats.top || 0, P.speed);
      }
      if (this.timerFn) {
        const t = this.timerFn(dt);
        UI.timer(t);
      }
    },
    waypoint() {
      const w = G.waypoints && G.waypoints[0] || (G.userWP ? { pos: G.userWP } : null);
      return w ? w.pos : null;
    },
    onRespawn() {
      if (this.step && this.step.onRespawn) this.step.onRespawn();
    },
    onRewind() {
    },
    temporalKey() {
      if (this.step && this.step.temporal) this.step.temporal();
      else UI.toast("TEMPORAL TRAVEL", "No temporal rift is nearby.", "info");
    },
    canChange() {
      return !this.noChange;
    },
    journalHTML() {
      return this.defs.map((d, i) => {
        const done = G.prog.done.includes(i), cur = i === G.prog.mission && !this.postgame;
        return `<div class="mrow ${done ? "done" : ""}"><b>${done ? "\u2714 " : cur ? "\u25B6 " : ""}Mission ${i + 1}: ${d.title}</b><small>${i <= G.prog.mission ? d.desc : "Locked"}</small></div>`;
      }).join("");
    },
    activitiesHTML() {
      const r = Races.list.map((x) => `<div class="mrow"><b>${x.name}</b><small>${x.kind} \xB7 Best: ${G.prog.bestTimes[x.id] ? G.prog.bestTimes[x.id].toFixed(1) + "s" : "\u2014"} <button data-w="race:${x.id}">Track</button></small></div>`).join("");
      return `<h4>RACES & TIME TRIALS</h4>${r}<h4>CRIMES</h4><div class="mrow"><b>${Crimes.cur ? "Active: " + Crimes.cur.title : "No active crime"}</b><small>Crimes occur dynamically across the city. Stopped so far: ${G.prog.crimesDone}</small></div>`;
    },
    trackActivity(w) {
      if (w.startsWith("race:")) {
        const r = Races.list.find((x) => x.id === w.slice(5));
        if (r) {
          G.waypoints = [{ pos: r.pts[0], color: "#5f5" }];
          UI.toast("TRACKING", r.name, "info");
        }
      }
    },
    collectHTML() {
      const n = Object.keys(G.prog.collected).length;
      return `<h4>VELOCITY SHARDS</h4><div class="mrow"><b>${n} / ${Collect.total}</b><small>Glowing shards are hidden on rooftops, bridges and alleys. Each grants XP; milestones grant skill points.</small></div>`;
    },
    afterCredits() {
      this.postgame = true;
      this.enterOpen();
      G.prog.ng = G.prog.ng || 0;
    }
  };
  const Doors = {
    items: [],
    inited: false,
    init() {
      if (this.inited) return;
      this.inited = true;
      for (const d of World.doors) {
        const o = Interact.add({ pos: d.pos.clone().setY(d.pos.y + 1), label: "Enter " + d.label, radius: 3.5, tag: "door", my: 2.4, enabled: () => !G.interior && G.dimension === "city" && !Cut.active && !Missions.lockDoors, onUse: () => {
          if (d.to === "underground") {
            UI.toast("UNDERGROUND NETWORK", "Tunnels beneath Meridian \u2014 a hub for the city\u2019s fixers.", "info");
          }
          World.enterInterior(d.to);
        } });
        o.marker = Interact.beacon(d.pos);
        G.scene.add(o.marker);
      }
    },
    update() {
      if (!this.inited && World.doors && World.doors.length) this.init();
    }
  };
  const Collect = {
    list: [],
    total: 48,
    built: false,
    build() {
      if (this.built) return;
      this.built = true;
      const rng = mulberry32(777);
      const geo2 = new T.OctahedronGeometry(0.45);
      const mat = new T.MeshBasicMaterial({ color: new C3(0.4, 0.9, 1).multiplyScalar(3), toneMapped: false });
      let n = 0, tries = 0;
      while (n < this.total && tries++ < 2e3) {
        const x = (rng() - 0.5) * 2600, z = (rng() - 0.5) * 2600;
        if (waterAt(x, z) && !onBridge(x, z)) continue;
        const roof = rng() < 0.5;
        let y;
        if (roof) {
          const l = Col.near(x, z, 2, []);
          let top = groundHeight(x, z);
          for (const b of l) if (b.kind === "bld" && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 > top) top = b.y1;
          y = top + 1.2;
        } else {
          y = groundHeight(x, z) + 1.2;
        }
        const m = new T.Mesh(geo2, mat);
        m.position.set(x, y, z);
        G.scene.add(m);
        this.list.push({ id: n, m, x, y, z });
        n++;
      }
    },
    update(dt) {
      if (!G.interior && !this.built && G.state === "play") this.build();
      const P = Player;
      for (const c of this.list) {
        if (G.prog.collected[c.id]) {
          c.m.visible = false;
          continue;
        }
        c.m.visible = !G.interior && G.dimension === "city";
        if (!c.m.visible) continue;
        c.m.rotation.y += dt * 2;
        c.m.position.y = c.y + Math.sin(G.time * 2 + c.id) * 0.15;
        const dx = c.x - P.pos.x, dz = c.z - P.pos.z;
        if (dx * dx + dz * dz < 36 && Math.abs(c.y - P.pos.y - 1) < 3.5) {
          G.prog.collected[c.id] = true;
          const n = Object.keys(G.prog.collected).length;
          Prog.addXP(40, P.pos.clone().add(v3(0, 2, 0)));
          Snd.sfx("levelup", 0.4);
          FX.burst(c.m.position, 6741503, 14, 6, 0.2, 0.5);
          if (n % 8 === 0) {
            G.prog.sp++;
            UI.toast("SHARD MILESTONE", n + " shards \u2014 skill point earned", "good");
          } else UI.toast("VELOCITY SHARD", n + " / " + this.total, "info");
        }
      }
    }
  };
  const Races = {
    list: [],
    cur: null,
    ring: null,
    built: false,
    build() {
      if (this.built) return;
      this.built = true;
      const P = World.pois;
      const mk = (id, name, kind, pts, limit) => this.list.push({ id, name, kind, pts: pts.map((p) => p.clone()), limit });
      const c = (i, j) => v3(bc(i), groundHeight(bc(i), bc(j)), bc(j));
      const g = (x, z) => v3(x, groundHeight(x, z), z);
      mk("r1", "Downtown Dash", "Street Race", [g(0, 360), g(240, 480), g(480, 360), g(480, 0), g(240, -120), g(0, 0)], 48);
      mk("r2", "Heights Sprint", "Time Trial", [g(960, 0), g(1080, -240), g(1200, -480), g(1080, -720), g(840, -840)], 44);
      mk("r3", "Harbor Run", "Street Race", [g(1080, 1200), g(840, 1320), g(600, 1200), g(360, 1320), g(120, 1200)], 50);
      mk("r4", "Old Meridian Circuit", "Time Trial", [g(-840, 480), g(-840, 840), g(-480, 840), g(-480, 480), g(-840, 480)], 46);
      mk("r5", "Park Loop", "Time Trial", [g(-120, -480), g(120, -720), g(-120, -960), g(-360, -720), g(-120, -480)], 40);
    },
    start(r) {
      this.cur = { r, i: 1, t: 0, lim: r.limit * (Settings.difficulty === "hard" ? 0.9 : 1) };
      this.mkRing();
      G.waypoints = [{ pos: r.pts[1], color: "#5f5" }];
      UI.toast("RACE START", r.name, "good");
      Snd.sfx("levelup");
      Player.teleport(r.pts[0].clone().add(v3(0, 0.5, 0)), Player.yaw);
    },
    mkRing() {
      if (this.ring) G.scene.remove(this.ring);
      const m = new T.Mesh(new T.TorusGeometry(5, 0.35, 8, 28), new T.MeshBasicMaterial({ color: new C3(0.3, 1, 0.5).multiplyScalar(3), toneMapped: false }));
      this.ring = m;
      G.scene.add(m);
    },
    stop() {
      this.cur = null;
      if (this.ring) {
        G.scene.remove(this.ring);
        this.ring = null;
      }
      G.waypoints = [];
      UI.timer(null);
      Missions.timerFn = null;
    },
    update(dt) {
      if (!this.built && G.state === "play") {
        this.build();
        this.gates = this.list.map((r) => {
          const o = Interact.add({ pos: r.pts[0].clone().setY(r.pts[0].y + 1), label: "Start: " + r.name + " (" + r.kind + ")", radius: 5, tag: "race", my: 3, enabled: () => !Races.cur && !G.interior && G.dimension === "city" && Player.hero && !Cut.active, onUse: () => this.start(r) });
          o.marker = Interact.beacon(r.pts[0], 6750088);
          G.scene.add(o.marker);
          return o;
        });
      }
      const c = this.cur;
      if (!c) return;
      c.t += dt;
      const P = Player;
      const tgt = c.r.pts[c.i];
      this.ring.position.copy(tgt).add(v3(0, 4, 0));
      this.ring.rotation.y += dt;
      UI.timer((c.lim - c.t).toFixed(1) + "s  \xB7  " + c.i + "/" + (c.r.pts.length - 1));
      if (c.t > c.lim) {
        UI.toast("TOO SLOW", "Race failed \u2014 try again", "bad");
        const f = c.r.onFail;
        this.stop();
        f && f();
        return;
      }
      if (Math.hypot(P.pos.x - tgt.x, P.pos.z - tgt.z) < 8) {
        Snd.sfx("ui");
        FX.ring(tgt, 6750088, 8, 0.4);
        c.i++;
        if (c.i >= c.r.pts.length) {
          const best = G.prog.bestTimes[c.r.id];
          const nb = !best || c.t < best;
          if (nb) G.prog.bestTimes[c.r.id] = c.t;
          Prog.addXP(120, P.pos.clone().add(v3(0, 2, 0)));
          Rep.add(1);
          UI.toast("RACE COMPLETE", c.t.toFixed(1) + "s" + (nb ? " \u2014 NEW BEST" : ""), "good");
          const f = c.r.onFinish;
          this.stop();
          f && f(c.t);
        } else G.waypoints = [{ pos: c.r.pts[c.i], color: "#5f5" }];
      }
    }
  };
  const Crimes = {
    cur: null,
    nextT: 40,
    fails: 0,
    clear() {
      if (this.cur) {
        try {
          this.cur.cleanup && this.cur.cleanup();
        } catch (e) {
        }
        this.cur = null;
      }
      Interact.clear("crime");
      if (G.waypoints && G.waypoints.some((w) => w.crime)) G.waypoints = G.waypoints.filter((w) => !w.crime);
    },
    loc(minD = 160, maxD = 420) {
      for (let k = 0; k < 40; k++) {
        const a = rnd(0, TAU), d = rnd(minD, maxD);
        const x = Player.pos.x + Math.cos(a) * d, z = Player.pos.z + Math.sin(a) * d;
        if (Math.abs(x) > 1350 || Math.abs(z) > 1350) continue;
        const nd = nearestNode(x, z);
        const px = nd.kx * 120 + 0, pz = nd.kz * 120 + 0;
        if (waterAt(px, pz) || px > PARK_RECT.x0 && px < PARK_RECT.x1 && pz > PARK_RECT.z0 && pz < PARK_RECT.z1) continue;
        return v3(px + rnd(-8, 8), groundHeight(px, pz), pz + rnd(-8, 8));
      }
      return null;
    },
    update(dt) {
      if (G.state !== "play" || G.interior || G.dimension !== "city" || !Player.hero || G.boss || Races.cur) return;
      const M = Missions;
      if (M.active && M.step && M.step.noCrimes) return;
      if (M.active && G.prog.mission < 3) return;
      if (this.cur) {
        const c = this.cur;
        c.t += dt;
        const far = Math.hypot(c.pos.x - Player.pos.x, c.pos.z - Player.pos.z);
        c.far = far > 700 ? (c.far || 0) + dt : 0;
        if (c.update(dt) === true) {
          this.win();
          return;
        }
        if (c.t > c.limit || c.far > 45) {
          this.fail(c.far > 45 ? "You left the scene." : "Time ran out.");
        }
        return;
      }
      this.nextT -= dt;
      if (this.nextT <= 0) this.spawn();
    },
    win() {
      const c = this.cur;
      G.prog.crimesDone++;
      const xp = c.xp || 120;
      Prog.addXP(xp, Player.pos.clone().add(v3(0, 2.5, 0)));
      Rep.add(c.rep || 1.5, "Stopped a crime");
      UI.toast("CRIME STOPPED", c.title, "good");
      News.push("HERO STOPS " + c.title.toUpperCase(), pick(["Witnesses say the city\u2019s speedster was gone in a flash.", "Police thank Velocity for the assist.", "Residents applaud as the hero vanishes into the rain."]));
      Snd.sfx("levelup");
      this.clear();
      this.nextT = rnd(25, 55);
      if (G.prog.crimesDone % 5 === 0) {
        G.prog.sp++;
        UI.toast("SERVICE MEDAL", "5 crimes stopped \u2014 skill point earned", "good");
      }
    },
    fail(why) {
      UI.toast("CRIME ESCAPED", why, "bad");
      Rep.add(-1.2);
      News.push("CRIME GOES UNPUNISHED", this.cur ? this.cur.title : "");
      this.clear();
      this.nextT = rnd(20, 40);
    },
    spawn() {
      const p = this.loc();
      if (!p) {
        this.nextT = 8;
        return;
      }
      const kinds = ["combat", "robbery", "chase", "rescue", "speedster", "drones", "anomaly", "investigate"];
      if (G.prog.tier < 1) kinds.splice(4, 1);
      const k = pick(kinds);
      const g = "crime" + Date.now();
      const c = { kind: k, pos: p.clone(), t: 0, limit: 200, group: g, title: "", xp: 120 };
      const mark = () => {
        G.waypoints = (G.waypoints || []).filter((w) => !w.crime);
        G.waypoints.push({ pos: c.pos, color: "#ff5a4a", crime: true });
      };
      const spawnG = (types, spread = 6) => types.forEach((t) => {
        const q = p.clone().add(v3(rnd(-spread, spread), 0, rnd(-spread, spread)));
        q.y = groundHeight(q.x, q.z);
        Foes.spawn(t, q, { group: g });
      });
      const dispatch = (txt) => {
        UI.toast("POLICE SCANNER", txt, "info");
        Snd.sfx("ui");
        UI.feed("\u{1F4FB} " + txt);
      };
      if (k === "combat") {
        c.title = "Gang Fight";
        spawnG(["thug", "thug", "gangster", "thug", "gangster"].slice(0, rndi(3, 5)));
        for (let i = 0; i < 2; i++) NPCs.civilian(p.clone().add(v3(rnd(-10, 10), 0, rnd(-10, 10))), "flee", { tag: g });
        dispatch("Gang fight reported near " + (DISTRICTS[districtOf(bidx(p.x), bidx(p.z))]?.name || "downtown") + ".");
        c.update = () => Foes.countAlive(g) === 0;
        c.cleanup = () => {
          Foes.clear(g);
          NPCs.clearTag(g);
        };
      } else if (k === "robbery") {
        c.title = "Robbery in Progress";
        c.rep = 2.5;
        c.xp = 180;
        spawnG(["gangster", "gangster", "thug", "merc"].slice(0, 3 + (G.prog.tier > 1 ? 1 : 0)));
        c.hostages = 0;
        for (let i = 0; i < 2; i++) {
          const n = NPCs.civilian(p.clone().add(v3(rnd(-5, 5), 0, rnd(-5, 5))), "tied", { tag: g });
          const it = addI({ tag: "crime", pos: n.pos.clone().add(v3(0, 1, 0)), label: "Free hostage", radius: 2.6, enabled: () => Foes.countAlive(g) <= 1 || n.pos.distanceTo(Player.pos) < 3, onUse: (o) => {
            if (Foes.countAlive(g) > 2) {
              UI.toast("Too dangerous", "Take out the robbers first", "bad");
              return;
            }
            n.mode = "flee";
            n.fleeFrom = p.clone();
            n.flee = 6;
            n.locked = false;
            G.stats.saved = (G.stats.saved || 0) + 1;
            c.hostages++;
            Interact.remove(o);
            Snd.sfx("ui");
            NPCs.say(n, "Thank you!", "#9f9");
          } });
        }
        dispatch("Armed robbery with hostages!");
        c.update = () => Foes.countAlive(g) === 0 && c.hostages >= 2;
        c.cleanup = () => {
          Foes.clear(g);
          NPCs.clearTag(g);
        };
      } else if (k === "chase") {
        c.title = "Getaway Car";
        c.rep = 2;
        c.limit = 110;
        const m = Cars.make("car", 1118481);
        const car = { g: m.g, type: "car", L: m.L, W: m.W, kx: 0, kz: 0, dir: 0, prog: 0, lane: 3.5, speed: 0, maxSpeed: 30, pos: p.clone(), vel: new V3(), yaw: 0, yawT: 0, thrown: false, wreck: 0, hp: 40, spin: new V3(), honk: 0, persistent: true, mode: "scripted" };
        Cars.attach(car);
        const nd = nearestNode(p.x, p.z);
        car.kx = nd.kx;
        car.kz = nd.kz;
        car.dir = rndi(0, 3);
        let tr = 0;
        while (!segValid(car.kx, car.kz, car.dir) && tr++ < 8) car.dir = rndi(0, 3);
        car.scripted = (cc, dt) => {
          cc.speed = damp(cc.speed, 34, 0.8, dt);
          cc.prog += cc.speed * dt;
          if (cc.prog >= 120) {
            cc.kx += DIRS[cc.dir][0];
            cc.kz += DIRS[cc.dir][1];
            cc.prog = 0;
            const opts = [];
            for (let d = 0; d < 4; d++) if (d !== (cc.dir + 2) % 4 && segValid(cc.kx, cc.kz, d)) opts.push(d);
            cc.dir = opts.length ? Math.random() < 0.5 && opts.includes(cc.dir) ? cc.dir : pick(opts) : (cc.dir + 2) % 4;
          }
          Cars.place(cc, false);
          cc.yaw = dampAng(cc.yaw, cc.yawT, 6, dt);
        };
        Cars.place(car, true);
        G.scene.add(car.g);
        G.cars.push(car);
        c.car = car;
        dispatch("Black sedan fleeing a robbery \u2014 hit it to stop it!");
        c.update = () => {
          c.pos.copy(car.pos);
          return car.thrown || car.wreck > 0 || car.hp <= 0;
        };
        c.cleanup = () => {
          car.persistent = false;
          car.mode = "normal";
        };
      } else if (k === "rescue") {
        c.title = "Building Fire";
        c.xp = 200;
        c.limit = 120;
        c.saved = 0;
        for (let i = 0; i < 4; i++) FX.fireAt(p.clone().add(v3(rnd(-9, 9), 0, rnd(-9, 9))), rnd(1.2, 2));
        const fires = FX.fires.slice(-4);
        for (let i = 0; i < 3; i++) {
          const n = NPCs.civilian(p.clone().add(v3(rnd(-8, 8), 0, rnd(-8, 8))), "help", { tag: g });
          addI({ tag: "crime", pos: n.pos.clone().add(v3(0, 1, 0)), label: "Rescue civilian", radius: 2.8, onUse: (o) => {
            n.mode = "flee";
            n.fleeFrom = p.clone();
            n.flee = 8;
            n.locked = false;
            c.saved++;
            G.stats.saved = (G.stats.saved || 0) + 1;
            Interact.remove(o);
            Snd.sfx("ui");
            NPCs.say(n, "You saved me!", "#9f9");
          } });
        }
        dispatch("Fire with people trapped! Civilians need rescue.");
        c.update = () => c.saved >= 3;
        c.cleanup = () => {
          fires.forEach((f) => f.on = false);
          NPCs.clearTag(g);
        };
        c.fires = fires;
      } else if (k === "speedster") {
        c.title = "Rogue Speedster";
        c.xp = 260;
        c.rep = 3;
        const e = Foes.spawn("speedster", p.clone(), { group: g });
        e.aware = true;
        dispatch("Super-speed assailant spotted \u2014 approach with caution.");
        c.update = () => e.ko || e.removed;
        c.cleanup = () => Foes.clear(g);
      } else if (k === "drones") {
        c.title = "Drone Invasion";
        c.xp = 190;
        for (let i = 0; i < 5; i++) {
          const q = p.clone().add(v3(rnd(-12, 12), 0, rnd(-12, 12)));
          Foes.spawn("drone", q, { group: g });
        }
        dispatch("Hostile drones attacking pedestrians!");
        c.update = () => Foes.countAlive(g) === 0;
        c.cleanup = () => Foes.clear(g);
      } else if (k === "anomaly") {
        c.title = "Lightning Anomaly";
        c.xp = 140;
        c.limit = 70;
        c.orbs = [];
        for (let i = 0; i < 4; i++) {
          const q = p.clone().add(v3(rnd(-45, 45), 1.6, rnd(-45, 45)));
          q.y = groundHeight(q.x, q.z) + 1.6;
          const m = new T.Mesh(new T.IcosahedronGeometry(0.8, 1), new T.MeshBasicMaterial({ color: new C3(0.7, 0.5, 1).multiplyScalar(3), toneMapped: false }));
          m.position.copy(q);
          G.scene.add(m);
          c.orbs.push(m);
        }
        dispatch("Unstable energy readings \u2014 contain the anomalies.");
        c.update = (dt) => {
          for (const o of c.orbs) {
            if (!o.visible) continue;
            o.rotation.y += dt * 3;
            if (Math.random() < dt * 8) FX.bolt(o.position, o.position.clone().add(v3(rnd(-3, 3), rnd(0, 4), rnd(-3, 3))), 11171839, 0.12, 0.5);
            if (o.position.distanceTo(Player.pos.clone().add(v3(0, 1, 0))) < 3) {
              o.visible = false;
              FX.ring(o.position, 11171839, 6, 0.5, 0);
              Snd.sfx("zap");
            }
          }
          return c.orbs.every((o) => !o.visible);
        };
        c.cleanup = () => c.orbs.forEach((o) => G.scene.remove(o));
      } else {
        c.title = "Missing Person Case";
        c.xp = 170;
        c.found = 0;
        const pts = [];
        for (let i = 0; i < 3; i++) {
          const q = p.clone().add(v3(rnd(-30, 30), 0, rnd(-30, 30)));
          q.y = groundHeight(q.x, q.z);
          pts.push(q);
          addI({ tag: "crime", pos: q.clone().add(v3(0, 1, 0)), label: "Scan clue", radius: 3, onUse: (o) => {
            c.found++;
            Interact.remove(o);
            FX.ring(q, 6741503, 5, 0.5);
            Snd.sfx("ui");
            UI.toast("CLUE " + c.found + "/3", pick(["Footprints in the wet concrete\u2026", "A torn ID card.", "A burner phone, still warm."]), "info");
          } });
        }
        dispatch("A person has gone missing \u2014 look for clues.");
        c.update = () => c.found >= 3;
        c.cleanup = () => {
        };
      }
      this.cur = c;
      mark();
      this.nextT = 30;
    }
  };
  const GP = (x, z, dy = 0) => v3(x, groundHeight(x, z) + dy, z);
  const PO = (k, dx = 0, dz = 0) => {
    const p = World.pois[k].pos.clone();
    p.x += dx;
    p.z += dz;
    p.y = groundHeight(p.x, p.z);
    return p;
  };
  const say = (who, text, c) => ["say", who, text, c || COL.sys];
  const ME = () => G.prog.app.name.split(" ")[0];
  const ALIAS = () => G.prog.app.alias || "Velocity";
  const fadeIn = ["fade", false, 0.9];
  const fadeOut = ["fade", true, 0.7];
  const spawnN = (id, pos, o) => NPCs.spawnNamed(id, pos, NPC_APPS[id] || {}, Object.assign({ name: NPC_APPS[id] ? NPC_APPS[id].name : id }, o || {}));
  const tut = (text, desc, cond, o = {}) => ({ text, desc, quiet: true, enter() {
    if (o.enter) o.enter();
  }, update(dt) {
    if (cond(dt)) return true;
    return false;
  } });
  const interactStep = (text, pos, label, onUse, o = {}) => ({ text, desc: o.desc || "", enter() {
    this.fin = false;
    G.waypoints = [{ pos: pos(), color: "#ffd23a" }];
    const p = pos();
    addI({ pos: p.clone().add(v3(0, 1, 0)), label, radius: o.r || 3, my: 2, onUse: (it) => {
      if (o.once !== false) Interact.remove(it);
      onUse(it);
      this.fin = true;
    } });
  }, update() {
    return this.fin;
  }, exit() {
    G.waypoints = [];
  } });
  const chaseCar = (pos, speed = 32) => {
    const m = Cars.make("car", 1381653);
    const car = { g: m.g, type: "car", L: m.L, W: m.W, kx: 0, kz: 0, dir: 0, prog: 0, lane: 3.5, speed: 0, maxSpeed: speed, pos: pos.clone(), vel: new V3(), yaw: 0, yawT: 0, thrown: false, wreck: 0, hp: 40, spin: new V3(), honk: 0, persistent: true, mode: "scripted" };
    Cars.attach(car);
    const nd = nearestNode(pos.x, pos.z);
    car.kx = nd.kx;
    car.kz = nd.kz;
    car.dir = 0;
    let tr = 0;
    while (!segValid(car.kx, car.kz, car.dir) && tr++ < 8) car.dir = tr % 4;
    car.scripted = (cc, dt) => {
      cc.speed = damp(cc.speed, speed, 0.8, dt);
      cc.prog += cc.speed * dt;
      if (cc.prog >= 120) {
        cc.kx += DIRS[cc.dir][0];
        cc.kz += DIRS[cc.dir][1];
        cc.prog = 0;
        const opts = [];
        for (let d = 0; d < 4; d++) if (d !== (cc.dir + 2) % 4 && segValid(cc.kx, cc.kz, d)) opts.push(d);
        cc.dir = opts.length ? Math.random() < 0.5 && opts.includes(cc.dir) ? cc.dir : pick(opts) : (cc.dir + 2) % 4;
      }
      Cars.place(cc, false);
      cc.yaw = dampAng(cc.yaw, cc.yawT, 6, dt);
    };
    Cars.place(car, true);
    G.scene.add(car.g);
    G.cars.push(car);
    return car;
  };
  const openSuit = (cb) => {
    Input.unlock();
    UI.showHud(false);
    Game.startCreator("suit", (ok) => {
      G.state = "play";
      UI.showHud(true);
      Player.rebuild();
      Player.hum.group.visible = !Cam.fp;
      cb && cb(ok);
    });
  };
  const setStory = (tier, abil) => {
    if (tier !== void 0) Prog.setTier(tier, false);
    (abil || []).forEach((a) => Prog.grant(a));
  };
  const waves = (title, list, o = {}) => ({ text: title, desc: "Defeat all enemies", enter() {
    this.i = 0;
    this.g = "w" + Math.random();
    this.spawn();
    G.waypoints = o.at ? [{ pos: o.at(), color: "#ff5a4a" }] : [];
  }, spawn() {
    const w = list[this.i];
    const base = o.at ? o.at() : Player.pos.clone();
    for (const s of w) for (let k = 0; k < (s[3] || 1); k++) {
      const p = base.clone().add(v3(s[1] + rnd(-4, 4), 0, s[2] + rnd(-4, 4)));
      p.y = G.interior ? base.y : groundHeight(p.x, p.z);
      Foes.spawn(s[0], p, { group: this.g, aware: true });
    }
    if (list.length > 1) UI.feed("Wave " + (this.i + 1) + " of " + list.length);
  }, update() {
    if (Foes.countAlive(this.g) === 0) {
      this.i++;
      if (this.i >= list.length) return true;
      this.spawn();
    }
    return false;
  }, exit() {
    G.waypoints = [];
    Foes.clear(this.g);
  } });
  Missions.define({
    title: "Before the Storm",
    desc: "An ordinary day at Horizon Dynamics \u2014 until the Meridian Engine goes live.",
    xp: 150,
    news: ["MERIDIAN ENGINE ACTIVATION FAILS", "Reports of a massive explosion at Horizon Dynamics. Casualties unknown."],
    setup(resume) {
      G.noOutfit = true;
      Player.setHero(false, true);
      G.prog.flags.suit = false;
      World.freezeTime = true;
      World.setTime(7.2);
      World.setWeather(0, true);
      World.stormLock = false;
      G.prog.tier = 0;
      Missions.lockDoors = false;
      if (!resume || G.prog.step < 4) World.enterInterior("apartment");
    },
    steps() {
      const apt = () => Interiors.built.apartment;
      const lab = () => Interiors.built.lab;
      return [
        S.cut(() => [["fade", false, 1.4], ["cam", v3(0, 2.2, 6.5), v3(0, 1.2, 0)].slice(0, 3), say(ME(), "Another Monday. The Meridian Engine goes live tonight \u2014 and I get to watch from the back row.", COL.player), say("Phone", `Marcus: "Don't be late, rookie. Cross wants everyone on the floor by nine. Bring coffee."`, COL.marcus)], { text: "" }),
        interactStep("Check your phone", () => apt().pts.desk, "Read messages", () => Cut.play([say("Mum", '"Proud of you, sweetheart. Big night at the lab! Call me after."', "#ffb6c1"), say("News", "Meridian Weather: a violent storm front arrives tonight. Residents should secure loose items.", COL.news)]), { desc: "Your phone is on the desk." }),
        interactStep("Check the morning news", () => apt().pts.tv, "Watch TV", () => Cut.play([say("TV", '"\u2026Horizon Dynamics CEO Adrian Vale promises limitless clean power tonight at the public activation of the Meridian Engine\u2026"', COL.news), say(ME(), "Limitless clean power. I helped wire half of that machine.", COL.player)]), { desc: "The TV is on in the living room." }),
        S.custom({ text: "Head to work", desc: "Leave your apartment", enter() {
          G.waypoints = [];
        }, update() {
          return !G.interior;
        } }),
        S.cut(() => [fadeOut, ["fn", () => {
          World.enterInterior("lab");
          NPCs.clearAll(false);
          spawnN("marcus", lab().pts.marcus.clone(), { yaw: 0.4, mode: "idle", interior: true });
          spawnN("cross", lab().pts.elena.clone(), { yaw: -0.3, mode: "idle", interior: true });
          spawnN("vale", lab().O.clone().add(v3(0, 0.5, -9)), { yaw: 0, mode: "idle", interior: true });
          World.setTime(9);
        }], fadeIn, say("Marcus Reed", `"Look who finally made it! Did you see the news? Vale's calling it 'the dawn of a new energy age'."`, COL.marcus), say(ME(), `"He calls everything that. What's the status on the injectors?"`, COL.player), say("Dr. Elena Cross", `"Not good, honestly. The field resonance keeps spiking. I've told Adrian we need another month \u2014 he wants it tonight."`, COL.cross), say("Dr. Elena Cross", '"Recalibrate the three injector stations for me? Then stay near the exits tonight. Just in case."', COL.cross)]),
        S.custom({ text: "Calibrate the injector stations", desc: "Three stations around the Engine (0/3)", enter() {
          this.n = 0;
          const L = lab();
          const pts = [L.O.clone().add(v3(-12, 0.5, -8)), L.O.clone().add(v3(12, 0.5, -8)), L.O.clone().add(v3(0, 0.5, 8))];
          G.waypoints = pts.map((p) => ({ pos: p, color: "#ffd23a" }));
          pts.forEach((p) => addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Calibrate injector", radius: 3.2, my: 2, onUse: (it) => {
            Interact.remove(it);
            this.n++;
            G.waypoints = G.waypoints.filter((w) => w.pos !== p);
            UI.objective("Calibrate the injector stations", "Three stations around the Engine (" + this.n + "/3)");
            Snd.sfx("zap", 0.5);
            FX.burst(p.clone().add(v3(0, 1, 0)), 6737151, 14, 5, 0.15, 0.4);
          } }));
        }, update() {
          return this.n >= 3;
        } }),
        S.cut(() => [["fn", () => {
          World.setTime(20.5);
          World.stormLock = true;
          World.setWeather(1, true);
          Snd.music("night");
        }], ["cam", lab().O.clone().add(v3(0, 6, 17)), lab().O.clone().add(v3(0, 4, -2))], say("Adrian Vale", '"Ladies and gentlemen \u2014 tonight we reach into a dimension no one has ever touched. The Velocity Field."', COL.vale), say("Dr. Elena Cross", '"Adrian \u2014 resonance is climbing past safe limits. Abort the sequence!"', COL.cross), say("Adrian Vale", '"Proceed with activation."', COL.vale), ["fn", () => {
          FX.addShake(0.6);
          FX.flashScreen(0.4);
          World.strike && World.strike();
          Snd.sfx("boom", 0.7);
        }], say("Marcus Reed", `"Somebody's in the control feed! That's not our code \u2014 it's overriding the safeties!"`, COL.marcus), ["fn", () => {
          FX.addShake(1);
          FX.flashScreen(1);
          Snd.sfx("thunder", 1);
          Snd.sfx("boom", 1);
        }], say(ME(), '"Everybody get down!"', COL.player), ["fn", () => {
          Game.slowmo(0.05, 3);
          FX.flashScreen(1);
          World.setDimension("alt");
        }], ["wait", 1.8], say("", "Time stops. Lightning hangs frozen in the air. Silhouettes of runners streak through a storm that has no sky\u2026", "#8cf"), ["fade", true, 1.2], ["fn", () => {
          World.setDimension("city");
        }], ["title", "THREE MONTHS LATER", "", 3200]])
      ];
    }
  });
  Missions.define({
    title: "Everything Stands Still",
    desc: "Wake in a hospital bed. The world has slowed down.",
    xp: 220,
    news: ["MIRACLE SURVIVOR WAKES", "A Horizon Dynamics technician has emerged from a three-month coma."],
    setup(resume) {
      World.freezeTime = false;
      World.stormLock = false;
      World.setTime(10);
      World.setWeather(0, true);
      G.noOutfit = true;
      G.prog.flags.suit = false;
      Player.setHero(true, true);
      Prog.grant("vision", true);
      Missions.lockDoors = false;
      if (!resume || G.prog.step < 6) World.enterInterior("hospital", Interiors.build("hospital").pts.bed.clone());
      Player.hp = Player.maxHp;
    },
    steps() {
      const hos = () => Interiors.built.hospital;
      return [
        S.cut(() => [["fade", false, 1.5], ["cam", hos().pts.bed.clone().add(v3(1.5, 2.4, 3)), hos().pts.bed.clone().add(v3(0, 1, 0))], say("Dr. Elena Cross", `"Easy\u2026 easy. You've been out for three months. Do you know your name?"`, COL.cross), say(ME(), '"\u2026Why is everyone moving so slowly?"', COL.player), say("Dr. Elena Cross", `"Slowly? I'm talking at a normal\u2014" (she stops, checks the monitor) "\u2014your heart rate is 480. That's impossible."`, COL.cross), ["fn", () => {
          Player.hum.a.mode = "idle";
          Spawn_hospital_cross();
        }], say("Dr. Elena Cross", '"Try standing. Carefully. Walk to my desk."', COL.cross)]),
        tut("Walk to the doctor's desk", "WASD to move. Hold Shift to sprint \u2014 but be careful.", () => {
          const d = Interiors.built.hospital.pts.desk;
          return Math.hypot(Player.pos.x - d.x, Player.pos.z - d.z) < 3.5 || false;
        }, { enter() {
          G.waypoints = [{ pos: Interiors.built.hospital.pts.desk, color: "#ffd23a" }];
        } }),
        tut("Sprint across the room", "Hold Shift to sprint. Mouse wheel changes your throttle.", () => Player.speed > 14, { enter() {
          G.waypoints = [];
        } }),
        S.cut(() => [say("Dr. Elena Cross", `"That's\u2026 forty miles an hour indoors. Listen to me \u2014 the lightning that hit you did something to your cells. Your reflexes, your healing, your perception of time."`, COL.cross), say("Dr. Elena Cross", '"Press Q: let your mind accelerate. It slows the world down to match you."', COL.cross), ["fn", () => {
          Prog.grant("vision");
        }]]),
        tut("Try Speed Vision", "Press Q to slow time. Press Q again to stop.", () => Player.vision, {}),
        tut("Switch it off", "Press Q again.", () => !Player.vision, {}),
        S.custom({ text: "Leave the hospital", desc: "Dr. Cross wants you to rest, but the city is waiting.", enter() {
          G.waypoints = [{ pos: Interiors.built.hospital.pts.exit, color: "#ffd23a" }];
        }, update() {
          return !G.interior;
        }, exit() {
          G.waypoints = [];
        } }),
        S.custom({ text: "Save the pedestrian!", desc: "A car is about to hit someone \u2014 use Speed Vision (Q) and pull them clear", enter() {
          this.fin = false;
          this.try = 0;
          this.setup();
        }, setup() {
          const h = World.pois.hospital.pos;
          const base = h.clone().add(v3(0, 0, 10));
          const nd = nearestNode(base.x, base.z);
          const cx = nd.kx * 120, cz = nd.kz * 120;
          this.pos = v3(cx + 5, groundHeight(cx + 5, cz), cz + 14);
          this.civ = NPCs.civilian(this.pos.clone(), "help", { tag: "m" });
          G.waypoints = [{ pos: this.pos, color: "#ffd23a" }];
          this.saved = false;
          const m = Cars.make("van", 11149858);
          const car = { g: m.g, type: "van", L: m.L, W: m.W, kx: 0, kz: 0, dir: 0, prog: 0, lane: 3.5, speed: 0, maxSpeed: 30, pos: v3(this.pos.x, this.pos.y, this.pos.z - 110), vel: new V3(), yaw: 0, yawT: 0, thrown: false, wreck: 0, hp: 60, spin: new V3(), honk: 0, persistent: true, mode: "scripted" };
          Cars.attach(car);
          car.yaw = 0;
          car.scripted = (c, dt) => {
            c.pos.z += 38 * dt;
            c.pos.y = groundHeight(c.pos.x, c.pos.z);
            c.yaw = 0;
            if (c.pos.z > this.pos.z + 60) {
              c.removed = true;
            }
          };
          this.car = car;
          G.scene.add(car.g);
          G.cars.push(car);
          this.it = addI({ pos: this.pos.clone().add(v3(0, 1, 0)), label: "Pull to safety", radius: 3.2, onUse: (it) => {
            this.saved = true;
            this.civ.mode = "flee";
            this.civ.fleeFrom = this.pos.clone().add(v3(0, 0, 5));
            this.civ.flee = 5;
            this.civ.locked = false;
            this.civ.pos.x += 6;
            Interact.remove(it);
            G.stats.saved = (G.stats.saved || 0) + 1;
            Snd.sfx("ui");
          } });
        }, update() {
          if (this.saved) {
            this.car.removed = true;
            return true;
          }
          if (this.car.pos.z > this.pos.z + 2 && !this.saved) {
            this.civ.mode = "ko";
            this.civ.ko = true;
            UI.toast("TOO SLOW", "Use Speed Vision (Q) to slow the world, then reach them!", "bad");
            this.car.removed = true;
            Interact.clear("step");
            this.civ.removed = true;
            G.scene.remove(this.civ.mesh);
            this.setup();
          }
          return false;
        }, exit() {
          G.waypoints = [];
        } }),
        S.cut(() => [["cam", Player.pos.clone().add(v3(3, 2, 4)), Player.pos.clone().add(v3(0, 1.4, 0))], say("Bystander", '"Did he just\u2026 teleport? Thank you! Thank you!"', "#ffd"), say(ME(), "(It wasn't teleporting. The world was just slow.)", COL.player), say("Dr. Elena Cross", '(over phone) "Come to The Nexus \u2014 my private lab, by the old theater downtown. We need to learn what you can do."', COL.cross), ["fn", () => {
          World.freezeTime = false;
        }]])
      ];
    }
  });
  function Spawn_hospital_cross() {
    const h = Interiors.built.hospital;
    NPCs.spawnNamed("cross", h.pts.cross.clone(), NPC_APPS.cross, { name: "Dr. Elena Cross", mode: "face", interior: true });
  }
  Missions.define({
    title: "Learning to Run",
    desc: "Train with Dr. Cross, then stop your first real crime.",
    xp: 320,
    reward() {
      setStory(1, ["wallrun", "waterrun", "healing"]);
    },
    setup() {
      G.noOutfit = true;
      Player.setHero(true, true);
      Prog.setTier(1, true);
      Prog.grant("wallrun", true);
      Prog.grant("waterrun", true);
    },
    steps() {
      return [
        S.goto(() => World.pois.nexus.pos, "Find The Nexus", { desc: "Old theater, Old Meridian", r: 10, enter() {
          UI.feed("Tip: M opens the map. Doors show a beacon when you are near.");
        } }),
        S.custom({ text: "Enter The Nexus", desc: "Press E at the door", enter() {
          G.waypoints = [{ pos: World.pois.nexus.pos, color: "#ffd23a" }];
        }, update() {
          return G.interior === "nexus";
        } }),
        S.cut(() => {
          const n = Interiors.built.nexus;
          NPCs.spawnNamed("cross", n.O.clone().add(v3(-4, 0.5, 6)), NPC_APPS.cross, { mode: "face", interior: true });
          return [["cam", n.O.clone().add(v3(10, 5, 14)), n.O.clone().add(v3(0, 2, 0))], say("Dr. Elena Cross", `"Welcome to The Nexus. Horizon thinks I'm on medical leave. Officially, this place doesn't exist."`, COL.cross), say("Dr. Elena Cross", `"The Velocity Field is real, and it's inside you now. Every time you run, you draw on it. Learn control \u2014 or it will tear you apart."`, COL.cross), say(ME(), '"Where do we start?"', COL.player), say("Dr. Elena Cross", `"Outside. Top speed, brakes, walls. Then a citywide course I've mapped. Don't kill yourself."`, COL.cross)];
        }),
        S.custom({ text: "Leave The Nexus", enter() {
          G.waypoints = [{ pos: Interiors.built.nexus.pts.exit, color: "#ffd23a" }];
        }, update() {
          return !G.interior;
        }, exit() {
          G.waypoints = [];
        } }),
        tut("Build up speed", "Hold Shift and run in a straight line \u2014 reach 50 mph. Mouse wheel adjusts throttle.", () => Player.mph() > 50),
        tut("Brake hard", "Hold Ctrl (or B) to brake and slide to a stop.", () => Player.sliding || Player.speed < 2 && Player.prevMph > 40),
        tut("Slide and drift", "Sprint, then hold Ctrl while turning to drift.", () => Player.sliding && Player.speed > 12),
        tut("Run up a wall", "Sprint straight at a building wall and keep holding forward.", () => Player.mode === "wallrun"),
        tut("Throw a combo", "Left-click to strike, right-click for a heavy attack. Defeat the training thug.", () => (G.stats.kos || 0) > this_kos0, { enter() {
          this_kos0 = G.stats.kos || 0;
          const p = Player.pos.clone().add(v3(0, 0, -8));
          p.y = groundHeight(p.x, p.z);
          Foes.spawn("thug", p, { group: "m3t", aware: true, hpMul: 0.6 });
        } }),
        S.custom({ text: "Citywide obstacle course", desc: "Pass every ring before time runs out", enter() {
          const pts = [GP(-60, 420), GP(120, 300), GP(300, 420), GP(420, 120), GP(300, -60), GP(60, 60), GP(-60, 120)];
          this.r = { id: "tut", name: "Cross's Course", kind: "Training", pts, limit: 70, onFinish: () => this.fin = true, onFail: () => {
            UI.toast("TRY AGAIN", "Restarting the course", "info");
            Timers.after(1, () => Races.start(this.r));
          } };
          this.fin = false;
          Races.start(this.r);
          Player.teleport(pts[0].clone().add(v3(0, 0.5, 0)), 0);
        }, update() {
          return this.fin;
        }, exit() {
          Races.stop();
        } }),
        S.custom({ text: "Stop the crime", desc: "Police radio: an armed robbery is underway. Go!", noCrimes: true, enter() {
          const p = PO("plaza", 0, 18);
          this.g = "m3";
          for (const t of ["thug", "thug", "gangster"]) Foes.spawn(t, p.clone().add(v3(rnd(-6, 6), 0, rnd(-6, 6))), { group: this.g, hpMul: 0.8 });
          G.waypoints = [{ pos: p, color: "#ff5a4a" }];
          UI.toast("POLICE SCANNER", "Robbery at Founders Plaza", "info");
        }, update() {
          return Foes.countAlive(this.g) === 0;
        }, exit() {
          G.waypoints = [];
        } }),
        S.cut(() => [say("Dr. Elena Cross", `(radio) "You did it. Whatever you're becoming \u2014 people need it. But you can't do this in jeans and sneakers."`, COL.cross), say("Dr. Elena Cross", `"Come back to the Nexus. Let's build you a suit."`, COL.cross)])
      ];
    }
  });
  let this_kos0;
  Missions.define({
    title: "A Hero Is Born",
    desc: "Design your suit. Stop the Meridian Trust bank robbery.",
    xp: 420,
    rep: 8,
    news: ["A NEW HERO IN METRO?", "Eyewitnesses describe a blur in a bright suit stopping armed robbers at Meridian Trust."],
    reward() {
      setStory(1, ["speedpunch"]);
    },
    setup() {
      G.noOutfit = true;
      Player.setHero(true, true);
      Missions.noChange = true;
    },
    steps() {
      return [
        S.custom({ text: "Return to The Nexus", enter() {
          G.waypoints = [{ pos: World.pois.nexus.pos, color: "#ffd23a" }];
        }, update() {
          return G.interior === "nexus";
        }, exit() {
          G.waypoints = [];
        } }),
        interactStep("Design your suit", () => Interiors.built.nexus.pts.suit, "Open Suit Lab", (it) => {
          Missions.suitDone = false;
          openSuit(() => {
            Missions.suitDone = true;
          });
        }, { desc: "Use the Suit Lab terminal", once: false }),
        S.custom({ text: "Suit complete", enter() {
          G.prog.flags.suit = true;
          G.noOutfit = false;
          Missions.noChange = false;
          Interact.clear("step");
          Player.setHero(true, true);
          Player.rebuild();
          this.t = 0;
        }, update(dt) {
          return Missions.suitDone !== false || (this.t += dt) > 0.5;
        } }),
        S.cut(() => [["fn", () => {
          if (!NPCs.named.cross) NPCs.spawnNamed("cross", Interiors.built.nexus.O.clone().add(v3(-4, 0.5, 6)), NPC_APPS.cross, { mode: "face", interior: true });
          FX.burst(Player.pos.clone().add(v3(0, 1, 0)), new C3(G.prog.app.lightning).getHex(), 30, 6, 0.2, 0.6);
        }], say("Dr. Elena Cross", `"Now there's a hero. We need a name for the papers \u2014 the city will invent one if you don't."`, COL.cross), say(ME(), '"' + ALIAS() + '."', COL.player), say("Dr. Elena Cross", '"' + ALIAS() + `. Good. And \u2014 you're just in time. Meridian Trust Bank, hostages. Maya Torres is already on scene."`, COL.cross)]),
        S.custom({ text: "Leave and head to Meridian Trust", enter() {
          G.waypoints = [{ pos: World.pois.bank.pos, color: "#ffd23a" }];
        }, update() {
          return !G.interior && Math.hypot(Player.pos.x - World.pois.bank.pos.x, Player.pos.z - World.pois.bank.pos.z) < 40;
        }, exit() {
          G.waypoints = [];
        } }),
        S.cut(() => {
          const b = World.pois.bank.pos;
          spawnN("maya", b.clone().add(v3(8, 0, 14)), { mode: "face" });
          return [["cam", b.clone().add(v3(14, 4, 26)), b.clone().add(v3(0, 3, 0))], say("Det. Maya Torres", `"Whoever you are \u2014 four armed men, six hostages inside. My tactical team is twenty minutes out. Do you understand what I'm asking?"`, COL.maya), say(ALIAS(), `"I've got it."`, COL.player), say("Det. Maya Torres", '"\u2026Then go. Fast."', COL.maya)];
        }),
        S.custom({ text: "Clear the robbers", desc: "Defeat the gunmen at the bank entrance", enter() {
          const b = World.pois.bank.pos;
          this.g = "m4";
          for (const t of ["gangster", "gangster", "thug", "gangster"]) Foes.spawn(t, b.clone().add(v3(rnd(-8, 8), 0, rnd(-10, -3))), { group: this.g, aware: true });
          G.waypoints = [{ pos: b, color: "#ff5a4a" }];
        }, update() {
          return Foes.countAlive(this.g) === 0;
        }, exit() {
          G.waypoints = [];
        } }),
        S.custom({ text: "Free the hostages", desc: "Three hostages (0/3)", enter() {
          this.n = 0;
          const b = World.pois.bank.pos;
          for (let i = 0; i < 3; i++) {
            const p = b.clone().add(v3(-6 + i * 6, 0, -7));
            p.y = groundHeight(p.x, p.z);
            const c = NPCs.civilian(p, "tied", { tag: "m" });
            addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Untie hostage", radius: 2.8, onUse: (it) => {
              Interact.remove(it);
              c.mode = "flee";
              c.fleeFrom = b.clone();
              c.flee = 6;
              c.locked = false;
              this.n++;
              G.stats.saved = (G.stats.saved || 0) + 1;
              UI.objective("Free the hostages", "Three hostages (" + this.n + "/3)");
              NPCs.say(c, "Thank you, " + ALIAS() + "!", "#9f9");
            } });
          }
          G.waypoints = [{ pos: b.clone().add(v3(0, 0, -7)), color: "#ffd23a" }];
        }, update() {
          return this.n >= 3;
        }, exit() {
          G.waypoints = [];
        } }),
        S.custom({ text: "Stop the getaway car!", desc: "The ringleader is escaping \u2014 hit the car at speed", enter() {
          const b = World.pois.bank.pos;
          this.car = chaseCar(b.clone().add(v3(20, 0, 14)), 36);
          this.t = 0;
          G.waypoints = [{ pos: this.car.pos, color: "#ff5a4a" }];
          UI.toast("GETAWAY", "He's running \u2014 chase him down!", "info");
        }, update(dt) {
          this.t += dt;
          G.waypoints = [{ pos: this.car.pos, color: "#ff5a4a" }];
          if (this.t > 100) {
            this.car.removed = true;
            UI.toast("HE GOT AWAY", "But the hostages are safe.", "info");
            return true;
          }
          return this.car.thrown || this.car.wreck > 0 || this.car.hp <= 0;
        }, exit() {
          this.car.persistent = false;
          this.car.mode = "normal";
          G.waypoints = [];
        } }),
        S.cut(() => [["cam", Player.pos.clone().add(v3(5, 2, 7)), Player.pos.clone().add(v3(0, 1.5, 0))], say("Det. Maya Torres", `"Six hostages walked out alive. I don't know what you are, ` + ALIAS() + ' \u2014 but Meridian needs you tonight."', COL.maya), say("Crowd", '"' + ALIAS().toUpperCase() + "! " + ALIAS().toUpperCase() + '!"', "#fff")])
      ];
    }
  });
  Missions.define({
    title: "City Under Siege",
    desc: "A high-tech gang is hitting the city. Find Overload.",
    xp: 520,
    rep: 6,
    news: ["OVERLOAD DEFEATED", "The electrical criminal known as Overload was stopped by the city's new hero."],
    reward() {
      setStory(2, ["lightning"]);
    },
    setup() {
      G.noOutfit = false;
      Player.setHero(true, true);
      Missions.noChange = false;
    },
    steps() {
      return [
        S.cut(() => [say("Det. Maya Torres", `(radio) "Three attacks in one hour \u2014 armoured vans, EMP rigs, stolen reactor cores. Someone's arming a crew with Horizon technology."`, COL.maya), say("Dr. Elena Cross", `"Horizon tech? Those are my designs. Check the crime scenes \u2014 I'll trace the energy signatures."`, COL.cross)]),
        S.custom({ text: "Investigate crime scenes", desc: "Scan clues at the marked locations (0/2)", enter() {
          this.n = 0;
          const pts = [PO("substation", 0, -30), PO("docks", 20, -30)];
          pts.forEach((p) => {
            G.waypoints = (G.waypoints || []).concat([{ pos: p, color: "#ffd23a" }]);
            addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Scan crime scene", radius: 3.5, my: 2, onUse: (it) => {
              Interact.remove(it);
              this.n++;
              G.waypoints = G.waypoints.filter((w) => w.pos !== p);
              FX.ring(p, 6741503, 8, 0.6);
              UI.objective("Investigate crime scenes", "Scan clues at the marked locations (" + this.n + "/2)");
              UI.toast("CLUE FOUND", this.n === 1 ? "Burn pattern matches a Horizon arc cell." : "Shell casings with a fused-lightning residue.", "info");
            } });
          });
          G.waypoints = pts.map((p) => ({ pos: p, color: "#ffd23a" }));
        }, update() {
          return this.n >= 2;
        }, exit() {
          G.waypoints = [];
        } }),
        S.custom({ text: "Intercept the armoured convoy", desc: "Stop both vans before they reach the docks", enter() {
          const p = PO("plaza", 0, 0);
          this.cars = [chaseCar(p.clone().add(v3(0, 0, 30)), 33), chaseCar(p.clone().add(v3(0, 0, -30)), 31)];
          this.t = 0;
        }, update(dt) {
          this.t += dt;
          G.waypoints = this.cars.filter((c) => !c.thrown && c.wreck <= 0).map((c) => ({ pos: c.pos, color: "#ff5a4a" }));
          if (this.t > 140) {
            this.cars.forEach((c) => c.removed = true);
            return true;
          }
          return this.cars.every((c) => c.thrown || c.wreck > 0 || c.hp <= 0);
        }, exit() {
          this.cars.forEach((c) => {
            c.persistent = false;
            c.mode = "normal";
          });
          G.waypoints = [];
        } }),
        S.goto(() => PO("substation", 0, 6), "Track the signal to the substation", { r: 30, desc: "Meridian Power Substation, Foundry Row" }),
        S.cut(() => [["cam", PO("substation", -26, 40).add(v3(0, 4, 0)), PO("substation", 0, 0).add(v3(0, 4, 0))], say("Overload", `"The new hero! Do you know what a city's worth of electricity feels like in your veins? Let me show you!"`, "#ff9a3a"), say(ALIAS(), '"Step away from the grid."', COL.player)]),
        S.boss("overload", () => PO("substation", 0, 6), { desc: "He absorbs lightning \u2014 use your fists. Wait for the overload to exhaust him, then strike." }),
        S.cut(() => [say("Overload", `"\u2026Who's paying for this? Vale's foundation. He gave us\u2026 the cores."`, "#ff9a3a"), say("Det. Maya Torres", `(radio) "We've got him. ` + ALIAS() + ` \u2014 Vale's name came up? Keep it quiet for now."`, COL.maya)])
      ];
    }
  });
  Missions.define({
    title: "The Man in Violet",
    desc: "A rogue speedster appears. Chase him across the city.",
    xp: 560,
    rep: 3,
    news: ["MYSTERY SPEEDSTER SIGHTED", "A second person moving at impossible speed was seen racing across Meridian Bridge."],
    reward() {
      setStory(2, ["storm"]);
    },
    setup() {
      Player.setHero(true, true);
    },
    steps() {
      return [
        S.cut(() => [["fn", () => World.setTime(19)], say("Dr. Elena Cross", '"' + ALIAS() + ` \u2014 I'm picking up a second Velocity signature. Someone else is out there. Near the bridge."`, COL.cross)]),
        S.custom({ text: "Chase the man in violet", desc: "Stay close \u2014 he is fast", noCrimes: true, enter() {
          const route = [PO("bridge", -60, 0), PO("bridge", 60, 0), GP(1050, 360), GP(1050, 840), PO("docks", 0, -30), PO("docks", 0, 40)];
          this.route = route;
          this.wi = 0;
          const e = Bosses.spawn("null", route[0].clone().add(v3(0, 0, -6)), { hpMul: 3 });
          this.e = e;
          e.immune = true;
          e.boss.busy = 1e9;
          e.boss.noAI = true;
          UI.bossBar(null);
          G.boss = null;
          Snd.music("action");
          this.stall = 0;
        }, update(dt) {
          const e = this.e;
          const to = this.route[this.wi];
          const d = new V3().subVectors(to, e.pos).setY(0);
          const L = d.length();
          const pd = Player.pos.distanceTo(e.pos);
          const sp = pd > 55 ? 0 : pd > 30 ? 26 : 40;
          if (L < 6) {
            this.wi++;
            if (this.wi >= this.route.length) {
              return true;
            }
          } else {
            d.normalize();
            e.pos.addScaledVector(d, sp * dt);
            e.pos.y = Col.groundAt(e.pos.x, e.pos.z, e.pos.y + 2, 0.5, 4);
            e.yaw = Math.atan2(-d.x, -d.z);
            if (e.hum) {
              e.hum.a.mode = "run";
              e.hum.a.spd = sp;
              e.hum.a.spdN = 1;
            }
          }
          e.mesh.position.copy(e.pos);
          e.mesh.rotation.y = e.yaw;
          if (e.hum) Char.animate(e.hum, dt);
          FX.trail && FX.trail(e.pos.clone().add(v3(0, 1, 0)), v3(0, 0, 0), 9070335, 0.3, 0.5);
          G.waypoints = [{ pos: e.pos, color: "#b080ff" }];
          if (pd > 70 && sp === 0) UI.feed("Catch up \u2014 he is waiting for you.");
          return false;
        }, exit() {
          G.waypoints = [];
        } }),
        S.cut(() => [["cam", Player.pos.clone().add(v3(6, 2.5, 8)), Bosses.cur ? Bosses.cur.pos.clone().add(v3(0, 1.5, 0)) : Player.pos], say("The Null", '"Fast. Faster than the others. But still a child with a stolen gift."', COL.null), say(ALIAS(), '"Who are you?"', COL.player), say("The Null", '"The only one who can stop you."', COL.null), ["fn", () => {
          Player.hurt(60, Bosses.cur.pos, "null", { force: true, knock: 22, noPerfect: true });
          Player.hp = Math.max(8, Player.hp);
          Foes.blink(Bosses.cur, 0, Player.pos.clone().add(v3(3, 0, 0)));
          Game.slowmo(0.2, 1.2);
          FX.addShake(1);
        }], ["wait", 1.2], say("The Null", `"You think that lightning was an accident? You have no idea what you've started."`, COL.null), ["fn", () => {
          if (Bosses.cur) {
            FX.burst(Bosses.cur.pos.clone().add(v3(0, 1, 0)), 9070335, 30, 8, 0.25, 0.6);
            Bosses.clear();
          }
          Player.hp = Math.max(Player.hp, 30);
        }]]),
        S.cut(() => [say(ME(), "(He beat me without breaking a sweat. And he knew about the lightning.)", COL.player), say("Dr. Elena Cross", `"Come back. I found something in Horizon's old data. The sub-lab \u2014 they never destroyed it."`, COL.cross)])
      ];
    }
  });
  Missions.define({
    title: "Ghosts of Horizon",
    desc: "Infiltrate the ruined Horizon sub-lab and learn who else was changed.",
    xp: 640,
    rep: 3,
    reward() {
      setStory(3, ["phase"]);
    },
    setup() {
      Player.setHero(true, true);
    },
    steps() {
      return [
        S.goto(() => World.pois.horizonLab.pos, "Reach the Horizon sub-lab", { r: 8 }),
        S.custom({ text: "Enter the sub-lab", enter() {
          G.waypoints = [{ pos: World.pois.horizonLab.pos, color: "#ffd23a" }];
        }, update() {
          return G.interior === "ruinlab";
        } }),
        waves("Fight through the security drones", [[["drone", 0, -8, 3]], [["drone", 0, -10, 2], ["merc", 6, -8, 2]]], { at: () => Interiors.built.ruinlab.O.clone().add(v3(0, 0.5, -4)) }),
        S.custom({ text: "Download the classified files", desc: "Three terminals (0/3)", enter() {
          this.n = 0;
          const L = Interiors.built.ruinlab;
          const pts = [v3(-18, 0.5, -10), v3(18, 0.5, -10), v3(0, 0.5, 10)].map((p) => L.O.clone().add(p));
          G.waypoints = pts.map((p) => ({ pos: p, color: "#ffd23a" }));
          const msgs = ["PROJECT STRIKE: subjects exposed to resonance fields \u2014 9 of 11 survived the first event.", `Vale's memo: "Cross must not learn the Field is awake. Proceed to second engine."`, 'Subject list: #7 \u2014 name redacted \u2014 "reports seeing a violet speedster in his dreams."'];
          pts.forEach((p, i) => addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Download files", radius: 3, my: 2, onUse: (it) => {
            Interact.remove(it);
            this.n++;
            G.waypoints = G.waypoints.filter((w) => w.pos !== p);
            UI.toast("FILE " + this.n + "/3", msgs[i], "info");
            UI.objective("Download the classified files", "Three terminals (" + this.n + "/3)");
          } }));
        }, update() {
          return this.n >= 3;
        }, exit() {
          G.waypoints = [];
        } }),
        waves("Security response", [[["scientist", -6, -6, 2], ["merc", 6, -8, 2], ["enhanced", 0, -12, 1]]], { at: () => Interiors.built.ruinlab.O.clone().add(v3(0, 0.5, -2)) }),
        S.cut(() => [["fn", () => Prog.grant("phase")], say("Dr. Elena Cross", '(radio) "Nine survivors. The Null might be one of them. Adrian lied to us, ' + ALIAS() + '."', COL.cross), say("Dr. Elena Cross", `"There's a prototype phasing cell in that vault \u2014 your cells are resonant now. Use it: press F to phase through walls and attacks."`, COL.cross)]),
        S.custom({ text: "Escape through the wall (phase!)", desc: "Press F to phase, then leave the lab", enter() {
          G.waypoints = [{ pos: Interiors.built.ruinlab.pts.exit, color: "#ffd23a" }];
        }, update() {
          return !G.interior;
        }, exit() {
          G.waypoints = [];
        } })
      ];
    }
  });
  Missions.define({
    title: "Breaking Point",
    desc: "Three disasters at once. You cannot be everywhere.",
    xp: 760,
    rep: 5,
    reward() {
      setStory(3, ["tornado"]);
    },
    setup() {
      Player.setHero(true, true);
      Train.runaway = false;
      Train.braking = false;
      Train.stopped = false;
    },
    steps() {
      return [
        S.cut(() => [["fn", () => {
          World.setWeather(1, true);
          World.stormLock = true;
          World.setTime(21);
        }], say("Det. Maya Torres", `(radio) "Everything's happening at once \u2014 a building fire in Foundry Row, a runaway train, and the Harbor bridge is cracking!"`, COL.maya), say("Dr. Elena Cross", `"Pick your priorities. You can't save everyone \u2014 but be fast enough and you might."`, COL.cross)]),
        S.custom({ text: "Choose your priority", quiet: true, enter() {
          this.fin = false;
          UI.choice("THREE EMERGENCIES", [{ label: "The Fire \u2014 trapped families", desc: "You get extra time here. The others get less." }, { label: "The Runaway Train \u2014 hundreds aboard", desc: "The train accelerates every second." }, { label: "The Bridge \u2014 a collapsing span", desc: "Cars and commuters are trapped." }], (i) => {
            G.prog.choices.m8 = i;
            this.fin = true;
            G.state = "play";
          });
        }, update() {
          return this.fin;
        } }),
        S.custom({ text: "Handle all three emergencies", desc: "Fire \xB7 Train \xB7 Bridge \u2014 act fast", noCrimes: true, enter() {
          const pri = G.prog.choices.m8 || 0;
          this.tasks = [{ k: "fire", t: pri === 0 ? 110 : 75, done: false, failed: false, label: "FIRE" }, { k: "train", t: pri === 1 ? 95 : 60, done: false, failed: false, label: "TRAIN" }, { k: "bridge", t: pri === 2 ? 110 : 75, done: false, failed: false, label: "BRIDGE" }];
          const T0 = this.tasks;
          const fp = PO("industrial", 0, -30);
          this.fires = [];
          for (let i = 0; i < 5; i++) this.fires.push(FX.fireAt(fp.clone().add(v3(rnd(-10, 10), 0, rnd(-10, 10))), 1.8));
          this.fireSaved = 0;
          for (let i = 0; i < 4; i++) {
            const p = fp.clone().add(v3(rnd(-8, 8), 0, rnd(-8, 8)));
            p.y = groundHeight(p.x, p.z);
            const c = NPCs.civilian(p, "help", { tag: "m" });
            addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Rescue family", radius: 3, onUse: (it) => {
              Interact.remove(it);
              c.mode = "flee";
              c.fleeFrom = fp.clone();
              c.flee = 8;
              c.locked = false;
              this.fireSaved++;
              G.stats.saved = (G.stats.saved || 0) + 1;
            } });
          }
          Train.runaway = true;
          Train.braking = false;
          Train.stopped = false;
          Train.speed = 40;
          Train.brakeRate = 30;
          this.trainIt = addI({ pos: v3(0, 0, 0), label: "Brake the train", radius: 14, enabled: () => Train.front && Player.pos.distanceTo(Train.front) < 14 && Math.abs(Player.speed - Train.speed) < 90, onUse: () => {
            Train.runaway = false;
            Train.braking = true;
            UI.toast("BRAKING", "Hold the train \u2014 you're slowing it!", "info");
          } });
          this.trainIt.pos = new V3();
          Bus.on("trainStopped", () => T0[1].done = true);
          const bp = PO("bridge", 0, 0);
          this.bridgeSaved = 0;
          for (let i = 0; i < 4; i++) {
            const p = bp.clone().add(v3(rnd(-12, 12), 0.6, -30 + i * 20));
            p.y = groundHeight(p.x, p.z) + 0.6;
            const c = NPCs.civilian(p, "help", { tag: "m" });
            addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Pull commuter to safety", radius: 3, onUse: (it) => {
              Interact.remove(it);
              c.mode = "flee";
              c.fleeFrom = bp.clone();
              c.flee = 8;
              c.locked = false;
              this.bridgeSaved++;
              G.stats.saved = (G.stats.saved || 0) + 1;
            } });
          }
          this.fp = fp;
          this.bp = bp;
          this.upd = 0;
          Missions.timerFn = () => T0.map((x) => x.done ? x.label + " \u2714" : x.failed ? x.label + " \u2716" : x.label + " " + Math.ceil(x.t)).join("   ");
        }, update(dt) {
          const T0 = this.tasks;
          T0[0].done = this.fireSaved >= 4;
          T0[2].done = this.bridgeSaved >= 4;
          if (Train.front && this.trainIt) {
            this.trainIt.pos.copy(Train.front).add(v3(0, 2, 0));
          }
          for (const t of T0) {
            if (!t.done && !t.failed) {
              t.t -= dt;
              if (t.t <= 0) {
                t.failed = true;
                Rep.add(-3, t.label + " disaster failed");
                News.push("DISASTER: " + t.label, "The " + t.label.toLowerCase() + " emergency claimed lives because the hero was elsewhere.");
                G.prog.trust = clamp(G.prog.trust - 6, 0, 100);
                G.prog.flags["m8_" + t.k] = "failed";
                if (t.k === "train") {
                  Train.runaway = false;
                  Train.braking = true;
                  Train.brakeRate = 8;
                }
              }
            }
          }
          G.waypoints = [!T0[0].done && !T0[0].failed ? { pos: this.fp, color: "#ff8a3a" } : null, !T0[1].done && !T0[1].failed && Train.front ? { pos: Train.front, color: "#ff3a3a" } : null, !T0[2].done && !T0[2].failed ? { pos: this.bp, color: "#3aa0ff" } : null].filter(Boolean);
          return T0.every((t) => t.done || t.failed);
        }, exit() {
          Missions.timerFn = null;
          UI.timer(null);
          G.waypoints = [];
          this.fires.forEach((f) => f.on = false);
          Train.runaway = false;
          Train.braking = false;
          Train.stopped = false;
          Train.speed = 22;
          NPCs.clearTag("m");
          const ok = this.tasks.filter((t) => t.done).length;
          UI.toast(ok === 3 ? "ALL SAVED" : ok + " OF 3 SAVED", ok === 3 ? "Nobody was lost." : "You couldn't be everywhere.", ok === 3 ? "good" : "bad");
          G.prog.flags.m8_saved = ok;
        } }),
        S.cut(() => [["fn", () => {
          if (!G.prog.flags.m8_saved) {
          }
        }], say("Rupture", `"Heroes can't be everywhere. That's the beauty of a good earthquake."`, "#ffb23a"), say(ALIAS(), '"You caused all of this?"', COL.player)]),
        S.boss("rupture", () => PO("bridge", -60, 0), { desc: "Watch the ground telegraphs \u2014 shockwaves and fault lines.", hpMul: 0.8 }),
        S.cut(() => [say("Dr. Elena Cross", '"' + (G.prog.flags.m8_saved === 3 ? "Three for three. You were everywhere at once." : "You can't carry all of it. Not yet.") + ' Come to the Nexus. I think I understand the time component now."', COL.cross)])
      ];
    }
  });
  Missions.define({
    title: "Fractured Time",
    desc: "Step into an unstable alternate Meridian.",
    xp: 820,
    rep: 3,
    reward() {
      setStory(3, ["rewind"]);
    },
    setup() {
      Player.setHero(true, true);
    },
    steps() {
      return [
        S.goto(() => World.pois.nexus.pos, "Meet Dr. Cross at the Nexus", { r: 10 }),
        S.custom({ text: "Enter The Nexus", enter() {
          G.waypoints = [{ pos: World.pois.nexus.pos, color: "#ffd23a" }];
        }, update() {
          return G.interior === "nexus";
        } }),
        S.cut(() => {
          const n = Interiors.built.nexus;
          NPCs.spawnNamed("cross", n.O.clone().add(v3(-4, 0.5, 6)), NPC_APPS.cross, { mode: "face", interior: true });
          return [say("Dr. Elena Cross", `"The Velocity Field isn't just speed. It's time. Every run you make carves a groove in the timeline \u2014 and the grooves are bleeding into each other."`, COL.cross), say("Dr. Elena Cross", `"I can open a rift to the nearest unstable branch. You'll see what an uncontrolled speedster does to this city."`, COL.cross), ["fn", () => {
            World.exitInterior();
            World.setDimension("alt");
            Player.teleport(GP(0, 0, 0.5), 0);
            Snd.music("ruin");
          }]];
        }),
        S.custom({ text: "Survive the fractured city", desc: "Reach the three time anchors", enter() {
          this.n = 0;
          const pts = [GP(0, 240), GP(300, 0), GP(-240, -120)];
          G.waypoints = pts.map((p) => ({ pos: p, color: "#c78aff" }));
          this.pts = pts;
          for (let i = 0; i < 3; i++) Foes.spawn("speedster", pts[i].clone().add(v3(8, 0, 0)), { group: "m9", aware: true, override: { hp: 90, name: "Echo" } });
        }, update() {
          this.pts.forEach((p, i) => {
            if (!p.done && Math.hypot(Player.pos.x - p.x, Player.pos.z - p.z) < 7) {
              p.done = true;
              this.n++;
              Snd.sfx("rewind");
              FX.ring(p, 13077247, 10, 0.8);
              G.waypoints = G.waypoints.filter((w) => w.pos !== p);
              UI.objective("Survive the fractured city", "Anchors reached " + this.n + "/3");
            }
          });
          return this.n >= 3;
        }, exit() {
          G.waypoints = [];
          Foes.clear("m9");
        } }),
        S.cut(() => {
          const f = NPCs.spawnNamed("future", Player.pos.clone().add(v3(6, 0, 0)), Object.assign({}, G.prog.app, { name: ALIAS() + " (future)", lightning: "#ff3a3a", eyeGlow: "#ff3a3a" }), { mode: "face" });
          return [["cam", Player.pos.clone().add(v3(3, 2, 6)), f.pos.clone().add(v3(0, 1.5, 0))], say(ALIAS() + " (future)", `"I ran too fast, too long. Every time I stopped him, I made the next one worse. Don't trust Vale. Don't trust the machine."`, "#ff6a6a"), say(ALIAS(), '"Who did you lose?"', COL.player), say(ALIAS() + " (future)", '"\u2026Everyone."', "#ff6a6a"), ["fn", () => {
            NPCs.removeNamed("future");
            FX.burst(Player.pos.clone().add(v3(6, 1, 0)), 16726586, 40, 8, 0.25, 0.8);
          }]];
        }),
        S.fn(() => {
          World.setDimension("city");
          World.stormLock = false;
          Player.teleport(PO("nexus", 0, 12).add(v3(0, 0.5, 0)), 0);
          Snd.music("city");
          UI.toast("BACK IN YOUR TIME", "Time Reversal unlocked \u2014 press T to rewind", "good");
        })
      ];
    }
  });
  Missions.define({
    title: "The Betrayal",
    desc: "The Nexus is attacked. Dr. Cross is taken. Someone inside sold you out.",
    xp: 900,
    rep: 3,
    reward() {
      setStory(3, ["clones"]);
    },
    setup(resume) {
      Player.setHero(true, true);
      if (!resume && G.interior !== "nexus") World.enterInterior("nexus");
    },
    steps() {
      return [
        S.cut(() => {
          const n = Interiors.built.nexus;
          NPCs.spawnNamed("cross", n.O.clone().add(v3(-4, 0.5, 6)), NPC_APPS.cross, { mode: "face", interior: true });
          NPCs.spawnNamed("marcus", n.O.clone().add(v3(4, 0.5, 6)), NPC_APPS.marcus, { mode: "face", interior: true });
          return [["cam", n.O.clone().add(v3(10, 5, 14)), n.O.clone().add(v3(0, 2, 0))], say("Marcus Reed", '"Elena, the perimeter alarm just went dead. Somebody turned it off from the inside."', COL.marcus), ["fn", () => {
            FX.addShake(0.8);
            FX.flashScreen(0.5);
            Snd.sfx("boom", 0.8);
          }], say("Dr. Elena Cross", `"They're here!"`, COL.cross)];
        }),
        waves("Defend The Nexus", [[["merc", -8, -10, 3]], [["merc", 8, -10, 2], ["shield", 0, -12, 1], ["drone", 0, -10, 2]]], { at: () => Interiors.built.nexus.O.clone().add(v3(0, 0.5, 0)) }),
        S.cut(() => [["fn", () => {
          NPCs.removeNamed("cross");
        }], say("Adrian Vale", '"Hello, ' + ME() + `. You've been a remarkable investment. I'll take Dr. Cross \u2014 she knows where the second engine is."`, COL.vale), say(ALIAS(), '"Vale! Let her go!"', COL.player), say("Marcus Reed", `"\u2026I couldn't let him hurt my family. I'm sorry. I'm so sorry."`, COL.marcus), say("Marcus Reed", `"They're holding her in the old transit tunnels. Old Meridian Station. I'll show you the way \u2014 it's the least I can do."`, COL.marcus)]),
        S.custom({ text: "Head to Old Meridian Station", desc: "Leave the Nexus and enter the Underground Network", enter() {
          G.waypoints = [{ pos: World.pois.sub_old.pos, color: "#ffd23a" }];
        }, update() {
          return G.interior === "underground" || G.interior === "base";
        }, exit() {
          G.waypoints = [];
        } }),
        S.custom({ text: "Infiltrate the facility", enter() {
          if (G.interior !== "base") World.enterInterior("base");
        }, update() {
          return G.interior === "base";
        } }),
        waves("Fight through the facility", [[["merc", -8, -6, 2], ["gangster", 8, -6, 2]], [["shield", -6, -10, 2], ["scientist", 6, -8, 2]], [["enhanced", 0, -10, 2], ["drone", 0, -12, 3]]], { at: () => Interiors.built.base.O.clone().add(v3(0, 0.5, 4)) }),
        S.cut(() => [say("Gravitas", `"You've tracked the lady to my house. Gravity pulls everything down eventually, little speed demon."`, "#b06aff")]),
        S.boss("gravitas", () => Interiors.built.base.O.clone().add(v3(0, 0.5, -6)), { desc: "Escape gravity wells, avoid crush circles." }),
        S.cut(() => {
          const n = Interiors.built.base;
          NPCs.spawnNamed("cross", n.O.clone().add(v3(0, 0.5, 8)), NPC_APPS.cross, { mode: "tied", interior: true });
          return [say("Dr. Elena Cross", `"You came. Vale has the second engine under the old Foundry. He's moving the whole project forward."`, COL.cross), say(ALIAS(), '"And Marcus?"', COL.player), say("Dr. Elena Cross", '"He chose wrong, then he chose right. People are like that."', COL.cross), ["fn", () => {
            if (G.interior) World.exitInterior();
          }]];
        })
      ];
    }
  });
  Missions.define({
    title: "The Speedster War",
    desc: "Three enhanced speedsters are fighting for the Velocity Field.",
    xp: 1e3,
    rep: 4,
    reward() {
      setStory(4, ["mirage", "disarm"]);
    },
    setup() {
      Player.setHero(true, true);
    },
    steps() {
      return [
        S.cut(() => [["fn", () => {
          if (G.interior) World.exitInterior();
          World.setTime(2);
          World.setWeather(1, true);
          Snd.music("action");
        }], say("Dr. Elena Cross", `(radio) "Three new signatures \u2014 Mirage, Frostbite, Deadlock. Each is hunting for the Field's source. Stop them before they level the city."`, COL.cross)]),
        S.goto(() => PO("plaza", 0, 0), "Confront Mirage at Founders Plaza", { r: 40 }),
        S.cut(() => [say("Mirage", '"Which of us is real? Which of you? Funny how many ways a mirror can break."', "#ff7ae8")]),
        S.boss("mirage", () => PO("plaza", 0, 6), { desc: "Only one is real \u2014 Speed Vision reveals the true Mirage." }),
        S.goto(() => PO("overlook", 0, 0), "Pursue Frostbite to the Heights", { r: 40 }),
        S.cut(() => [say("Frostbite", `"The Field is cold. Dead. Perfect. I'm just making the city match."`, "#8fdcff")]),
        S.boss("frostbite", () => PO("overlook", 0, 8), { desc: "Lightning cracks his ice. Keep moving \u2014 standing still freezes you." }),
        S.goto(() => PO("docks", 0, 0), "Hunt Deadlock at the Harbor", { r: 40 }),
        S.cut(() => [say("Deadlock", '"Powers? Overrated. Time? Rentable. Let me show you what a stopped clock feels like."', "#3affc8")]),
        S.boss("deadlock", () => PO("docks", 0, 10), { desc: "Stasis circles lock you in time \u2014 phase through them." }),
        S.cut(() => [say("Dr. Elena Cross", `"All three down. But the Field is still ringing\u2026 something far worse is coming. And the Null isn't what we thought."`, COL.cross)])
      ];
    }
  });
  Missions.define({
    title: "The Last Tomorrow",
    desc: "Travel to a devastated future and learn the Null's truth.",
    xp: 1100,
    rep: 3,
    reward() {
      setStory(5, []);
    },
    setup() {
      Player.setHero(true, true);
    },
    steps() {
      return [
        S.cut(() => [say("Dr. Elena Cross", `"The Null left a signal. A coordinate in the future. If we don't follow it, we'll never know what he's protecting."`, COL.cross), ["fn", () => {
          World.setDimension("ruin");
          Player.teleport(GP(0, 360, 0.5), 0);
          Snd.music("ruin");
        }]]),
        S.custom({ text: "Explore the ruined city", desc: "Find the three memorial shrines (0/3)", enter() {
          this.n = 0;
          const pts = [GP(-240, 120), GP(240, -240), GP(120, 480)];
          G.waypoints = pts.map((p) => ({ pos: p, color: "#ffd23a" }));
          const lines = [`A cracked statue of a runner in violet. Plaque: "THE NULL \u2014 MERIDIAN'S LAST DEFENDER."`, "Surveillance footage, looped: a lone speedster dragging survivors from burning rubble.", 'Scrawled on a wall: "HE TRIED TO STOP THE SECOND ENGINE."'];
          pts.forEach((p, i) => addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Examine", radius: 3.5, my: 2, onUse: (it) => {
            Interact.remove(it);
            this.n++;
            G.waypoints = G.waypoints.filter((w) => w.pos !== p);
            UI.toast("MEMORY " + this.n + "/3", lines[i], "info");
            UI.objective("Explore the ruined city", "Find the three memorial shrines (" + this.n + "/3)");
          } }));
          for (const t of ["thug", "gangster", "merc"]) Foes.spawn(t, pts[1].clone().add(v3(rnd(-8, 8), 0, rnd(-8, 8))), { group: "m12" });
        }, update() {
          return this.n >= 3;
        }, exit() {
          G.waypoints = [];
          Foes.clear("m12");
        } }),
        S.cut(() => {
          const p = GP(0, 400);
          const n = Foes.spawn("speedster", p, { group: "m12x", override: { name: "The Null" } });
          n.removed = true;
          Foes.remove(n);
          return [say("The Null", '"You were never meant to see this."', COL.null), say(ALIAS(), `"You were a hero. You were trying to stop Vale's second engine, weren't you?"`, COL.player), say("The Null", `"Every timeline, he builds it. Every timeline, I fail. You're the only variable I've never run out of."`, COL.null), say("The Null", `"But I don't trust you with the answer. Prove you can survive the Field."`, COL.null)];
        }),
        S.boss("null", () => GP(0, 400), { desc: "He drains your speed and energy. Break line of sight to stop his leech.", hpMul: 0.7 }),
        S.cut(() => [say("The Null", `"\u2026Enough. You're faster than me. Better, even. Listen: Vale builds the second Engine in the Field itself. To stop it, you have to go in."`, COL.null), say("The Null", `"I'll hold the door. Go."`, COL.null), ["fn", () => {
          World.setDimension("city");
          Player.teleport(PO("nexus", 0, 12).add(v3(0, 0.5, 0)), 0);
        }]])
      ];
    }
  });
  Missions.define({
    title: "Into the Velocity Field",
    desc: "Enter the dimension behind your powers.",
    xp: 1250,
    rep: 3,
    reward() {
      setStory(6, ["temporal"]);
    },
    setup() {
      Player.setHero(true, true);
    },
    steps() {
      return [
        S.cut(() => [say("Dr. Elena Cross", '"The Field opens where the Engine was first lit. Horizon HQ. Go. Whatever it shows you \u2014 keep running."', COL.cross)]),
        S.goto(() => World.pois.engine.pos, "Reach the Meridian Engine site", { r: 30 }),
        S.custom({ text: "Enter the Field", desc: "Run along the impossible path \u2014 don't fall", noCrimes: true, enter() {
          World.setDimension("field");
          Snd.music("boss");
          this.plats = [];
          const base = World.pois.engine.pos.clone();
          const mats = new T.MeshBasicMaterial({ color: new C3(0.3, 0.7, 1).multiplyScalar(2.2), toneMapped: false });
          const mk = (x2, y2, z2, w, d) => {
            const m = new T.Mesh(new T.BoxGeometry(w, 0.8, d), mats);
            m.position.set(x2, y2, z2);
            G.scene.add(m);
            const c = Col.box(x2, z2, w, d, y2 - 0.4, y2 + 0.4, { kind: "bld" });
            this.plats.push({ m, c });
          };
          let x = base.x, y = 260, z = base.z;
          this.start = v3(x, y + 1, z);
          mk(x, y, z, 22, 22);
          this.frags = [];
          for (let i = 1; i <= 22; i++) {
            const a = i * 0.55;
            x += Math.cos(a) * 20 * (1 + i * 0.01);
            z += Math.sin(a) * 20;
            y += i % 5 === 0 ? 6 : 0.4;
            mk(x, y, z, i % 4 === 0 ? 8 : 14, i % 4 === 0 ? 8 : 14);
            if (i % 5 === 0) this.frags.push(v3(x, y + 1.4, z));
          }
          this.endP = v3(x, y + 1, z);
          mk(x, y + 1, z, 30, 30);
          this.n = 0;
          Player.teleport(this.start.clone().add(v3(0, 0.5, 0)), 0);
          Player.vel.set(0, 0, 0);
          G.waypoints = this.frags.map((p) => ({ pos: p, color: "#c78aff" }));
          this.frags.forEach((p, i) => addI({ pos: p, label: "Absorb memory", radius: 3.5, my: 1.5, onUse: (it) => {
            Interact.remove(it);
            this.n++;
            G.waypoints = G.waypoints.filter((w) => w.pos !== p);
            UI.toast("MEMORY " + this.n + "/" + this.frags.length, pick(["A hospital ceiling. A storm. A hand on yours.", "You, running \u2014 but older, scarred, alone.", "Vale, smiling, behind a glass wall.", "A thousand versions of you, each one mid-stride."]), "info");
          } }));
          Player.safePos = this.start.clone();
        }, update(dt) {
          if (Player.pos.y < this.start.y - 70) {
            Player.teleport(Player.safePos.clone().add(v3(0, 1, 0)), 0);
            Player.vel.set(0, 0, 0);
            UI.toast("FELL", "The Field returned you to solid ground", "bad");
          } else if (Player.grounded) {
            Player.safePos = Player.pos.clone();
          }
          if (Math.random() < dt * 3) FX.bolt(Player.pos.clone().add(v3(rnd(-30, 30), rnd(0, 20), rnd(-30, 30))), Player.pos.clone().add(v3(rnd(-30, 30), rnd(-20, 5), rnd(-30, 30))), 6728447, 0.2, 0.9);
          return this.n >= this.frags.length && Math.hypot(Player.pos.x - this.endP.x, Player.pos.z - this.endP.z) < 14;
        }, exit() {
          G.waypoints = [];
        } }),
        S.cut(() => [say(ALIAS() + " (echo)", `"You've made it further than I did."`, "#8fdcff")]),
        waves("Alternate selves", [[["speedster", -6, 0, 2]], [["speedster", 6, 0, 3]]], { at: () => Player.pos.clone() }),
        S.cut(() => [say("The Field", '"\u2026PROVE\u2026 WHO ARE YOU\u2026"', "#9cf"), say(ALIAS(), `"I'm the one who stops him."`, COL.player), ["fn", () => {
          Prog.setTier(6);
          FX.flashScreen(1);
          FX.ring(Player.pos, 16777215, 40, 1.5);
        }]]),
        S.fn(() => {
          World.setDimension("city");
          World.stormLock = false;
          Player.teleport(PO("engine", 0, 0).add(v3(0, 0.5, 0)), 0);
          Snd.music("city");
        })
      ];
    }
  });
  Missions.define({
    title: "The Architect",
    desc: "Destroy the generators, rescue your allies, and confront The Architect.",
    xp: 1400,
    rep: 4,
    reward() {
    },
    setup() {
      Player.setHero(true, true);
    },
    steps() {
      return [
        S.cut(() => [["fn", () => {
          World.setWeather(1, true);
          World.stormLock = true;
          World.setTime(23);
          Snd.music("action");
        }], say("The Architect", '(broadcast) "Meridian. I am Adrian Vale \u2014 the one who survives. I will merge your timelines into the one where I win. Run, if you like. You always did."', COL.arch), say("The Null", `(radio) "He's anchoring the merge to three generators. Break them. I'll protect Cross."`, COL.null)]),
        S.custom({ text: "Destroy the energy generators", desc: "Sabotage three generators (0/3)", noCrimes: true, enter() {
          this.n = 0;
          const pts = [PO("substation", 0, -20), PO("industrial", 0, -20), PO("plaza", 0, 20)];
          this.pts = pts;
          G.waypoints = pts.map((p) => ({ pos: p, color: "#ffe14a" }));
          pts.forEach((p, i) => {
            const g = "m14_" + i;
            for (const t of ["merc", "merc", "enhanced", "drone"]) Foes.spawn(t, p.clone().add(v3(rnd(-10, 10), 0, rnd(-10, 10))), { group: g });
            const mk = new T.Mesh(new T.CylinderGeometry(1.2, 1.5, 4, 12), new T.MeshBasicMaterial({ color: new C3(1, 0.85, 0.2).multiplyScalar(2.5), toneMapped: false }));
            mk.position.copy(p).add(v3(0, 2, 0));
            G.scene.add(mk);
            const it = addI({ pos: p.clone().add(v3(0, 1.5, 0)), label: "Sabotage generator", radius: 4, enabled: () => Foes.countAlive(g) === 0, onUse: (o) => {
              Interact.remove(o);
              G.scene.remove(mk);
              this.n++;
              FX.explosion(p.clone().add(v3(0, 2, 0)), 1.2);
              FX.ring(p, 16769354, 18, 0.8);
              FX.addShake(0.8);
              G.waypoints = G.waypoints.filter((w) => w.pos !== p);
              UI.objective("Destroy the energy generators", "Sabotage three generators (" + this.n + "/3)");
            } });
          });
        }, update() {
          return this.n >= 3;
        }, exit() {
          G.waypoints = [];
          for (let i = 0; i < 3; i++) Foes.clear("m14_" + i);
        } }),
        S.custom({ text: "Rescue your allies", desc: "Marcus, Maya and Dr. Cross (0/3)", enter() {
          this.n = 0;
          const pts = [["marcus", PO("clock", 0, 20)], ["maya", PO("bank", 20, 20)], ["cross", PO("docks", -20, 10)]];
          G.waypoints = pts.map((x) => ({ pos: x[1], color: "#7fe3ff" }));
          pts.forEach(([id, p]) => {
            const n = NPCs.spawnNamed(id, p.clone(), NPC_APPS[id], { mode: "tied" });
            addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Free " + NPC_APPS[id].name.split(" ")[0], radius: 3, onUse: (it) => {
              Interact.remove(it);
              n.mode = "cheer";
              this.n++;
              G.waypoints = G.waypoints.filter((w) => w.pos !== p);
              UI.objective("Rescue your allies", "Marcus, Maya and Dr. Cross (" + this.n + "/3)");
              NPCs.say(n, "Thank you \u2014 go get him!", "#9f9");
            } });
          });
        }, update() {
          return this.n >= 3;
        }, exit() {
          G.waypoints = [];
        } }),
        S.cut(() => [say("The Architect", `"You've broken my toys. Fine. Come see the real machine."`, COL.arch)]),
        S.goto(() => World.pois.engine.pos, "Confront The Architect at the Engine site", { r: 30 }),
        S.boss("architect", () => PO("engine", 0, 4), { desc: "Multiple phases. Watch every telegraph.", hpMul: 0.5, exit() {
        } }),
        S.cut(() => [["fn", () => {
          Bosses.clear();
        }], say("The Architect", `"This isn't over! The merge begins now \u2014"`, COL.arch), ["fn", () => {
          FX.addShake(1);
          FX.flashScreen(1);
          World.strike && World.strike();
        }], say("Dr. Elena Cross", '(radio) "Time is fracturing across the whole city!"', COL.cross)])
      ];
    }
  });
  Missions.define({
    title: "The Fastest Man Alive",
    desc: "The city is collapsing. End this.",
    xp: 2e3,
    rep: 8,
    reward() {
      setStory(7, []);
      G.prog.flags.finale = true;
    },
    setup() {
      Player.setHero(true, true);
    },
    steps() {
      return [
        S.custom({ text: "Save the civilians frozen in time", desc: "Free the civilians (0/4)", noCrimes: true, enter() {
          World.stormLock = true;
          World.setWeather(1, true);
          this.n = 0;
          this.shake = 0;
          const pts = [PO("plaza", -15, 8), PO("plaza", 12, 10), PO("clock", 0, 14), PO("bank", -14, 14)];
          G.waypoints = pts.map((p) => ({ pos: p, color: "#7fe3ff" }));
          pts.forEach((p) => {
            const c = NPCs.civilian(p.clone(), "hold", { tag: "m" });
            addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Pull from frozen time", radius: 3, onUse: (it) => {
              Interact.remove(it);
              c.mode = "flee";
              c.fleeFrom = p.clone();
              c.flee = 9;
              c.locked = false;
              this.n++;
              G.stats.saved = (G.stats.saved || 0) + 1;
              G.waypoints = G.waypoints.filter((w) => w.pos !== p);
              UI.objective("Save the civilians frozen in time", "Free the civilians (" + this.n + "/4)");
            } });
          });
          for (const t of ["speedster", "speedster"]) Foes.spawn(t, PO("plaza", rnd(-20, 20), -18), { group: "m15", aware: true });
        }, update(dt) {
          this.shake -= dt;
          if (this.shake <= 0) {
            this.shake = rnd(2.5, 5);
            FX.addShake(0.7);
            FX.flashScreen(0.3);
            World.strike && World.strike();
            Snd.sfx("boom", 0.6);
            if (G.state === "play") {
              for (const c of G.cars) if (c.pos.distanceTo(Player.pos) < 80) c.knock(Player.pos, 8);
            }
          }
          return this.n >= 4 && Foes.countAlive("m15") === 0;
        }, exit() {
          G.waypoints = [];
          Foes.clear("m15");
          NPCs.clearTag("m");
        } }),
        S.cut(() => [say("Dr. Elena Cross", `(radio) "He's at the Engine. It's pulling every timeline in. ` + ALIAS() + ' \u2014 you have one run left."', COL.cross), say("The Null", `(radio) "Run, kid. I'll hold the fractures."`, COL.null)]),
        S.goto(() => World.pois.engine.pos, "Race to the Meridian Engine", { r: 30 }),
        S.cut(() => [say("The Architect", '"Every time you win, I lose. So I remove every timeline where you win."', COL.arch)]),
        S.boss("architect", () => PO("engine", 0, 4), { desc: "Final battle. Use everything.", hpMul: 1 }),
        S.custom({ text: "Decide the fate of the Velocity Field", quiet: true, enter() {
          this.fin = false;
          Bosses.clear();
          Cut.begin();
          UI.choice("THE FINAL CHOICE", [{ label: "Destroy the machine", desc: "Close the Field forever. Your powers fade to ordinary human limits\u2026 but the city is safe." }, { label: "Preserve a controlled connection", desc: "Keep the Field open under Cross and Marcus's watch. You remain the Fastest Man Alive \u2014 but the risk remains." }, { label: "Rewrite the original experiment", desc: "Reach back and undo the explosion. At a deeply personal cost: you were never struck by lightning." }], (i) => {
            G.prog.ending = i;
            Cut.end();
            this.fin = true;
            G.state = "play";
          });
        }, update() {
          return this.fin;
        } }),
        S.cut(() => {
          const e = G.prog.ending === 0 || G.prog.ending === 2 ? G.prog.ending : 1;
          const who = [["The machine collapses in a cascade of white light. The storm breaks over Meridian. You are no longer the fastest man alive \u2014 but the Fastest Man Alive is not a number. It's a choice.", "ENDING: THE FIELD CLOSED"], ["The Engine hums, tamed. Dr. Cross and Marcus Reed watch the readings from the Nexus. The city has its hero \u2014 and its guardian against what might come next.", "ENDING: THE GUARDIAN"], ["You press your hand to the Engine and run backwards through time. The lightning never strikes. The reactor never explodes. A technician named " + ME() + " goes to work \u2014 and nobody remembers " + ALIAS() + ". Except one runner in violet, waving from a rooftop.", "ENDING: THE UNWRITTEN"]][e];
          return [["fn", () => {
            Snd.music("triumph");
          }], say("", who[0], "#ffe"), ["title", who[1], "", 4e3], ["fn", () => {
            World.stormLock = false;
            World.setWeather(0, true);
            World.setTime(6.2);
            World.setDimension("city");
            if (e === 0) {
              G.prog.postSpeed = 0;
            }
          }], ["fade", true, 1.2]];
        }),
        S.custom({ text: "", enter() {
          this.fin = false;
          Player.teleport(World.pois.overlook.pos.clone().add(v3(0, 1, 0)), 0);
          Cut.begin();
          Cam.override = { pos: Player.pos.clone().add(v3(5, 2.5, 8)), look: Player.pos.clone().add(v3(0, 1.4, 0)) };
          UI.fade(false, 2);
          Snd.sfx("levelup");
          Timers.after(1, () => {
            FX.burst(Player.pos.clone().add(v3(0, 1, 0)), new C3(G.prog.app.lightning).getHex(), 40, 8, 0.25, 0.8);
          });
          Timers.after(5, () => {
            Cut.end();
            UI.credits(true);
            this.fin = true;
          }, true);
        }, update() {
          return this.fin;
        } })
      ];
    }
  });
  (function() {
    Object.assign(COL, { nina: "#ffb0e0", dray: "#e8a060", kid: "#9ff" });
    const LT = (base, id, o) => {
      const b = BOSS_DEFS[base];
      BOSS_DEFS[id] = Object.assign({}, b, o, { app: Object.assign({}, b.app, o.app || {}) });
    };
    LT("overload", "volt", { name: "VOLT", title: "Core Courier", hp: 520, scale: 1.15, col: "#ffd23a", speed: 5.8, app: { c1: "#3a3010", c2: "#ffd23a", mask: 3, lightning: "#ffe06a", eyeGlow: "#ffe06a", emblem: 0 } });
    LT("overload", "pulse", { name: "PULSE", title: "Grid Breaker", hp: 640, scale: 1.2, col: "#7affc8", speed: 6, app: { c1: "#0a3a30", c2: "#7affc8", mask: 5, lightning: "#7affc8", eyeGlow: "#7affc8", emblem: 4 }, immune: ["lightning", "storm"] });
    LT("frostbite", "icicle", { name: "ICICLE", title: "Cold Chain Enforcer", hp: 560, scale: 1.05, col: "#cfeeff", app: { c1: "#223a50", c2: "#dff6ff", mask: 4, emblem: 4 } });
    LT("rupture", "wrecker", { name: "WRECKER", title: "Dockyard Demolisher", hp: 700, scale: 1.45, col: "#ff8a3a", app: { c1: "#3a2010", c2: "#ff8a3a", mask: 4, emblem: 6 } });
    LT("mirage", "echo", { name: "ECHO", title: "Voice of the Syndicate", hp: 520, col: "#ff9ae8", app: { c1: "#3a1a3a", c2: "#ff9ae8", mask: 1, emblem: 5 } });
    LT("deadlock", "slipstream", { name: "SLIPSTREAM", title: "Rogue Racer", hp: 620, scale: 1.05, col: "#5aaaff", speed: 9, app: { c1: "#10243a", c2: "#5aaaff", mask: 3, lightning: "#8acaff", eyeGlow: "#8acaff", emblem: 3 } });
    LT("gravitas", "hex", { name: "HEX", title: "Gravity Witch", hp: 760, scale: 1.3, col: "#ff6ae0", app: { c1: "#2a0a2a", c2: "#ff6ae0", mask: 2, lightning: "#ff8ae8", eyeGlow: "#ff8ae8", emblem: 7 } });
    Object.assign(NPC_APPS, { nina: { name: "Nina Okafor", skin: 5, body: 0, height: 0.35, hair: 6, hairColor: "#120a06", outfit: 2, outfitCol: "#8a2a4a", bottomCol: "#1c1c24", facial: 0, face: 2 } });
    const _dp = {};
    const DPt = (dist, n = 0) => {
      if (!_dp[dist]) {
        const l2 = [];
        for (let i = 1; i < NB - 1; i++) for (let j = 1; j < NB - 1; j++) if (districtOf(i, j) === dist) l2.push([i, j]);
        _dp[dist] = l2;
      }
      const l = _dp[dist];
      const c = l[(n * 7 + 3) % l.length];
      return GP(bc(c[0]) - 60, bc(c[1]) - 60);
    };
    const city = (time, wx, storm) => function() {
      if (G.interior) World.exitInterior();
      G.noOutfit = false;
      Player.setHero(true, true);
      Missions.noChange = false;
      Missions.lockDoors = false;
      World.freezeTime = false;
      World.stormLock = !!storm;
      World.setTime(time);
      World.setWeather(wx, true);
      if (G.dimension !== "city") World.setDimension("city");
    };
    const cs = (list) => S.cut(typeof list === "function" ? list : () => list);
    const ob = /* @__PURE__ */ (() => {
      let last = "";
      return (t, d) => {
        const k = t + d;
        if (k !== last) {
          last = k;
          UI.objective(t, d);
        }
      };
    })();
    const site = (title, at, squad, useLabel, o = {}) => ({ text: title, desc: o.desc || "Clear the guards, then secure the objective", enter() {
      this.p = at();
      this.g = "s" + Math.random();
      this.done = false;
      this.fin = false;
      this.item = null;
      G.waypoints = [{ pos: this.p, color: "#ffd23a" }];
      this.spawned = false;
    }, update() {
      const d = Math.hypot(Player.pos.x - this.p.x, Player.pos.z - this.p.z);
      if (!this.spawned && d < 70) {
        this.spawned = true;
        for (const s of squad) for (let k = 0; k < (s[3] || 1); k++) {
          const q = this.p.clone().add(v3(s[1] + rnd(-4, 4), 0, s[2] + rnd(-4, 4)));
          q.y = groundHeight(q.x, q.z);
          Foes.spawn(s[0], q, { group: this.g, aware: true });
        }
        UI.feed("Hostiles at the objective");
      }
      if (this.spawned && !this.item && Foes.countAlive(this.g) === 0) {
        const self = this;
        this.item = addI({ pos: this.p.clone().add(v3(0, 1, 0)), label: useLabel, radius: 4, my: 2, onUse: (it) => {
          Interact.remove(it);
          FX.ring(self.p, 6741503, 10, 0.6);
          if (o.onUse) o.onUse(self);
          self.fin = true;
        } });
        G.waypoints = [{ pos: this.p, color: "#7fff7f" }];
        ob(title, "Interact with the objective");
      }
      return this.fin;
    }, exit() {
      G.waypoints = [];
      Foes.clear(this.g);
    } });
    const rescue = (title, at, n, o = {}) => ({ text: title, desc: o.desc || "Reach each civilian and pull them to safety", enter() {
      const b = this.base = at();
      this.saved = 0;
      this.t = o.time || 0;
      this.fx = [];
      for (let i = 0; i < n; i++) {
        const p = b.clone().add(v3(rnd(-12, 12), 0, rnd(-12, 12)));
        p.y = groundHeight(p.x, p.z);
        const c = NPCs.civilian(p, "help", { tag: "m" });
        addI({ pos: p.clone().add(v3(0, 1, 0)), label: o.label || "Rescue civilian", radius: 3, my: 2, onUse: (it) => {
          Interact.remove(it);
          c.mode = "flee";
          c.fleeFrom = b.clone();
          c.flee = 8;
          c.locked = false;
          this.saved++;
          G.stats.saved = (G.stats.saved || 0) + 1;
          Prog.addXP(25, p.clone().add(v3(0, 2, 0)));
          UI.objective(title, this.saved + "/" + n + " rescued");
        } });
      }
      if (o.fire) for (let i = 0; i < 4; i++) this.fx.push(FX.fireAt(b.clone().add(v3(rnd(-12, 12), 0, rnd(-12, 12))), 1.6));
      G.waypoints = [{ pos: b, color: "#4ad8ff" }];
      if (this.t) Missions.timerFn = () => Math.max(0, Math.ceil(this.t)) + "s";
    }, update(dt) {
      if (this.t) {
        this.t -= dt;
        if (this.t <= 0) {
          Rep.add(-1, "Civilians lost");
          UI.toast("TOO SLOW", "Not everyone made it out", "bad");
          return true;
        }
      }
      return this.saved >= n;
    }, exit() {
      Missions.timerFn = null;
      UI.timer(null);
      G.waypoints = [];
      this.fx.forEach((f) => f.on = false);
      NPCs.clearTag("m");
    } });
    const hold = (title, at, secs, squads, o = {}) => ({ text: title, desc: o.desc || "Stay inside the marked zone and hold out", enter() {
      this.p = at();
      this.t = secs;
      this.g = "h" + Math.random();
      this.sp = 3;
      this.pulse = 0;
      G.waypoints = [{ pos: this.p, color: "#ffd23a" }];
    }, update(dt) {
      const inz = Math.hypot(Player.pos.x - this.p.x, Player.pos.z - this.p.z) < (o.r || 30);
      if (inz) this.t -= dt;
      this.pulse -= dt;
      if (this.pulse <= 0) {
        this.pulse = 1.6;
        FX.ring(this.p, inz ? 6750105 : 16734794, o.r || 30, 0.7);
      }
      this.sp -= dt;
      if (this.sp <= 0 && Foes.countAlive(this.g) < (o.max || 9)) {
        this.sp = o.every || 10;
        for (const s of pick(squads)) for (let k = 0; k < (s[1] || 1); k++) {
          const a = rnd(0, TAU), r = rnd(30, 42);
          const q = this.p.clone().add(v3(Math.cos(a) * r, 0, Math.sin(a) * r));
          q.y = groundHeight(q.x, q.z);
          Foes.spawn(s[0], q, { group: this.g, aware: true });
        }
      }
      ob(title, inz ? "Hold the zone: " + Math.ceil(this.t) + "s" : "Return to the zone!");
      return this.t <= 0;
    }, exit() {
      Foes.clear(this.g);
      G.waypoints = [];
    } });
    const clues = (title, pts, texts) => ({ text: title, desc: "Scan each marked location (0/" + pts.length + ")", enter() {
      this.n = 0;
      const P = pts();
      P.forEach((p, i) => {
        addI({ pos: p.clone().add(v3(0, 1, 0)), label: "Scan evidence", radius: 3.5, my: 2, onUse: (it) => {
          Interact.remove(it);
          this.n++;
          G.waypoints = G.waypoints.filter((w) => w.pos !== p);
          FX.ring(p, 6741503, 8, 0.6);
          UI.objective(title, "Scan each marked location (" + this.n + "/" + P.length + ")");
          UI.toast("CLUE FOUND", texts[i % texts.length], "info");
          Prog.addXP(30, p.clone().add(v3(0, 2, 0)));
        } });
      });
      G.waypoints = P.map((p) => ({ pos: p, color: "#ffd23a" }));
    }, update() {
      return this.n >= pts().length;
    }, exit() {
      G.waypoints = [];
    } });
    const raceStep = (name, kind, pts, limit) => ({ text: name, desc: "Pass every ring before time runs out", enter() {
      this.fin = false;
      const self = this;
      this.r = { id: "x" + Math.random().toString(36).slice(2), name, kind, pts: pts.map((p) => p.clone()), limit, onFinish() {
        self.fin = true;
      }, onFail() {
        UI.toast("RETRY", "Restarting the run\u2026", "info");
        Timers.after(1.5, () => {
          if (Missions.step === self && !self.fin) Races.start(self.r);
        });
      } };
      Races.start(this.r);
    }, update() {
      return this.fin;
    }, exit() {
      Races.stop();
    } });
    const convoy = (title, at, n, speed, limit) => ({ text: title, desc: "Ram, throw or wreck every target vehicle", enter() {
      const p = at();
      this.cars = [];
      for (let i = 0; i < n; i++) this.cars.push(chaseCar(p.clone().add(v3((i - n / 2) * 24, 0, i % 2 * 40 - 20)), speed + i * 2));
      this.t = 0;
    }, update(dt) {
      this.t += dt;
      G.waypoints = this.cars.filter((c) => !c.thrown && c.wreck <= 0).map((c) => ({ pos: c.pos, color: "#ff5a4a" }));
      if (this.t > (limit || 150)) {
        this.cars.forEach((c) => c.removed = true);
        return true;
      }
      return this.cars.every((c) => c.thrown || c.wreck > 0 || c.hp <= 0);
    }, exit() {
      this.cars.forEach((c) => {
        c.persistent = false;
        c.mode = "normal";
      });
      G.waypoints = [];
    } });
    const loopPts = (cx, cz, r, k) => {
      const a = [];
      for (let i = 0; i <= k; i++) {
        const t = i % k / k * TAU;
        a.push(GP(Math.round((cx + Math.cos(t) * r) / 120) * 120, Math.round((cz + Math.sin(t) * r) / 120) * 120));
      }
      return a;
    };
    const stmt = (flagKey, title, opts) => ({ text: title, quiet: true, enter() {
      this.fin = false;
      UI.choice(title, opts.map((o) => ({ label: o[0], desc: o[1] })), (i) => {
        G.prog.choices[flagKey] = i;
        const o = opts[i];
        if (o[2]) o[2]();
        this.fin = true;
        G.state = "play";
      });
    }, update() {
      return this.fin;
    } });
    const def = (afterTitle, d) => {
      const i = Missions.defs.findIndex((x) => x.title === afterTitle);
      if (i < 0) {
        Missions.defs.push(d);
        return;
      }
      Missions.defs.splice(i + 1, 0, d);
    };
    const lt = (id, at, o = {}) => S.boss(id, at, Object.assign({ desc: "A lieutenant of the syndicate \u2014 study the telegraphs." }, o));
    def("A Hero Is Born", {
      title: "Rookie Season",
      desc: "Three districts, three crises. Meridian is watching the new hero.",
      xp: 480,
      rep: 6,
      news: ["THE BLUR KEEPS SHOWING UP", "Citizens in three districts report the same red streak stopping crimes within minutes of each other."],
      setup: city(16, 0),
      steps() {
        return [
          cs(() => [say("Det. Maya Torres", '(radio) "Okay, hero. Three calls, three districts, all at once. Think of it as an audition."', COL.maya), say("Marcus Reed", '(radio) "Cross says your stamina will keep up \u2014 barely. Stay hydrated. I mean it."', COL.marcus)]),
          waves("Old Meridian: break up the protection racket", [[["thug", 0, 0, 4]], [["thug", 0, 0, 3], ["gangster", 8, 6, 2]]], { at: () => DPt("old", 1) }),
          rescue("Foundry Row: warehouse fire", () => DPt("industrial", 2), 5, { fire: true, time: 100, desc: "Get everyone out before the roof comes down" }),
          waves("Harbor: stop the dock ambush", [[["gangster", 0, 0, 4]], [["merc", 0, 0, 2], ["gangster", 8, 6, 2]]], { at: () => DPt("harbor", 1) }),
          cs(() => [say("Nina Okafor", '"Excuse me! Nina Okafor, Meridian Ledger \u2014 is that really you? Who are you? Why are you doing this?"', COL.nina)]),
          stmt("a1", "HOW DO YOU ANSWER?", [['"Someone who can help."', "Humble and warm. Citizens warm to you.", () => Rep.add(2, "Good press")], ['"Ask the police."', "Mysterious. The press digs deeper.", () => {
          }], [`"I'm the one who got hit by the lightning."`, "Honest, and a little reckless.", () => {
            Rep.add(1);
            G.prog.trust = clamp(G.prog.trust - 2, 0, 100);
          }]]),
          waves("Downtown: the crew regroups", [[["thug", 0, 0, 5]], [["enhanced", 0, 0, 1], ["thug", 6, 6, 2]]], { at: () => DPt("downtown", 2) }),
          cs(() => [say("Det. Maya Torres", `(radio) "That's three out of three. The mayor wants to meet the Blur. Don't worry \u2014 I told her you're shy."`, COL.maya), say(ALIAS(), `"Tell her I'm busy."`, COL.player)])
        ];
      }
    });
    def("Rookie Season", {
      title: "The Courier War",
      desc: "Stolen Horizon cores are moving by drone and van. Cut the supply line.",
      xp: 560,
      rep: 4,
      news: ["SUPPLY LINE SEVERED", "A drone-courier network moving stolen power cores was dismantled overnight."],
      setup: city(11, 0),
      steps() {
        return [
          cs(() => [say("Marcus Reed", `(radio) "I've tracked the stolen cores. They're being moved by drone relay and delivery vans. If you're fast enough to catch the relay \u2014 we can trace it home."`, COL.marcus), say(ALIAS(), '"Fast enough is kind of my thing."', COL.player)]),
          raceStep("Catch the drone relay", "Pursuit", loopPts(0, 0, 360, 6), 56),
          waves("Shoot down the courier drones", [[["drone", 0, 0, 5]], [["drone", 0, 0, 4], ["gangster", 10, 8, 3]]], { at: () => DPt("downtown", 4) }),
          convoy("Stop the courier vans", () => PO("plaza", 0, 30), 3, 28, 150),
          S.goto(() => DPt("harbor", 3), "Follow the trail to the depot", { r: 30, desc: "Harbor District depot" }),
          cs(() => [say("Volt", '"Courier. Collector. Customer service. I handle it all \u2014 and I do not take returns."', "#ffd23a"), say(ALIAS(), `"Then I'll leave a complaint."`, COL.player)]),
          lt("volt", () => DPt("harbor", 3), { desc: "Volt is conductive \u2014 avoid pooled water and use melee when he's charged." }),
          cs(() => [say("Marcus Reed", `(radio) "The depot ledger names a buyer: Dray. Runs a crew called the Halcyons. I'll start digging."`, COL.marcus)])
        ];
      }
    });
    def("City Under Siege", {
      title: "Blackout",
      desc: "Overload's cores power a crew that's about to black out the city. Shut them down.",
      xp: 700,
      rep: 5,
      news: ["POWER RESTORED TO FOUNDRY ROW", "The Halcyon crew's stolen generators were seized by a masked hero."],
      setup: city(22, 1),
      steps() {
        return [
          cs(() => [say("Dr. Elena Cross", `"Those cores aren't stable. If they're wired into the grid, one bad surge and half the city goes dark."`, COL.cross), say("Det. Maya Torres", `(radio) "A man named Dray is bragging about it on the crew's radio. Four generators, four crews. I can't send my people in there."`, COL.maya)]),
          site("Foundry generator (1/4)", () => DPt("industrial", 0), [["thug", 0, 0, 3], ["gangster", 8, 4, 2]], "Overload the generator"),
          site("Foundry generator (2/4)", () => DPt("industrial", 3), [["gangster", 0, 0, 3], ["merc", 8, 4, 1]], "Overload the generator"),
          site("Foundry generator (3/4)", () => DPt("industrial", 5), [["merc", 0, 0, 2], ["shield", 8, 4, 1], ["gangster", -6, 3, 2]], "Overload the generator"),
          site("Foundry generator (4/4)", () => DPt("industrial", 7), [["shield", 0, 0, 2], ["merc", 8, 4, 2], ["enhanced", -8, 3, 1]], "Overload the generator"),
          hold("Defend the substation while Marcus reroutes power", () => PO("substation", 0, 6), 50, [[["drone", 4]], [["gangster", 4]], [["merc", 2], ["thug", 2]]], { r: 32, every: 8 }),
          cs(() => [say("Pulse", `"You flipped my switches. Do you know how long I've waited for the lights to go out?"`, "#7affc8"), say(ALIAS(), '"Dark is overrated."', COL.player)]),
          lt("pulse", () => PO("substation", 0, 6), { desc: "Pulse emits arcing waves \u2014 time your dodges between discharges." }),
          cs(() => [say("Marcus Reed", `(radio) "Grid's stable. Meridian says thanks \u2014 and I say don't do that to me again."`, COL.marcus)])
        ];
      }
    });
    def("The Man in Violet", {
      title: "Press Conference",
      desc: "A rally at Founders Plaza becomes a hostage crisis. The Halcyons want a spotlight.",
      xp: 820,
      rep: 5,
      news: ["HOSTAGES FREED AT FOUNDERS PLAZA", "Echo, the Halcyons' spokesperson, was apprehended after a plaza standoff."],
      setup: city(13, 0),
      steps() {
        return [
          cs(() => [say("Nina Okafor", `(phone) "It's Nina. I got your number from a pigeon. Founders Plaza \u2014 masked gunmen took the mayor's rally. They're streaming it."`, COL.nina), say("Det. Maya Torres", '(radio) "Confirmed. Nobody gets in or out. ' + ALIAS() + ' \u2014 hostages first."', COL.maya)]),
          S.goto(() => PO("plaza", 0, 50), "Reach Founders Plaza", { r: 40 }),
          waves("Neutralise the hostage-takers", [[["thug", 0, 0, 4], ["gangster", 10, 4, 3]], [["merc", 0, 0, 3], ["shield", 8, 4, 2]]], { at: () => PO("plaza", 0, 0) }),
          rescue("Free the hostages", () => PO("plaza", 0, 0), 6, { desc: "Pull each hostage out of the crossfire" }),
          cs(() => [say("Echo", `(from the stage) "Meridian! Your hero is late \u2014 but let's give them a round of applause. Tell them how fast the truth is, hero."`, "#ff9ae8"), say(ALIAS(), '"Fast enough."', COL.player)]),
          lt("echo", () => PO("plaza", 0, 0), { desc: "Echo creates decoys. Hit the real one \u2014 it casts the shadow." }),
          stmt("a4", "THE CAMERAS ARE ROLLING", [['"The city is safe. Go home."', "Calm and steady.", () => Rep.add(3, "Spoke to the city")], ['"Horizon built this. Ask Vale."', "Confrontational \u2014 it will stir things up.", () => {
            G.prog.trust = clamp(G.prog.trust - 3, 0, 100);
            Rep.add(1);
          }], ["Say nothing and vanish.", "The mystery grows.", () => {
          }]]),
          cs(() => [say("Nina Okafor", `"Off the record? That was the best thing I've ever filmed. On the record \u2014 I'm going to need a better name than \u2018the Blur\u2019."`, COL.nina)])
        ];
      }
    });
    def("Breaking Point", {
      title: "Smuggler's Tide",
      desc: "The Halcyons are shipping stolen tech out of the docks tonight.",
      xp: 940,
      rep: 4,
      news: ["DOCKSIDE RAID", "Stolen Horizon equipment recovered after a night-time clash at the Meridian docks."],
      setup: city(23, 1),
      steps() {
        return [
          cs(() => [say("Marcus Reed", `(radio) "Manifest says a freighter leaves at midnight. The crates aren't machinery \u2014 they're cores. Thousands of them."`, COL.marcus), say("Det. Maya Torres", `(radio) "Dray is on that ship. He's been a ghost for years. Don't let him sail."`, COL.maya)]),
          S.goto(() => PO("docks", 0, 40), "Reach the dock gates", { r: 40 }),
          waves("Clear the container yard", [[["gangster", 0, 0, 4], ["thug", 8, 4, 3]], [["merc", 0, 0, 3], ["scientist", 10, 4, 2]], [["shield", 0, 0, 2], ["merc", 8, 4, 2], ["enhanced", -8, 4, 1]]], { at: () => PO("docks", 0, 0) }),
          clues("Find the shipping manifest", () => [PO("docks", 30, 10), PO("docks", -30, -10), PO("docks", 0, -35)], ["Crate labelled in Horizon's typeface.", "A chain of custody ending in a foundation account.", "Dray's signature on the bill of lading."]),
          convoy("Stop the loader trucks", () => PO("docks", 0, 60), 3, 26, 140),
          cs(() => [say("Wrecker", `"Dray pays me to break things. Right now, that's you."`, "#ff8a3a")]),
          lt("wrecker", () => PO("docks", 0, 0), { desc: "Wrecker slams the ground \u2014 jump the shockwaves and punish the recovery." }),
          rescue("Free the trapped dockworkers", () => PO("docks", 30, 0), 4, { fire: true, time: 80 }),
          cs(() => [say("Dray", `(radio) "Clever. You're not the first hero I've buried, you know. You're just the fastest."`, COL.dray), say(ALIAS(), `"Then I'll see you before you finish that sentence."`, COL.player)])
        ];
      }
    });
    def("Fractured Time", {
      title: "Cold Case",
      desc: "Maya has a case file she never closed. Time to open it.",
      xp: 1e3,
      rep: 4,
      news: ["FIFTEEN-YEAR-OLD CASE REOPENED", "Evidence from a cold case implicates the Halcyon syndicate's founder."],
      setup: city(18, 0),
      steps() {
        return [
          cs(() => [say("Det. Maya Torres", `"Fifteen years ago my brother vanished near the old foundry. Dray's crew did it \u2014 I know it. Now I have a hero who can run a lead down in an afternoon."`, COL.maya), say(ALIAS(), '"Where do we start?"', COL.player), say("Det. Maya Torres", '"Four places. He kept ledgers. Be careful \u2014 people still protect them."', COL.maya)]),
          clues("Gather evidence across the city", () => [DPt("old", 2), DPt("heights", 1), DPt("park", 3), DPt("downtown", 5)], ["A ledger page, ink faded but legible.", "A photograph from the foundry \u2014 five people, one circled.", "A key to a locker that no longer exists.", `A note in Dray's handwriting: "Keep the girl quiet."`]),
          waves("Ambush: someone tipped them off", [[["thug", 0, 0, 5], ["gangster", 8, 4, 3]], [["merc", 0, 0, 3], ["enhanced", 8, 4, 1]]], { at: () => DPt("old", 2) }),
          cs(() => [say("Icicle", `"Maya Torres. You came all this way for answers? I'm the answer."`, "#cfeeff"), say("Det. Maya Torres", `(radio) "He's one of Dray's old crew. He knows. Take him alive."`, COL.maya)]),
          lt("icicle", () => DPt("old", 2), { desc: "Icicle freezes the ground \u2014 keep moving and strike between dashes." }),
          cs(() => [say("Icicle", `"Your brother was an accident, detective. Dray wasn't even there. You're chasing the wrong man."`, "#cfeeff"), say("Det. Maya Torres", '"\u2026Then who?"', COL.maya)])
        ];
      }
    });
    def("The Betrayal", {
      title: "Safehouses",
      desc: "Strike teams are hunting the rest of the Nexus crew. Reach them first.",
      xp: 1100,
      rep: 4,
      news: ["NEXUS CREW SAFE", "Three secret safehouses were attacked simultaneously. All residents were evacuated."],
      setup: city(2, 1),
      steps() {
        return [
          cs(() => [say("Marcus Reed", `(radio, panting) "They're at the safehouses \u2014 Cross's old team. Three locations. I can reach one. You have to get the other two."`, COL.marcus), say("Det. Maya Torres", `(radio) "I'll take Marcus. Run, ` + ALIAS() + '."', COL.maya)]),
          site("Safehouse Alpha", () => DPt("old", 5), [["merc", 0, 0, 3], ["gangster", 8, 4, 2]], "Open the safehouse door"),
          rescue("Evacuate Alpha's residents", () => DPt("old", 5), 3, { time: 70, desc: "Strike team inbound \u2014 move fast" }),
          site("Safehouse Bravo", () => DPt("heights", 4), [["shield", 0, 0, 2], ["merc", 8, 4, 2]], "Open the safehouse door"),
          rescue("Evacuate Bravo's residents", () => DPt("heights", 4), 3, { time: 70 }),
          cs(() => [say("Hex", '"The gravity of a situation, hero. It pulls everything down."', "#ff6ae0"), say(ALIAS(), '"Not everything."', COL.player)]),
          lt("hex", () => DPt("heights", 4), { desc: "Hex creates gravity wells. Keep your distance from the dark spheres." }),
          cs(() => [say("Marcus Reed", `(radio) "Everyone's out. All of them. Cross's team is safe. Come home."`, COL.marcus)])
        ];
      }
    });
    def("The Speedster War", {
      title: "Grand Prix",
      desc: "An underground race decides who runs the Velocity Field. Win it.",
      xp: 1200,
      rep: 5,
      news: ["UNDERGROUND SPEEDSTER RACE", "A high-speed street race tore across Meridian before dawn. The winner was a masked hero."],
      setup: city(4.5, 0),
      steps() {
        return [
          cs(() => [say("Slipstream", `(broadcast) "Meridian. I'm calling it. The Grand Prix. Three legs, one winner. The loser stays out of the Field for good. Hero \u2014 you in?"`, "#5aaaff"), say(ALIAS(), `"I'm in."`, COL.player)]),
          raceStep("Leg 1: Downtown Dash", "Street Race", loopPts(0, 0, 480, 6), 60),
          raceStep("Leg 2: Harbor Sprint", "Street Race", [GP(1080, 1200), GP(840, 1320), GP(600, 1200), GP(360, 1320), GP(120, 1200)], 52),
          waves("Rivals attack between legs", [[["speedster", 0, 0, 2]], [["speedster", 0, 0, 2], ["enhanced", 8, 4, 1]]], { at: () => DPt("downtown", 6) }),
          raceStep("Leg 3: The Old Meridian Circuit", "Time Trial", [GP(-840, 480), GP(-840, 840), GP(-480, 840), GP(-480, 480), GP(-840, 480)], 44),
          cs(() => [say("Slipstream", `"Not bad. Not good enough, though. Let's settle it properly."`, "#5aaaff")]),
          lt("slipstream", () => DPt("old", 6), { desc: "Slipstream blinks and dashes. Stay close and counter his dashes." }),
          cs(() => [say("Slipstream", '"\u2026Fast. Really fast. The Field is yours, for now."', "#5aaaff")])
        ];
      }
    });
    def("The Last Tomorrow", {
      title: "Echoes of Tomorrow",
      desc: "Fragments of the dead future leak into the present. Seal them.",
      xp: 1300,
      rep: 4,
      news: ["TIME-LIKE ANOMALIES REPORTED", "Residents describe sudden bursts of ruined streets and silent skies before the city snaps back to normal."],
      setup: city(19, 2, true),
      steps() {
        return [
          cs(() => [say("Dr. Elena Cross", `"The Null's future is bleeding into our timeline. Small tears \u2014 echoes. Each one will spawn the same kind of horrors you saw there."`, COL.cross), say(ALIAS(), '"How many?"', COL.player), say("Dr. Elena Cross", `"Three. Maybe four. I'll mark them."`, COL.cross)]),
          site("Seal the first tear", () => DPt("downtown", 7), [["speedster", 0, 0, 2], ["enhanced", 8, 4, 1]], "Seal the tear", { desc: "Break the hostile echo to reach the tear" }),
          site("Seal the second tear", () => DPt("harbor", 5), [["enhanced", 0, 0, 2], ["merc", 8, 4, 2], ["speedster", -8, 4, 1]], "Seal the tear"),
          site("Seal the third tear", () => DPt("heights", 6), [["speedster", 0, 0, 2], ["enhanced", 8, 4, 2], ["shield", -8, 4, 2]], "Seal the tear"),
          hold("Hold the line against the Echo surge", () => PO("overlook", 0, 0), 55, [[["speedster", 2], ["drone", 2]], [["enhanced", 2], ["merc", 2]]], { r: 34, every: 9 }),
          cs(() => [say("Pulse", '"The future wants the lights off, hero. It always has."', "#7affc8")]),
          lt("pulse", () => PO("overlook", 0, 0), { hpMul: 1.15, desc: "He's stronger than when you last met \u2014 and so are you." }),
          cs(() => [say("Dr. Elena Cross", '"The tears are sealed. For now. The Architect is rewriting something bigger."', COL.cross)])
        ];
      }
    });
    def("Into the Velocity Field", {
      title: "Pressure Points",
      desc: "The Architect's influence is breaking the city's infrastructure. Reinforce the pressure points.",
      xp: 1450,
      rep: 4,
      news: ["INFRASTRUCTURE CRISIS AVERTED", "Four city-wide systems were stabilised during a storm by Meridian's fastest responder."],
      setup: city(21, 1, true),
      steps() {
        return [
          cs(() => [say("Marcus Reed", `(radio) "The Architect's pushing on the weakest points of the city: water, power, bridges, the monorail. Four sites. Stabilise each or the whole thing cascades."`, COL.marcus)]),
          site("Water main", () => DPt("old", 8), [["merc", 0, 0, 3], ["scientist", 8, 4, 2]], "Stabilise the pressure valve"),
          site("Power relay", () => DPt("industrial", 9), [["shield", 0, 0, 2], ["merc", 8, 4, 2], ["drone", -8, 4, 3]], "Stabilise the relay"),
          site("Bridge anchor", () => PO("bridge", 0, 30), [["enhanced", 0, 0, 2], ["merc", 8, 4, 2], ["speedster", -8, 4, 1]], "Reinforce the anchor"),
          site("Monorail junction", () => DPt("downtown", 9), [["enhanced", 0, 0, 2], ["shield", 8, 4, 2], ["scientist", -8, 4, 2]], "Stabilise the junction"),
          hold("Hold the cascade while Marcus rebalances the grid", () => PO("plaza", 0, 0), 60, [[["speedster", 2], ["enhanced", 1]], [["merc", 3], ["drone", 3]]], { r: 34, every: 9, max: 10 }),
          cs(() => [say("Wrecker", `"Dray pays double for a hero's head now. Hold still."`, "#ff8a3a")]),
          lt("wrecker", () => PO("plaza", 0, 0), { hpMul: 1.3, desc: "Wrecker is back and angrier. Same pattern \u2014 more of it." }),
          cs(() => [say("Dr. Elena Cross", `"All four systems are stable. You've bought us time. Use it."`, COL.cross)])
        ];
      }
    });
    def("Pressure Points", {
      title: "Eve of the Storm",
      desc: "The last night before the Architect makes his move. Evacuate, defend, and rematch the syndicate's best.",
      xp: 1600,
      rep: 5,
      news: ["CITY EVACUATION", "Meridian's districts were evacuated overnight as an unprecedented storm formed above Horizon Dynamics."],
      setup: city(0.5, 1, true),
      steps() {
        return [
          cs(() => [say("Det. Maya Torres", `(radio) "Evacuation order is in. Sixty thousand people. Half of them don't believe me."`, COL.maya), say("Marcus Reed", '(radio) "The storm is stacking over Horizon. Whatever the Architect wants, it happens tonight."', COL.marcus), say("Dr. Elena Cross", `"We'll get as many out as we can. ` + ALIAS() + ' \u2014 we need you everywhere."', COL.cross)]),
          rescue("Evacuate Old Meridian", () => DPt("old", 10), 5, { time: 90, fire: true }),
          rescue("Evacuate the Harbor", () => DPt("harbor", 9), 5, { time: 90 }),
          waves("Clear the Halcyons from the evacuation route", [[["merc", 0, 0, 3], ["gangster", 8, 4, 3]], [["shield", 0, 0, 2], ["enhanced", 8, 4, 2]], [["speedster", 0, 0, 2], ["enhanced", 8, 4, 1], ["merc", -8, 4, 2]]], { at: () => PO("plaza", 0, 40) }),
          hold("Defend the Nexus while the last convoy leaves", () => PO("nexus", 0, 30), 70, [[["merc", 3], ["gangster", 3]], [["enhanced", 2], ["shield", 2]], [["speedster", 2], ["drone", 3]]], { r: 34, every: 8, max: 11 }),
          cs(() => [say("Dray", `(radio) "I told you. Everyone gets buried eventually. Tonight it's you."`, COL.dray), say(ALIAS(), '"Show yourself."', COL.player)]),
          lt("volt", () => PO("nexus", 0, 30), { hpMul: 1.3, desc: "Volt returns with a stolen reactor core in his chest." }),
          lt("icicle", () => PO("nexus", 0, 30), { hpMul: 1.3, desc: "Icicle is back \u2014 freeze the field, then strike." }),
          cs(() => [say("Dray", `(radio, static) "\u2026Fine. Run, then. The Architect won't care about me or you."`, COL.dray), say("Dr. Elena Cross", `"It's time. The Engine is awake. Go."`, COL.cross)])
        ];
      }
    });
    const Trials = window.Trials = {
      active: false,
      i: 0,
      ids: ["overload", "frostbite", "gravitas", "mirage", "rupture", "deadlock", "null", "architect"],
      off: null,
      wait: 0,
      item: null,
      best: 0,
      start() {
        if (this.active) return;
        this.active = true;
        this.i = -1;
        this.wait = 4;
        Missions.noChange = true;
        Missions.trialsOn = true;
        Crimes.clear();
        UI.showBanner("VELOCITY TRIALS", "EIGHT FIGHTS. NO MERCY.", 3200);
        if (!this.off) this.off = Bus.on("bossDown", () => {
          if (this.active) {
            this.wait = 4;
            Prog.addXP(300 + this.i * 100, Player.pos.clone().add(v3(0, 2, 0)));
            Player.hp = Math.min(Player.maxHp, Player.hp + Player.maxHp * 0.5);
            UI.toast("TRIAL CLEARED", this.i + 1 + " / " + this.ids.length, "good");
          }
        });
      },
      stop() {
        this.active = false;
        Missions.noChange = false;
        Missions.trialsOn = false;
        Bosses.clear();
        G.waypoints = [];
        if (Missions.postgame) Missions.enterOpen();
      },
      update(dt) {
        if (!this.active) return;
        if (G.state !== "play") return;
        if (Player.downed || G.interior) return;
        if (this.wait <= 0 && this.i >= 0 && (!Bosses.cur || Bosses.cur.removed)) {
          this.i--;
          this.wait = 3;
        }
        if (this.wait > 0) {
          this.wait -= dt;
          ob("VELOCITY TRIALS", "Next trial in " + Math.ceil(this.wait) + "s");
          if (this.wait <= 0) {
            this.i++;
            if (this.i >= this.ids.length) {
              this.finish();
              return;
            }
            const id = this.ids[this.i];
            const p = PO("plaza", 0, 30);
            Player.teleport(p.clone().add(v3(0, 1, 40)), Math.PI);
            Bosses.spawn(id, p, { hpMul: 1.15 + this.i * 0.04 });
            ob("TRIAL " + (this.i + 1) + ": " + BOSS_DEFS[id].name, BOSS_DEFS[id].title);
            G.waypoints = [{ pos: p, color: "#ff3a3a" }];
          }
        }
      },
      finish() {
        this.active = false;
        Missions.noChange = false;
        Missions.trialsOn = false;
        G.prog.trialsDone = (G.prog.trialsDone || 0) + 1;
        G.prog.sp += 3;
        Prog.addXP(2500);
        UI.toast("TRIALS COMPLETE", "The Velocity Trials are yours. +3 skill points", "good");
        News.push("VELOCITY TRIALS CONQUERED", "The city's fastest hero has defeated every enhanced criminal in a row.");
        UI.showBanner("VELOCITY MASTER", "ALL TRIALS CLEARED", 4500);
        Missions.enterOpen();
      }
    };
    const _upd = Missions.update.bind(Missions);
    Missions.update = function(dt, raw) {
      _upd(dt, raw);
      Trials.update(dt);
    };
    let trialItem = null;
    const _enterOpen = Missions.enterOpen.bind(Missions);
    Missions.enterOpen = function() {
      _enterOpen();
      if (!trialItem && World.pois && World.pois.overlook) {
        const p = World.pois.overlook.pos.clone().add(v3(6, 1, 0));
        trialItem = Interact.add({ pos: p, label: "Begin the Velocity Trials", radius: 5, tag: "trial", my: 2, enabled: () => Missions.postgame && !Trials.active && !G.interior && G.dimension === "city" && !Cut.active, onUse: () => Trials.start() });
        trialItem.marker = Interact.beacon(p, 16742970);
        G.scene.add(trialItem.marker);
      }
    };
    const _reset = Missions.reset.bind(Missions);
    Missions.reset = function() {
      if (Trials.active) {
        Trials.active = false;
        Missions.noChange = false;
        Missions.trialsOn = false;
      }
      _reset();
    };
  })();
  const el = (tag, cls, html, parent) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== void 0) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const UI = {
    root: null,
    hud: null,
    el: {},
    toasts: [],
    mapImg: null,
    mapView: { x: 0, z: 0, zoom: 1, drag: false },
    panel: null,
    fadeEl: null,
    dlg: null,
    newsQ: [],
    hudOn: false,
    menuOn: false,
    zoneT: 0,
    lastPrompt: null,
    wpDist: 0,
    timerEl: null,
    init() {
      this.root = $("#ui");
      const R = this.root;
      this.fadeEl = el("div", "fade", "", R);
      this.bars = el("div", "cbars", "<div></div><div></div>", R);
      this.hud = el("div", "hud hidden", `
      <div class="hp-box"><div class="nameline"><b id="h-name">VELOCITY</b><span id="h-lvl">LV 1</span></div>
        <div class="bar hp"><i id="h-hp"></i><em id="h-hpt"></em></div><div class="bar en"><i id="h-en"></i></div><div class="bar xp"><i id="h-xp"></i></div>
        <div class="tierline" id="h-tier"></div></div>
      <div class="mm-box"><canvas id="mm" width="220" height="220"></canvas><div class="zone" id="h-zone"></div><div class="clock" id="h-clock"></div></div>
      <div class="obj" id="h-obj"><div class="ot" id="h-ot"></div><div class="od" id="h-od"></div></div>
      <div class="spd"><div class="sv" id="h-sv">0</div><div class="su" id="h-su">MPH</div><div class="sth"><i id="h-th"></i></div></div>
      <div class="abil" id="h-abil"></div><div class="prompt hidden" id="h-prompt"></div><div class="feed" id="h-feed"></div>
      <div class="boss hidden" id="h-boss"><div class="bn" id="h-bn"></div><div class="bbar"><i id="h-bhp"></i></div><div class="bph" id="h-bph"></div></div>
      <div class="timer hidden" id="h-timer"></div><div class="rep" id="h-rep"></div><div class="xhair hidden" id="h-xh"></div>`, R);
      this.toastBox = el("div", "toasts", "", R);
      this.newsBox = el("div", "news hidden", "", R);
      this.dlgBox = el("div", "dlg hidden", "", R);
      this.banner = el("div", "banner hidden", "", R);
      this.click = el("div", "clickplay hidden", "<div>CLICK TO CONTROL</div><small>ESC to pause \xB7 Hold the mouse inside the window for look control</small>", R);
      this.click.onclick = () => {
        Input.lock();
        this.click.classList.add("hidden");
      };
      this.ov = el("div", "overlay hidden", "", R);
      this.menuEl = el("div", "menu hidden", "", R);
      for (const id of ["h-name", "h-lvl", "h-hp", "h-hpt", "h-en", "h-xp", "h-tier", "h-zone", "h-clock", "h-ot", "h-od", "h-sv", "h-su", "h-th", "h-abil", "h-prompt", "h-feed", "h-boss", "h-bn", "h-bhp", "h-bph", "h-timer", "h-rep", "h-xh"]) this.el[id] = $("#" + id);
      this.mm = $("#mm").getContext("2d");
      this.buildMapImage();
      this.buildAbilBar();
      document.addEventListener("contextmenu", (e) => e.preventDefault());
      window.addEventListener("keydown", (e) => {
        if (G.state === "cutscene" || this.dlgOn) {
          if ((e.code === "Space" || e.code === "Enter" || e.code === "KeyE") && this.dlgOn) {
            e.preventDefault();
            this.dlgNext();
          }
        }
      });
      window.addEventListener("mousedown", () => {
        if (this.dlgOn && G.state === "cutscene") this.dlgNext();
      });
    },
    fatal(e) {
      document.body.insertAdjacentHTML("beforeend", '<pre style="position:fixed;left:0;right:0;bottom:0;max-height:40%;overflow:auto;background:#300d;color:#fcc;padding:10px;z-index:99999;font-size:12px">' + (e.stack || e) + "</pre>");
    },
    // ---------------- small helpers ----------------
    toast(title, sub, kind = "info") {
      const t = el("div", "toast " + kind, `<b>${title}</b>${sub ? "<span>" + sub + "</span>" : ""}`, this.toastBox);
      setTimeout(() => t.classList.add("out"), 3400);
      setTimeout(() => t.remove(), 3900);
      while (this.toastBox.children.length > 4) this.toastBox.firstChild.remove();
    },
    feed(txt) {
      const f = this.el["h-feed"];
      if (!f) return;
      const d = el("div", "", txt, f);
      setTimeout(() => d.remove(), 4200);
      while (f.children.length > 5) f.firstChild.remove();
    },
    news(head, body) {
      this.newsQ.push({ head, body });
      if (!this.newsOn) this.nextNews();
    },
    nextNews() {
      const n = this.newsQ.shift();
      if (!n) {
        this.newsOn = false;
        this.newsBox.classList.add("hidden");
        return;
      }
      this.newsOn = true;
      this.newsBox.classList.remove("hidden");
      this.newsBox.innerHTML = `<span class="nl">MERIDIAN NEWS</span><b>${n.head}</b> ${n.body || ""}`;
      setTimeout(() => this.nextNews(), 7e3);
    },
    prompt(label, key) {
      const p = this.el["h-prompt"];
      if (!p) return;
      if (!label) {
        if (this.lastPrompt) {
          p.classList.add("hidden");
          this.lastPrompt = null;
        }
        return;
      }
      if (label !== this.lastPrompt) {
        this.lastPrompt = label;
        const k = (Settings.bind[key || "interact"] || ["E"])[0].replace("Key", "").replace("Digit", "");
        p.innerHTML = `<kbd>${k}</kbd> ${label}`;
        p.classList.remove("hidden");
      }
    },
    zone(name) {
      this.zoneName = name;
    },
    fade(toBlack, dur = 0.6) {
      const f = this.fadeEl;
      f.style.transitionDuration = dur + "s";
      f.style.opacity = toBlack ? 1 : 0;
      return new Promise((r) => setTimeout(r, dur * 1e3));
    },
    cinema(on) {
      this.bars.classList.toggle("on", !!on);
      this.hud.classList.toggle("dim", !!on);
    },
    showBanner(title, sub, dur = 3200, cls = "") {
      this.banner.className = "banner " + cls;
      this.banner.innerHTML = `<h1>${title}</h1>${sub ? "<p>" + sub + "</p>" : ""}`;
      clearTimeout(this.bnT);
      this.bnT = setTimeout(() => this.banner.classList.add("hidden"), dur);
    },
    objective(title, desc) {
      this.el["h-ot"].textContent = title || "";
      this.el["h-od"].textContent = desc || "";
      this.el["h-ot"].parentElement.classList.toggle("hidden", !title);
    },
    timer(txt) {
      const t = this.el["h-timer"];
      if (txt == null) {
        t.classList.add("hidden");
        return;
      }
      t.classList.remove("hidden");
      t.textContent = txt;
    },
    bossBar(e) {
      const b = this.el["h-boss"];
      if (!b) return;
      if (!e) {
        b.classList.add("hidden");
        return;
      }
      b.classList.remove("hidden");
      this.el["h-bn"].innerHTML = e.name + " <small>" + (e.boss.def.title || "") + "</small>";
      this.el["h-bhp"].style.width = clamp(e.hp / e.maxHp * 100, 0, 100) + "%";
      this.el["h-bph"].textContent = e.boss.def.phases.map((x, i) => i <= e.boss.phase ? "\u25C6" : "\u25C7").join(" ");
    },
    xpBar() {
      const p = G.prog;
      this.el["h-xp"].style.width = clamp(p.xp / Prog.need(p.level) * 100, 0, 100) + "%";
      this.el["h-lvl"].textContent = "LV " + p.level + (p.sp > 0 ? " \xB7 " + p.sp + " SP" : "");
    },
    showHud(on) {
      this.hudOn = on;
      this.hud.classList.toggle("hidden", !on);
      if (on) {
        this.xpBar();
        this.buildAbilBar();
      }
    },
    clickToPlay(on) {
      this.click.classList.toggle("hidden", !on || /^(menu|creator)$/.test(G.state));
    },
    // ---------------- HUD update ----------------
    update(dt) {
      if (this.zoneT > 0) this.zoneT -= dt;
      const E = this.el;
      if (!this.hudOn) {
        if (this.menuOn) this.menuTick(dt);
        if (G.state === "creator") this.creatorTick(dt);
        return;
      }
      const P = Player, p = G.prog;
      E["h-name"].textContent = P.hero ? (p.app.alias || "VELOCITY").toUpperCase() : (p.app.name || "").toUpperCase();
      E["h-hp"].style.width = clamp(P.hp / P.maxHp * 100, 0, 100) + "%";
      E["h-hpt"].textContent = Math.ceil(P.hp);
      E["h-en"].style.width = clamp(P.en / P.maxEn * 100, 0, 100) + "%";
      const sl = P.speedLabel();
      E["h-sv"].textContent = sl.v;
      E["h-su"].textContent = sl.u;
      E["h-th"].style.width = P.throttle * 100 + "%";
      E["h-tier"].textContent = TIERS[p.tier].name.toUpperCase() + " \xB7 " + Rep.tierName().toUpperCase();
      E["h-sv"].style.color = P.speedN > 0.9 ? "#fff6a0" : "#fff";
      const hr = World.hour, hh = Math.floor(hr), mm = Math.floor(hr % 1 * 60);
      E["h-clock"].textContent = String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") + " \xB7 " + (World.weather > 0.6 ? "STORM" : World.weather > 0.25 ? "RAIN" : "CLEAR");
      E["h-zone"].textContent = this.zoneName || this.currentZone();
      E["h-xh"].classList.toggle("hidden", !(Cam.fp && G.state === "play"));
      this.abilTick();
      this.minimap();
      if (G.state === "play" && this.lastPrompt && G.state !== "play") this.prompt(null);
      const wp = Missions.waypoint && Missions.waypoint();
      if (wp) {
        this.wpDist = Math.hypot(wp.x - P.pos.x, wp.z - P.pos.z);
        E["h-od"].dataset.d = Math.round(this.wpDist) + " m";
      }
      E["h-rep"].textContent = "";
      if (G.boss) this.bossBar(G.boss);
    },
    currentZone() {
      if (G.interior) return Interiors.specs[G.interior].label;
      const d = DISTRICTS[districtOf(bidx(Player.pos.x), bidx(Player.pos.z))];
      return d ? d.name : "Meridian City";
    },
    buildAbilBar() {
      const b = this.el["h-abil"] || $("#h-abil");
      if (!b) return;
      b.innerHTML = "";
      this.abilEls = {};
      for (const a of ABILITIES) {
        if (!G.prog.abilities[a.id] || /^(wallrun|waterrun|speedpunch)$/.test(a.id)) continue;
        const k = (Settings.bind[a.key] || [""])[0].replace("Key", "").replace("Digit", "");
        const d = el("div", "ab", `<i></i><b>${k}</b><span>${a.name}</span>`, b);
        this.abilEls[a.id] = d;
      }
    },
    abilTick() {
      const n = Object.keys(G.prog.abilities).filter((k) => !/^(wallrun|waterrun|speedpunch)$/.test(k)).length;
      if (!this.abilEls || Object.keys(this.abilEls).length !== n) this.buildAbilBar();
      const CD = { lightning: 0.6, storm: 8, phase: 5, tornado: 12, clones: 8, mirage: 14, disarm: 6, rewind: 22 };
      for (const id in this.abilEls) {
        const d = this.abilEls[id];
        const c = Player.cd[id] || 0;
        const on = id === "vision" ? Player.vision : false;
        d.firstChild.style.height = (CD[id] ? clamp(c / CD[id], 0, 1) * 100 : 0) + "%";
        d.classList.toggle("on", on);
      }
    },
    // ---------------- minimap / map ----------------
    buildMapImage() {
      const S2 = 640, c = document.createElement("canvas");
      c.width = c.height = S2;
      const g = c.getContext("2d");
      const W = 2900;
      const k = S2 / W;
      const img = g.createImageData(S2, S2);
      const col = { downtown: [60, 70, 96], old: [92, 74, 62], industrial: [70, 68, 62], harbor: [58, 74, 88], heights: [84, 92, 78], park: [40, 74, 46], horizon: [50, 78, 100], water: [18, 40, 70] };
      for (let y = 0; y < S2; y++) for (let x = 0; x < S2; x++) {
        const wx = x / k - W / 2, wz = y / k - W / 2;
        let rgb;
        const bi = bidx(wx), bj = bidx(wz);
        const inRoad = Math.abs((wx % 120 + 120) % 120 - 60) > 60 - 12 || Math.abs((wz % 120 + 120) % 120 - 60) > 60 - 12;
        if (waterAt(wx, wz) && !onBridge(wx, wz)) rgb = col.water;
        else {
          const d = districtOf(bi, bj);
          rgb = col[d] || col.downtown;
          if (wx > PARK_RECT.x0 && wx < PARK_RECT.x1 && wz > PARK_RECT.z0 && wz < PARK_RECT.z1) rgb = col.park;
        }
        let m = inRoad && rgb !== col.water ? 1.9 : 1;
        const i = (y * S2 + x) * 4;
        img.data[i] = Math.min(255, rgb[0] * m * 0.9);
        img.data[i + 1] = Math.min(255, rgb[1] * m * 0.9);
        img.data[i + 2] = Math.min(255, rgb[2] * m * 0.9);
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      this.mapImg = c;
      this.mapK = k;
      this.mapW = W;
    },
    minimap() {
      const g = this.mm, S2 = 220, P = Player, k = 1.15, yaw = Cam.yaw;
      g.clearRect(0, 0, S2, S2);
      g.save();
      g.beginPath();
      g.arc(S2 / 2, S2 / 2, S2 / 2 - 2, 0, TAU);
      g.clip();
      g.fillStyle = "#05090f";
      g.fillRect(0, 0, S2, S2);
      g.translate(S2 / 2, S2 / 2);
      g.rotate(yaw);
      const sc = k * this.mapK * 1;
      const px = (P.pos.x + this.mapW / 2) * this.mapK, pz = (P.pos.z + this.mapW / 2) * this.mapK;
      if (!G.interior) {
        g.save();
        g.scale(k, k);
        g.drawImage(this.mapImg, -px, -pz);
        g.restore();
      }
      const dot = (x, z, c, r = 3) => {
        const dx = (x - P.pos.x) * this.mapK * k, dz = (z - P.pos.z) * this.mapK * k;
        if (dx * dx + dz * dz > 100 * 100) {
          const a = Math.atan2(dz, dx);
          g.fillStyle = c;
          g.beginPath();
          g.arc(Math.cos(a) * 98, Math.sin(a) * 98, r, 0, TAU);
          g.fill();
          return;
        }
        g.fillStyle = c;
        g.beginPath();
        g.arc(dx, dz, r, 0, TAU);
        g.fill();
      };
      if (!G.interior) {
        for (const k2 in World.pois) {
          const o = World.pois[k2];
          if (k2.startsWith("sub_")) continue;
          dot(o.pos.x, o.pos.z, "#7ad", 2.4);
        }
      }
      for (const e of G.enemies) if (!e.ko && e.aware) dot(e.pos.x, e.pos.z, "#f33", 3);
      for (const w of G.waypoints || []) dot(w.pos.x, w.pos.z, w.color || "#ffd23a", 5);
      if (G.userWP) dot(G.userWP.x, G.userWP.z, "#5f5", 5);
      g.restore();
      g.save();
      g.translate(S2 / 2, S2 / 2);
      g.rotate(yaw - P.yaw + Math.PI);
      g.fillStyle = "#fff";
      g.strokeStyle = "#000";
      g.beginPath();
      g.moveTo(0, -9);
      g.lineTo(6, 7);
      g.lineTo(0, 3);
      g.lineTo(-6, 7);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
      g.strokeStyle = "rgba(120,200,255,.6)";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(S2 / 2, S2 / 2, S2 / 2 - 2, 0, TAU);
      g.stroke();
    },
    // ---------------- hotkeys ----------------
    hotkeys() {
      const st = G.state;
      if (st === "play") {
        if (Input.pressed("map")) this.openMap();
        else if (Input.pressed("skills")) this.openSkills();
        else if (Input.pressed("journal")) this.openJournal();
        else if (Input.pressed("pause")) Game.pause();
        if (Input.pressed("outfit") && !G.noOutfit) {
          if (Player.hero && Missions.canChange && !Missions.canChange()) {
            this.toast("Not now", "You cannot change outfit here.", "bad");
          } else Player.setHero(!Player.hero);
        }
      } else if (st === "map" && (Input.pressed("map") || Input.pressed("pause"))) this.closePanels(true);
      else if (st === "skills" && (Input.pressed("skills") || Input.pressed("pause"))) this.closePanels(true);
      else if (st === "journal" && (Input.pressed("journal") || Input.pressed("pause"))) this.closePanels(true);
      else if (st === "paused" && Input.pressed("pause")) {
        if (this.sub) {
          this.showPause(true);
        } else Game.resume();
      }
    },
    closePanels(resume) {
      this.ov.classList.add("hidden");
      this.ov.innerHTML = "";
      this.panel = null;
      this.sub = null;
      if (resume) {
        G.state = "play";
        this.clickToPlay(!Input.locked && !Input.freelook);
      }
    },
    panelOpen(kind, html, cls = "") {
      Input.unlock();
      G.state = kind;
      this.panel = kind;
      this.ov.className = "overlay " + cls;
      this.ov.innerHTML = html;
      this.click.classList.add("hidden");
      return this.ov;
    },
    // ---------------- pause ----------------
    showPause(on) {
      if (!on) return this.closePanels();
      Input.unlock();
      G.state = "paused";
      this.sub = null;
      const slots = [1, 2, 3];
      const o = this.panelOpen("paused", `<div class="pbox"><h2>PAUSED</h2><div class="pbtns"><button data-a="resume">Resume</button><button data-a="skills">Skill Tree</button><button data-a="journal">Journal</button><button data-a="map">City Map</button><button data-a="save">Save Game</button><button data-a="load">Load Game</button><button data-a="suit">Costumes</button><button data-a="settings">Settings</button><button data-a="controls">Controls</button><button data-a="quit">Quit to Menu</button></div></div>`, "dark");
      G.state = "paused";
      o.onclick = (e) => {
        const a = e.target.dataset.a;
        if (!a) return;
        Snd.sfx("ui");
        if (a === "resume") Game.resume();
        else if (a === "skills") this.openSkills();
        else if (a === "journal") this.openJournal();
        else if (a === "map") this.openMap();
        else if (a === "save") this.saveMenu();
        else if (a === "load") this.loadMenu(true);
        else if (a === "suit") this.openCostumes();
        else if (a === "settings") this.settingsMenu(() => this.showPause(true));
        else if (a === "controls") this.controlsMenu(() => this.showPause(true));
        else if (a === "quit") Game.quitToMenu();
      };
    },
    saveMenu() {
      this.sub = 1;
      const rows = [1, 2, 3].map((i) => {
        const m = Prog.meta(i);
        return `<div class="slot" data-i="${i}"><b>SLOT ${i}</b>${m ? `<span>${m.name} \u2014 Lv ${m.level} \u2014 ${m.mission}</span><small>${new Date(m.ts).toLocaleString()} \xB7 ${Math.floor(m.playtime / 60)} min</small>` : "<span>Empty</span>"}</div>`;
      }).join("");
      const o = this.panelOpen("paused", `<div class="pbox"><h2>SAVE GAME</h2>${rows}<button data-a="back">Back</button></div>`, "dark");
      o.onclick = (e) => {
        const s = e.target.closest(".slot");
        if (s) {
          Prog.save(+s.dataset.i);
          this.saveMenu();
        } else if (e.target.dataset.a === "back") this.showPause(true);
      };
    },
    loadMenu(fromPause) {
      this.sub = 1;
      const rows = [0, 1, 2, 3].map((i) => {
        const m = Prog.meta(i);
        return `<div class="slot ${m ? "" : "empty"}" data-i="${i}"><b>${i ? "SLOT " + i : "AUTOSAVE"}</b>${m ? `<span>${m.name} \u2014 Lv ${m.level} \u2014 ${m.mission}</span><small>${new Date(m.ts).toLocaleString()} \xB7 ${m.tier}</small>` : "<span>Empty</span>"}</div>`;
      }).join("");
      const o = this.panelOpen(fromPause ? "paused" : "menu", `<div class="pbox"><h2>LOAD GAME</h2>${rows}<button data-a="back">Back</button></div>`, "dark");
      o.onclick = (e) => {
        const s = e.target.closest(".slot");
        if (s && !s.classList.contains("empty")) {
          this.closePanels();
          Game.loadGame(+s.dataset.i);
        } else if (e.target.dataset.a === "back") {
          if (fromPause) this.showPause(true);
          else {
            this.closePanels();
            G.state = "menu";
          }
        }
      };
      if (!fromPause) G.state = "menu";
    },
    // ---------------- settings / controls ----------------
    settingsMenu(back) {
      this.sub = 1;
      const S2 = Settings;
      const sel = (k, opts) => `<select data-k="${k}">${opts.map((o2) => `<option ${S2[k] === o2 ? "selected" : ""}>${o2}</option>`).join("")}</select>`;
      const rng = (k, mn, mx, st) => `<input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${S2[k]}"><span>${(+S2[k]).toFixed(2)}</span>`;
      const chk = (k) => `<input type="checkbox" data-k="${k}" ${S2[k] ? "checked" : ""}>`;
      const o = this.panelOpen(G.state === "menu" || G.state === "creator" ? "menu" : "paused", `<div class="pbox wide"><h2>SETTINGS</h2><div class="srows">
      <label>Graphics quality ${sel("quality", ["low", "medium", "high", "ultra"])}</label><label>Render scale ${rng("scale", 0.5, 1.5, 0.05)}</label><label>Field of view ${rng("fov", 60, 100, 1)}</label><label>Bloom ${chk("bloom")}</label><label>Shadows ${chk("shadows")}</label><label>Motion effects ${chk("motion")}</label><label>Screen flashes ${chk("flashing")}</label><label>Camera shake ${rng("shake", 0, 1.5, 0.05)}</label>
      <label>Mouse sensitivity ${rng("sens", 0.3, 3, 0.05)}</label><label>Invert Y ${chk("invertY")}</label><label>Music volume ${rng("music", 0, 1, 0.05)}</label><label>Effects volume ${rng("sfx", 0, 1, 0.05)}</label><label>Difficulty ${sel("difficulty", ["easy", "normal", "hard"])}</label><label>Subtitles ${chk("subtitles")}</label></div><button data-a="back">Back</button></div>`, "dark");
      const apply = (e) => {
        const k = e.target.dataset.k;
        if (!k) return;
        let v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "range" ? +e.target.value : e.target.value;
        S2[k] = v;
        if (e.target.type === "range") e.target.nextElementSibling.textContent = (+v).toFixed(2);
        S2.save();
        if (/quality|scale|bloom|shadows/.test(k)) Game.applyQuality();
        Snd.applyVolume && Snd.applyVolume();
      };
      o.oninput = apply;
      o.onchange = apply;
      o.onclick = (e) => {
        if (e.target.dataset.a === "back") back();
      };
    },
    controlsMenu(back) {
      this.sub = 1;
      const draw = () => {
        const rows = Object.keys(DEFAULT_BIND).map((a) => `<div class="krow"><span>${BIND_LABELS[a]}</span><button data-act="${a}">${Settings.bind[a].map((c) => c.replace("Key", "").replace("Digit", "")).join(" / ")}</button></div>`).join("");
        const o = this.panelOpen(G.state === "menu" || G.state === "creator" ? "menu" : "paused", `<div class="pbox wide"><h2>CONTROLS</h2><p class="hint">Click a binding, then press a key. Mouse: LMB light attack \xB7 RMB heavy / speed punch \xB7 Wheel: throttle. Gamepad: left stick move, right stick look, RT sprint, A jump, X attack, Y interact.</p><div class="kgrid">${rows}</div><button data-a="reset">Reset to defaults</button> <button data-a="back">Back</button></div>`, "dark");
        o.onclick = (e) => {
          const a = e.target.dataset.act;
          if (a) {
            e.target.textContent = "press a key\u2026";
            Input.rebinding = (code) => {
              if (code !== "Escape") {
                for (const k in Settings.bind) Settings.bind[k] = Settings.bind[k].filter((c) => c !== code || k === a);
                Settings.bind[a] = [code];
                Settings.save();
              }
              draw();
            };
          } else if (e.target.dataset.a === "reset") {
            Settings.bind = JSON.parse(JSON.stringify(DEFAULT_BIND));
            Settings.save();
            draw();
          } else if (e.target.dataset.a === "back") back();
        };
      };
      draw();
    },
    // ---------------- map ----------------
    openMap() {
      const o = this.panelOpen("map", `<div class="mapwrap"><canvas id="bigmap"></canvas><div class="maplegend"><b>CITY MAP</b><span>Drag to pan \xB7 wheel to zoom \xB7 click to set a waypoint \xB7 M / Esc to close</span></div></div>`, "dark");
      const cv = $("#bigmap");
      cv.width = innerWidth;
      cv.height = innerHeight;
      const g = cv.getContext("2d");
      const V = this.mapView;
      V.x = Player.pos.x;
      V.z = Player.pos.z;
      V.zoom = 1;
      const toS = (x, z) => [cv.width / 2 + (x - V.x) * this.mapK * V.zoom * 1.9, cv.height / 2 + (z - V.z) * this.mapK * V.zoom * 1.9];
      const draw = () => {
        if (G.state !== "map") return;
        g.fillStyle = "#04080e";
        g.fillRect(0, 0, cv.width, cv.height);
        const s = this.mapK * V.zoom * 1.9;
        const [ox, oz] = toS(-this.mapW / 2, -this.mapW / 2);
        g.imageSmoothingEnabled = true;
        g.drawImage(this.mapImg, ox, oz, this.mapW * s, this.mapW * s);
        g.font = "12px sans-serif";
        g.textAlign = "center";
        if (!G.interior) {
          for (const k in World.pois) {
            const p = World.pois[k];
            if (k.startsWith("sub_") && V.zoom < 1.3) continue;
            const [x, y] = toS(p.pos.x, p.pos.z);
            g.fillStyle = "#9df";
            g.beginPath();
            g.arc(x, y, 5, 0, TAU);
            g.fill();
            g.fillStyle = "#fff";
            g.fillText(p.label, x, y - 9);
          }
        }
        g.font = "bold 15px sans-serif";
        g.fillStyle = "rgba(255,255,255,.55)";
        for (const k in DISTRICTS) {
          const d = DISTRICTS[k];
          if (!d.c) continue;
          const [x, y] = toS(d.c[0], d.c[1]);
          g.fillText(d.name.toUpperCase(), x, y);
        }
        for (const w of G.waypoints || []) {
          const [x, y] = toS(w.pos.x, w.pos.z);
          g.fillStyle = w.color || "#ffd23a";
          g.beginPath();
          g.arc(x, y, 8, 0, TAU);
          g.fill();
          g.fillStyle = "#000";
          g.fillText("!", x, y + 4);
        }
        if (G.userWP) {
          const [x, y] = toS(G.userWP.x, G.userWP.z);
          g.fillStyle = "#5f5";
          g.beginPath();
          g.arc(x, y, 7, 0, TAU);
          g.fill();
        }
        const [px, py] = toS(Player.pos.x, Player.pos.z);
        g.save();
        g.translate(px, py);
        g.rotate(-Player.yaw + Math.PI);
        g.fillStyle = "#fff";
        g.strokeStyle = "#000";
        g.beginPath();
        g.moveTo(0, -11);
        g.lineTo(8, 9);
        g.lineTo(0, 4);
        g.lineTo(-8, 9);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
        requestAnimationFrame(draw);
      };
      draw();
      cv.onmousedown = (e) => {
        V.drag = true;
        V.moved = 0;
        V.lx = e.clientX;
        V.ly = e.clientY;
      };
      cv.onmousemove = (e) => {
        if (V.drag) {
          V.x -= (e.clientX - V.lx) / (this.mapK * V.zoom * 1.9);
          V.z -= (e.clientY - V.ly) / (this.mapK * V.zoom * 1.9);
          V.moved += Math.abs(e.clientX - V.lx) + Math.abs(e.clientY - V.ly);
          V.lx = e.clientX;
          V.ly = e.clientY;
        }
      };
      cv.onmouseup = (e) => {
        V.drag = false;
        if (V.moved < 5) {
          const s = this.mapK * V.zoom * 1.9;
          G.userWP = { x: V.x + (e.clientX - cv.width / 2) / s, z: V.z + (e.clientY - cv.height / 2) / s };
          UI.toast("WAYPOINT SET", "", "info");
        }
      };
      cv.onwheel = (e) => {
        e.preventDefault();
        V.zoom = clamp(V.zoom * (e.deltaY < 0 ? 1.15 : 0.87), 0.5, 4);
      };
    },
    // ---------------- skills ----------------
    openSkills() {
      this.renderSkills();
    },
    renderSkills() {
      const p = G.prog;
      const cols = Object.keys(SKILLS).map((k) => {
        const t = SKILLS[k];
        return `<div class="tree" style="--c:${t.color}"><h3>${t.name}</h3>${t.nodes.map((n, i) => {
          const own = p.skills[n[0]], can = Prog.canBuy(n[0]);
          return `<div class="node ${own ? "own" : can ? "can" : ""}" data-id="${n[0]}"><b>${n[1]}</b><span>${n[2]}</span><em>${own ? "UNLOCKED" : n[3] + " SP"}</em></div>`;
        }).join("")}</div>`;
      }).join("");
      const abil = ABILITIES.map((a) => `<span class="ability ${p.abilities[a.id] ? "got" : ""}" title="${a.desc}">${a.name}</span>`).join("");
      const o = this.panelOpen("skills", `<div class="skillwrap"><div class="sk-head"><h2>SKILL TREES</h2><div>Level <b>${p.level}</b> \xB7 XP ${p.xp}/${Prog.need(p.level)} \xB7 Skill points <b class="sp">${p.sp}</b> <button data-a="reset">Respec</button> <button data-a="close">Close</button></div></div><div class="trees">${cols}</div><div class="abils"><b>POWERS</b> ${abil}</div></div>`, "dark");
      o.onclick = (e) => {
        const n = e.target.closest(".node");
        if (n) {
          if (Prog.buy(n.dataset.id)) {
            this.renderSkills();
            this.xpBar();
          } else Snd.sfx("ui", 0.3);
        } else if (e.target.dataset.a === "close") this.closePanels(true);
        else if (e.target.dataset.a === "reset") {
          Prog.reset();
          this.renderSkills();
        }
      };
    },
    // ---------------- journal ----------------
    openJournal(tab = "missions") {
      const p = G.prog, S2 = G.stats;
      const tabs = ["missions", "activities", "collectibles", "news", "stats"];
      let body = "";
      if (tab === "missions") body = Missions.journalHTML();
      else if (tab === "activities") body = Missions.activitiesHTML();
      else if (tab === "collectibles") body = Missions.collectHTML();
      else if (tab === "news") body = News.log.length ? News.log.map((n) => `<div class="nrow"><b>${n.head}</b><span>${n.body || ""}</span></div>`).join("") : "<p>No news yet.</p>";
      else body = `<div class="stats">${[["Play time", Math.floor(p.playtime / 60) + " min"], ["Level", p.level], ["Speed tier", TIERS[p.tier].name], ["Reputation", Rep.tierName() + " (" + Math.round(p.rep) + ")"], ["City trust", Math.round(p.trust) + "%"], ["Enemies defeated", S2.kos || 0], ["Takedowns", S2.takedowns || 0], ["Perfect dodges", S2.perfect || 0], ["Crimes stopped", p.crimesDone], ["Civilians saved", S2.saved || 0], ["Cars wrecked", S2.cars || 0], ["Props destroyed", S2.props || 0], ["Distance run", Math.round(S2.dist || 0) + " m"], ["Top speed", Math.round(S2.top || 0) + " m/s"], ["Bosses defeated", Object.keys(p.bossesDown).length + " / 8"]].map((r) => `<div><span>${r[0]}</span><b>${r[1]}</b></div>`).join("")}</div>`;
      const o = this.panelOpen("journal", `<div class="skillwrap"><div class="sk-head"><h2>JOURNAL</h2><div>${tabs.map((t) => `<button class="${t === tab ? "sel" : ""}" data-t="${t}">${t.toUpperCase()}</button>`).join("")} <button data-a="close">Close</button></div></div><div class="jbody">${body}</div></div>`, "dark");
      o.onclick = (e) => {
        if (e.target.dataset.t) this.openJournal(e.target.dataset.t);
        else if (e.target.dataset.a === "close") this.closePanels(true);
        else if (e.target.dataset.w) {
          Missions.trackActivity && Missions.trackActivity(e.target.dataset.w);
          this.closePanels(true);
        }
      };
    },
    openCostumes() {
      const p = G.prog;
      const rows = (p.costumes || []).map((c, i) => `<div class="slot" data-i="${i}"><b>${c.name}</b><span>${c.app.c1} / ${c.app.c2}</span></div>`).join("") || "<p>No saved costumes. Design one in the Nexus Suit Lab.</p>";
      const o = this.panelOpen(G.state === "menu" ? "menu" : "paused", `<div class="pbox"><h2>COSTUMES</h2>${rows}<button data-a="back">Back</button></div>`, "dark");
      o.onclick = (e) => {
        const s = e.target.closest(".slot");
        if (s) {
          Object.assign(p.app, p.costumes[+s.dataset.i].app);
          Player.rebuild();
          this.toast("COSTUME APPLIED", "", "good");
        } else if (e.target.dataset.a === "back") this.showPause(true);
      };
    },
    // ---------------- dialogue ----------------
    dialogue(lines, cb, opt = {}) {
      this.dlgLines = lines.slice();
      this.dlgCb = cb;
      this.dlgOn = true;
      this.dlgAuto = !!opt.auto;
      this.dlgBox.classList.remove("hidden");
      this.dlgNext(true);
    },
    dlgNext(first) {
      if (this.dlgTyping && !first) {
        this.dlgTyping.skip();
        return;
      }
      const l = this.dlgLines.shift();
      clearTimeout(this.dlgAT);
      if (!l) {
        this.dlgOn = false;
        this.dlgBox.classList.add("hidden");
        const cb = this.dlgCb;
        this.dlgCb = null;
        cb && cb();
        return;
      }
      if (l.fn) l.fn();
      const who = l.who ? `<b style="color:${l.c || "#7df"}">${l.who}</b>` : "";
      this.dlgBox.innerHTML = `${who}<p></p><small>[E / click] continue</small>`;
      const p = this.dlgBox.querySelector("p");
      const txt = l.text;
      let i = 0;
      const total = txt.length;
      const spd = 28;
      const tick = () => {
        i = Math.min(total, i + 1);
        p.textContent = txt.slice(0, i);
        if (i < total) {
          this.dlgTyping.t = setTimeout(tick, 1e3 / spd);
        } else {
          this.dlgTyping = null;
          if (this.dlgAuto || l.auto) this.dlgAT = setTimeout(() => this.dlgNext(), l.dur || 1600 + total * 28);
        }
      };
      this.dlgTyping = { t: 0, skip: () => {
        clearTimeout(this.dlgTyping.t);
        i = total;
        p.textContent = txt;
        this.dlgTyping = null;
        if (this.dlgAuto || l.auto) this.dlgAT = setTimeout(() => this.dlgNext(), l.dur || 1200);
      } };
      tick();
      if (l.voice !== false) Snd.blip && Snd.blip(l.voice || 0);
    },
    say(who, text, c) {
      return { who, text, c };
    },
    choice(title, opts, cb) {
      const o = this.panelOpen("menu", `<div class="pbox"><h2>${title}</h2>${opts.map((x, i) => `<button class="big" data-i="${i}"><b>${x.label}</b><small>${x.desc || ""}</small></button>`).join("")}</div>`, "dark");
      G.state = "cutscene";
      o.onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        this.closePanels();
        G.state = "cutscene";
        cb(+b.dataset.i);
      };
    },
    // ---------------- main menu ----------------
    showMenu() {
      this.menuOn = true;
      this.hudOn = false;
      this.hud.classList.add("hidden");
      this.closePanels();
      G.state = "menu";
      const has = Prog.latestSlot() >= 0;
      this.menuEl.classList.remove("hidden");
      this.menuEl.innerHTML = `<div class="logo"><small>A SUPER-SPEED OPEN WORLD</small><h1>VELOCITY</h1><h2>AFTER THE STRIKE</h2></div><div class="mbtns"><button class="play" data-a="play">\u25B6 PLAY GAME</button><button data-a="new">New Game</button><button data-a="cont" ${has ? "" : "disabled"}>Continue</button><button data-a="load">Load Game</button><button data-a="custom">Character Customization</button><button data-a="settings">Settings</button><button data-a="controls">Controls</button><button data-a="credits">Credits</button><button data-a="quit">Quit</button></div><div class="mfoot">WASD move \xB7 Shift sprint \xB7 Space jump \xB7 Mouse look \xB7 LMB/RMB attack \xB7 full list under Controls</div>`;
      this.menuEl.onclick = (e) => {
        const a = e.target.dataset.a;
        if (!a || e.target.disabled) return;
        Snd.resume && Snd.resume();
        Snd.sfx("ui");
        if (a === "play") {
          if (has) {
            this.hideMenu();
            Game.loadGame(Prog.latestSlot());
          } else {
            this.hideMenu();
            Game.newGame();
          }
        } else if (a === "new") {
          this.hideMenu();
          Game.newGame();
        } else if (a === "cont") {
          this.hideMenu();
          Game.loadGame(Prog.latestSlot());
        } else if (a === "load") this.loadMenu(false);
        else if (a === "custom") {
          this.hideMenu();
          Game.startCreator("custom", () => {
            Game.menu();
          });
        } else if (a === "settings") this.settingsMenu(() => {
          this.closePanels();
          G.state = "menu";
        });
        else if (a === "controls") this.controlsMenu(() => {
          this.closePanels();
          G.state = "menu";
        });
        else if (a === "credits") this.credits(false);
        else if (a === "quit") {
          window.close();
        }
      };
    },
    hideMenu() {
      this.menuOn = false;
      this.menuEl.classList.add("hidden");
    },
    menuTick() {
      if (Math.random() < 0.02 && World.strike && G.state === "menu") {
      }
    },
    credits(ending) {
      const o = this.panelOpen("menu", `<div class="credits"><div class="roll"><h1>VELOCITY</h1><h2>AFTER THE STRIKE</h2><p>A game built end-to-end by an AI studio of one.</p><h3>DESIGN & PROGRAMMING</h3><p>Claude</p><h3>ENGINE</h3><p>Three.js \xB7 Electron \xB7 Web Audio</p><h3>MUSIC & SOUND</h3><p>Generated live by a procedural synthesiser</p><h3>CITY OF MERIDIAN</h3><p>Every building, street and storm generated procedurally</p><h3>THANK YOU FOR PLAYING</h3><button data-a="back">${ending ? "Return to the city" : "Back"}</button></div></div>`, "dark");
      G.state = ending ? "cutscene" : "menu";
      o.onclick = (e) => {
        if (e.target.dataset.a === "back") {
          this.closePanels();
          if (ending) {
            G.state = "play";
            Missions.afterCredits && Missions.afterCredits();
          } else G.state = "menu";
        }
      };
    },
    // ---------------- creator ----------------
    openCreator(kind, done) {
      this.hideMenu();
      this.hudOn = false;
      this.hud.classList.add("hidden");
      const isSuit = kind === "suit";
      const app = kind === "custom" ? G.prog.app : G.prog.app;
      if (kind === "suit") this.suitBackup = Object.assign({}, app);
      this.cKind = kind;
      this.cDone = done;
      this.cApp = app;
      this.cTab = 0;
      const COLS = ["#2b1a10", "#4a3020", "#7a5a30", "#c8a060", "#111111", "#8a3a1a", "#c8c8c8", "#b03a8a", "#3a6ab0", "#3aa070"], EYE = ["#5a3a1a", "#2a4a7a", "#3a6a3a", "#6a6a70", "#8a5a1a", "#2a2a2a"];
      const SW2 = ["#c8102e", "#ff5a1a", "#ffc61a", "#3aa070", "#1a6ab0", "#6a3ab0", "#e8e8e8", "#1a1a22", "#ff3a9a", "#3affd0", "#66ddff", "#ffaa22", "#8a0a1a", "#0a2a5a", "#ffffff", "#555566"];
      const T1 = [
        { name: "IDENTITY", f: [["text", "Name", "name"], ["choice", "Voice", "voice", VOICE_NAMES]] },
        { name: "FACE", f: [["choice", "Face shape", "face", FACE_NAMES], ["swatch", "Eye colour", "eye", EYE], ["choice", "Facial hair", "facial", FACIAL_NAMES]] },
        { name: "HAIR", f: [["choice", "Hairstyle", "hair", HAIR_STYLES], ["swatch", "Hair colour", "hairColor", COLS]] },
        { name: "BODY", f: [["skin", "Skin tone", "skin"], ["choice", "Build", "body", BODY_NAMES], ["range", "Height", "height"]] },
        { name: "CLOTHES", f: [["choice", "Outfit", "outfit", OUTFIT_NAMES], ["swatch", "Top colour", "outfitCol", ["#3f6aa0", "#a04040", "#4a8a5a", "#8a6a3a", "#6a4a8a", "#c9c9c9", "#2a2a2a", "#d0a030", "#4a9aaa"]], ["swatch", "Trousers", "bottomCol", ["#2a2f3d", "#3a3a3a", "#4a3a2a", "#1a1a22", "#5a6a8a"]]] }
      ];
      const T2 = [{ name: "SUIT", f: [["text", "Hero alias", "alias"], ["choice", "Suit design", "suit", SUIT_NAMES], ["swatch", "Primary colour", "c1", SW2], ["swatch", "Secondary colour", "c2", SW2]] }, { name: "EMBLEM", f: [["choice", "Emblem", "emblem", EMBLEM_NAMES], ["swatch", "Emblem colour", "emblemCol", SW2]] }, { name: "HEAD", f: [["choice", "Mask", "mask", MASK_NAMES], ["swatch", "Eye glow", "eyeGlow", SW2]] }, { name: "GEAR", f: [["choice", "Boots", "boots", BOOT_NAMES], ["swatch", "Boot colour", "bootsCol", SW2], ["choice", "Gloves", "gloves", GLOVE_NAMES], ["swatch", "Glove colour", "glovesCol", SW2]] }, { name: "POWER FX", f: [["swatch", "Lightning colour", "lightning", SW2], ["choice", "Speed trail", "trail", TRAIL_NAMES], ["choice", "Run effect", "runfx", RUNFX_NAMES]] }, { name: "COSTUMES", f: [["costumes"]] }];
      this.cTabs = isSuit ? T2 : T1;
      if (kind === "custom") this.cTabs = T1.concat(T2);
      this.cSuit = isSuit || kind === "custom";
      this.rebuildPreview();
      this.renderCreator();
      Snd.music("calm");
    },
    rebuildPreview() {
      const pv = Game.preview;
      if (pv.h) pv.scene.remove(pv.h.group);
      const h = pv.h = Char.build(this.cApp, { hero: this.cSuit && this.cKind !== "custom" ? true : this.cKind === "custom" ? this.cTab >= 5 : false, detail: true });
      pv.scene.add(h.group);
      h.group.rotation.y = pv.yaw;
    },
    renderCreator() {
      const tabs = this.cTabs, t = tabs[this.cTab], a = this.cApp;
      const hdr = `<div class="chead"><h2>${this.cSuit && this.cKind !== "custom" ? "SUIT DESIGN" : "CHARACTER CREATOR"}</h2><div class="ctabs">${tabs.map((x, i) => `<button class="${i === this.cTab ? "sel" : ""}" data-tab="${i}">${x.name}</button>`).join("")}</div></div>`;
      const fields = t.f.map((f, i) => {
        if (f[0] === "text") return `<div class="fld"><label>${f[1]}</label><input data-i="${i}" data-k="${f[2]}" maxlength="18" value="${a[f[2]] || ""}"></div>`;
        if (f[0] === "choice") return `<div class="fld"><label>${f[1]}</label><div class="chs"><button data-i="${i}" data-d="-1">\u25C0</button><span>${f[3][a[f[2]] % f[3].length]}</span><button data-i="${i}" data-d="1">\u25B6</button></div></div>`;
        if (f[0] === "swatch") return `<div class="fld"><label>${f[1]}</label><div class="sws">${f[3].map((c) => `<i class="${a[f[2]] === c ? "on" : ""}" style="background:${c}" data-i="${i}" data-c="${c}"></i>`).join("")}<input type="color" data-i="${i}" data-k="${f[2]}" value="${a[f[2]]}"></div></div>`;
        if (f[0] === "skin") return `<div class="fld"><label>${f[1]}</label><div class="sws">${SKINS.map((c, j) => `<i class="${a.skin === j ? "on" : ""}" style="background:${c}" data-i="${i}" data-s="${j}"></i>`).join("")}</div></div>`;
        if (f[0] === "range") return `<div class="fld"><label>${f[1]}</label><input type="range" min="0" max="1" step="0.01" data-i="${i}" data-k="${f[2]}" value="${a[f[2]]}"></div>`;
        if (f[0] === "costumes") return `<div class="fld"><label>Alternate costumes (${(G.prog.costumes || []).length}/6)</label><div class="chs"><button data-a="savecos">Save current as costume</button></div>${(G.prog.costumes || []).map((c, j) => `<div class="slot" data-cos="${j}"><b>${c.name}</b></div>`).join("")}</div>`;
        return "";
      }).join("");
      this.ov.className = "overlay creator";
      this.ov.classList.remove("hidden");
      this.ov.innerHTML = `<div class="cpanel">${hdr}<div class="cfields">${fields}</div><div class="cfoot"><button data-a="rand">Randomise</button><button class="play" data-a="done">${this.cKind === "suit" ? "CONFIRM SUIT" : this.cKind === "custom" ? "SAVE & BACK" : "BEGIN"}</button>${this.cKind === "suit" ? '<button data-a="cancel">Cancel</button>' : ""}</div></div><div class="chint">Drag to rotate the preview</div>`;
      G.state = "creator";
      const pv = Game.preview;
      const cp = this.ov;
      cp.onclick = (e) => {
        const g = e.target;
        if (g.dataset.tab !== void 0) {
          this.cTab = +g.dataset.tab;
          if (this.cKind === "custom") this.rebuildPreview();
          this.renderCreator();
          return;
        }
        if (g.dataset.d) {
          const f = t.f[+g.dataset.i];
          const n = f[3].length;
          a[f[2]] = ((a[f[2]] || 0) + +g.dataset.d + n) % n;
          Snd.sfx("ui", 0.4);
          this.rebuildPreview();
          this.renderCreator();
          return;
        }
        if (g.dataset.c) {
          const f = t.f[+g.dataset.i];
          a[f[2]] = g.dataset.c;
          this.rebuildPreview();
          this.renderCreator();
          return;
        }
        if (g.dataset.s) {
          a.skin = +g.dataset.s;
          this.rebuildPreview();
          this.renderCreator();
          return;
        }
        if (g.dataset.cos !== void 0) {
          Object.assign(a, G.prog.costumes[+g.dataset.cos].app);
          this.rebuildPreview();
          this.renderCreator();
          return;
        }
        const act = g.dataset.a;
        if (act === "savecos") {
          if ((G.prog.costumes || []).length < 6) {
            (G.prog.costumes = G.prog.costumes || []).push({ name: "Costume " + (G.prog.costumes.length + 1), app: { suit: a.suit, c1: a.c1, c2: a.c2, emblem: a.emblem, emblemCol: a.emblemCol, mask: a.mask, boots: a.boots, bootsCol: a.bootsCol, gloves: a.gloves, glovesCol: a.glovesCol, lightning: a.lightning, trail: a.trail, eyeGlow: a.eyeGlow, runfx: a.runfx } });
          }
          this.renderCreator();
        } else if (act === "rand") {
          const R = randomNPCApp();
          if (this.cSuit && this.cKind !== "custom") {
            a.c1 = pick(SW);
            a.c2 = pick(SW);
            a.suit = rndi(0, 5);
            a.emblem = rndi(0, 9);
            a.mask = rndi(0, 5);
            a.lightning = pick(SW);
            a.eyeGlow = a.lightning;
          } else Object.assign(a, { skin: R.skin, body: R.body, height: R.height, hair: R.hair, hairColor: R.hairColor, eye: R.eye, facial: R.facial, face: R.face, outfit: R.outfit, outfitCol: R.outfitCol });
          this.rebuildPreview();
          this.renderCreator();
        } else if (act === "done") {
          this.finishCreator(true);
        } else if (act === "cancel") {
          Object.assign(a, this.suitBackup);
          this.finishCreator(false);
        }
      };
      cp.oninput = (e) => {
        const g = e.target;
        if (!g.dataset.k) return;
        a[g.dataset.k] = g.type === "range" ? +g.value : g.value;
        if (g.dataset.k !== "name" && g.dataset.k !== "alias") this.rebuildPreview();
      };
      cp.onmousedown = (e) => {
        if (e.target === cp) {
          pv.drag = true;
          pv.lx = e.clientX;
        }
      };
      cp.onmousemove = (e) => {
        if (pv.drag) {
          pv.yaw += (e.clientX - pv.lx) * 0.012;
          pv.lx = e.clientX;
        }
      };
      window.onmouseup = () => {
        pv.drag = false;
      };
    },
    creatorTick() {
    },
    finishCreator(ok) {
      if (!this.cApp.name || !this.cApp.name.trim()) this.cApp.name = "Alex Mercer";
      if (!this.cApp.alias || !this.cApp.alias.trim()) this.cApp.alias = "Velocity";
      Settings.lastApp = this.cApp;
      this.ov.classList.add("hidden");
      this.ov.innerHTML = "";
      const pv = Game.preview;
      if (pv.h) {
        pv.scene.remove(pv.h.group);
        pv.h = null;
      }
      const d = this.cDone;
      this.cDone = null;
      G.state = "menu";
      Player.rebuild && Player.rebuild();
      d && d(ok);
    }
  };
  const POST_SHADER = {
    uniforms: { tDiffuse: { value: null }, uSpeed: { value: 0 }, uVision: { value: 0 }, uDamage: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uFx: { value: new T.Vector4(0, 0, 0, 0) }, uAsp: { value: 1 }, uGlitch: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uSpeed,uVision,uDamage,uFlash,uTime,uAsp,uGlitch; uniform vec4 uFx; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv=vUv; vec2 c=uv-0.5; float r=length(c*vec2(uAsp,1.));
      if(uGlitch>0.01){ float g=step(0.985,h(vec2(floor(uv.y*40.),floor(uTime*8.)))); uv.x+=g*0.03*uGlitch; }
      float ca=0.0015+uSpeed*0.006+uVision*0.002+uDamage*0.004; vec3 col;
      // radial speed blur
      float bl=uSpeed*uSpeed*0.075; vec3 acc=vec3(0.); float tw=0.;
      for(int i=0;i<8;i++){ float f=float(i)/7.; float s=1.-bl*f*smoothstep(0.08,0.6,r); vec2 q=0.5+c*s; float w=1.-f*0.6;
        acc+=vec3(texture2D(tDiffuse,0.5+(q-0.5)*(1.+ca*2.)).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,0.5+(q-0.5)*(1.-ca*2.)).b)*w; tw+=w; }
      col=acc/tw;
      // grade
      float l=dot(col,vec3(0.299,0.587,0.114)); col=mix(vec3(l),col,1.08+uVision*0.0); col=pow(max(col,0.),vec3(0.98));
      col=mix(col,vec3(l)*vec3(0.55,0.75,1.1),uVision*0.55); col*=1.-uVision*0.12;
      col+=vec3(0.9,0.05,0.02)*uDamage*smoothstep(0.25,0.8,r)*0.7; col+=vec3(uFlash)*0.7;
      col=mix(col,uFx.rgb,uFx.a*(0.35+0.4*r));
      float vig=smoothstep(0.95,0.25,r); col*=mix(0.62,1.,vig);
      col+=(h(uv*vec2(1920.,1080.)+uTime)-0.5)*0.025;
      gl_FragColor=vec4(col,1.);
    }`
  };
  const Game = {
    composer: null,
    slowT: 0,
    slowS: 1,
    autosaveT: 0,
    preview: null,
    fpsAcc: 0,
    fpsN: 0,
    fps: 60,
    started: false,
    menuAng: 0,
    init() {
      Settings.load();
      const canvas = $("#gl");
      const r = this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Settings.scale);
      r.setSize(innerWidth, innerHeight, false);
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = 1;
      r.shadowMap.enabled = true;
      r.shadowMap.type = T.PCFSoftShadowMap;
      const scene = this.scene = new T.Scene();
      const cam = this.camera = new T.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 5e3);
      scene.add(cam);
      G.scene = scene;
      G.camera = cam;
      G.renderer = r;
      G.settings = Settings;
      G.prog = Prog.blank();
      G.stats = G.prog.stats;
      Input.init(canvas);
      Snd.init();
      FX.init(scene);
      World.init(r, scene, cam);
      City.generate();
      Train.init();
      Player.init();
      Player.setHero(false, true);
      const w = innerWidth * r.getPixelRatio(), h = innerHeight * r.getPixelRatio();
      const rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 });
      const comp = this.composer = new PP.EffectComposer(r, rt);
      this.renderPass = new PP.RenderPass(scene, cam);
      comp.addPass(this.renderPass);
      this.bloom = new PP.UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), 0.42, 0.6, 0.95);
      comp.addPass(this.bloom);
      this.post = new PP.ShaderPass(POST_SHADER);
      comp.addPass(this.post);
      comp.addPass(new PP.OutputPass());
      const ps = new T.Scene();
      ps.background = new T.Color(461071);
      const pc = new T.PerspectiveCamera(32, 1, 0.1, 50);
      pc.position.set(-1, 1.3, 4.1);
      pc.lookAt(-1, 1, 0);
      ps.add(new T.HemisphereLight(10075135, 2234900, 0.9));
      const k = new T.DirectionalLight(16777215, 2.6);
      k.position.set(2, 3, 3);
      ps.add(k);
      const rim = new T.DirectionalLight(6737151, 2.4);
      rim.position.set(-3, 2, -2);
      ps.add(rim);
      const rim2 = new T.DirectionalLight(16738874, 1.2);
      rim2.position.set(3, 1, -3);
      ps.add(rim2);
      const floor = new T.Mesh(new T.CircleGeometry(1.6, 48), new T.MeshStandardMaterial({ color: 1053724, roughness: 0.4, metalness: 0.7 }));
      floor.rotation.x = -Math.PI / 2;
      ps.add(floor);
      const ring = new T.Mesh(new T.RingGeometry(1.5, 1.6, 64), new T.MeshBasicMaterial({ color: new C3(0.3, 0.8, 1).multiplyScalar(2.5), toneMapped: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.01;
      ps.add(ring);
      this.preview = { scene: ps, cam: pc, h: null, yaw: 0.4, drag: false };
      addEventListener("resize", () => this.resize());
      this.resize();
      UI.init();
      this.applyQuality();
      window.GAME = { G, Game, Player, World, City, Missions, Prog, UI, Foes, Bosses, NPCs, Cars, Interact, Input, Settings, FX, Cam, Interiors, Rep, News, Snd, Char, Col, T };
      this.menu();
      requestAnimationFrame((t) => this.frame(t));
    },
    applyQuality() {
      const q = Settings.quality;
      const r = this.renderer;
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Settings.scale * (q === "low" ? 0.75 : 1));
      this.bloom.enabled = Settings.bloom && q !== "low";
      World.setQuality && World.setQuality(q);
      r.shadowMap.enabled = Settings.shadows;
      if (World.sun) World.sun.castShadow = Settings.shadows;
      this.resize();
    },
    resize() {
      const r = this.renderer;
      if (!r) return;
      const w = innerWidth, h = innerHeight;
      r.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.composer.setPixelRatio(r.getPixelRatio());
      this.composer.setSize(w, h);
      this.post.uniforms.uAsp.value = w / h;
      if (this.preview) {
        this.preview.cam.aspect = w / h;
        this.preview.cam.updateProjectionMatrix();
      }
    },
    slowmo(scale, dur) {
      if (dur > this.slowT || scale < this.slowS) {
        this.slowS = scale;
      }
      this.slowT = Math.max(this.slowT, dur);
    },
    // ---- states ----
    menu() {
      G.state = "menu";
      Player.setHero(false, true);
      Player.locked = true;
      Player.hum.group.visible = false;
      Player.teleport(new V3(0, 0.5, -40));
      World.setTime(21.5);
      World.setWeather(3, true);
      World.stormLock = true;
      Snd.music("menu");
      UI.showMenu();
      Input.unlock();
    },
    startCreator(kind, done) {
      G.state = "creator";
      UI.openCreator(kind, done);
    },
    newGame() {
      G.prog = Prog.blank();
      G.stats = G.prog.stats;
      G.checkpoint = null;
      this.resetWorld();
      this.startCreator("civilian", () => {
        G.prog.created = true;
        this.beginPlay();
        Missions.start(0);
      });
    },
    resetWorld() {
      Foes.clear();
      Proj.clear();
      Tele.clear();
      NPCs.clearAll();
      Player.clones.length = 0;
      Interact.clear("step");
      Interact.clear("crime");
      Interact.clear("int");
      Bosses.clear();
      if (G.interior) {
        World.exitInterior();
      }
      G.interior = null;
      World.setDimension("city");
      World.stormLock = false;
      Player.hum && (Player.hum.group.visible = true);
      Player.locked = false;
      Player.downed = false;
      Player.rebuild();
      Player.hp = Player.maxHp;
      Player.en = Player.maxEn;
      Missions.reset && Missions.reset();
    },
    beginPlay() {
      G.state = "play";
      UI.hideMenu();
      UI.showHud(true);
      Player.locked = false;
      World.stormLock = false;
      Player.hum.group.visible = !Cam.fp;
      Cam.override = null;
      Cam.lookOverride = null;
      if (!Input.locked && !Input.freelook) UI.clickToPlay(true);
    },
    loadGame(slot) {
      const d = Prog.read(slot);
      if (!d) {
        UI.toast("NO SAVE", "That slot is empty.", "bad");
        return false;
      }
      G.prog = Object.assign(Prog.blank(), d.prog);
      G.stats = G.prog.stats;
      this.resetWorld();
      Player.setHero(!!d.hero, true);
      Player.rebuild();
      Player.maxHp = 100 + (Player.sk("c6") ? 25 : 0) + G.prog.level * 3;
      Player.maxEn = 100 + G.prog.level * 2;
      Player.hp = Math.max(d.hp || Player.maxHp, 10);
      Player.en = d.en ?? Player.maxEn;
      World.setTime(d.hour);
      World.setWeather(d.weather || 0, true);
      World.setDimension(d.dimension || "city");
      G.checkpoint = d.checkpoint ? { pos: new V3().fromArray(d.checkpoint.pos), interior: d.checkpoint.interior, yaw: d.checkpoint.yaw } : null;
      if (d.interior) World.enterInterior(d.interior, new V3(d.pos[0], d.pos[1], d.pos[2]));
      Player.teleport(new V3(d.pos[0], d.pos[1] + 0.3, d.pos[2]), d.yaw);
      News.log = G.prog.newsLog || [];
      this.beginPlay();
      Missions.resume();
      UI.toast("GAME LOADED", G.prog.app.name + " \u2014 Level " + G.prog.level, "good");
      return true;
    },
    pause() {
      if (G.state !== "play") return;
      G.state = "paused";
      Input.unlock();
      UI.showPause(true);
    },
    resume() {
      if (G.state !== "paused" && G.state !== "map" && G.state !== "skills" && G.state !== "journal") return;
      UI.closePanels();
      G.state = "play";
      UI.clickToPlay(!Input.locked && !Input.freelook);
    },
    quitToMenu() {
      Prog.save(0, true);
      UI.closePanels();
      this.resetWorld();
      this.menu();
    },
    // ---- frame ----
    frame(ts) {
      requestAnimationFrame((t) => this.frame(t));
      const now = ts / 1e3;
      let raw = Math.min(0.05, now - (this.last || now));
      this.last = now;
      if (raw <= 0) raw = 1e-4;
      this.fpsAcc += raw;
      this.fpsN++;
      if (this.fpsAcc > 0.5) {
        this.fps = this.fpsN / this.fpsAcc;
        this.fpsAcc = 0;
        this.fpsN = 0;
      }
      try {
        this.tick(raw);
      } catch (e) {
        if (!this.errShown) {
          this.errShown = 1;
          console.error(e);
          UI.fatal && UI.fatal(e);
        } else console.error(e);
      }
      this.render(raw);
    },
    tick(raw) {
      G.rawDt = raw;
      G.frame++;
      Input.pollPad && Input.pollPad();
      let ts = G.timeScale;
      if (this.slowT > 0) {
        this.slowT -= raw;
        ts = Math.min(ts, this.slowS);
        if (this.slowT <= 0) this.slowS = 1;
      }
      if (G.state === "menu" || G.state === "creator") ts = 1;
      if (G.state === "paused" || G.state === "map" || G.state === "skills" || G.state === "journal") {
        ts = 0;
      }
      const dt = raw * ts;
      G.dt = dt;
      if (ts > 0) G.time += dt;
      UI.hotkeys();
      const st = G.state;
      if (st === "play" || st === "cutscene") {
        Timers.update(dt, raw);
        G.prog.playtime += raw;
        Player.update(raw);
        Cam.update(raw, Player);
        Foes.update(dt);
        Proj.update(dt);
        Tele.update(dt);
        Tornadoes.update(dt);
        Pickups.update(dt);
        NPCs.update(dt);
        Cars.update(dt);
        Train.update(dt);
        Interact.update(dt);
        Interiors.update(dt);
        Missions.update(dt, raw);
        Police.update && Police.update(dt);
        World.update(dt, this.camera, Player);
        FX.update(raw);
        this.autosaveT += raw;
        if (this.autosaveT > 120 && st === "play" && !G.combatActive && !Player.downed && !G.boss) {
          this.autosaveT = 0;
          Prog.save(0, true);
          UI.feed("Autosaved");
        }
        UI.update(raw);
      } else if (st === "menu") {
        Timers.update(dt, raw);
        this.menuAng += raw * 0.045;
        const a = this.menuAng;
        const R = 360;
        const cam = this.camera;
        cam.position.set(Math.cos(a) * R, 175 + Math.sin(a * 0.7) * 18, Math.sin(a) * R - 40);
        cam.lookAt(0, 55, -40);
        cam.fov = 58;
        cam.updateProjectionMatrix();
        Player.pos.set(0, 0.5, -40);
        NPCs.update(dt);
        Cars.update(dt);
        Train.update(dt);
        World.update(dt, cam, Player);
        FX.update(raw);
        UI.update(raw);
      } else if (st === "creator") {
        Timers.update(dt, raw);
        const pv = this.preview;
        {
          const tb = UI.cTabs && UI.cTabs[UI.cTab];
          const hf = tb && (tb.name === "FACE" || tb.name === "HAIR" || tb.name === "HEAD");
          const ty = hf ? 1.62 : 1, tz = hf ? 1.7 : 4.1, tyy = hf ? 1.62 : 1.3;
          pv.camY = damp(pv.camY === void 0 ? 1.3 : pv.camY, tyy, 4, raw);
          pv.camZ = damp(pv.camZ === void 0 ? 4.1 : pv.camZ, tz, 4, raw);
          pv.lookY = damp(pv.lookY === void 0 ? 1 : pv.lookY, ty, 4, raw);
          pv.cam.position.set(-0.55 - (pv.camZ < 3 ? 0.02 : 0.45), pv.camY, pv.camZ);
          pv.cam.lookAt(pv.cam.position.x, pv.lookY, 0);
        }
        if (pv.h) {
          if (!pv.drag) pv.yaw += raw * 0.5;
          pv.h.group.rotation.y = pv.yaw;
          pv.h.a.mode = pv.anim || "idle";
          Char.animate(pv.h, raw);
        }
        UI.update(raw);
      } else {
        World.update(0, this.camera, Player);
        UI.update(raw);
      }
      Input.endFrame && Input.endFrame();
    },
    render(raw) {
      const u = this.post.uniforms;
      const P = Player;
      const st = G.state;
      const cr = st === "creator";
      const sp = (st === "play" || st === "cutscene") && P.hero ? P.speedN : 0;
      u.uSpeed.value = damp(u.uSpeed.value, clamp((sp - 0.35) / 0.65, 0, 1) * (Settings.motion ? 1 : 0.3), 8, raw);
      u.uVision.value = damp(u.uVision.value, P.vision ? 1 : 0, 10, raw);
      G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - raw * 1.6);
      u.uDamage.value = Math.max(G.hurtFlash || 0, P.hp < P.maxHp * 0.25 && st === "play" ? 0.35 + Math.sin(G.time * 5) * 0.1 : 0);
      u.uFlash.value = Math.min(1, FX.flash + World.flash * 0.6);
      u.uTime.value = performance.now() / 1e3;
      u.uGlitch.value = World.dimension === "alt" ? 1 : 0;
      G.phaseTint = Math.max(0, (G.phaseTint || 0) - raw * 0.8);
      G.rewindFx = Math.max(0, (G.rewindFx || 0) - raw * 1.1);
      G.frozenFx = Math.max(0, (G.frozenFx || 0) - raw);
      G.stasisFx = Math.max(0, (G.stasisFx || 0) - raw);
      const fx = u.uFx.value;
      if (G.rewindFx > 0) fx.set(0.6, 0.35, 1, G.rewindFx * 0.45);
      else if (G.frozenFx > 0) fx.set(0.6, 0.9, 1, 0.5);
      else if (G.stasisFx > 0) fx.set(0.2, 1, 0.8, 0.4);
      else if (G.phaseTint > 0) fx.set(0.5, 0.7, 1, G.phaseTint * 0.35);
      else fx.w = 0;
      if (cr) {
        const pv = this.preview;
        this.renderPass.scene = pv.scene;
        this.renderPass.camera = pv.cam;
      } else {
        this.renderPass.scene = this.scene;
        this.renderPass.camera = this.camera;
      }
      this.composer.render(raw);
    }
  };
  window.addEventListener("load", () => {
    try {
      Game.init();
    } catch (e) {
      console.error(e);
      document.body.insertAdjacentHTML("beforeend", '<pre style="position:fixed;inset:0;background:#200;color:#fcc;padding:20px;z-index:99999;white-space:pre-wrap">' + (e.stack || e) + "</pre>");
    }
  });
})();
