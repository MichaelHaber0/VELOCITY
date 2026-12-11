'use strict';
// ============================================================================
// MISSIONS framework, cutscenes, doors, open-world crimes, races, collectibles
// ============================================================================
const v3 = (x, y, z) => new V3(x, y, z);
const addI = (o) => { o.tag = o.tag || 'step'; o.marker = Interact.beacon(o.pos); G.scene.add(o.marker); return Interact.add(o); };
const NPC_APPS = {
  marcus: { name: 'Marcus Reed', skin: 3, body: 2, height: 0.6, hair: 3, hairColor: '#111', outfit: 1, outfitCol: '#c89a30', bottomCol: '#2a2f3d', facial: 2, face: 3, fa: [1.25, 0.5, 0.95, 2], fb: [0, 0.55, 0.45, 0], eye: '#3a2412' },
  cross: { name: 'Dr. Elena Cross', skin: 1, body: 0, height: 0.4, hair: 7, hairColor: '#2a1a10', outfit: 3, outfitCol: '#e8eef0', bottomCol: '#2a2a34', facial: 0, face: 4, gender: 'f', eye: '#4a6a3a', fb: [0.55, 0.25, 0.7, 0] },
  maya: { name: 'Det. Maya Torres', skin: 2, body: 1, height: 0.45, hair: 4, hairColor: '#0a0a0a', outfit: 2, outfitCol: '#4a3a2a', bottomCol: '#22262e', facial: 0, face: 1, gender: 'f', eye: '#2a1a10', lipHex: '#8a2a3a', fb: [0, 0.2, 0.55, 0] },
  vale: { name: 'Adrian Vale', skin: 0, body: 1, height: 0.7, hair: 3, hairColor: '#b8b8c0', outfit: 4, outfitCol: '#20242e', bottomCol: '#16181e', facial: 3, face: 1, eye: '#5a7a9a', fa: [0.95, 1.1, 0.8, 3], fb: [0, 0.55, 0.2, 0] },
};
const COL = { marcus: '#ffcf5a', cross: '#7fe3ff', maya: '#ff9a7a', vale: '#c8b8ff', null: '#aab4c4', player: '#ffffff', arch: '#ffe14a', news: '#ff7a7a', sys: '#9fe' };
// ---------------- cutscene runner ----------------
const Cut = {
  active: false, q: [], done: null, camFn: null, prevHero: false,
  begin() { if (this.active) return; this.active = true; G.state = 'cutscene'; Player.locked = true; UI.cinema(true); UI.prompt(null); },
  end() { this.active = false; this.camFn = null; Cam.override = null; Cam.lookOverride = null; UI.cinema(false); Player.locked = false; if (G.state === 'cutscene') G.state = 'play'; },
  cam(p, l) { Cam.override = { pos: p.clone ? p.clone() : v3(p[0], p[1], p[2]), look: l.clone ? l.clone() : v3(l[0], l[1], l[2]) }; },
  camAround(target, r, h, speed = 0.15, a0 = 0) { let a = a0; this.camFn = (dt) => { a += dt * speed; const t = target.pos ? target.pos : target; Cam.override = { pos: v3(t.x + Math.cos(a) * r, t.y + h, t.z + Math.sin(a) * r), look: v3(t.x, t.y + 1.4, t.z) }; }; },
  camFace(npc, d = 3.2, h = 1.7) { this.camFn = null; const p = npc.pos || npc; const y = npc.yaw || 0; const f = v3(-Math.sin(y), 0, -Math.cos(y)); this.cam(v3(p.x + f.x * d + f.z * 0.8, p.y + h, p.z + f.z * d - f.x * 0.8), v3(p.x, p.y + 1.45, p.z)); },
  camTwo(a, b, off = 4.5) { this.camFn = null; const pa = a.pos || a, pb = b.pos || b; const mid = pa.clone().add(pb).multiplyScalar(0.5); const d = pb.clone().sub(pa).setY(0); const n = v3(-d.z, 0, d.x).normalize(); this.cam(mid.clone().addScaledVector(n, off + d.length() * 0.5).add(v3(0, 1.8, 0)), mid.clone().add(v3(0, 1.4, 0))); },
  play(list, done) { this.begin(); this.q = list.slice(); this.done = done; this.next(); },
  next() {
    const it = this.q.shift(); if (!it) { const d = this.done; this.done = null; this.end(); d && d(); return; } const k = it[0];
    if (k === 'say') { UI.dialogue([{ who: it[1], text: it[2], c: it[3] || COL.sys }], () => this.next()); } else if (k === 'cam') { this.camFn = null; this.cam(it[1], it[2]); this.next(); } else if (k === 'fn') { it[1](); this.next(); } else if (k === 'wait') { Timers.after(it[1], () => this.next(), true); } else if (k === 'fade') { UI.fade(it[1], it[2] || 0.8); Timers.after(it[2] || 0.8, () => this.next(), true); } else if (k === 'title') { UI.showBanner(it[1], it[2], it[3] || 3000); Timers.after((it[3] || 3000) / 1000, () => this.next(), true); } else this.next();
  },
  update(dt) { if (this.camFn) this.camFn(dt); },
};
// ---------------- step builders ----------------
const S = {
  goto(pos, title, o = {}) { const p = typeof pos === 'function' ? pos : () => pos; return { text: title, desc: o.desc || '', enter() { this.p = p(); G.waypoints = [{ pos: this.p, color: '#ffd23a' }]; if (o.enter) o.enter(this); }, update() { if (o.interior !== undefined && G.interior !== o.interior) return false; const d = Math.hypot(Player.pos.x - this.p.x, Player.pos.z - this.p.z); if (d < (o.r || 6) && Math.abs(Player.pos.y - this.p.y) < (o.dy || 25)) { return true; } return false; }, exit() { G.waypoints = []; o.exit && o.exit(); } }; },
  cut(list, o = {}) { return { text: o.text || '', enter() { if (o.pre) o.pre(); Cut.play(typeof list === 'function' ? list() : list, () => { this.fin = true; }); }, update() { return !!this.fin; } }; },
  fn(f, text) { return { text: text || '', enter() { f(); this.fin = true; }, update() { return true; } }; },
  wait(sec) { return { text: '', enter() { this.t = sec; }, update(dt) { this.t -= dt; return this.t <= 0; } }; },
  fight(title, spawns, o = {}) { // spawns: [[type,x,z,(n)]...]
    return { text: title, desc: o.desc || 'Defeat the enemies', enter() { this.group = 'm' + Math.random(); const base = o.at ? o.at() : null; this.list = []; for (const s of spawns) { const n = s[3] || 1; for (let i = 0; i < n; i++) { const p = (base || v3(0, 0, 0)).clone().add(v3(s[1] + rnd(-3, 3), 0, s[2] + rnd(-3, 3))); p.y = groundHeight(p.x, p.z); const e = Foes.spawn(s[0], p, { group: this.group, aware: o.aware !== false }); this.list.push(e); } } G.waypoints = base ? [{ pos: base, color: '#ff5a4a' }] : []; if (o.enter) o.enter(this); }, update() { return Foes.countAlive(this.group) === 0; }, exit() { G.waypoints = []; o.exit && o.exit(); } };
  },
  boss(id, at, o = {}) { return { text: o.text || 'Defeat ' + BOSS_DEFS[id].name, desc: o.desc || 'Watch for telegraphed attacks and weak points', enter() { const p = typeof at === 'function' ? at() : at; this.e = Bosses.spawn(id, p, { hpMul: o.hpMul }); G.waypoints = [{ pos: p, color: '#ff3a3a' }]; this.fin = false; this.off = Bus.on('bossDown', (b) => { if (b === id) this.fin = true; }); if (o.enter) o.enter(this); }, update(dt) { if (o.upd) o.upd(this, dt); return this.fin; }, exit() { G.waypoints = []; G.prog.bossesDown[id] = true; o.exit && o.exit(); } }; },
  custom(o) { return o; },
};
// ---------------- missions core ----------------
const Missions = {
  defs: [], idx: 0, si: 0, steps: [], step: null, active: false, banner: 0, completedNow: false,
  define(d) { this.defs.push(d); },
  title(i) { return this.defs[i] ? 'M' + (i + 1) + ': ' + this.defs[i].title : (i >= this.defs.length ? 'Open World' : 'Prologue'); },
  reset() { if (this.step && this.step.exit) { try { this.step.exit(); } catch (e) { } } this.step = null; this.steps = []; this.active = false; Interact.clear('step'); for (const id of Object.keys(NPCs.named)) NPCs.removeNamed(id); NPCs.clearTag('m'); this.timerFn = null; UI.timer(null); Races.stop && Races.stop(); G.waypoints = []; Crimes.clear(); Cut.active = false; Cut.camFn = null; UI.objective(null); UI.cinema(false); this.postgame = false; },
  start(i) { G.prog.mission = i; G.prog.step = 0; this.run(i, 0, true); },
  resume() { const p = G.prog; this.idx = p.mission; if (p.mission >= this.defs.length) { this.postgame = true; this.active = false; UI.objective('FREE ROAM', 'The city is yours. Crimes will keep happening.'); Missions.enterOpen(); return; } this.run(p.mission, p.step, false); },
  run(i, s, fresh) {
    this.reset(); const d = this.defs[i]; this.idx = i; this.active = true; this.def = d; if (fresh) { UI.showBanner('MISSION ' + (i + 1), d.title.toUpperCase(), 3600); }
    if (d.setup) d.setup(!fresh); this.steps = d.steps(); this.si = s; G.checkpoint = G.checkpoint || null; this.enter(this.si);
  },
  enter(i) { const st = this.steps[i]; this.step = st; G.prog.step = i; if (!st) return; UI.objective(st.text, st.desc || ''); if (st.enter) st.enter(); if (st.text) { if (!st.quiet) Snd.sfx('ui', 0.4); } if (i > 0 && st.save !== false) { G.checkpoint = { pos: Player.pos.clone(), interior: G.interior, yaw: Player.yaw }; } },
  next() { const st = this.step; if (st && st.exit) st.exit(); Interact.clear('step'); if (st && st.text) { Snd.sfx('levelup', 0.5); FX.text(Player.pos.clone().add(v3(0, 2.6, 0)), 'OBJECTIVE COMPLETE', '#ffd23a', 20); } this.si++; if (this.si >= this.steps.length) return this.complete(); this.enter(this.si); },
  complete() {
    const d = this.def, p = G.prog; Prog.addXP(d.xp || 250); Rep.add(d.rep || 4); if (d.reward) d.reward(); p.done.push(this.idx); UI.toast('MISSION COMPLETE', d.title, 'good'); News.push(d.news ? d.news[0] : d.title, d.news ? d.news[1] : ''); this.step = null; this.active = false; UI.objective(null); Snd.music.stinger('mission_complete');
    p.mission = this.idx + 1; p.step = 0; Prog.save(0, true); Prog.save(0, true);
    if (p.mission >= this.defs.length) { this.postgame = true; this.enterOpen(); return; } const nx = p.mission; Timers.after(4, () => { if ((G.state === 'play' || G.state === 'cutscene') && !this.active && p.mission === nx && nx < this.defs.length) this.start(nx); });
  },
  enterOpen() { UI.objective('FREE ROAM', 'Stop crimes, race, collect shards, explore'); Crimes.nextT = 15; },
  update(dt, raw) {
    Cut.update(raw); Doors.update(dt); Collect.update(dt); Crimes.update(dt); Races.update(dt);
    if (this.step && this.step.update && G.state !== 'paused') { try { if (this.step.update(dt) === true) this.next(); } catch (e) { console.error('step error', e); this.next(); } }
    // global stats
    const P = Player; if (P.hero) { G.stats.dist = (G.stats.dist || 0) + P.speed * dt; G.stats.top = Math.max(G.stats.top || 0, P.speed); }
    if (this.timerFn) { const t = this.timerFn(dt); UI.timer(t); }
  },
  waypoint() { const w = (G.waypoints && G.waypoints[0]) || (G.userWP ? { pos: G.userWP } : null); return w ? w.pos : null; },
  onRespawn() { if (this.step && this.step.onRespawn) this.step.onRespawn(); },
  onRewind() { }, temporalKey() { if (this.step && this.step.temporal) this.step.temporal(); else UI.toast('TEMPORAL TRAVEL', 'No temporal rift is nearby.', 'info'); },
  canChange() { return !this.noChange; },
  journalHTML() { return this.defs.map((d, i) => { const done = G.prog.done.includes(i), cur = i === G.prog.mission && !this.postgame; return `<div class="mrow ${done ? 'done' : ''}"><b>${done ? '✔ ' : cur ? '▶ ' : ''}Mission ${i + 1}: ${d.title}</b><small>${i <= G.prog.mission ? d.desc : 'Locked'}</small></div>`; }).join(''); },
  activitiesHTML() { const r = Races.list.map((x) => `<div class="mrow"><b>${x.name}</b><small>${x.kind} · Best: ${G.prog.bestTimes[x.id] ? G.prog.bestTimes[x.id].toFixed(1) + 's' : '—'} <button data-w="race:${x.id}">Track</button></small></div>`).join(''); return `<h4>RACES & TIME TRIALS</h4>${r}<h4>CRIMES</h4><div class="mrow"><b>${Crimes.cur ? 'Active: ' + Crimes.cur.title : 'No active crime'}</b><small>Crimes occur dynamically across the city. Stopped so far: ${G.prog.crimesDone}</small></div>`; },
  trackActivity(w) { if (w.startsWith('race:')) { const r = Races.list.find((x) => x.id === w.slice(5)); if (r) { G.waypoints = [{ pos: r.pts[0], color: '#5f5' }]; UI.toast('TRACKING', r.name, 'info'); } } },
  collectHTML() { const n = Object.keys(G.prog.collected).length; return `<h4>VELOCITY SHARDS</h4><div class="mrow"><b>${n} / ${Collect.total}</b><small>Glowing shards are hidden on rooftops, bridges and alleys. Each grants XP; milestones grant skill points.</small></div>`; },
  afterCredits() { this.postgame = true; this.enterOpen(); G.prog.ng = G.prog.ng || 0; },
};
// ---------------- enterable doors ----------------
const Doors = {
  items: [], inited: false,
  init() { if (this.inited) return; this.inited = true; for (const d of World.doors) { const o = Interact.add({ pos: d.pos.clone().setY(d.pos.y + 1), label: 'Enter ' + d.label, radius: 3.5, tag: 'door', my: 2.4, enabled: () => !G.interior && G.dimension === 'city' && !Cut.active && !Missions.lockDoors, onUse: () => { if (d.to === 'underground') { UI.toast('UNDERGROUND NETWORK', 'Tunnels beneath Meridian — a hub for the city’s fixers.', 'info'); } World.enterInterior(d.to); } }); o.marker = Interact.beacon(d.pos); G.scene.add(o.marker); } },
  update() { if (!this.inited && World.doors && World.doors.length) this.init(); },
};
// ---------------- collectibles ----------------
const Collect = {
  list: [], total: 48, built: false,
  build() { if (this.built) return; this.built = true; const rng = mulberry32(777); const SH = Assets.tn('collect_shard'), useShard = Assets.has(SH); const geo = new T.OctahedronGeometry(0.45); const mat = new T.MeshBasicMaterial({ color: new C3(0.4, 0.9, 1).multiplyScalar(3), toneMapped: false }); let n = 0, tries = 0; while (n < this.total && tries++ < 2000) { const x = (rng() - 0.5) * 2600, z = (rng() - 0.5) * 2600; if (waterAt(x, z) && !onBridge(x, z)) continue; const roof = rng() < 0.5; let y; if (roof) { const l = Col.near(x, z, 2, []); let top = groundHeight(x, z); for (const b of l) if (b.kind === 'bld' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 > top) top = b.y1; y = top + 1.2; } else { y = groundHeight(x, z) + 1.2; } const m = useShard ? Assets.make(SH, { shadow: false }) : new T.Mesh(geo, mat); m.position.set(x, y, z); G.scene.add(m); this.list.push({ id: n, m, x, y, z }); n++; } },
  update(dt) { if (!G.interior && !this.built && G.state === 'play') this.build(); const P = Player; for (const c of this.list) { if (G.prog.collected[c.id]) { c.m.visible = false; continue; } c.m.visible = !G.interior && G.dimension === 'city'; if (!c.m.visible) continue; c.m.rotation.y += dt * 2; c.m.position.y = c.y + Math.sin(G.time * 2 + c.id) * 0.15; const dx = c.x - P.pos.x, dz = c.z - P.pos.z; if (dx * dx + dz * dz < 36 && Math.abs(c.y - P.pos.y - 1) < 3.5) { G.prog.collected[c.id] = true; const n = Object.keys(G.prog.collected).length; Prog.addXP(40, P.pos.clone().add(v3(0, 2, 0))); Snd.sfx('pickup', 1, c.m.position); FX.burst(c.m.position, 0x66ddff, 14, 6, 0.2, 0.5); if (n % 8 === 0) { G.prog.sp++; UI.toast('SHARD MILESTONE', n + ' shards — skill point earned', 'good'); } else UI.toast('VELOCITY SHARD', n + ' / ' + this.total, 'info'); } } },
};
// ---------------- races ----------------
const Races = {
  list: [], cur: null, ring: null, built: false,
  build() { if (this.built) return; this.built = true; const P = World.pois; const mk = (id, name, kind, pts, limit) => this.list.push({ id, name, kind, pts: pts.map((p) => p.clone()), limit }); const c = (i, j) => v3(bc(i), groundHeight(bc(i), bc(j)), bc(j)); const g = (x, z) => v3(x, groundHeight(x, z), z);
    mk('r1', 'Downtown Dash', 'Street Race', [g(0, 360), g(240, 480), g(480, 360), g(480, 0), g(240, -120), g(0, 0)], 48); mk('r2', 'Heights Sprint', 'Time Trial', [g(960, 0), g(1080, -240), g(1200, -480), g(1080, -720), g(840, -840)], 44);
    mk('r3', 'Harbor Run', 'Street Race', [g(1080, 1200), g(840, 1320), g(600, 1200), g(360, 1320), g(120, 1200)], 50); mk('r4', 'Old Meridian Circuit', 'Time Trial', [g(-840, 480), g(-840, 840), g(-480, 840), g(-480, 480), g(-840, 480)], 46); mk('r5', 'Park Loop', 'Time Trial', [g(-120, -480), g(120, -720), g(-120, -960), g(-360, -720), g(-120, -480)], 40); },
  start(r) { this.cur = { r, i: 1, t: 0, lim: r.limit * (Settings.difficulty === 'hard' ? 0.9 : 1) }; this.mkRing(); G.waypoints = [{ pos: r.pts[1], color: '#5f5' }]; UI.toast('RACE START', r.name, 'good'); Snd.sfx('levelup', 0.5); Player.teleport(r.pts[0].clone().add(v3(0, 0.5, 0)), Player.yaw); },
  mkRing() { if (this.ring) G.scene.remove(this.ring); const RG = Assets.tn('race_gate'); const m = Assets.has(RG) ? Assets.make(RG, { shadow: false }) : new T.Mesh(new T.TorusGeometry(5, 0.35, 8, 28), new T.MeshBasicMaterial({ color: new C3(0.3, 1, 0.5).multiplyScalar(3), toneMapped: false })); this.ring = m; G.scene.add(m); },
  stop() { this.cur = null; if (this.ring) { G.scene.remove(this.ring); this.ring = null; } G.waypoints = []; UI.timer(null); Missions.timerFn = null; },
  update(dt) {
    if (!this.built && G.state === 'play') { this.build(); this.gates = this.list.map((r) => { const o = Interact.add({ pos: r.pts[0].clone().setY(r.pts[0].y + 1), label: 'Start: ' + r.name + ' (' + r.kind + ')', radius: 5, tag: 'race', my: 3, enabled: () => !Races.cur && !G.interior && G.dimension === 'city' && Player.hero && !Cut.active, onUse: () => this.start(r) }); o.marker = Interact.beacon(r.pts[0], 0x66ff88); G.scene.add(o.marker); return o; }); }
    const c = this.cur; if (!c) return; c.t += dt; const P = Player; const tgt = c.r.pts[c.i]; this.ring.position.copy(tgt).add(v3(0, 4, 0)); this.ring.rotation.y += dt;
    UI.timer((c.lim - c.t).toFixed(1) + 's  ·  ' + c.i + '/' + (c.r.pts.length - 1)); if (c.t > c.lim) { UI.toast('TOO SLOW', 'Race failed — try again', 'bad'); const f = c.r.onFail; this.stop(); f && f(); return; }
    if (Math.hypot(P.pos.x - tgt.x, P.pos.z - tgt.z) < 8) { Snd.sfx('ui'); FX.ring(tgt, 0x66ff88, 8, 0.4); c.i++; if (c.i >= c.r.pts.length) { const best = G.prog.bestTimes[c.r.id]; const nb = !best || c.t < best; if (nb) G.prog.bestTimes[c.r.id] = c.t; Prog.addXP(120, P.pos.clone().add(v3(0, 2, 0))); Rep.add(1); UI.toast('RACE COMPLETE', c.t.toFixed(1) + 's' + (nb ? ' — NEW BEST' : ''), 'good'); const f = c.r.onFinish; this.stop(); f && f(c.t); } else G.waypoints = [{ pos: c.r.pts[c.i], color: '#5f5' }]; }
  },
};
