'use strict';
// ============================================================================
// ENEMIES: AI, projectiles, telegraphs, tornadoes
// ============================================================================
const ETYPES = {
  thug: { name: 'Street Thug', hp: 55, speed: 5.6, melee: true, dmg: 8, xp: 18, scale: 1, outfit: 1, col: ['#3a2a2a', '#222'], radius: 0.5 },
  gangster: { name: 'Gangster', hp: 48, speed: 4.6, ranged: true, dmg: 6, armed: true, xp: 22, outfit: 2, col: ['#2a2a3a', '#1c1c24'], radius: 0.5, fire: 1.5 },
  merc: { name: 'Armored Mercenary', hp: 130, speed: 5.0, ranged: true, burst: 3, dmg: 6, armed: true, armor: 0.35, adapt: true, xp: 42, outfit: 5, col: ['#2e3a2e', '#1a221a'], radius: 0.55, fire: 2.2 },
  shield: { name: 'Riot Mercenary', hp: 150, speed: 4.4, melee: true, dmg: 12, shield: true, armor: 0.3, adapt: true, xp: 45, outfit: 5, col: ['#2a3040', '#1a1e28'], radius: 0.6 },
  scientist: { name: 'Rogue Scientist', hp: 50, speed: 4.0, caster: true, dmg: 14, xp: 30, outfit: 3, col: ['#e8eef0', '#2a2a34'], radius: 0.5, fire: 3 },
  drone: { name: 'Combat Drone', hp: 42, speed: 9, ranged: true, fly: true, dmg: 5, xp: 22, radius: 0.7, fire: 1.8, mech: true },
  enhanced: { name: 'Enhanced Human', hp: 230, speed: 5.5, melee: true, charge: true, dmg: 18, adapt: true, xp: 70, scale: 1.28, outfit: 0, col: ['#5a2a6a', '#1a1a1a'], radius: 0.8, glow: 0xff6633 },
  speedster: { name: 'Rogue Speedster', hp: 170, speed: 15, blink: true, melee: true, dmg: 10, adapt: true, xp: 95, hero: true, outfit: 0, radius: 0.5, glow: 0xffaa22 },
};
const Foes = {
  tokens: 0, lastKills: 0,
  spawn(type, pos, o = {}) {
    if (pos && !G.interior && pos.y - groundHeight(pos.x, pos.z) < 3) { pos = pos.clone(); freeSpot(pos, 1.2); } // never spawn inside a building footprint
    const d = Object.assign({}, ETYPES[type] || ETYPES.thug, o.override || {}); const e = { type, def: d, name: o.name || d.name, pos: pos.clone(), vel: new V3(), yaw: rnd(0, TAU), hp: d.hp * (o.hpMul || 1) * (Settings.difficulty === 'hard' ? 1.25 : Settings.difficulty === 'easy' ? 0.8 : 1), state: 'idle', t: rnd(0, 1), radius: d.radius || 0.5, armed: !!d.armed, stun: 0, ko: false, removed: false, dazed: 0, adapt: { last: '', n: 0, res: {} }, cd: rnd(0.5, 2), flash: 0, team: 'foe', group: o.group, hover: 0, shieldUp: !!d.shield, aware: !!o.aware, charge: null, boss: o.boss || null, xp: o.xp ?? d.xp, noXp: o.noXp, anchor: pos.clone(), patrol: o.patrol };
    e.maxHp = e.hp; e.height = 1.8 * (d.scale || 1);
    if (d.mech) { e.mesh = this.droneMesh(); e.hum = null; e.hover = rnd(5, 8); e.pos.y = groundHeight(pos.x, pos.z) + e.hover; }
    else { const app = o.app || this.appFor(type, d); e.hum = Char.build(app, { hero: !!d.hero || !!o.hero, scale: d.scale || 1, detail: true, real: true, civil: true, lod: !(o.boss || d.hero), gear: o.boss || o.hero || o.app ? null : this.toyGear(type) }); e.mesh = e.hum.group; this.decorate(e, type); if (o.boss && Assets.has('boss_' + o.boss.id)) e.hum.spine.add(Assets.make('boss_' + o.boss.id, { shadow: false })); }
    e.mesh.position.copy(e.pos); G.scene.add(e.mesh); G.enemies.push(e); if (e.armed) this.giveGun(e); return e;
  },
  appFor(type, d) {
    const base = randomNPCApp(); base.outfit = d.outfit ?? 1; base.outfitCol = d.col ? d.col[0] : '#333'; base.bottomCol = d.col ? d.col[1] : '#222'; base.hairColor = pick(['#111', '#2a1a10', '#555']);
    if (type === 'speedster') { Object.assign(base, { c1: '#2a2a3a', c2: '#ffaa22', suit: 0, bootsCol: '#2a2a3a', glovesCol: '#2a2a3a', emblem: 0, mask: 3, lightning: '#ffaa22', eyeGlow: '#ffaa22' }); }
    return base;
  },
  // Resolve cosmetic options before the rig is batched. A missing kit deliberately
  // falls through to the original geometry in decorate().
  toyGear(type) {
    if (!Char.toyOK() || !Assets.has('figure_gear')) return null;
    if (type === 'merc' || type === 'shield') {
      const shield = type === 'shield', shell = shield ? '#347493' : '#5c638b';
      const accent = shield ? '#ffbf39' : '#ff6848';
      return {
        hat: 'guard', shell, accent,
        colors: { outfitCol: '#29415c', bottomCol: '#253c59', sleeve: shell, trim: accent, shoe: '#23364c', sneakers: false },
        parts: [['head','brow_guard','#152337'], ['head','visor_guard','#ffc877'],
          ['spine','harness','#1d3046'], ['spine','cuirass',shell], ['spine','reflectors',accent]],
      };
    }
    if (type === 'thug') return {
      colors: { outfitCol: '#a33632', bottomCol: '#343750', hair: 1, trim: '#ffcc64' },
      parts: [['head','bandana','#ffab3e']],
    };
    if (type === 'gangster') return {
      colors: { outfitCol: '#7e345e', bottomCol: '#323c5f', trim: '#ffa454' },
      parts: [['head','shades','#202639']],
    };
    if (type === 'scientist') return {
      colors: { trim: '#1a7b82' }, parts: [['head','goggles','#2a3952'], ['head','optics','#62efbe']],
    };
    if (type === 'enhanced') return {
      colors: { outfitCol: '#723996', bottomCol: '#43315d', trim: '#ffb546' },
      parts: [['spine','charge','#ff8a35']],
    };
    return null;
  },
  toyShield(h) {
    const frame = new T.Group(), parts = Parts();
    for (const [name, col] of [['rim','#172f48'],['shell','#397ca1'],['signal','#ffc945']]) {
      parts.add(frame, toyColored('toy_guard_'+name,col),h.mats.toy);
    }
    const glass = new T.MeshStandardMaterial({ color: 0xa7eeff, transparent: true, opacity: .26, depthWrite: false, roughness: .2 });
    parts.add(frame,toyGeo('toy_guard_window'),glass); parts.flush();
    h.pelvis.add(frame); h.shield = frame;
    return frame;
  },
  decorate(e, type) {
    const h = e.hum; if (!h) return; const B = h.B; const R = h.real; // R: sculpted body (head joint at y 1.58, eyes +0.07, brow +0.10, crown +0.2; chest centre ~0.27 above the spine joint)
    if (h.toy && h.hasGear) {
      if (type === 'shield') e.shieldMesh = this.toyShield(h);
      return;
    }
    const GA = (n, o) => Assets.make(n, Object.assign({ shadow: false }, o));
    if ((type === 'merc' || type === 'shield') && R && Assets.has('gear_helmet')) { const v = GA('gear_vest'); v.position.y = 0.25; h.spine.add(v); h.head.add(GA('gear_helmet')); }
    else if (type === 'merc' || type === 'shield') {
      const vest = R ? Char.boxm(0.35, 0.3, 0.2, Char.mat('#202820', 0.7)) : Char.boxm(B.w * 1.15, 0.42, B.t * 1.2, Char.mat('#202820', 0.7)); vest.position.y = R ? 0.25 : 0.3; if (R) vest.position.z = 0.0; h.spine.add(vest);
      const helm = Char.ball(R ? 0.115 : 0.13, Char.mat('#1c241c', 0.5, 0.3), 1, R ? 0.62 : 1.0, R ? 1.18 : 1.05); helm.position.set(0, R ? 0.175 : 0.14, R ? 0.01 : 0); h.head.add(helm);
      const vis = Char.boxm(R ? 0.15 : 0.17, 0.03, 0.04, new T.MeshBasicMaterial({ color: new C3(0xff4422).multiplyScalar(2) })); if (R) vis.position.set(0, 0.105, 0.13); else vis.position.set(0, 0.125, 0.1); h.head.add(vis);
    }
    if (type === 'thug') {
      if (R) { const band = new T.Mesh(new T.TorusGeometry(0.1, 0.014, 6, 18), Char.mat('#a02020', 0.8)); band.rotation.x = Math.PI / 2; band.scale.set(0.98, 1.2, 1); band.position.set(0, 0.135, 0.045); h.head.add(band); }
      else { const band = Char.boxm(0.23, 0.04, 0.23, Char.mat('#a02020', 0.8)); band.position.y = 0.2; h.head.add(band); }
    }
    if (type === 'shield') { const sh = Assets.has('gear_shield') ? GA('gear_shield') : Char.boxm(0.9, 1.3, 0.08, Char.mat('#3a4a5a', 0.4, 0.6)); sh.position.set(0, -0.2, 0.3); h.aL.el.add(sh); e.shieldMesh = sh; }
    if (type === 'enhanced' && R && Assets.has('gear_veins')) { const v = GA('gear_veins'); v.position.set(0, 0.3, 0.125); h.spine.add(v); }
    else if (type === 'enhanced') { const g = new T.MeshBasicMaterial({ color: new C3(0xff6633).multiplyScalar(2.5) }); for (const s of [-1, 1]) { const v = Char.boxm(0.03, 0.35, 0.02, g); v.position.set(s * 0.1, 0.3, R ? 0.125 : B.t / 2 + 0.01); h.spine.add(v); } }
    if (type === 'scientist' && R && Assets.has('gear_goggles')) h.head.add(GA('gear_goggles'));
    else if (type === 'scientist') { const gg = Char.boxm(R ? 0.16 : 0.2, R ? 0.028 : 0.05, R ? 0.02 : 0.05, new T.MeshBasicMaterial({ color: new C3(0x66ff99).multiplyScalar(2) })); if (R) gg.position.set(0, 0.076, 0.15); else gg.position.set(0, 0.125, 0.1); h.head.add(gg); }
  },
  giveGun(e) { if (!e.hum) return; const g = Assets.has('enemy_pistol') ? Assets.make('enemy_pistol', { s: 1.2, shadow: false }) : Char.boxm(0.07, 0.1, 0.32, Char.mat('#222', 0.4, 0.6)); g.position.set(0, -0.3, 0.12); e.hum.aR.el.add(g); e.gun = g; },
  droneMesh() {
    if (Assets.has('drone_unit')) { const m = Assets.make(Assets.tn('drone_unit'), { s: 1.05 }); const w = new T.Group(); w.add(m); return w; }
    const g = new T.Group(); const body = Char.ball(0.45, Char.mat('#3a4048', 0.4, 0.7)); g.add(body); const eye = Char.ball(0.16, new T.MeshBasicMaterial({ color: new C3(0xff2222).multiplyScalar(2.5) })); eye.position.z = 0.38; g.add(eye);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const arm = Char.boxm(0.7, 0.05, 0.06, Char.mat('#2a2e34', 0.5, 0.6)); arm.position.set(Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4); arm.rotation.y = -a; g.add(arm); const rot = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 0.02, 12), Char.mat('#667', 0.5, 0.4, { transparent: true, opacity: 0.5 })); rot.position.set(Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75); g.add(rot); }
    return g;
  },
  disarm(e) { if (!e.armed) return; e.armed = false; if (e.gun) { e.gun.parent.remove(e.gun); const p = e.pos.clone().add(new V3(rnd(-2, 2), 1, rnd(-2, 2))); FX.spark(p, 0xffffff, 8, 5, 0.12, 0.5); FX.text(e.pos.clone().add(new V3(0, 2.4, 0)), 'DISARMED', '#fe8', 20); } e.def = Object.assign({}, e.def, { ranged: false, melee: true, burst: 0 }); e.state = 'approach'; e.stun = Math.max(e.stun, 0.6); },
  alive() { return G.enemies.filter((e) => !e.ko && !e.removed); },
  countAlive(group) { let c = 0; for (const e of G.enemies) if (!e.ko && !e.removed && (!group || e.group === group)) c++; return c; },
  clear(group, fast) { for (const e of G.enemies.slice()) if (!group || e.group === group) this.remove(e); },
  remove(e) { e.removed = true; G.scene.remove(e.mesh); Char.disposeFigure(e.mesh); const i = G.enemies.indexOf(e); if (i >= 0) G.enemies.splice(i, 1); },
  hurt(e, dmg, kind, from, o = {}) {
    if (e.ko || e.removed || e.immune) return false; const P = Player; let mul = 1; const def = e.def;
    if (e.boss && Bosses.onHurt && Bosses.onHurt(e, dmg, kind, from, o) === false) return false;
    if (e.state === 'blinking' && !e.dazed) return false;
    if (def.shield && e.shieldUp && (kind === 'light' || kind === 'mirage') && from) { const to = new V3().subVectors(from, e.pos).setY(0).normalize(); const fw = new V3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)); if (to.dot(fw) > 0.3) { FX.spark(e.pos.clone().add(new V3(0, 1.2, 0)).addScaledVector(fw, 0.6), 0xffffff, 6, 4, 0.1, 0.3); Snd.block(e.pos); FX.text(e.pos.clone().add(new V3(0, 2.2, 0)), 'BLOCKED', '#aaf', 16); return false; } }
    if (kind === 'heavy' || kind === 'speedpunch' || kind === 'storm' || kind === 'counter') e.shieldUp = false, setTimeout(() => (e.shieldUp = !!def.shield), 3000);
    if (def.speedster || e.type === 'speedster') { if (!e.dazed && !o.noDodge && Math.random() < 0.3 && e.state !== 'windup' && (kind === 'light')) { this.blink(e, 5); FX.text(e.pos.clone().add(new V3(0, 2.2, 0)), 'DODGED', '#fc6', 16); return false; } }
    if (def.adapt && !e.boss || (e.boss && e.boss.adapt)) { const a = e.adapt; if (kind === a.last) a.n++; else { a.last = kind; a.n = 1; } if (a.res[kind] > 0) { mul *= 0.35; FX.text(e.pos.clone().add(new V3(0, 2.6, 0)), 'RESISTED', '#c9a', 15); } else if (a.n >= 3) { a.res[kind] = 9; a.n = 0; FX.text(e.pos.clone().add(new V3(0, 2.6, 0)), 'ADAPTED: ' + kind.toUpperCase(), '#f8a', 17); } }
    if (def.armor && (kind === 'light' || kind === 'mirage')) mul *= 1 - def.armor; if (def.mech && (kind === 'lightning' || kind === 'storm')) mul *= 3; if (e.type === 'enhanced' && kind === 'lightning') mul *= 0.6;
    if (e.dazed > 0) mul *= 1.4; dmg *= mul; e.hp -= dmg; e.flash = 0.15; Snd.hit(kind, e.pos, dmg); e.aggro = true; e.aware = true; P.fightT = 1.5; G.combatT = 6;
    const hp = e.pos.clone().add(new V3(0, 1.3 * (e.def.scale || 1), 0)); if (!e.def.mech) Gore.hit(hp, from, dmg, kind); FX.spark(hp, kind === 'lightning' || kind === 'storm' ? 0x66ccff : 0xffeeaa, 8, 6, 0.14, 0.35); FX.text(hp.clone().add(new V3(0, 0.6, 0)), String(Math.round(dmg)), kind === 'speedpunch' || kind === 'counter' ? '#ffd23a' : '#fff', clamp(14 + dmg * 0.25, 14, 30));
    if (from && o.knock !== 0) { const k = new V3().subVectors(e.pos, from).setY(0); if (k.lengthSq() < 0.01) k.set(rnd(-1, 1), 0, rnd(-1, 1)); k.normalize().multiplyScalar((o.knock ?? 3) * (e.def.scale > 1.2 ? 0.5 : 1) * (e.boss ? 0.4 : 1)); e.vel.x += k.x; e.vel.z += k.z; if (o.knock > 9 && !e.boss) e.vel.y = 6; }
    if (o.stun && !e.boss) { e.stun = Math.max(e.stun, o.stun * (e.def.scale > 1.2 ? 0.6 : 1)); e.state = 'stagger'; e.hum && (e.hum.a.hit = 0.3); if (e.state === 'windup') e.charge = null; } else if (e.hum) e.hum.a.hit = 0.2;
    if (e.hp <= 0) { this.ko(e, kind); return true; }
    if (!e.boss && e.hp < e.maxHp * 0.22 && e.dazed <= 0 && !def.mech) { e.dazed = 4; e.state = 'dazed'; FX.text(e.pos.clone().add(new V3(0, 2.9, 0)), 'DAZED  [E] TAKEDOWN', '#ff8', 15); }
    if (e.boss) Bosses.afterHurt && Bosses.afterHurt(e);
    return true;
  },
  ko(e, kind, silent) {
    e.ko = true; e.state = 'ko'; e.koT = 0; if (e.hum) e.hum.a.mode = 'ko'; G.stats.kos = (G.stats.kos || 0) + 1; e.hp = 0; if (!silent && !e.def.mech) Snd.ko(e.pos);
    if (!silent) Gore.kill(e, kind, Player.pos); if (!silent) { if (!e.noXp) Prog.addXP(e.xp || 20, e.pos.clone().add(new V3(0, 2, 0))); }
    if (e.def.mech) { FX.explosion(e.pos, 0.35); e.mesh.visible = false; e.vel.set(0, 0, 0); } else { FX.burst(e.pos.clone().add(new V3(0, 1, 0)), 0xffffff, 8, 3, 0.12, 0.4); }
    Bus.emit('foeKO', e); if (!e.boss && Math.random() < 0.25 && !silent) Pickups.drop(e.pos, Math.random() < 0.6 ? 'health' : 'energy');
  },
  blink(e, r, toPos) { const from = e.pos.clone().add(new V3(0, 1, 0)); const a = rnd(0, TAU); const p = toPos ? toPos.clone() : e.pos.clone().add(new V3(Math.cos(a) * r, 0, Math.sin(a) * r)); const col = e.hum ? e.hum.app.lightning : '#ffaa22'; const c = new C3(e.boss ? e.boss.col : col).getHex(); FX.bolt(from, p.clone().add(new V3(0, 1, 0)), c, 0.18, 0.8); FX.burst(from, c, 10, 3, 0.15, 0.3); e.pos.x = p.x; e.pos.z = p.z; e.pos.y = Col.groundAt(p.x, p.z, p.y + 2, 0.4, 3); e.vel.set(0, 0, 0); FX.burst(e.pos.clone().add(new V3(0, 1, 0)), c, 10, 3, 0.15, 0.3); Snd.sfx('zap', 0.6); },
  takedown(e) { if (!e || e.ko || e.dazed <= 0) return false; Game.slowmo(0.2, 0.7); const P = Player; const from = P.pos.clone(); const to = new V3().subVectors(e.pos, from).setY(0).normalize(); P.pos.x = e.pos.x - to.x * 1.4; P.pos.z = e.pos.z - to.z * 1.4; P.yaw = Math.atan2(-to.x, -to.z); P.hum.a.atkKind = 4; P.hum.a.atkT = P.hum.a.atkDur = 0.5; Cam.finisher = 0.7; FX.ring(e.pos, 0xffffff, 6, 0.5, 1); FX.addShake(0.6); Snd.sfx('heavy'); FX.text(e.pos.clone().add(new V3(0, 2.4, 0)), 'TAKEDOWN', '#ffd23a', 24); this.ko(e, 'takedown'); P.hp = Math.min(P.maxHp, P.hp + (P.sk('c5') ? 15 : 6)); G.stats.takedowns = (G.stats.takedowns || 0) + 1; return true; },
  // Direction round an obstacle toward the target for a ground walker or a hovering drone, or null when walking straight is fine. Blocked = no line of sight to the target, or hardly moving
  // for a second; the route is a Nav path refreshed about once a second and followed waypoint by waypoint.
  navDir(e, tpos, dt) {
    e.nvT = (e.nvT || 0) - dt;
    if (e.nvT <= 0) {
      e.nvT = 0.3 + Math.random() * 0.1; const c1 = e.pos.clone(); c1.y += 1.2; const c2 = tpos.clone(); c2.y += 1.2;
      const seen = this.los(c1, c2), moved = e.nvPos ? Math.hypot(e.pos.x - e.nvPos.x, e.pos.z - e.nvPos.z) : 9; e.nvPos = e.pos.clone();
      e.nvStuck = moved < 0.12 * (e.def.speed || 5) ? (e.nvStuck || 0) + 1 : 0; e.nvBlocked = !seen || e.nvStuck >= 3;
    }
    if (!e.nvBlocked) { e.path = null; return null; }
    e.pT = (e.pT || 0) - dt;
    if (e.pT <= 0 && Nav.budget > 0) { Nav.budget--; e.pT = 1 + Math.random() * 0.4; e.path = Nav.path(e.pos.x, e.pos.z, tpos.x, tpos.z, (e.radius || 0.5) + 0.15, e.pos.y, tpos.y); e.pi = 0; }
    const Pth = e.path; if (!Pth || !Pth.length) return null;
    let w = Pth[Math.min(e.pi, Pth.length - 1)]; while (e.pi < Pth.length - 1 && Math.hypot(w.x - e.pos.x, w.z - e.pos.z) < 1.5) { e.pi++; w = Pth[e.pi]; }
    const dx = w.x - e.pos.x, dz = w.z - e.pos.z, l = Math.hypot(dx, dz); return l < 0.05 ? null : new V3(dx / l, 0, dz / l);
  },
  los(from, to) { const d = new V3().subVectors(to, from); const L = d.length(); if (L < 1) return true; d.divideScalar(L); const t = Col.ray(from.x, from.y, from.z, d.x, d.y, d.z, L, (b) => b.kind === 'prop' || b.kind === 'rail'); return t < 0; },
  target(e) { let best = Player, bd = Player.pos.distanceTo(e.pos); for (const c of Player.clones) { if (!c.taunt) continue; const d = c.pos.distanceTo(e.pos); if (d < bd + 8) { best = c; bd = d; } } return best; },
  update(dt) {
    Nav.budget = 1; const P = Player, list = G.enemies; let melee = 0; let combat = false;
    for (const e of list) if (!e.ko && (e.state === 'attack' || e.state === 'windup') && e.def.melee && !e.boss) melee++; this.tokens = melee; // a wind-up holds its token too, otherwise a whole crowd winds up in the same frame
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i]; if (e.removed) continue; for (const k in e.adapt.res) if (e.adapt.res[k] > 0) e.adapt.res[k] -= dt;
      if (e.ko) { e.koT += dt; if (e.hum && !e.def.mech) { e.hum.a.mode = 'ko'; e.mesh.position.copy(e.pos); Char.animate(e.hum, dt); } if (e.koT > (e.boss ? 1e9 : 6) && !e.boss) { this.remove(e); } else if (e.koT > 4.5 && !e.boss && e.mesh) { e.mesh.visible = Math.floor(e.koT * 12) % 2 === 0; } continue; }
      const dist = e.pos.distanceTo(P.pos); if (dist > 220 && !e.boss && !e.mission) { if (dist > 300) this.remove(e); continue; }
      e.mesh.visible = dist < 260; if (e.flash > 0) { e.flash -= dt; }
      this.ai(e, dt, P, dist); if (!e.ko && e.aware && dist < 70) combat = true;
      e.mesh.position.set(e.pos.x, e.pos.y, e.pos.z); if (e.hum) { e.mesh.rotation.y = e.yaw; Char.animate(e.hum, dt); } else { e.mesh.rotation.y = e.yaw; e.mesh.children.forEach((c, k) => { if (c.geometry && c.geometry.type === 'CylinderGeometry') c.rotation.y += dt * 40; }); e.mesh.position.y += Math.sin(G.time * 3 + i) * 0.15; }
    }
    G.combatActive = combat || G.combatT > 0; G.combatT = Math.max(0, (G.combatT || 0) - dt);
  },
  ai(e, dt, P, dist) {
    const d = e.def; const tgt = this.target(e), tpos = tgt.pos || P.pos; const toT = new V3().subVectors(tpos, e.pos).setY(0); const dT = toT.length(); if (dT > 0.01) toT.divideScalar(dT);
    e.t += dt; e.cd -= dt; e.dazed = Math.max(0, e.dazed - dt); if (e.dazed > 0 && e.state !== 'dazed') e.state = 'dazed';
    // physics (knockback)
    if (e.vel.lengthSq() > 0.01 || e.pos.y > groundHeight(e.pos.x, e.pos.z) + 0.05) { e.pos.addScaledVector(e.vel, dt); if (!d.fly) { e.vel.y -= 28 * dt; const g = Col.groundAt(e.pos.x, e.pos.z, e.pos.y, e.radius, 0.6); if (e.pos.y < g) { e.pos.y = g; e.vel.y = 0; } } e.vel.x = damp(e.vel.x, 0, 6, dt); e.vel.z = damp(e.vel.z, 0, 6, dt); Col.resolve(e.pos, e.radius, 1.7, 0.5, false); }
    else if (!d.fly) { e.pos.y = Col.groundAt(e.pos.x, e.pos.z, e.pos.y + 0.5, e.radius, 0.8); }
    if (d.fly) { const gy = Col.groundAt(e.pos.x, e.pos.z, e.pos.y, 0.5, 40); e.pos.y = damp(e.pos.y, gy + e.hover + Math.sin(G.time * 2 + e.t) * 0.5, 2, dt); }
    if (e.stun > 0) { e.stun -= dt; if (e.stun <= 0 && e.state === 'stagger') e.state = 'approach'; return; }
    if (e.state === 'dazed') { if (e.hum) e.hum.a.mode = 'idle'; e.hum && (e.hum.a.fight = false); if (e.dazed <= 0) e.state = 'approach'; return; }
    if (e.still) { if (e.hum) { e.hum.a.mode = 'idle'; e.hum.a.fight = true; } e.yaw = dampAng(e.yaw, Math.atan2(-toT.x, -toT.z), 8, dt); return; }
    if (e.boss) { Bosses.update(e, dt, P, tgt, tpos, toT, dT); return; }
    // awareness
    if (!e.aware) { if (dist < (d.fly ? 40 : 30) && (dist < 10 || this.los(e.pos.clone().add(new V3(0, 1.5, 0)), P.pos.clone().add(new V3(0, 1.5, 0))))) { e.aware = true; e.state = 'approach'; if (e.group) for (const o of G.enemies) if (o.group === e.group && !o.ko) o.aware = true; } else { if (e.hum) { e.hum.a.mode = e.patrol ? 'walk' : 'idle'; e.hum.a.spd = 1.5; } if (e.patrol) { e.t += 0; const a = e.t * 0.3; const tp = e.anchor.clone().add(new V3(Math.cos(a) * 4, 0, Math.sin(a) * 4)); const dd = new V3().subVectors(tp, e.pos).setY(0); if (dd.length() > 0.3) { dd.normalize(); e.pos.addScaledVector(dd, 1.4 * dt); e.yaw = dampAng(e.yaw, Math.atan2(-dd.x, -dd.z), 6, dt); } } return; } }
    const face = (k = 10, dir = toT) => { e.yaw = dampAng(e.yaw, Math.atan2(-dir.x, -dir.z), k, dt); };
    const moveTo = (dir, spd) => { const mv = dir.clone().multiplyScalar(spd * dt); e.pos.add(mv); Col.resolve(e.pos, e.radius, 1.6, 0.5, false); if (e.hum) { e.hum.a.mode = 'run'; e.hum.a.spd = spd; e.hum.a.spdN = spd / 12; } };
    if (e.hum) { e.hum.a.fight = true; }
    const nd = e.state === 'approach' && dT > 2.6 ? this.navDir(e, tpos, dt) : null; // a way round the obstacle when the target is out of sight or the unit is stuck (drones hover at head height, so buildings block them too)
    switch (e.state) {
      case 'idle': case 'stagger': e.state = 'approach'; break;
      case 'approach': {
        face(10, nd || toT); const spd = d.speed * (Settings.difficulty === 'hard' ? 1.1 : 1);
        if (d.melee) { if (dT > 2.0) { const side = nd ? new V3() : new V3(-toT.z, 0, toT.x).multiplyScalar(Math.sin(e.t * 1.5 + e.pos.x) * 0.3); moveTo((nd || toT).clone().add(side).normalize(), spd); } else if (this.tokens < (Settings.difficulty === 'hard' ? 3 : 2) && e.cd <= 0) { e.state = 'windup'; e.t = 0; e.windT = d.blink ? 0.3 : 0.55; this.tokens++; } else { e.hum && (e.hum.a.mode = 'walk', e.hum.a.spd = 2); moveTo(new V3(-toT.z, 0, toT.x), 2.2); } if (d.blink && e.cd <= 0 && dT > 6 && Math.random() < dt * 1.2) { this.blink(e, 0, tpos.clone().addScaledVector(toT, -2.5 + 0)); e.state = 'windup'; e.t = 0; e.windT = 0.25; } if (d.charge && dT > 7 && dT < 22 && e.cd <= 0) { e.state = 'windup'; e.t = 0; e.windT = 0.9; e.charge = { dir: toT.clone(), t: 0 }; Tele.line(e.pos, toT, 24, 2.2, 0.9, 0, 0xff5522); } }
        else if (d.ranged) { const want = d.fly ? 12 : 11; if (nd) moveTo(nd, spd); else if (dT < want - 3) moveTo(toT.clone().multiplyScalar(-1), spd * 0.8); else if (dT > want + 5) moveTo(toT, spd); else { moveTo(new V3(-toT.z, 0, toT.x).multiplyScalar(Math.sin(e.t * 0.7 + e.pos.z) > 0 ? 1 : -1), 3); } if (e.cd <= 0 && dT < 38 && this.los(e.pos.clone().add(new V3(0, 1.5, 0)), tpos.clone().add(new V3(0, 1.4, 0)))) { e.state = 'windup'; e.t = 0; e.windT = (e.def.burst ? 0.9 : 0.8) * (Settings.difficulty === 'hard' ? 0.8 : 1); e.shots = d.burst || 1; } }
        else if (d.caster) { if (nd) moveTo(nd, spd); else if (dT < 9) moveTo(toT.clone().multiplyScalar(-1), spd); else if (dT > 16) moveTo(toT, spd); if (e.cd <= 0 && dT < 30) { e.state = 'windup'; e.t = 0; e.windT = 1.0; Tele.circle(tpos.clone(), 4.2, 1.2, d.dmg, 0x66ffcc, e); } }
        break; }
      case 'windup': {
        face(14); const w = e.windT; if (e.hum) { e.hum.a.mode = 'idle'; if (d.melee) { e.hum.a.atkKind = e.def.charge ? 3 : 0; e.hum.a.atkT = Math.max(e.hum.a.atkT, 0.05); e.hum.a.atkDur = 0.5; } } if (e.charge) e.charge.t += dt; if (d.ranged && e.gun) { e.laser = true; }
        if (Math.random() < dt * 20 && d.melee) FX.spark(e.pos.clone().add(new V3(0, 1.6, 0)), 0xff4422, 1, 1, 0.1, 0.3, 0);
        if (e.t >= w) { e.state = 'attack'; e.t = 0; e.laser = false; this.doAttack(e, P, tgt, tpos, toT, dT); } break; }
      case 'attack': {
        if (e.charge) { const c = e.charge; e.pos.addScaledVector(c.dir, 24 * dt); const rr = Col.resolve(e.pos, e.radius, 1.6, 0.5, false); if (e.hum) { e.hum.a.mode = 'run'; e.hum.a.spdN = 1; e.hum.a.spd = 20; } if (!c.hit && e.pos.distanceTo(P.pos) < 1.8) { c.hit = true; P.hurt(d.dmg * 1.4, e.pos, 'charge', { knock: 12 }); } for (const o of G.enemies) if (o !== e && !o.ko && o.pos.distanceTo(e.pos) < 1.4) { o.vel.x += c.dir.x * 6; o.vel.z += c.dir.z * 6; } if (rr.hit && e.t > 0.15) { e.state = 'dazed'; e.dazed = 2.6; e.charge = null; FX.explosion(e.pos.clone().add(new V3(0, 1, 0)), 0.4); e.hp -= 30; FX.text(e.pos.clone().add(new V3(0, 3, 0)), 'STUNNED  [E] TAKEDOWN', '#ff8', 15); if (e.hp <= 0) this.ko(e, 'wall'); return; } if (e.t > 0.8) { e.charge = null; e.state = 'approach'; e.cd = rnd(2.5, 4); } }
        else if (e.shots > 0 && d.ranged) { if (e.t >= (d.burst ? 0.14 : 0.01) && e.shots > 0) { e.shots--; e.t = 0; this.fire(e, tpos, d); if (e.shots <= 0) { e.state = 'approach'; e.cd = d.fire * rnd(0.8, 1.4); } } }
        else if (e.t > 0.3) { e.state = 'approach'; e.cd = d.blink ? rnd(0.4, 1.0) : rnd(0.9, 1.6); }
        break; }
    }
  },
  doAttack(e, P, tgt, tpos, toT, dT) {
    const d = e.def; if (d.melee && !e.charge) {
      if (e.hum) { e.hum.a.atkKind = Math.floor(rnd(0, 3)); e.hum.a.atkT = e.hum.a.atkDur = 0.3; }
      const hits = d.blink ? 3 : 1; for (let i = 0; i < hits; i++) Timers.after(0.1 + i * 0.22, () => { if (e.ko || e.stun > 0 || e.removed) return; if (d.blink && i > 0) { e.pos.x += (Player.pos.x - e.pos.x) * 0.3; e.pos.z += (Player.pos.z - e.pos.z) * 0.3; } const dd = e.pos.distanceTo(P.pos); if (dd < 2.7 + e.radius && !this.los(e.pos.clone().setY(e.pos.y + 1.2), P.pos.clone().setY(P.pos.y + 1.2))) return; /* a wall between them stops the blow */ if (dd < 2.7 + e.radius) { if (P.dodgeT <= 0 || P.dodgeAge > 0.3) { if (P.hurt(d.dmg, e.pos, 'melee', { knock: 3 })) { FX.spark(P.pos.clone().add(new V3(0, 1.3, 0)), 0xff8844, 6, 4, 0.12, 0.3); } } else P.hurt(d.dmg, e.pos, 'melee'); } else if (dd < 6 && P.dodgeT > 0 && P.dodgeAge < 0.3) { P.hurt(0, e.pos, 'melee'); } if (d.adapt && false) { } });
    }
    if (d.caster) { e.shots = 0; e.state = 'approach'; e.cd = d.fire; }
    if (d.charge) { e.charge = e.charge || { dir: toT.clone(), t: 0 }; }
  },
  fire(e, tpos, d) {
    const from = e.pos.clone().add(new V3(0, d.fly ? 0 : 1.45, 0)).addScaledVector(new V3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)), 0.5); const tp = tpos.clone().add(new V3(0, 1.3, 0)); const spread = (d.burst ? 0.05 : 0.025) * (Settings.difficulty === 'easy' ? 1.6 : 1);
    const dir = tp.sub(from).normalize(); dir.x += rnd(-spread, spread); dir.y += rnd(-spread, spread); dir.z += rnd(-spread, spread); dir.normalize();
    Proj.spawn({ pos: from, vel: dir.multiplyScalar(d.fly ? 34 : 42), dmg: d.dmg, color: d.fly ? 0xff3322 : 0xffcc44, owner: e, life: 3 }); Snd.sfx(d.fly ? 'drone' : 'shot', 0.9, from); FX.spark(from, 0xffdd88, 3, 3, 0.1, 0.15, 0);
  },
};
// ---- projectiles ----
const Proj = {
  list: [], geo: null,
  spawn(o) { if (!this.geo) { this.geo = new T.SphereGeometry(0.14, 8, 6); this.geo.scale(1, 1, 3); } const m = new T.Mesh(this.geo, new T.MeshBasicMaterial({ color: new C3(o.color).multiplyScalar(2.2), toneMapped: false })); m.position.copy(o.pos); G.scene.add(m); o.mesh = m; o.t = 0; this.list.push(o); return o; },
  update(dt) {
    const P = Player; for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]; b.t += dt; const step = b.vel.clone().multiplyScalar(dt); const L = step.length(); b.mesh.lookAt(b.pos.clone().add(b.vel)); let dead = b.t > b.life;
      const d = step.clone().normalize(); const hit = !dead && L > 0 ? Col.ray(b.pos.x, b.pos.y, b.pos.z, d.x, d.y, d.z, L, (bb) => bb.kind === 'rail' || bb.noBlock || bb === b.ignore) : -1; if (hit >= 0) { dead = true; FX.spark(b.pos.clone().addScaledVector(d, hit), 0xffcc66, 6, 4, 0.1, 0.3); }
      b.pos.add(step); b.mesh.position.copy(b.pos);
      if (!dead && b.owner !== P) { const toP = P.pos.clone().add(new V3(0, 1, 0)); const dist = b.pos.distanceTo(toP);
        if (P.vision && dist < 2.8 && !b.reflected) { b.vel.multiplyScalar(-1.4); b.reflected = true; b.owner = P; b.dmg *= 3; FX.text(b.pos, 'CAUGHT', '#7ff', 16); Snd.sfx('perfect', 0.5); }
        else if (dist < 0.85 + (P.sliding ? -0.2 : 0.2) && P.phaseT <= 0 && P.mode !== 'dash') { if (P.hurt(b.dmg, b.pos.clone().sub(b.vel), 'shot', { knock: 1.5 })) { dead = true; } else if (P.dodgeT > 0) { /* dodged */ } }
        for (const c of P.clones) if (b.pos.distanceTo(c.pos.clone().add(new V3(0, 1, 0))) < 1) { dead = true; c.t -= 0.5; }
      } else if (!dead && b.reflected) { for (const e of G.enemies) if (!e.ko && e.pos.distanceTo(b.pos.clone().setY(e.pos.y)) < e.radius + 0.8 && Math.abs(b.pos.y - e.pos.y - 1) < 1.5) { Foes.hurt(e, b.dmg, 'reflect', b.pos, { knock: 4, stun: 0.5 }); dead = true; break; } }
      if (b.homing && !dead) { const dir = P.pos.clone().add(new V3(0, 1, 0)).sub(b.pos).normalize(); b.vel.lerp(dir.multiplyScalar(b.vel.length()), dt * b.homing); }
      if (!dead && Math.random() < 0.5) FX.emit(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, ...(new C3(b.color).toArray()), 0.8, 0.2, 0.2, 0);
      if (dead) { G.scene.remove(b.mesh); b.mesh.material.dispose(); this.list.splice(i, 1); }
    }
  },
  clear() { for (const b of this.list) { G.scene.remove(b.mesh); } this.list.length = 0; },
};
// ---- telegraphed area attacks ----
const Tele = {
  list: [], cg: null, bg: null,
  circle(pos, r, dur, dmg, color = 0xff3322, owner, cb) { return this.add({ kind: 'c', pos: pos.clone().setY(groundHeight(pos.x, pos.z) + 0.15), r, dur, dmg, color, owner, cb }); },
  line(pos, dir, len, width, dur, dmg, color = 0xff3322, owner, cb) { return this.add({ kind: 'l', pos: pos.clone().setY(groundHeight(pos.x, pos.z) + 0.15), dir: dir.clone().setY(0).normalize(), len, width, dur, dmg, color, owner, cb }); },
  add(o) {
    o.t = 0; if (o.kind === 'c') { const g = this.cg || (this.cg = new T.CircleGeometry(1, 40)); o.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); o.mesh.rotation.x = -Math.PI / 2; o.mesh.scale.set(o.r, o.r, 1); o.fill = new T.Mesh(g, new T.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); o.fill.rotation.x = -Math.PI / 2; o.fill.position.y = 0.02; o.mesh.add(o.fill); o.fill.scale.set(0.01, 0.01, 1); o.mesh.position.copy(o.pos); }
    else { const g = this.bg || (this.bg = (() => { const q = new T.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2); return q; })()); o.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); o.mesh.scale.set(o.width, 1, o.len); o.mesh.position.copy(o.pos).addScaledVector(o.dir, o.len / 2); o.mesh.rotation.y = Math.atan2(o.dir.x, o.dir.z); o.fill = new T.Mesh(g, new T.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); o.fill.position.y = 0.02; o.fill.scale.set(1, 1, 0.01); o.mesh.add(o.fill); }
    G.scene.add(o.mesh); this.list.push(o); return o;
  },
  update(dt) {
    const P = Player; for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i]; o.t += dt; const f = clamp(o.t / o.dur, 0, 1); if (o.owner && o.owner.ko) { o.dead = true; } if (o.follow) { o.pos.copy(o.follow()); o.mesh.position.copy(o.pos); }
      if (o.kind === 'c') o.fill.scale.set(f, f, 1); else { o.fill.scale.set(1, 1, Math.max(0.01, f)); o.fill.position.z = -0.5 + f / 2; }
      if (f >= 1 && !o.dead) {
        let hit = false; const pp = P.pos;
        if (o.kind === 'c') { hit = dist2(pp.x, pp.z, o.pos.x, o.pos.z) < o.r && pp.y < o.pos.y + 2.4; FX.ring(o.pos, o.color, o.r, 0.4, 0.2); FX.spark(o.pos, o.color, 20, 10, 0.2, 0.5); FX.addShake(0.25, o.pos); Snd.sfx('explosion', 0.4, o.pos); }
        else { const rel = new V3(pp.x - o.pos.x, 0, pp.z - o.pos.z); const along = rel.dot(o.dir), side = Math.abs(rel.x * o.dir.z - rel.z * o.dir.x); hit = along > 0 && along < o.len && side < o.width / 2 + 0.4; FX.bolt(o.pos.clone().add(new V3(0, 1, 0)), o.pos.clone().addScaledVector(o.dir, o.len).add(new V3(0, 1, 0)), o.color, 0.2, 0.5); }
        if (hit && o.dmg > 0) P.hurt(o.dmg, o.pos, 'area', { knock: 7 }); if (o.cb) o.cb(hit); o.dead = true;
      }
      if (o.dead) { G.scene.remove(o.mesh); o.mesh.material.dispose(); this.list.splice(i, 1); }
    }
  },
  clear() { for (const o of this.list) G.scene.remove(o.mesh); this.list.length = 0; },
};
// ---- tornadoes ----
const Tornadoes = {
  list: [],
  spawn(pos, R, dur) {
    const g = new T.Group(); const mats = []; for (let i = 0; i < 6; i++) { const r = 1 + i * (R / 7); const m = new T.Mesh(new T.CylinderGeometry(r * 1.15, r * 0.55, R * 0.55, 16, 1, true), new T.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.1 + 0.03 * (6 - i), side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); m.position.y = R * 0.55 * (0.5 + i * 0.5); g.add(m); } g.position.copy(pos); G.scene.add(g);
    this.list.push({ g, pos: pos.clone(), R, t: 0, dur, tick: 0 }); Snd.sfx('whoosh'); FX.ring(pos, 0xcfe6ff, R, 0.8);
  },
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i]; o.t += dt; o.tick += dt; o.g.children.forEach((m, k) => { m.rotation.y += dt * (6 - k * 0.5); }); o.pos.addScaledVector(new V3(Math.sin(o.t * 0.7), 0, Math.cos(o.t * 0.9)), dt * 2); o.g.position.copy(o.pos);
      if (Math.random() < dt * 80) { const a = rnd(0, TAU), r = rnd(1, o.R); FX.emit(o.pos.x + Math.cos(a) * r, o.pos.y + rnd(0.5, 3), o.pos.z + Math.sin(a) * r, -Math.sin(a) * 12, rnd(3, 9), Math.cos(a) * 12, 0.8, 0.9, 1, 0.5, 0.3, 0.7, 0); }
      for (const e of G.enemies) { if (e.ko) continue; const d = new V3().subVectors(o.pos, e.pos).setY(0); const L = d.length(); if (L < o.R * 1.5) { d.normalize(); if (!e.boss) { e.vel.x += d.x * 18 * dt; e.vel.z += d.z * 18 * dt; e.vel.y = Math.max(e.vel.y, 5); e.stun = Math.max(e.stun, 0.3); e.state = 'stagger'; } if (L < o.R && o.tick > 0.5) Foes.hurt(e, 9 * (Player.sk('l4') ? 1.4 : 1), 'tornado', o.pos, { knock: 0 }); } }
      for (const c of G.cars) if (c.pos.distanceTo(o.pos) < o.R) { c.vel.y = Math.max(c.vel.y, 6); c.knock(o.pos, 4); }
      for (const n of G.npcs) if (n.pos.distanceTo(o.pos) < o.R * 1.2) n.startle(o.pos);
      if (FX.extinguishNear(o.pos, o.R * 1.1)) { Bus.emit('fireOut'); FX.addShake(0.1); }
      if (o.tick > 0.5) o.tick = 0; if (World.hitProps) World.hitProps(o.pos, o.R * 0.7, true);
      if (o.t > o.dur) { G.scene.remove(o.g); this.list.splice(i, 1); }
    }
  },
};
// ---- pickups ----
const Pickups = {
  list: [],
  drop(pos, kind) { const m = new T.Mesh(new T.OctahedronGeometry(0.28), new T.MeshBasicMaterial({ color: new C3(kind === 'health' ? 0x44ff88 : 0x55ccff).multiplyScalar(2) })); m.position.copy(pos).add(new V3(0, 0.8, 0)); G.scene.add(m); this.list.push({ m, kind, t: 0 }); },
  update(dt) { for (let i = this.list.length - 1; i >= 0; i--) { const o = this.list[i]; o.t += dt; o.m.rotation.y += dt * 3; o.m.position.y += Math.sin(o.t * 4) * 0.004; const d = o.m.position.distanceTo(Player.pos.clone().add(new V3(0, 1, 0))); if (d < 3.5) o.m.position.lerp(Player.pos.clone().add(new V3(0, 1, 0)), 0.2); if (d < 1.2) { if (o.kind === 'health') Player.hp = Math.min(Player.maxHp, Player.hp + 22); else Player.en = Math.min(Player.maxEn, Player.en + 35); Snd.sfx('pickup', 0.9, o.m.position); FX.burst(o.m.position, o.kind === 'health' ? 0x44ff88 : 0x55ccff, 8, 2, 0.15, 0.4); G.scene.remove(o.m); this.list.splice(i, 1); } else if (o.t > 20) { G.scene.remove(o.m); this.list.splice(i, 1); } } },
};
