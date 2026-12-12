'use strict';
// ============================================================================
// BOSSES: eight multi-phase encounters with unique mechanics
// ============================================================================
const BOSS_DEFS = {
  overload: { name: 'OVERLOAD', title: 'The Living Capacitor', hp: 900, scale: 1.35, col: '#ff7a1a', speed: 5.4, range: 3.2, phases: [1, 0.62, 0.3], moves: [['slam', 'arc', 'charge'], ['slam', 'arc', 'charge', 'nova'], ['arc', 'nova', 'charge', 'overcharge']], app: { outfit: 0, suit: 2, c1: '#2a1a1a', c2: '#ff7a1a', mask: 0, skin: 3, face: 3, hair: 0, hairColor: '#1a1008', eye: '#ff9a3a', glowEye: 1, facial: 4, fa: [1.7, 0.35, 0.85, 4], fb: [0, 0.7, 0.5, 1], lightning: '#ff9a3a', eyeGlow: '#ff9a3a', emblem: 3 }, immune: ['lightning', 'storm'] },
  frostbite: { name: 'FROSTBITE', title: 'Cryo-Speedster', hp: 800, scale: 1.1, col: '#8fdcff', speed: 11, range: 3, phases: [1, 0.6, 0.3], moves: [['dash', 'shards', 'freeze'], ['dash', 'shards', 'freeze', 'blizzard'], ['blizzard', 'shards', 'dash', 'freezeall']], app: { outfit: 0, suit: 1, c1: '#0e2a44', c2: '#aee8ff', mask: 0, skin: 0, face: 1, hair: 3, hairColor: '#e8f4ff', browHex: '#cfe6ff', lipHex: '#8aa6c8', eye: '#aeeaff', glowEye: 1, facial: 0, fa: [0.8, 1.1, 0.9, 0], fb: [0, 0.15, 0.1, 0], lightning: '#aeeaff', eyeGlow: '#aeeaff', emblem: 5 }, weak: ['lightning', 'storm'], blinks: true },
  gravitas: { name: 'GRAVITAS', title: 'Mass Manipulator', hp: 1000, scale: 1.4, col: '#b06aff', speed: 4.2, range: 3.5, phases: [1, 0.65, 0.33], moves: [['well', 'crush', 'toss'], ['well', 'crush', 'toss', 'orbit'], ['well', 'crush', 'orbit', 'collapse']], app: { outfit: 0, suit: 0, c1: '#241238', c2: '#b06aff', mask: 0, skin: 5, face: 3, hair: 1, hairColor: '#c8c8c8', eye: '#c28aff', glowEye: 1, facial: 3, fa: [1.3, 0.5, 0.85, 3], fb: [0, 0.9, 0.3, 0], lightning: '#c28aff', eyeGlow: '#c28aff', emblem: 6 } },
  mirage: { name: 'MIRAGE', title: 'Illusionist', hp: 700, scale: 1.0, col: '#ff4ad8', speed: 9, range: 2.8, phases: [1, 0.55, 0.3], moves: [['decoys', 'dash', 'shards'], ['decoys', 'dash', 'shards', 'vanish'], ['decoys', 'vanish', 'shards', 'dash']], app: { outfit: 0, suit: 3, c1: '#2a0a2a', c2: '#ff4ad8', mask: 0, skin: 1, face: 4, hair: 4, hairColor: '#3a0a3a', browHex: '#3a0a3a', lipHex: '#c0207a', eye: '#ff7ae8', glowEye: 1, facial: 0, fa: [0.75, 1.2, 1.4, 0], fb: [0.4, 0.05, 0.9, 0], lightning: '#ff7ae8', eyeGlow: '#ff7ae8', emblem: 2 }, blinks: true, adaptive: true },
  rupture: { name: 'RUPTURE', title: 'Seismic Brute', hp: 1100, scale: 1.55, col: '#ffb23a', speed: 4.6, range: 3.6, phases: [1, 0.6, 0.3], moves: [['slam', 'quake', 'pillars'], ['slam', 'quake', 'pillars', 'charge'], ['quake', 'pillars', 'charge', 'nova']], app: { outfit: 0, suit: 2, c1: '#3a2a10', c2: '#ffb23a', mask: 0, skin: 4, face: 3, hair: 0, hairColor: '#1a1008', eye: '#ffc66a', glowEye: 1, facial: 1, fa: [1.9, 0.2, 0.9, 1], fb: [0, 0.6, 0.35, 0], lightning: '#ffc66a', eyeGlow: '#ffc66a', emblem: 4 } },
  deadlock: { name: 'DEADLOCK', title: 'Chrono-Mercenary', hp: 1000, scale: 1.15, col: '#3affc8', speed: 8, range: 3, phases: [1, 0.6, 0.3], moves: [['stasis', 'dash', 'shards'], ['stasis', 'dash', 'slowfield', 'shards'], ['stasis', 'slowfield', 'freezeall', 'dash']], app: { outfit: 0, suit: 1, c1: '#0a2a24', c2: '#3affc8', mask: 0, skin: 2, face: 1, hair: 2, hairColor: '#3a2414', eye: '#6affd8', glowEye: 1, facial: 3, fa: [1.3, 0.8, 0.9, 3], fb: [0, 0.4, 0.4, 1], lightning: '#6affd8', eyeGlow: '#6affd8', emblem: 1 }, blinks: true },
  null: { name: 'THE NULL', title: 'Speed Eater', hp: 1500, scale: 1.25, col: '#aab4c4', speed: 13, range: 3, phases: [1, 0.66, 0.33], moves: [['drain', 'dash', 'shards'], ['drain', 'nullfield', 'dash', 'vanish'], ['drain', 'nullfield', 'blizzard', 'vanish', 'collapse']], app: { outfit: 0, suit: 0, c1: '#101218', c2: '#8a94a8', mask: 0, skinHex: '#98a0ac', skin: 0, face: 1, hair: 0, hairColor: '#202428', browHex: '#98a0ac', lipHex: '#7c8492', eye: '#ffffff', glowEye: 1, facial: 0, fa: [0.01, 0.1, 0.8, 0], fb: [0, 1, 0, 0], lightning: '#cfd6e6', eyeGlow: '#ffffff', emblem: 7 }, blinks: true, adaptive: true },
  architect: { name: 'THE ARCHITECT', title: 'Author of the Field', hp: 2200, scale: 1.2, col: '#ffe14a', speed: 12, range: 3, phases: [1, 0.75, 0.5, 0.25], moves: [['dash', 'shards', 'stasis', 'orbit'], ['decoys', 'nullfield', 'shards', 'well'], ['quake', 'blizzard', 'stasis', 'vanish', 'nova'], ['collapse', 'freezeall', 'nova', 'drain', 'vanish']], app: { outfit: 0, suit: 3, c1: '#1a1608', c2: '#ffe14a', mask: 0, skin: 2, face: 0, hair: 3, hairColor: '#c9c9cf', eye: '#ffe14a', glowEye: 1, facial: 3, fa: [1.1, 0.7, 0.9, 3], fb: [0, 0.35, 0.3, 0], lightning: '#fff0a0', eyeGlow: '#ffffff', emblem: 0 }, blinks: true, adaptive: true },
};
const Bosses = {
  cur: null,
  spawn(id, pos, o = {}) {
    const d = BOSS_DEFS[id]; const hpMul = o.hpMul || 1;
    const e = Foes.spawn('enhanced', pos, { boss: { id, phase: 0, cd: 2.5, busy: 0, t: 0, col: d.col, adapt: !!d.adaptive, exposed: 0, trans: 0, move: null, decoys: [], field: null, drainT: 0, nullT: 0 }, name: d.name, hero: true, noXp: true, hpMul: d.hp * hpMul / 230, override: { name: d.name, hp: 230, speed: d.speed, scale: d.scale, dmg: 16, glow: 0, adapt: false, charge: false, melee: false, radius: 0.7 + d.scale * 0.15 }, app: Object.assign(randomNPCApp(), { bootsCol: d.app.c1, glovesCol: d.app.c1 }, d.app, { name: d.name }) });
    e.boss.def = d; e.aware = true; e.state = 'approach'; e.xp = 400; e.maxHp = e.hp = d.hp * hpMul * (Settings.difficulty === 'hard' ? 1.2 : Settings.difficulty === 'easy' ? 0.8 : 1); e.shieldUp = false; e.name = d.name;
    this.cur = e; G.boss = e; Snd.music('boss'); UI.bossBar(e); Bus.emit('bossSpawn', e); return e;
  },
  clear() { if (this.cur) { Foes.remove(this.cur); if (this.cur.boss && this.cur.boss.field) G.scene.remove(this.cur.boss.field.mesh); } P_resetCaps(); this.cur = null; G.boss = null; UI.bossBar(null); Tele.clear(); },
  // ---- hooks used by Foes ----
  onHurt(e, dmg, kind, from, o) {
    const b = e.boss, d = b.def; if (b.trans > 0 || e.immune) return false;
    if (d.immune && d.immune.includes(kind)) { FX.text(e.pos.clone().add(new V3(0, 3, 0)), 'ABSORBED', '#fa6', 18); e.hp = Math.min(e.maxHp, e.hp + dmg * 0.3); return false; }
    if (b.id === 'mirage' || b.mirageReal === false) { }
    if (d.weak && d.weak.includes(kind)) e.hp -= dmg * 0.6;
    if (b.exposed > 0) e.hp -= dmg * 0.5;
    if (b.id === 'mirage' && b.hidden) return false;
    if (b.id === 'null' && b.nullT > 0 && (kind === 'light' || kind === 'heavy')) e.hp += dmg * 0.4;
    return true;
  },
  afterHurt(e) {
    const b = e.boss, d = b.def, f = e.hp / e.maxHp; UI.bossBar(e);
    if (b.phase + 1 < d.phases.length && f < d.phases[b.phase + 1]) this.nextPhase(e);
  },
  nextPhase(e) {
    const b = e.boss; b.phase++; b.trans = 2.4; b.busy = 2.4; e.immune = true; b.exposed = 0; Tele.clear(); Proj.clear(); FX.ring(e.pos, new C3(b.col).getHex(), 18, 1.0, 0.1); FX.burst(e.pos.clone().add(new V3(0, 1.5, 0)), new C3(b.col).getHex(), 40, 12, 0.25, 0.9); FX.addShake(0.8); Snd.sfx('boom', 0.8); Game.slowmo(0.3, 0.8);
    FX.text(e.pos.clone().add(new V3(0, 3.6, 0)), 'PHASE ' + (b.phase + 1), '#' + new C3(b.col).getHexString(), 30); Timers.after(2.4, () => { e.immune = false; b.trans = 0; }); Bus.emit('bossPhase', e, b.phase); UI.bossBar(e);
    if (b.id === 'mirage') this.decoys(e, 3); for (const x of b.decoys) { }
  },
  // ---- main AI ----
  update(e, dt, P, tgt, tpos, toT, dT) {
    const b = e.boss, d = b.def; const colHex = new C3(b.col).getHex(); b.t += dt; b.exposed = Math.max(0, b.exposed - dt); b.nullT = Math.max(0, b.nullT - dt); b.drainT = Math.max(0, b.drainT - dt);
    e.yaw = dampAng(e.yaw, Math.atan2(-toT.x, -toT.z), b.busy > 0 ? 6 : 10, dt);
    if (e.hum) { e.hum.a.fight = true; }
    if (b.trans > 0) { b.trans -= dt; if (e.hum) e.hum.a.mode = 'cast'; e.pos.y = Col.groundAt(e.pos.x, e.pos.z, e.pos.y + 1, e.radius, 2) + Math.sin(b.t * 12) * 0.05; if (Math.random() < dt * 40) FX.spark(e.pos.clone().add(new V3(rnd(-1, 1), rnd(0, 3), rnd(-1, 1))), colHex, 1, 3, 0.15, 0.4); return; }
    if (b.hidden) { e.mesh.visible = false; b.hiddenT -= dt; if (b.hiddenT <= 0) { b.hidden = false; e.mesh.visible = true; } return; }
    // aura glow
    if (Math.random() < dt * 25) FX.emit(e.pos.x + rnd(-0.5, 0.5), e.pos.y + rnd(0.3, 2.2), e.pos.z + rnd(-0.5, 0.5), 0, 1.2, 0, ...new C3(b.col).toArray(), 1, 0.35, 0.3, 0);
    // special passive field mechanics
    if (b.id === 'null' && b.nullT > 0) { P.en = Math.max(0, P.en - 18 * dt); P.capMul = 0.4; } else if (P.capMul !== undefined && b.id === 'null') P.capMul = 1;
    if (b.drainT > 0) { P.en = Math.max(0, P.en - 25 * dt); if (Math.random() < dt * 30) FX.bolt(P.pos.clone().add(new V3(0, 1, 0)), e.pos.clone().add(new V3(0, 1.5, 0)), colHex, 0.1, 0.3); e.hp = Math.min(e.maxHp, e.hp + 4 * dt); }
    if (b.field) { b.field.t -= dt; const f = b.field; if (dist2(P.pos.x, P.pos.z, f.pos.x, f.pos.z) < f.r) { if (f.kind === 'slow') { P.vel.x *= Math.exp(-3.5 * dt); P.vel.z *= Math.exp(-3.5 * dt); P.slowed = 0.2; } if (f.kind === 'pull') { const dd = new V3().subVectors(f.pos, P.pos).setY(0); const L = dd.length(); dd.normalize(); P.vel.x += dd.x * 34 * dt; P.vel.z += dd.z * 34 * dt; if (L < 2.5) P.hurt(6 * dt * 4, f.pos, 'gravity', { knock: 0, cap: true }); } } if (f.t <= 0) { G.scene.remove(f.mesh); b.field = null; } else { f.mesh.rotation.z += dt * (f.kind === 'pull' ? 3 : 0.5); f.mesh.material.opacity = 0.14 + Math.sin(b.t * 6) * 0.04; } }
    if (b.busy > 0) { b.busy -= dt; if (e.hum && !e.hum.a.atkT) e.hum.a.mode = 'idle'; if (b.moving) { b.moving(dt); } if (b.busy <= 0) { b.moving = null; b.cd = rnd(0.5, 1.1) * (b.def.speed > 9 ? 0.7 : 1) * (Settings.difficulty === 'hard' ? 0.8 : 1); } return; }
    // movement
    b.cd -= dt; const want = d.range;
    if (dT > want + 0.5) { const sp = d.speed * (Settings.difficulty === 'hard' ? 1.1 : 1); e.pos.addScaledVector(toT, sp * dt); Col.resolve(e.pos, e.radius, 1.8, 0.5, false); if (e.hum) { e.hum.a.mode = 'run'; e.hum.a.spd = sp; e.hum.a.spdN = sp / 12; } } else if (e.hum) { e.hum.a.mode = 'idle'; }
    e.pos.y = Col.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.5, e.radius, 0.8);
    // melee swing when in range
    if (dT < want + 1 && (b.swingCd = (b.swingCd || 0) - dt) <= 0) { b.swingCd = 1.6; if (e.hum) { e.hum.a.atkKind = rndi(0, 2); e.hum.a.atkT = e.hum.a.atkDur = 0.35; } Timers.after(0.28, () => { if (e.ko || b.trans > 0) return; if (e.pos.distanceTo(P.pos) < want + 1.6) P.hurt(14, e.pos, 'melee', { knock: 6 }); }); }
    if (b.cd <= 0 && dT < 55) { const list = d.moves[Math.min(b.phase, d.moves.length - 1)]; let m = pick(list); if (m === b.last) m = pick(list); b.last = m; this.doMove(e, m, P, tpos, toT, dT); }
    if (d.blinks && dT > 14 && Math.random() < dt * 0.8) Foes.blink(e, 0, tpos.clone().add(new V3(rnd(-6, 6), 0, rnd(-6, 6))));
  },
  field(e, kind, pos, r, dur, color) { const b = e.boss; if (b.field) G.scene.remove(b.field.mesh); const m = new T.Mesh(new T.RingGeometry(r * 0.2, r, 48, 1), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); m.rotation.x = -Math.PI / 2; m.position.copy(pos).setY(groundHeight(pos.x, pos.z) + 0.2); G.scene.add(m); b.field = { kind, pos: pos.clone(), r, t: dur, mesh: m }; },
  decoys(e, n) { const b = e.boss; for (const x of b.decoys) { if (x && !x.removed) Foes.remove(x); } b.decoys = []; for (let i = 0; i < n; i++) { const a = rnd(0, TAU); const p = Player.pos.clone().add(new V3(Math.cos(a) * 9, 0, Math.sin(a) * 9)); const x = Foes.spawn('speedster', p, { noXp: true, hero: true, override: { hp: 24, name: 'Mirage (illusion)', dmg: 6, speed: 12 }, app: e.hum.app }); x.aware = true; x.aggro = true; x.decoy = true; x.mesh.traverse((m) => { if (m.material && m.material.transparent !== undefined) { } }); b.decoys.push(x); Foes.blink(x, 0, p); } if (b.decoys.length) FX.text(e.pos.clone().add(new V3(0, 3, 0)), 'ILLUSIONS', '#ff7ae8', 22); Snd.sfx('clone'); },
  doMove(e, m, P, tpos, toT, dT) {
    const b = e.boss, d = b.def, col = new C3(b.col).getHex(); const dmg = (n) => n * (1 + b.phase * 0.12); const self = e.pos.clone(); const T0 = (x, f) => FX.text(e.pos.clone().add(new V3(0, 3.4, 0)), x, '#' + new C3(b.col).getHexString(), 18);
    const cast = (dur) => { b.busy = dur; if (e.hum) { e.hum.a.mode = 'cast'; } };
    switch (m) {
      case 'slam': { cast(1.4); T0('SLAM'); const p = e.pos.clone().addScaledVector(toT, 3); Tele.circle(p, 6.5, 0.9, dmg(24), col, e); Tele.circle(e.pos, 4, 0.9, dmg(18), col, e); Timers.after(0.9, () => { FX.ring(p, col, 9, 0.5); FX.addShake(0.5); Snd.sfx('heavy'); b.exposed = 1.2; }); break; }
      case 'arc': { cast(1.6); T0('ARC LIGHTNING'); for (let i = -2; i <= 2; i++) { const dir = toT.clone().applyAxisAngle(new V3(0, 1, 0), i * 0.22); Tele.line(e.pos, dir, 28, 2.2, 0.9 + Math.abs(i) * 0.08, dmg(14), col, e); } break; }
      case 'charge': { cast(1.8); T0('CHARGE'); const dir = toT.clone(); Tele.line(e.pos, dir, 32, 3.2, 0.9, dmg(26), col, e, () => { }); b.moving = (() => { let t = 0; return (dt) => { t += dt; if (t > 0.9 && t < 1.5) { const sp = 36; e.pos.addScaledVector(dir, sp * dt); Col.resolve(e.pos, e.radius, 1.8, 0.5, false); if (e.hum) { e.hum.a.mode = 'run'; e.hum.a.spdN = 1; } if (e.pos.distanceTo(P.pos) < 2.4 && !b.hitCharge) { b.hitCharge = true; P.hurt(dmg(24), e.pos, 'charge', { knock: 14 }); } FX.trail && FX.trail(e.pos.clone().add(new V3(0, 1, 0)), col); } if (t > 1.5) { b.hitCharge = false; b.exposed = 1.6; } }; })(); break; }
      case 'nova': { cast(2.0); T0('NOVA'); for (const r of [6, 12, 18]) Tele.circle(e.pos, r, 1.6, 0, col, e); Timers.after(1.6, () => { FX.ring(e.pos, col, 22, 0.8); FX.addShake(0.8); Snd.sfx('boom', 0.7); const dd = dist2(P.pos.x, P.pos.z, e.pos.x, e.pos.z); if (dd < 22 && !(P.pos.y > e.pos.y + 3.5) && !(P.phaseT > 0)) P.hurt(dmg(30), e.pos, 'nova', { knock: 12 }); b.exposed = 2.0; }); break; }
      case 'overcharge': { cast(3.2); T0('OVERCHARGE'); e.immune = true; const s = Timers.every ? null : null; for (let i = 0; i < 6; i++) Timers.after(0.4 + i * 0.4, () => { const a = rnd(0, TAU); const p = P.pos.clone().add(new V3(Math.cos(a) * rnd(0, 5), 0, Math.sin(a) * rnd(0, 5))); Tele.circle(p, 3.2, 0.7, dmg(16), col, e); }); Timers.after(3.2, () => { e.immune = false; b.exposed = 3.5; FX.text(e.pos.clone().add(new V3(0, 3, 0)), 'EXHAUSTED — ATTACK!', '#ffd23a', 24); e.dazed = 0; }); break; }
      case 'dash': { cast(1.1); T0('DASH'); const to = tpos.clone().add(new V3(rnd(-3, 3), 0, rnd(-3, 3))); Tele.circle(to, 3, 0.55, dmg(16), col, e); Timers.after(0.5, () => { if (e.ko) return; Foes.blink(e, 0, to); }); break; }
      case 'shards': { cast(1.5); T0('SHARDS'); const n = 7 + b.phase * 2; for (let i = 0; i < n; i++) Timers.after(0.4 + i * 0.07, () => { if (e.ko) return; const dir = new V3().subVectors(P.pos.clone().add(new V3(rnd(-3, 3), 1.2, rnd(-3, 3))), e.pos.clone().add(new V3(0, 1.6, 0))).normalize(); Proj.spawn({ pos: e.pos.clone().add(new V3(0, 1.6, 0)), vel: dir.multiplyScalar(36), dmg: dmg(8), color: col, owner: e, life: 3, homing: b.phase >= 2 ? 1.2 : 0 }); Snd.sfx('shot', 0.4); }); break; }
      case 'freeze': { cast(1.5); T0('FLASH FREEZE'); Tele.circle(P.pos.clone(), 5, 1.0, dmg(14), col, e, (hit) => { if (hit) { P.stunT = 1.1; P.vel.set(0, 0, 0); FX.text(P.pos.clone().add(new V3(0, 2, 0)), 'FROZEN', '#aef', 22); G.frozenFx = 1.1; } }); break; }
      case 'blizzard': { cast(2.4); T0('BLIZZARD'); this.field(e, 'slow', P.pos, 14, 9, col); for (let i = 0; i < 5; i++) Timers.after(0.4 + i * 0.35, () => { Tele.circle(P.pos.clone().add(new V3(rnd(-6, 6), 0, rnd(-6, 6))), 3.4, 0.9, dmg(12), col, e); }); break; }
      case 'freezeall': { cast(2.4); T0('ABSOLUTE ZERO'); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + b.t; Tele.line(e.pos, new V3(Math.cos(a), 0, Math.sin(a)), 24, 3, 1.4, dmg(16), col, e); } Timers.after(1.6, () => { b.exposed = 2.2; }); break; }
      case 'well': { cast(2.2); T0('GRAVITY WELL'); const p = P.pos.clone().add(new V3(rnd(-8, 8), 0, rnd(-8, 8))); this.field(e, 'pull', p, 14, 6, col); Tele.circle(p, 2.5, 3, dmg(26), col, e); break; }
      case 'crush': { cast(1.6); T0('CRUSH'); Tele.circle(P.pos.clone(), 4.5, 1.2, dmg(26), col, e, () => { b.exposed = 1.0; }); Timers.after(0.5, () => { Tele.circle(P.pos.clone().add(new V3(rnd(-5, 5), 0, rnd(-5, 5))), 4.5, 1.0, dmg(26), col, e); }); break; }
      case 'toss': { cast(1.8); T0('DEBRIS'); const cars = G.cars.filter((c) => c.pos.distanceTo(e.pos) < 40 && !c.thrown).slice(0, 3); for (let i = 0; i < 3; i++) { const c = cars[i]; Timers.after(0.3 + i * 0.5, () => { const tp = P.pos.clone(); if (c && !c.removed) { c.thrown = true; const dir = new V3().subVectors(tp, c.pos); const L = dir.length(); dir.normalize(); c.vel.set(dir.x * 36, 14 + L * 0.12, dir.z * 36); c.spin.set(rnd(-1, 1) * 3, 2, rnd(-1, 1) * 3); Tele.circle(tp, 4, 0.9, dmg(24), col, e); } else { Tele.circle(tp, 4, 0.9, dmg(20), col, e); FX.debris(tp.clone().add(new V3(0, 8, 0)), 0x777777, 10); } }); } break; }
      case 'orbit': { cast(2.4); T0('ORBITAL STRIKE'); for (let i = 0; i < 7; i++) Timers.after(i * 0.28, () => { if (e.ko) return; const a = i * 0.9 + b.t; const p = P.pos.clone().add(P.vel.clone().multiplyScalar(0.5)).add(new V3(Math.cos(a) * 3.5, 0, Math.sin(a) * 3.5)); Tele.circle(p, 3, 0.9, dmg(16), col, e); }); break; }
      case 'collapse': { cast(3.0); T0('COLLAPSE'); const p = P.pos.clone(); this.field(e, 'pull', p, 18, 3.2, col); Tele.circle(p, 7, 3.0, dmg(34), col, e, () => { b.exposed = 2.5; }); break; }
      case 'quake': { cast(2.2); T0('FAULT LINE'); for (let i = 0; i < 5; i++) { const dir = toT.clone().applyAxisAngle(new V3(0, 1, 0), (i - 2) * 0.35); Timers.after(i * 0.12, () => Tele.line(e.pos, dir, 34, 2.6, 1.0, dmg(20), col, e)); } break; }
      case 'pillars': { cast(2.0); T0('RUPTURE'); for (let i = 0; i < 9; i++) { const a = i * TAU / 9; const p = e.pos.clone().add(new V3(Math.cos(a) * (6 + (i % 3) * 4), 0, Math.sin(a) * (6 + (i % 3) * 4))); Timers.after(i * 0.12, () => Tele.circle(p, 2.8, 0.9, dmg(18), col, e, () => { FX.debris(p, 0x8a7a5a, 12); })); } Tele.circle(P.pos.clone(), 3, 1.2, dmg(22), col, e); break; }
      case 'stasis': { cast(1.8); T0('STASIS'); const p = P.pos.clone(); Tele.circle(p, 4.5, 1.1, dmg(10), col, e, (hit) => { if (hit && P.phaseT <= 0) { P.stunT = 1.4; P.vel.set(0, 0, 0); G.stasisFx = 1.4; FX.text(P.pos.clone().add(new V3(0, 2, 0)), 'TIME-LOCKED', '#6fd', 22); Timers.after(0.4, () => { if (!e.ko) { Foes.blink(e, 0, P.pos.clone().add(new V3(3, 0, 0))); P.hurt(dmg(22), e.pos, 'stasis', { knock: 8, noPerfect: true }); } }); } }); break; }
      case 'slowfield': { cast(1.8); T0('TEMPORAL FIELD'); this.field(e, 'slow', P.pos.clone().add(new V3(rnd(-6, 6), 0, rnd(-6, 6))), 13, 8, col); break; }
      case 'decoys': { cast(1.4); this.decoys(e, 2 + b.phase); break; }
      case 'vanish': { cast(2.0); T0('VANISH'); FX.burst(e.pos.clone().add(new V3(0, 1, 0)), col, 20, 6, 0.2, 0.5); b.hidden = true; b.hiddenT = 1.4; const a = rnd(0, TAU); const behind = P.pos.clone().add(new V3(Math.cos(a) * 7, 0, Math.sin(a) * 7)); e.pos.x = behind.x; e.pos.z = behind.z; e.pos.y = Col.groundAt(behind.x, behind.z, P.pos.y + 3, 0.5, 4); Tele.circle(e.pos, 5, 1.5, dmg(20), col, e, () => { b.exposed = 1.8; }); break; }
      case 'drain': { cast(2.6); T0('SPEED DRAIN'); b.drainT = 2.6; FX.text(P.pos.clone().add(new V3(0, 2.4, 0)), 'ENERGY DRAIN — BREAK LINE OF SIGHT', '#ccd', 16); break; }
      case 'nullfield': { cast(2.0); T0('NULL FIELD'); b.nullT = 8; this.field(e, 'slow', e.pos.clone(), 20, 8, col); FX.text(P.pos.clone().add(new V3(0, 2.4, 0)), 'SPEED SUPPRESSED', '#ccd', 18); break; }
      default: cast(1);
    }
  },
  onKO(e) {
    const b = e.boss; if (!b) return; for (const x of b.decoys) if (x && !x.removed) Foes.remove(x); if (b.field) { G.scene.remove(b.field.mesh); b.field = null; } Tele.clear(); Proj.clear(); P_resetCaps(); Snd.music('calm'); Game.slowmo(0.2, 1.8); FX.explosion(e.pos.clone().add(new V3(0, 1.5, 0)), 1.2); FX.ring(e.pos, new C3(b.col).getHex(), 30, 1.2); FX.addShake(1); UI.bossBar(null); G.boss = null; this.cur = null; Prog.addXP(450, e.pos.clone().add(new V3(0, 3, 0))); Bus.emit('bossDown', b.id);
  },
};
function P_resetCaps() { Player.capMul = 1; Player.slowed = 0; Player.stunT = 0; }
Bus.on('foeKO', (e) => { if (e.boss) Bosses.onKO(e); });
