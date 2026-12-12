'use strict';
// ============================================================================
// PLAYER: super-speed movement, camera, combat, powers
// ============================================================================
const TIERS = [
  { name: 'Awakening', cap: 34, mph: 80, accel: 20 }, { name: 'Developing', cap: 56, mph: 200, accel: 32 }, { name: 'Enhanced', cap: 82, mph: 500, accel: 52 },
  { name: 'Supersonic', cap: 112, mph: 767, accel: 90 }, { name: 'Advanced', cap: 142, mph: 2300, accel: 1e4 }, { name: 'Elite', cap: 172, mph: 7670, accel: 1e4 },
  { name: 'Legendary', cap: 205, mph: 38350, accel: 1e4 }, { name: 'Velocity Master', cap: 245, mph: 0, accel: 1e4 },
];
const Cam = {
  yaw: 0, pitch: 0.15, pos: new V3(), dir: new V3(0, 0, -1), dist: 6, shakeV: new V3(), tgt: new V3(), override: null, fov: 70, roll: 0, lookOverride: null,
  update(dt, P) {
    const cam = G.camera, m = Input.mouse;
    if (G.state === 'play' && !P.locked) {
      let dx = m.dx * 0.0022 * Settings.sens, dy = m.dy * 0.0022 * Settings.sens * (Settings.invertY ? -1 : 1);
      if (Input.freelook && !Input.locked) { const cx = innerWidth / 2, cy = innerHeight / 2, ox = (m.x - cx) / cx, oy = (m.y - cy) / cy; const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v - Math.sign(v) * 0.18); dx = dz(ox) * 2.4 * dt * Settings.sens; dy = dz(oy) * 1.6 * dt * Settings.sens; }
      dx += Input.pad.rx * 2.6 * dt * Settings.sens * (Settings.padSens || 1); dy += Input.pad.ry * 1.8 * dt * Settings.sens * (Settings.padSens || 1);
      let kx = 0, ky = 0; if (Input.keys.ArrowLeft) kx -= 1; if (Input.keys.ArrowRight) kx += 1; if (Input.keys.ArrowUp) ky -= 1; if (Input.keys.ArrowDown) ky += 1; dx += kx * 2.2 * dt; dy += ky * 1.5 * dt;
      this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -1.15, 1.35);
      // auto-align behind runner when sprinting & no look input
      if (!this.fp && P.sprinting && P.speed > 14 && Math.abs(dx) + Math.abs(dy) < 0.0005 && P.mode !== 'wallrun') { const ty = Math.atan2(-P.vel.x, -P.vel.z); this.yaw = dampAng(this.yaw, ty, 1.1 * Math.min(1, P.speed / 60), dt); }
    }
    const sN = P.speedN, tgt = this.tgt.set(P.pos.x, P.pos.y + (P.sliding ? 0.9 : 1.5), P.pos.z);
    this.kick = (this.kick || 0) * Math.exp(-dt * 5.5); this.fov = damp(this.fov, this.fovT || Settings.fov + sN * 26 + (P.swoosh || 0) * 8 + (P.vision ? -8 : 0) + (P.mode === 'wallrun' ? 6 : 0) + this.kick, 7, dt); cam.fov = this.fov; cam.updateProjectionMatrix();
    const cy = Math.cos(this.pitch), fwd = new V3(-Math.sin(this.yaw) * cy, -Math.sin(this.pitch), -Math.cos(this.yaw) * cy);
    this.dir.copy(fwd);
    if (this.override) { cam.position.copy(this.override.pos); cam.lookAt(this.override.look); if (this.override.roll) cam.rotateZ(this.override.roll); this.pos.copy(cam.position); return; }
    let pos;
    if (this.fp) {
      // smoothed eye: crouch/slide blend, step-up smoothing, walking bob, landing dip, strafe lean
      const eyeT = P.sliding ? 0.75 : 1.62; if (this._eye === undefined || P.justTeleported) { this._eye = eyeT; this._py = P.pos.y; this.bobPh = 0; this.dip = 0; this.lean = 0; }
      this._eye = damp(this._eye, eyeT, P.sliding ? 18 : 9, dt); this._py = P.grounded && Math.abs(P.pos.y - this._py) < 1.2 ? damp(this._py, P.pos.y, 28, dt) : P.pos.y;
      const gs = P.grounded && !P.swim ? Math.min(1, P.speed / 6) * (P.speed > 22 ? Math.max(0, 1 - (P.speed - 22) / 18) : 1) : 0; this.bobPh += dt * (6 + Math.min(P.speed, 14) * 0.55) * (gs > 0.05 ? 1 : 0);
      const bobY = Math.sin(this.bobPh * 2) * 0.032 * gs, bobX = Math.cos(this.bobPh) * 0.024 * gs; this.dip = damp(this.dip || 0, 0, 7, dt);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); const strafe = P.vel.x * rx + P.vel.z * rz; this.lean = damp(this.lean || 0, clamp(strafe * 0.0018, -0.045, 0.045), 8, dt);
      pos = new V3(P.pos.x + rx * bobX, this._py + this._eye - (this._py === P.pos.y ? 0 : 0) - this.dip + bobY, P.pos.z + rz * bobX).addScaledVector(fwd, 0.15); this.fpLean = this.lean;
    }
    else {
      const want = 5.2 + sN * 3.4 + (P.vision ? -1 : 0), back = fwd.clone().multiplyScalar(-1); const right = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); const origin = tgt.clone().addScaledVector(right, 0.7 * Math.min(1, want / 5)); Col.resolve(origin, 0.25, 0.4, 0, false); // the over-the-shoulder start point must not sit inside a wall when running along a facade
      let d = want; const hitD = Col.ray(origin.x, origin.y, origin.z, back.x, back.y, back.z, want + 0.5, (b) => b.kind === 'rail' || b.noBlock); if (hitD >= 0) d = Math.max(0.6, hitD - 0.4);
      const gy = groundHeight(origin.x + back.x * d, origin.z + back.z * d); pos = origin.clone().addScaledVector(back, d); if (pos.y < gy + 0.4) pos.y = gy + 0.4;
      this.dist = damp(this.dist, d, d < this.dist ? 30 : 6, dt);
      pos = origin.clone().addScaledVector(back, this.dist); if (pos.y < gy + 0.4) pos.y = gy + 0.4;
    }
    if (!this.pos.lengthSq() || P.justTeleported) this.pos.copy(pos); else this.pos.lerp(pos, 1 - Math.exp(-(this.fp ? 60 : 18 + sN * 20) * dt));
    if (!this.fp && !P.locked && !(P.phaseT > 0)) Col.resolve(this.pos, 0.3, 0.4, 0, false); // last guard: the smoothed camera never rests inside a solid
    cam.position.copy(this.pos);
    if (FX.shake > 0.001) { const s = FX.shake * 0.35; cam.position.x += rnd(-s, s); cam.position.y += rnd(-s, s); cam.position.z += rnd(-s, s); }
    if (!this.fp && !P.locked && !(P.phaseT > 0) && FX.shake > 0.001) Col.resolve(cam.position, 0.3, 0.4, 0, false); // shake must not push the lens into a wall either
    const look = this.lookOverride || cam.position.clone().add(fwd); cam.lookAt(look); this.roll = damp(this.roll, P.mode === 'dodge' ? P.dodgeSide * 0.12 : (P.sliding ? 0.05 : 0), 8, dt); cam.rotateZ(this.roll + (P.swooshRoll || 0) + (this.fp ? -(this.fpLean || 0) : 0) + (P.mode === 'crash' ? Math.sin(G.time * 30) * 0.05 : 0));
  },
};

// Third person (toy hero visible) is the default play view; Settings.view = 'first' (V key) gives the first-person view. Any cutscene, cinematic or scripted camera override switches to the full third-person body.
Object.defineProperty(Cam, 'fp', { get() { return G.state === 'play' && !this.override && !this.lookOverride && Settings.view === 'first'; }, set(v) {} });

const Player = {
  pos: new V3(0, 0, 0), vel: new V3(), yaw: 0, hum: null, hero: false, mode: 'normal', grounded: true, speed: 0, speedN: 0, throttle: 1, sprinting: false, sliding: false,
  hp: 100, maxHp: 100, en: 100, maxEn: 100, h: 1.8, r: 0.42, locked: false, vision: false, coyote: 0, airDash: false, wallN: null, wallBox: null, wallT: 0, dodgeT: 0, dodgeAge: 9, dodgeSide: 0, dodgeCd: 0,
  atkCd: 0, atkBuf: 0, atkBufT: 0, combo: 0, comboT: 0, counterT: 0, phaseT: 0, cd: {}, invuln: 0, noDmgT: 0, lastHurt: 99, afterT: 0, trailT: 0, stepT: 0, crashT: 0, dashT: 0, dashDir: new V3(), dashHit: new Set(), swim: false, justTeleported: false,
  hist: [], histT: 0, rewinding: 0, stunT: 0, clones: [], tornado: null, healHold: false, prevMph: 0, koT: 0, downed: false, castT: 0, fightT: 0, lastGround: 0, ghosts: [], suppress: 0,
  prog() { return G.prog; },
  tier() { return Math.min(7, G.prog.tier || 0); },
  sk(k) { return !!G.prog.skills[k]; },
  has(a) { return !!G.prog.abilities[a]; },
  stats() {
    const t = TIERS[this.tier()], sk = (k) => this.sk(k), cap = t.cap * (1 + (sk('v1') ? 0.06 : 0) + (sk('v6') ? 0.08 : 0) + (sk('v7') ? 0.1 : 0) + (G.prog.postSpeed || 0) * 0.04) * (this.capMul === undefined ? 1 : this.capMul);
    return { cap, accel: t.accel * (sk('v2') ? 1.3 : 1), brake: 38 * (sk('v3') ? 1.35 : 1), grip: 3.0 + (sk('v5') ? 1.6 : 0) + this.tier() * 0.25, dmg: (1 + (sk('c1') ? 0.15 : 0) + (sk('l7') ? 0.2 : 0)) * (Settings.difficulty === 'easy' ? 1.3 : Settings.difficulty === 'hard' ? 0.85 : 1), enCost: (sk('v4') ? 0.8 : 1) * (sk('l5') ? 0.75 : 1), cdMul: sk('t7') ? 0.65 : 1, lDmg: 1 + (sk('l1') ? 0.2 : 0) + (sk('l7') ? 0.3 : 0), regen: 7 + (sk('l7') ? 4 : 0) };
  },
  init() {
    this.maxHp = 100 + (this.sk('c6') ? 25 : 0) + G.prog.level * 3; this.hp = this.maxHp; this.maxEn = 100 + G.prog.level * 2; this.en = this.maxEn;
    this.rebuild(); G.player = this;
  },
  rebuild() {
    if (this.hum) { G.scene.remove(this.hum.group); Char.disposeFigure(this.hum.group); }
    const app = G.prog.app; this.hum = Char.build(app, { hero: this.hero && !!G.prog.flags.suit, detail: true, real: true, civil: true }); G.scene.add(this.hum.group); this.hum.group.position.copy(this.pos); this.hum.group.visible = !Cam.fp;
    this.h = 1.8 * this.hum.scale; this.r = 0.42; this.hum.onStep = (a, side) => this.footstep(a, side);
  },
  // surface under the player for footstep sounds (interiors choose their own floor via Snd.surfaceHint)
  surfaceKind() {
    if (this.swim) return 'water'; if (G.interior) return typeof Snd.surfaceHint === 'function' ? Snd.surfaceHint() : 'tile';
    const x = this.pos.x, z = this.pos.z; if (typeof waterAt === 'function' && waterAt(x, z)) return 'water';
    return x > PARK_RECT.x0 && x < PARK_RECT.x1 && z > PARK_RECT.z0 && z < PARK_RECT.z1 ? 'grass' : 'concrete';
  },
  // called by Char.animate on every foot strike of the player's figure (new audio engine only; the legacy engine keeps the timer in updateEffects)
  footstep(a, side) {
    if (typeof Snd.step !== 'function' || !this.grounded || this.sliding || this.swim || this.downed || G.state !== 'play') return;
    const spdN = a.spdN || 0; // no position: the player's own steps are centred and not attenuated by the (third-person) camera distance, like the old timer; other figures stay positional
    Snd.step(this.surfaceKind(), spdN > 0.55 ? 'sprint' : spdN > 0.12 ? 'run' : 'walk', null, clamp(0.35 + spdN * 0.65, 0.3, 1));
  },
  setHero(v, silent) { if (this.hero === v) return; this.hero = v; this.rebuild(); if (!silent) { FX.burst(this.pos.clone().add(new V3(0, 1, 0)), 0x66ddff, 30, 6, 0.2, 0.5); Snd.sfx('zap'); Bricks.reassemble(this.pos, v ? G.prog.app.c1 : G.prog.app.outfitCol, 22, 0.8, 1.0); } },
  teleport(p, yaw) { this.pos.copy(p); this.vel.set(0, 0, 0); if (yaw !== undefined) { this.yaw = yaw; Cam.yaw = yaw; } this.justTeleported = true; this.mode = 'normal'; this.grounded = false; this.wallN = null; this.hist.length = 0; Cam.pos.set(0, 0, 0); Game._pvOK = false; /* camera cut: no motion-blur smear from the old position */ },
  mph() { const t = TIERS[this.tier()], st = this.stats(); if (t.mph === 0) return 0.2 + 0.79 * clamp(this.speed / st.cap, 0, 1.2); return t.mph * (this.speed / st.cap); },
  speedLabel() { const t = TIERS[this.tier()]; const m = this.mph(); if (t.mph === 0) return { v: (m * 100).toFixed(1), u: '% c' }; if (m >= 767) return { v: (m / 767).toFixed(m / 767 < 10 ? 1 : 0), u: 'MACH' }; return { v: Math.round(m), u: 'MPH' }; },
  // ------------------------------------------------------------------
  hurt(dmg, src, kind = 'hit', opts = {}) {
    if (this.downed || this.invuln > 0 || G.state === 'cutscene' && (!opts.force || Cinema.active)) return false;
    if (this.dodgeT > 0) { if (this.dodgeAge < 0.26 && !opts.noPerfect) this.perfectDodge(src); return false; }
    if (this.phaseT > 0 && !opts.force) return false;
    if (this.mode === 'dash') return false;
    const d = Settings.difficulty, mul = d === 'easy' ? 0.6 : d === 'hard' ? 1.4 : 1; dmg *= mul * (this.sk('c6') ? 0.9 : 1);
    if (opts.cap) dmg = Math.min(dmg, Math.max(0, this.hp - this.maxHp * 0.1)); // environmental hits can't kill
    this.hp -= dmg; this.lastHurt = 0; this.noDmgT = 0; this.hum.a.hit = 0.25; FX.addShake(clamp(dmg / 25, 0.15, 0.7)); FX.flashScreen(0.1); Snd.hurt(dmg); G.hurtFlash = 1; Bus.emit('hurt', dmg); Gore.playerHurt(dmg);
    if (src && kind !== 'fall') { const k = new V3().subVectors(this.pos, src).setY(0).normalize().multiplyScalar(opts.knock || 4); this.vel.x += k.x; this.vel.z += k.z; }
    if (this.hp <= 0) { this.hp = 0; this.down(); }
    return true;
  },
  perfectDodge(src) { if (this.counterT > 0) return; this.counterT = 1.4 + (this.sk('t6') ? 0.8 : 0); Snd.sfx('perfect'); FX.text(this.pos.clone().add(new V3(0, 2.2, 0)), 'PERFECT DODGE', '#7ff', 24); Game.slowmo(0.28, 0.9 + (this.sk('t6') ? 0.6 : 0)); FX.ring(this.pos, 0x66ddff, 4, 0.5); G.stats.perfect = (G.stats.perfect || 0) + 1; this.en = Math.min(this.maxEn, this.en + 20); },
  down() {
    if (this.downed) return; this.downed = true; this.koT = 0; this.hum.a.mode = 'ko'; Snd.ev('combat.player_ko', null, 'crash'); G.stats.defeats = (G.stats.defeats || 0) + 1; UI.fade(true, 0.8); Timers.after(1.6, () => { this.respawn(); }, true);
    UI.toast('KNOCKED OUT', 'Regroup and try again.', 'bad');
  },
  respawn() {
    this.downed = false; const cp = G.checkpoint || { pos: World.pois.apartment.pos.clone(), interior: null }; this.hp = this.maxHp; this.en = this.maxEn; this.mode = 'normal'; this.invuln = 2; this.vel.set(0, 0, 0);
    if (cp.interior && !G.interior) World.enterInterior(cp.interior); else if (!cp.interior && G.interior) World.exitInterior(); this.teleport(cp.pos.clone().add(new V3(0, 0.5, 0)), cp.yaw || 0); Missions.onRespawn && Missions.onRespawn(); UI.fade(false, 0.8);
  },
  // ------------------------------------------------------------------
  update(dtRaw) {
    const dt = dtRaw * G.playerScale; const inp = (G.state === 'play' || (G.state === 'cutscene' && Cinema.active)) && !this.downed && !this.locked; const st = this.stats(); const hero = this.hero;
    this.invuln = Math.max(0, this.invuln - dt); this.dodgeT = Math.max(0, this.dodgeT - dt); this.dodgeAge += dt; this.dodgeCd = Math.max(0, this.dodgeCd - dt); this.counterT = Math.max(0, this.counterT - dt); this.atkCd = Math.max(0, this.atkCd - dt); if (this.atkBuf && (this.atkBufT -= dt) <= 0) this.atkBuf = 0; this.comboT -= dt; this.lastHurt += dt; this.stunT = Math.max(0, this.stunT - dt); this.fightT = Math.max(0, this.fightT - dt); this.suppress = Math.max(0, this.suppress - dt);
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    if (this.comboT <= 0) this.combo = 0;
    // ---- input ----
    const kf = inp && Input.down('forward') ? 1 : 0, kb = inp && Input.down('back') ? 1 : 0, kl = inp && Input.down('left') ? 1 : 0, kr = inp && Input.down('right') ? 1 : 0;
    let ix = kr - kl + (inp ? Input.pad.lx : 0), iz = kb - kf + (inp ? Input.pad.ly : 0); const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
    const sy = Math.sin(Cam.yaw), cyw = Math.cos(Cam.yaw); const wish = new V3(ix * cyw + iz * sy, 0, -ix * sy + iz * cyw); const wl = wish.length(); const moving = wl > 0.05;
    if (inp && Input.wheel) { this.throttle = clamp(this.throttle - Input.wheel * 0.08, 0.12, 1); }
    const tired = this.en < 4; this.sprinting = inp && Input.down('sprint') && moving && !this.stunT;
    // ---- toggles ----
    if (inp) this.abilityInput(st);
    // ---- physics ----
    this.movement(dt, st, wish, wl, inp);
    // ---- energy ----
    const spdFrac = this.speed / st.cap; if (this.sprinting && hero && spdFrac > 0.45) this.en -= dt * (2 + spdFrac * spdFrac * 4) * st.enCost * (this.tier() >= 4 ? 0.5 : 1); else this.en += dt * st.regen * (this.vision ? 0 : 1);
    this.en = clamp(this.en, 0, this.maxEn); if (this.vision) { this.en -= dt * 7 * st.enCost; if (this.en <= 0.5) this.setVision(false); }
    // regen
    if (hero || true) { if (this.lastHurt > (this.sk('c6') ? 3 : 5) && this.hp < this.maxHp && !G.combatActive) this.hp = Math.min(this.maxHp, this.hp + dt * (hero ? 4 : 1.5)); if (this.healHold && this.has('healing')) { this.hp = Math.min(this.maxHp, this.hp + dt * 18); this.en -= dt * 6; if (Math.random() < dt * 20) FX.burst(this.pos.clone().add(new V3(rnd(-0.4, 0.4), rnd(0.2, 1.8), rnd(-0.4, 0.4))), 0x66ff99, 1, 0.5, 0.12, 0.6, 1.5); } }
    this.updateModel(dt); this.updateEffects(dt, st); this.recordHistory(dtRaw);
    this.justTeleported = false;
  },
  abilityInput(st) {
    const hero = this.hero; const cdm = st.cdMul;
    if (Input.pressed('jump')) this.jumpReq = 0.12;
    if (Input.pressed('dodge') && hero && this.dodgeCd <= 0 && !this.sliding) this.startDodge(st);
    if (this.atkBuf && this.atkCd <= 0) { const h = this.atkBuf === 2; this.atkBuf = 0; this.attack(st, h); }
    if (Input.mouse.lp) this.attack(st, false); if (Input.mouse.rp) this.attack(st, true);
    this.healHold = Input.down('heal') && this.has('healing') && this.speed < 3;
    if (!hero) return;
    if (Input.pressed('vision') && this.has('vision')) this.setVision(!this.vision);
    if (this.suppress > 0) { if (Input.pressed('lightning') || Input.pressed('phase')) { UI.toast('SUPPRESSED', 'Powers disabled in the suppression field', 'bad'); } return; }
    const use = (name, cost, cd, fn) => { if (!this.has(name)) return; if ((this.cd[name] || 0) > 0) return; if (this.en < cost * st.enCost) { if (!this.noEnMsg) { UI.toast('NOT ENOUGH ENERGY', '', 'bad'); } return; } this.en -= cost * st.enCost; this.cd[name] = cd * cdm; fn(); };
    if (Input.pressed('lightning')) use('lightning', 14, 0.6, () => this.lightning(st));
    if (Input.pressed('storm')) use('storm', 40, 8, () => this.storm(st));
    if (Input.pressed('phase')) use('phase', 22, 5, () => this.phase(st));
    if (Input.pressed('tornado')) use('tornado', 35, 12, () => this.makeTornado(st));
    if (Input.pressed('clones')) use('clones', 24, 8, () => this.makeClones(st));
    if (Input.pressed('mirage')) use('mirage', 38, 14, () => this.mirage(st));
    if (Input.pressed('boom')) use('boom', 30, 9, () => this.sonicBoom(st));
    if (Input.pressed('flash')) use('flash', 18, 3, () => this.flashStep(st));
    if (Input.pressed('vortex')) use('vortex', 30, 12, () => this.vortex(st));
    if (Input.pressed('trail')) use('trail', 25, 15, () => { this.fireT = 8; Snd.sfx('storm', 0.5); FX.ring(this.pos, 0xff7a1a, 4, 0.5); });
    if (Input.pressed('disarm')) use('disarm', 16, 6, () => this.disarm(st));
    if (Input.pressed('time')) { if (this.has('rewind') && (this.cd.rewind || 0) <= 0 && this.hist.length > 5 && !this.rewinding) { this.cd.rewind = 22 * cdm; this.startRewind(); } }
    if (Input.pressed('temporal') && this.has('temporal')) Missions.temporalKey && Missions.temporalKey();
  },
  setVision(on) { if (on && this.en < 8) return; if (this.vision === on) return; this.vision = on; G.timeScale = on ? (this.sk('t1') ? 0.14 : 0.2) : 1; G.playerScale = on ? 0.55 : 1; Snd.sfx(on ? 'freeze' : 'rewind', 0.6); FX.ring(this.pos, 0x66aaff, 6, 0.6); },
  jumpReq: 0,
  movement(dt, st, wish, wl, inp) {
    const hero = this.hero, v = this.vel, p = this.pos; this.jumpReq = Math.max(0, this.jumpReq - dt);
    if (this.mode === 'crash') { this.crashT -= dt; v.x = damp(v.x, 0, 3, dt); v.z = damp(v.z, 0, 3, dt); if (this.crashT <= 0) { this.mode = 'normal'; } }
    if (this.mode === 'ko') return;
    const brake = inp && Input.down('brake'); const wasGrounded = this.grounded;
    const hs = Math.hypot(v.x, v.z); let target = 0;
    const jog = hero ? 11 : 6.2, walk = hero ? 6 : 3.4; const sprintMax = hero ? st.cap * this.throttle : 8.5 * (this.sprinting ? 1 : 0);
    if (wl > 0.05) { if (this.sprinting && hero && this.en > 0.5) target = Math.max(jog, sprintMax); else if (this.sprinting) target = 8.5; else target = wl > 0.55 ? jog * (hero ? 1 : 0.9) : walk; if (!hero && !this.sprinting) target = wl > 0.7 ? 5.2 : 3.2; }
    if (this.stunT > 0 || this.locked) target = 0;
    if (this.en <= 0.5 && hero) target = Math.min(target, st.cap * 0.45);
    const water = this.swim; if (water) target = Math.min(target, 4.5);
    if (this.tier() < 1 && G.prog.mission < 3 && hero) target = Math.min(target, st.cap * 0.65); // can't control powers yet
    // dash / dodge modes override
    if (this.mode === 'dash') { this.dashT -= dt; v.x = this.dashDir.x * this.dashSpeed; v.z = this.dashDir.z * this.dashSpeed; v.y = this.dashDir.y * this.dashSpeed; this.dashStrike(st); if (this.dashT <= 0) { this.mode = 'normal'; v.multiplyScalar(0.35); this.atkCd = 0.2; } }
    else if (this.dodgeT > 0 && this.mode === 'dodge') { v.x = this.dodgeDir.x * 15; v.z = this.dodgeDir.z * 15; if (this.dodgeT <= 0.02) this.mode = 'normal'; }
    else if (this.mode === 'wallrun') this.wallrun(dt, st, wish, wl, inp);
    else if (this.mode !== 'crash') {
      this.sliding = this.grounded && brake && hs > 6;
      if (this.sliding) { const k = 0.9 + (this.sk('v3') ? 0.5 : 0); v.x = damp(v.x, 0, k, dt); v.z = damp(v.z, 0, k, dt); this.slideDrift(wish, wl, dt); }
      else if (brake && this.grounded) { const k = st.brake * 0.35; v.x = damp(v.x, 0, k * 0.2, dt); v.z = damp(v.z, 0, k * 0.2, dt); }
      else {
        const grip = this.grounded ? (this.sprinting && hs > 30 ? st.grip * 1.6 : Math.max(15, st.grip * 2.6)) : 2.4; const tv = wish.clone().multiplyScalar(target);
        // accelerate toward target; drift when changing direction at speed
        const diff = tv.clone().sub(v).setY(0); let dl = diff.length(); const maxAcc = (target > hs ? st.accel : st.brake) * dt * (this.grounded ? 1 : 0.4);
        const kk = 1 - Math.exp(-grip * dt); let step = diff.clone().multiplyScalar(Math.max(kk, 0)); if (target > hs && st.accel < 1e3) { const sl = step.length(); if (sl > maxAcc) step.multiplyScalar(maxAcc / sl); }
        if (this.tier() >= 4 && target > hs) { step = diff.clone().multiplyScalar(Math.min(1, 12 * dt)); }
        v.x += step.x; v.z += step.z; if (wl < 0.05 && this.grounded) { v.x = damp(v.x, 0, 16, dt); v.z = damp(v.z, 0, 16, dt); }
        // drift sparks
        if (this.grounded && hs > 24 && wl > 0.1) { const lat = Math.abs(v.x * wish.z - v.z * wish.x) / Math.max(1, hs); if (lat > 0.5 && Math.random() < dt * 40) FX.spark(p.clone().add(new V3(0, 0.1, 0)), 0xffcc66, 2, 4, 0.12, 0.3); }
      }
    }
    // gravity & jump
    const gh = Col.groundAt(p.x, p.z, p.y, this.r, 0.75);
    let vy0 = null; // vertical velocity before this frame's gravity: position uses the average of old and new (exact for constant gravity, so jump height does not depend on the frame rate)
    if (this.mode !== 'wallrun' && this.mode !== 'dash') { if (!this.grounded) { vy0 = v.y; v.y -= 30 * dt * (this.vision ? 0.6 : 1); } }
    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    if (this.jumpReq > 0 && (this.grounded || this.coyote > 0) && this.mode !== 'crash' && !this.swim) { const j0 = (hero ? 11.5 : 8.5) + Math.hypot(v.x, v.z) * 0.045, jv = Math.sqrt(j0 * j0 + 0.5 * j0); /* jv keeps the 60 fps apex of the old Euler step */ vy0 = jv; v.y = jv - 30 * dt * (this.vision ? 0.6 : 1); this.grounded = false; this.coyote = 0; this.jumpReq = 0; this.sliding = false; this.airDash = false; Snd.sfx('jump', 0.6); if (this.hero && hs > 20) FX.ring(p, 0x66ddff, 3, 0.35); }
    else if (this.jumpReq > 0 && !this.grounded && hero && !this.airDash && (this.tier() >= 1 || this.sk('v2')) && this.mode !== 'wallrun' && this.mode !== 'crash') { this.airDash = true; vy0 = null; v.y = Math.max(v.y, 9); const f = wl > 0.1 ? wish : new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); const sp = Math.max(hs, 18) * 1.1; v.x = f.x * sp; v.z = f.z * sp; this.jumpReq = 0; Snd.sfx('whoosh', 0.6); FX.ring(p.clone().add(new V3(0, 0.9, 0)), 0x99eeff, 2.5, 0.3, 0); }
    // vault / wall jump when wallrunning handled in wallrun()
    // integrate with substeps
    let vyI = vy0 === null ? v.y : (vy0 + v.y) / 2; const total = new V3(v.x, vyI, v.z).multiplyScalar(dt); const n = Math.max(1, Math.ceil(total.length() / 1.1)); const sub = dt / n; let wallHit = null;
    const phase = this.phaseT > 0; const hgt = this.sliding ? 0.9 : this.h;
    for (let i = 0; i < n; i++) {
      p.x += v.x * sub; p.z += v.z * sub; p.y += vyI * sub;
      const r = Col.resolve(p, this.r, hgt, 0.55, phase); if (r.hit) { wallHit = r; }
      // ceiling
      if (v.y > 0) { const c = Col.ceilingAt(p.x, p.z, p.y, hgt, this.r * 0.8); if (p.y + hgt > c) { p.y = c - hgt; v.y = Math.min(0, v.y); vyI = Math.min(0, vyI); } }
      const g = phase ? groundHeight(p.x, p.z) : Col.groundAt(p.x, p.z, p.y, this.r, 0.75);
      if (p.y <= g + 0.02 && v.y <= 0 && this.mode !== 'wallrun') { if (!this.grounded && v.y < -18) this.land(-v.y); else if (!this.grounded && v.y < -5) Snd.sfx('land', clamp(-v.y / 40, 0.15, 0.5)); p.y = g; v.y = 0; vyI = 0; this.grounded = true; this.lastGround = 0; }
      else if (this.grounded && p.y > g + 0.65) { this.grounded = false; }
      else if (this.grounded && p.y > g + 0.02 && v.y <= 0) { p.y = Math.max(g, p.y - 14 * sub); if (p.y - g < 0.05) p.y = g; }
    }
    // water
    this.swim = false; if (waterAt(p.x, p.z) && p.y < 0.5 && !G.interior) { const sp = Math.hypot(v.x, v.z); if (sp > 20 && (this.has('waterrun') || hero && this.tier() >= 1 || hero && sp > 24)) { p.y = 0.1; v.y = 0; this.grounded = true; if (Math.random() < dt * 40) { FX.spark(p, 0x99ddff, 2, 3, 0.2, 0.5); } if (Math.random() < dt * 10) FX.ring(p, 0xaaddff, 3, 0.5, 0.08); } else { this.swim = true; p.y = -0.9; v.y = 0; this.grounded = true; if (Math.random() < dt * 6) FX.ring(p, 0xaaddff, 1.5, 0.6, 0.9); if (Math.random() < dt * 20) FX.spark(new V3(p.x, 0.1, p.z), 0xaaddff, 2, 2, 0.15, 0.5); } }
    // world bounds
    const B = HALFW + 40; if (!G.interior && G.dimension !== 'field') { if (Math.abs(p.x) > B) { p.x = Math.sign(p.x) * B; v.x = 0; } if (Math.abs(p.z) > B) { p.z = Math.sign(p.z) * B; v.z = 0; } }
    if (p.y < -60) { p.set(p.x, 2, p.z); v.set(0, 0, 0); this.hurt(10, null, 'fall', { cap: true, force: true }); if (G.interior) { const sp = G.interior.spawn; p.copy(sp); } else p.y = groundHeight(p.x, p.z) + 1; }
    // wall interaction
    if (wallHit && this.mode !== 'crash' && this.mode !== 'wallrun' && this.mode !== 'dash') this.wallContact(wallHit, hs, wish, wl, inp, st);
    this.speed = Math.hypot(v.x, v.z); this.speedN = hero ? clamp(this.speed / st.cap, 0, 1) : clamp(this.speed / 12, 0, 0.5);
    if (this.speed > 0.5) this.yawTarget = Math.atan2(-v.x, -v.z); else if (this.yawTarget === undefined) this.yawTarget = this.yaw || 0;
    // facing
    if (Cam.fp) this.yaw = Cam.yaw; else if (this.fightT > 0 && this.fightFace !== undefined && this.speed < 18) this.yaw = dampAng(this.yaw, this.fightFace, 14, dt); else if (this.speed > 0.8 && this.mode !== 'dodge') this.yaw = dampAng(this.yaw, this.yawTarget, this.sprinting ? 10 : 14, dt); else if (inp && (Input.mouse.l || Input.mouse.r)) this.yaw = dampAng(this.yaw, Cam.yaw, 14, dt);
    // sonic boom
    const mph = this.mph(); if (hero && this.prevMph < 767 && mph >= 767 && this.tier() >= 3) { this.boom(); } this.prevMph = mph;
  },
  slideDrift(wish, wl, dt) { if (wl > 0.1) { const v = this.vel, s = Math.hypot(v.x, v.z); const nx = damp(v.x, wish.x * s, 1.2, dt), nz = damp(v.z, wish.z * s, 1.2, dt); const l = Math.hypot(nx, nz) || 1; v.x = nx / l * s; v.z = nz / l * s; } if (Math.random() < dt * 60) FX.spark(this.pos.clone().add(new V3(0, 0.1, 0)), 0xffd080, 2, 5, 0.12, 0.35); },
  land(spd) { Cam.dip = Math.min(0.3, spd * 0.011); Snd.sfx('land', clamp(spd / 40, 0.3, 1)); if (spd > 26) { FX.ring(this.pos, 0xffffff, clamp(spd / 6, 3, 9), 0.5); FX.debris(this.pos, 0x888888, 12); FX.addShake(clamp(spd / 80, 0.1, 0.5)); if (spd > 60 && !this.hero) this.hurt(spd * 0.2, null, 'fall', { cap: true }); } },
  wallContact(r, hs, wish, wl, inp, st) {
    const v = this.vel; const n = new V3(r.nx, 0, r.nz); const vd = new V3(v.x, 0, v.z); const sp = vd.length();
    // velocity into wall component
    const into = -(vd.dot(n)); if (into < 4) { if (into > 0) { v.x += n.x * into; v.z += n.z * into; } return; }
    const facing = sp > 0.1 ? -vd.clone().normalize().dot(n) : 0; const box = r.box; const tall = box && box.y1 - this.pos.y > 3.5 && box.kind !== 'prop' && box.kind !== 'car';
    if (box && box.kind === 'prop' && box.prop && box.prop.alive) { if (sp > 13) { World.breakProp(box.prop, this.pos); v.x *= 0.85; v.z *= 0.85; return; } }
    if (this.hero && this.has('wallrun') !== false && tall && sp > 13 && facing > 0.5 && wl > 0.1 && (inp ? Input.down('forward') || wl > 0.3 : false) && !this.sliding) { this.mode = 'wallrun'; this.wallN = n.clone(); this.wallBox = box; this.wallT = 0; this.grounded = false; Snd.sfx('whoosh', 0.7); this.wallSpeed = Math.max(sp * 0.95, 16); v.x = 0; v.z = 0; this.hum.a.mode = 'wallrun'; return; }
    if (sp > 28 && into > 18) { this.crash(into, n, box); return; }
    v.x += n.x * into * 1.0; v.z += n.z * into * 1.0;
  },
  crash(spd, n, box) {
    this.mode = 'crash'; this.crashT = clamp(0.6 + spd / 90, 0.7, 1.6); this.sliding = false; const v = this.vel; v.x = n.x * 8; v.z = n.z * 8; v.y = 4; this.grounded = false; this.hurt(clamp(spd * 0.14, 4, 28), null, 'crash', { cap: true, force: true, knock: 0 }); FX.addShake(clamp(spd / 60, 0.3, 1)); FX.debris(this.pos.clone().add(new V3(0, 1, 0)), 0x999999, 20); if (spd > 28) Bricks.burst(this.pos.clone().add(new V3(0, 1, 0)), undefined, 12 + (spd * 0.2 | 0), { dir: n, spd: 1.2 }); FX.ring(this.pos.clone().add(new V3(0, 1, 0)), 0xffffff, 6, 0.4); Snd.sfx('crash'); this.hum.a.mode = 'crash'; G.stats.crashes = (G.stats.crashes || 0) + 1;
    if (spd > 36 && box && box.kind === 'bld') World.damageWall && World.damageWall(this.pos);
  },
  wallrun(dt, st, wish, wl, inp) {
    const v = this.vel, n = this.wallN; this.wallT += dt; const up = this.wallSpeed;
    // stick to the wall and climb
    v.y = up * (inp && Input.down('forward') ? 1 : 0.4); this.wallSpeed = Math.max(10, this.wallSpeed - dt * 3);
    const tang = new V3(-n.z, 0, n.x); const side = wish.dot(tang); v.x = tang.x * side * 8 - n.x * 3; v.z = tang.z * side * 8 - n.z * 3; this.yaw = Math.atan2(-(-n.x), -(-n.z)); this.grounded = false;
    this.hum.a.mode = 'wallrun'; if (Math.random() < dt * 50) FX.spark(this.pos.clone().add(new V3(0, 0.1, 0)), 0x99ddff, 1, 3, 0.12, 0.3); this.en -= dt * 2;
    const box = this.wallBox; const top = box ? box.y1 : 1e9;
    if (Input.pressed('jump') || this.jumpReq > 0) { v.x = n.x * 16; v.z = n.z * 16; v.y = 13; this.mode = 'normal'; this.jumpReq = 0; this.airDash = false; Snd.sfx('jump'); return; }
    if (this.pos.y > top - 0.1 || !inp || this.en < 1 || (!Input.down('forward') && this.wallT > 0.3) || this.wallSpeed < 9.5 || this.wallT > 0.15 && !this.touchingWall(n)) {
      if (this.pos.y > top - 1.2) { v.x = -n.x * 10; v.z = -n.z * 10; v.y = 9; Snd.sfx('whoosh', 0.6); } else { v.x = n.x * 2; v.z = n.z * 2; }
      this.mode = 'normal'; this.wallN = null;
    }
  },
  touchingWall(n) { const p = this.pos; const probe = p.clone().addScaledVector(n, -(this.r + 0.25)); const l = Col.near(probe.x, probe.z, 0.4, Col.tmp); for (const b of l) if (probe.x > b.x0 - 0.1 && probe.x < b.x1 + 0.1 && probe.z > b.z0 - 0.1 && probe.z < b.z1 + 0.1 && p.y < b.y1 + 0.2 && !b.noBlock) return true; return false; },
  boom() { Cam.kick = 14; FX.ring(this.pos.clone().add(new V3(0, 1, 0)), 0xffffff, 28, 0.9, 0); FX.ring(this.pos.clone().add(new V3(0, 1, 0)), 0x99ddff, 40, 1.1, 0); FX.addShake(0.7); FX.flashScreen(0.18); Snd.sfx('boom'); G.stats.booms = (G.stats.booms || 0) + 1; for (const c of G.cars) if (c.pos.distanceTo(this.pos) < 30) c.knock(this.pos, 10); for (const n of G.npcs) if (n.pos.distanceTo(this.pos) < 25) n.startle(this.pos); },
  // ------------------ combat --------------------------------------------------
  nearestFoe(range, cone) {
    let best = null, bd = range; const f = new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); if (Input.mouse.l || Input.mouse.r) f.set(-Math.sin(Cam.yaw), 0, -Math.cos(Cam.yaw));
    for (const e of G.enemies) { if (e.ko || e.removed) continue; const d = e.pos.distanceTo(this.pos); if (d > bd) continue; if (cone) { const to = new V3().subVectors(e.pos, this.pos).setY(0).normalize(); if (to.dot(f) < cone) continue; } best = e; bd = d; }
    return best;
  },
  startDodge(st) {
    const f = new V3(-Math.sin(Cam.yaw), 0, -Math.cos(Cam.yaw)), r = new V3(Math.cos(Cam.yaw), 0, -Math.sin(Cam.yaw)); let d = new V3();
    if (Input.down('left')) d.addScaledVector(r, -1); if (Input.down('right')) d.addScaledVector(r, 1); if (Input.down('forward')) d.addScaledVector(f, 1); if (Input.down('back')) d.addScaledVector(f, -1);
    if (d.lengthSq() < 0.01) d.copy(f).multiplyScalar(-1); d.normalize(); this.dodgeDir = d; this.dodgeSide = clamp(d.dot(r), -1, 1) || 1; this.dodgeT = 0.38; this.dodgeAge = 0; this.dodgeCd = this.sk('c3') ? 0.45 : 0.75; this.mode = 'dodge'; this.hum.a.side = this.dodgeSide; Snd.sfx('dodge');
    for (let i = 0; i < 3; i++) this.addGhost(0x66ddff, 0.4 - i * 0.1, i * 0.04); Timers.after(0.38, () => { if (this.mode === 'dodge') this.mode = 'normal'; });
  },
  attack(st, heavy) {
    if (!this.hero || this.mode === 'crash' || this.mode === 'dash' || this.downed || this.stunT > 0) return;
    if (this.atkCd > 0) { if (this.atkCd <= 0.2) { this.atkBuf = heavy ? 2 : 1; this.atkBufT = 0.25; } return; } // a press in the last 0.2 s of recovery is remembered, so mashing at human speed does not drop every second click
    this.atkBuf = 0; const nearest = this.nearestFoe(14, 0.2); this.fightT = 1.2;
    if (nearest) this.fightFace = Math.atan2(-(nearest.pos.x - this.pos.x), -(nearest.pos.z - this.pos.z));
    // counter strike
    if (this.counterT > 0 && nearest) { this.counterStrike(nearest, st); return; }
    // speed punch
    const spdOK = this.speed > st.cap * 0.38 && this.sprinting && this.has('speedpunch') && this.en > 8; if (spdOK && !heavy) { this.speedPunch(st); return; }
    if (heavy) { this.atkCd = 0.75; this.hum.a.atkKind = 3; this.hum.a.atkT = this.hum.a.atkDur = 0.7; this.fightFace = nearest ? this.fightFace : Cam.yaw; Timers.after(0.2, () => { this.meleeHit(3.6, 1.35, 30 * st.dmg, 'heavy', 9, 1.2); FX.ring(this.pos, 0xffaa44, 5, 0.4); FX.addShake(0.4); }); Snd.sfx('whoosh'); return; }
    // light combo
    const maxC = this.sk('c2') ? 5 : 3; this.combo = (this.combo % maxC) + 1; this.comboT = 0.9; const kind = [0, 1, 2, 0, 4][this.combo - 1] ?? 0; this.hum.a.atkKind = kind; this.hum.a.atkT = this.hum.a.atkDur = 0.3; this.atkCd = 0.26; if (nearest && nearest.pos.distanceTo(this.pos) < 7) { const to = new V3().subVectors(nearest.pos, this.pos).setY(0); if (to.length() > 1.4) { to.normalize(); this.vel.x += to.x * 9; this.vel.z += to.z * 9; } }
    Timers.after(0.05, () => { this.meleeHit(2.6, 1.0, (kind === 2 || this.combo >= 4 ? 16 : 11) * st.dmg, 'light', this.combo === maxC ? 7 : 2.5, this.combo === maxC ? 0.5 : 0); }); Snd.sfx('whoosh', 0.5);
  },
  meleeHit(range, half, dmg, kind, knock, stun) {
    const f = this.fightFace !== undefined && this.fightT > 0 ? this.fightFace : this.yaw; const fv = new V3(-Math.sin(f), 0, -Math.cos(f)); let hit = 0;
    for (const e of G.enemies.slice()) { if (e.ko || e.removed) continue; const to = new V3().subVectors(e.pos, this.pos).setY(0); const d = to.length(); if (d > range + e.radius) continue; if (d > 0.5 && to.clone().normalize().dot(fv) < Math.cos(half * 1.3)) continue; if (d > 1 && !Foes.los(this.pos.clone().setY(this.pos.y + 1.2), e.pos.clone().setY(e.pos.y + 1.2))) continue; /* no hitting through walls */ if (Foes.hurt(e, dmg, kind, this.pos, { knock, stun })) hit++; }
    if (World.hitProps) World.hitProps(this.pos.clone().addScaledVector(fv, 1.5), 2.2, kind === 'heavy');
    for (const c of G.cars) if (c.pos.distanceTo(this.pos) < range + 2 && kind === 'heavy') c.knock(this.pos, 6);
    if (hit) { this.combo > 0 && FX.text(this.pos.clone().add(new V3(0, 2.3, 0)), this.combo > 1 ? this.combo + ' HIT' : '', '#ffd', 18); G.stats.hits = (G.stats.hits || 0) + hit; this.en = Math.min(this.maxEn, this.en + 2 * hit); G.comboN = this.combo; }
  },
  speedPunch(st) {
    const t = this.nearestFoe(40, 0.5); const f = t ? new V3().subVectors(t.pos, this.pos).setY(0).normalize() : new V3(this.vel.x, 0, this.vel.z).normalize(); if (!f.lengthSq()) return; this.en -= 8 * st.enCost;
    Cam.kick = 12; this.mode = 'dash'; this.dashT = 0.32; this.dashDir.copy(f); this.dashSpeed = Math.max(this.speed * 1.25, 46); this.dashHit.clear(); this.hum.a.atkKind = 0; this.hum.a.atkT = this.hum.a.atkDur = 0.4; this.yaw = Math.atan2(-f.x, -f.z); this.atkCd = 0.5; Snd.sfx('dash'); this.dashDmg = Math.min(150, 28 + this.speed * 0.9) * st.dmg; if (this.sk('c7')) this.dashDmg *= 1.3;
  },
  dashStrike(st) { for (const e of G.enemies.slice()) { if (e.ko || this.dashHit.has(e)) continue; if (e.pos.distanceTo(this.pos) < 2.3 + e.radius) { this.dashHit.add(e); Foes.hurt(e, this.dashDmg, 'speedpunch', this.pos, { knock: 16, stun: 1.0 }); FX.ring(e.pos, 0xffffff, 6, 0.35, 1); FX.addShake(0.6); Game.slowmo(0.4, 0.18); if (this.sk('c7')) { this.dashT += 0.12; } } } for (const c of G.cars) if (!c.thrown && c.pos.distanceTo(this.pos) < 3.2) { c.knock(this.pos, 22); FX.addShake(0.5); } if (World.hitProps) World.hitProps(this.pos, 3, true); },
  counterStrike(e, st) {
    this.counterT = 0; const dir = new V3(-Math.sin(e.yaw || 0), 0, -Math.cos(e.yaw || 0)); const dest = e.pos.clone().addScaledVector(dir, -1.8); for (let i = 0; i < 4; i++) this.addGhost(0x66ddff, 0.5, i * 0.03); FX.bolt(this.pos.clone().add(new V3(0, 1, 0)), dest.clone().add(new V3(0, 1, 0)), 0x99eeff, 0.2); this.pos.x = dest.x; this.pos.z = dest.z; this.yaw = Math.atan2(-(e.pos.x - dest.x), -(e.pos.z - dest.z)); this.fightFace = this.yaw; this.hum.a.atkKind = 4; this.hum.a.atkT = this.hum.a.atkDur = 0.4; this.atkCd = 0.4; Foes.hurt(e, 55 * st.dmg * (this.sk('c4') ? 1.8 : 1), 'counter', this.pos, { knock: 10, stun: 1.4 }); FX.ring(e.pos, 0xffffff, 5, 0.4, 1); FX.addShake(0.5); Snd.sfx('heavy'); G.stats.counters = (G.stats.counters || 0) + 1;
  },
  // ------------------ powers ----------------------------------------------------
  lightning(st) {
    Cam.kick = 4;
    const from = this.pos.clone().add(new V3(0, 1.4, 0)); const aim = Cam.dir.clone(); this.hum.a.mode === 'run' ? 0 : 0; this.castT = 0.3; this.hum.a.atkKind = -1; let target = null, bd = 60;
    for (const e of G.enemies) { if (e.ko) continue; const to = new V3().subVectors(e.pos, from); const d = to.length(); if (d > bd) continue; if (to.clone().normalize().dot(aim) > 0.93) { target = e; bd = d; } }
    const col = new C3(G.prog.app.lightning).getHex(); let end;
    if (target) { end = target.pos.clone().add(new V3(0, 1.2, 0)); } else { const t = Col.ray(from.x, from.y, from.z, aim.x, aim.y, aim.z, 60); end = from.clone().addScaledVector(aim, t > 0 ? t : 60); }
    FX.bolt(from, end, col, 0.22, 0.8); FX.bolt(from, end, 0xffffff, 0.12, 0.4); FX.spark(end, col, 14, 8, 0.2, 0.5); Snd.sfx('zap'); const dmg = 26 * st.lDmg * st.dmg;
    if (target) { Foes.hurt(target, dmg, 'lightning', this.pos, { knock: 4, stun: 0.6 }); let last = target, hits = [target]; const chain = this.sk('l2') ? 4 : 2; for (let i = 0; i < chain; i++) { let nx = null, nd = 12; for (const e of G.enemies) if (!e.ko && !hits.includes(e)) { const d = e.pos.distanceTo(last.pos); if (d < nd) { nd = d; nx = e; } } if (!nx) break; FX.bolt(last.pos.clone().add(new V3(0, 1.2, 0)), nx.pos.clone().add(new V3(0, 1.2, 0)), col, 0.2, 0.6); Foes.hurt(nx, dmg * 0.7, 'lightning', last.pos, { stun: 0.4 }); hits.push(nx); last = nx; } }
    for (const c of G.cars) if (c.pos.distanceTo(end) < 4) c.knock(from, 8); if (World.hitProps) World.hitProps(end, 2.5, true); World.lightningAt && World.lightningAt(end); FX.addShake(0.15);
  },
  storm(st) {
    Cam.kick = 8;
    const R = 16 * (this.sk('l3') ? 1.4 : 1), col = new C3(G.prog.app.lightning).getHex(); FX.ring(this.pos, col, R, 0.7); FX.ring(this.pos, 0xffffff, R * 0.6, 0.5); FX.explosionLite && 0; FX.addShake(0.8); FX.flashScreen(0.25); Snd.sfx('storm'); Snd.sfx('thunder', 0.7); this.hum.a.mode; this.castT = 0.5;
    for (let i = 0; i < 14; i++) { const a = rnd(0, TAU), d = rnd(2, R); const e = this.pos.clone().add(new V3(Math.cos(a) * d, 0, Math.sin(a) * d)); FX.bolt(e.clone().add(new V3(0, 30, 0)), e, i % 2 ? col : 0xffffff, 0.35, 3); FX.spark(e, col, 6, 6, 0.2, 0.5); }
    for (const e of G.enemies.slice()) if (!e.ko && e.pos.distanceTo(this.pos) < R + e.radius) Foes.hurt(e, 42 * st.lDmg * st.dmg, 'storm', this.pos, { knock: 12, stun: 1.8 });
    for (const c of G.cars) if (c.pos.distanceTo(this.pos) < R) c.knock(this.pos, 12); if (World.hitProps) World.hitProps(this.pos, R, true); for (const n of G.npcs) if (n.pos.distanceTo(this.pos) < R) n.startle(this.pos);
  },
  phase(st) { this.phaseT = 2.4 + (this.sk('t3') ? 1.4 : 0); Snd.sfx('phase'); FX.ring(this.pos, 0xaaccff, 4, 0.5); G.phaseTint = 1; },
  makeTornado(st) {
    const f = new V3(-Math.sin(Cam.yaw), 0, -Math.cos(Cam.yaw)); const pos = this.pos.clone().addScaledVector(f, 9); pos.y = groundHeight(pos.x, pos.z); this.castT = 0.4; this.hum.a.mode; const dur = 6 + (this.sk('l4') ? 3 : 0), R = 11 + (this.sk('l4') ? 4 : 0);
    Tornadoes.spawn(pos, R, dur); Snd.sfx('vortex'); FX.addShake(0.3);
  },
  makeClones(st) { Snd.sfx('clone'); const n = this.sk('t2') ? 5 : 3, dur = this.sk('t2') ? 7 : 5; for (let i = 0; i < n; i++) { const a = this.yaw + (i - (n - 1) / 2) * 0.8; const g = Char.ghost(this.hum, new C3(G.prog.app.lightning).getHex(), 0.45); g.position.copy(this.pos); g.rotation.y = a; G.scene.add(g); this.clones.push({ g, pos: this.pos.clone(), vel: new V3(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(14 + this.speed * 0.4), t: dur, taunt: true }); } },
  mirage(st) { Snd.sfx('clone'); Snd.sfx('zap'); const targets = G.enemies.filter((e) => !e.ko && e.pos.distanceTo(this.pos) < 40).slice(0, this.sk('t5') ? 10 : 6); const col = new C3(G.prog.app.lightning).getHex(); if (!targets.length) { this.makeClones(st); return; } targets.forEach((e, i) => { Timers.after(i * 0.1, () => { if (e.ko) return; const a = rnd(0, TAU), p = e.pos.clone().add(new V3(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8)); const g = Char.ghost(this.hum, col, 0.6); g.position.copy(p); g.rotation.y = Math.atan2(-(e.pos.x - p.x), -(e.pos.z - p.z)); G.scene.add(g); FX.bolt(this.pos.clone().add(new V3(0, 1, 0)), p.clone().add(new V3(0, 1, 0)), col, 0.15); Foes.hurt(e, 24 * st.dmg * st.lDmg, 'mirage', p, { knock: 6, stun: 0.5 }); Timers.after(0.45, () => G.scene.remove(g)); }); }); },
  sonicBoom(st) {
    const sp = clamp(this.speed / 60, 0.3, 2.2), R = 10 + 8 * sp, col = 0xffffff; FX.ring(this.pos, col, R, 0.5); FX.ring(this.pos, 0xaaccff, R * 0.6, 0.4); FX.addShake(0.9); FX.flashScreen(0.3); Snd.sfx('thunder', 0.8); this.castT = 0.35;
    for (const e of G.enemies.slice()) if (!e.ko && e.pos.distanceTo(this.pos) < R + e.radius) Foes.hurt(e, 30 * sp * st.dmg, 'boom', this.pos, { knock: 14 + 8 * sp, stun: 1.2 });
    for (const c of G.cars) if (c.pos.distanceTo(this.pos) < R) c.knock(this.pos, 14); if (World.hitProps) World.hitProps(this.pos, R, true); for (const n of G.npcs) if (n.pos.distanceTo(this.pos) < R) n.startle(this.pos);
  },
  flashStep(st) {
    Cam.kick = 16;
    const dir = new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), start = this.pos.clone(); let d = 0; const col = new C3(G.prog.app.lightning).getHex();
    while (d < 24) { const q = start.clone().addScaledVector(dir, d + 1); if (City.blocked(q.x, q.z, 0.5) && this.pos.y < 6) break; this.pos.copy(q); d++; }
    for (let i = 0; i < 6; i++) { const q = start.clone().lerp(this.pos, i / 6); this.addGhost(col, 0.5, i * 0.03); }
    FX.bolt(start.clone().add(new V3(0, 1, 0)), this.pos.clone().add(new V3(0, 1, 0)), col, 0.25, 2); FX.ring(this.pos, col, 3, 0.4); Snd.sfx('phase', 0.7); this.vel.set(dir.x * 12, Math.max(this.vel.y, 0), dir.z * 12);
    for (const e of G.enemies.slice()) { if (e.ko) continue; const t = clamp(new V3().subVectors(e.pos, start).dot(dir), 0, d), c = start.clone().addScaledVector(dir, t); if (c.distanceTo(e.pos.clone().setY(c.y)) < 2.6 + e.radius) Foes.hurt(e, 26 * st.dmg, 'flash', c, { knock: 6, stun: 0.8 }); }
  },
  vortex(st) {
    Cam.kick = -9;
    const R = 22; FX.ring(this.pos, 0x99bbff, R, 0.8); FX.addShake(0.5); Snd.sfx('storm', 0.4); this.castT = 0.6; this.vortexT = 1.6;
    for (const e of G.enemies.slice()) if (!e.ko && e.pos.distanceTo(this.pos) < R) { const d = new V3().subVectors(this.pos, e.pos).setY(0); if (!e.boss) { d.normalize(); e.vel.x += d.x * 22; e.vel.z += d.z * 22; } Foes.hurt(e, 12 * st.dmg, 'vortex', this.pos, { knock: 0, stun: 1.8 }); }
  },
  tickExtras(dt) {
    if (this.fireT > 0) { this.fireT -= dt; this.fireAcc = (this.fireAcc || 0) - dt; this.fireDmg = (this.fireDmg || 0) - dt; if (this.fireAcc <= 0 && this.speed > 6) { this.fireAcc = 0.08; this.fireTrail = this.fireTrail || []; this.fireTrail.push({ p: this.pos.clone(), t: 3 }); FX.spark(this.pos.clone(), 0xff7a1a, 4, 3, 0.25, 0.7); } }
    if (this.fireTrail && this.fireTrail.length) { for (const f of this.fireTrail) f.t -= dt; this.fireTrail = this.fireTrail.filter((f) => f.t > 0); if (this.fireDmg <= 0) { this.fireDmg = 0.4; for (const e of G.enemies.slice()) { if (e.ko) continue; if (this.fireTrail.some((f) => f.p.distanceTo(e.pos.clone().setY(f.p.y)) < 2 + e.radius)) Foes.hurt(e, 9, 'fire', this.pos, { knock: 0, stun: 0.3 }); } } }
    if (this.vortexT > 0) { this.vortexT -= dt; for (const e of G.enemies) { if (e.ko || e.boss) continue; const d = new V3().subVectors(this.pos, e.pos).setY(0); if (d.length() < 22 && d.length() > 2.2) { d.normalize(); e.vel.x += d.x * 20 * dt; e.vel.z += d.z * 20 * dt; } } }
  },
  disarm(st) { const t = G.enemies.filter((e) => !e.ko && e.armed && e.pos.distanceTo(this.pos) < 22).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos)); if (!t.length) { this.cd.disarm = 0.5; UI.toast('NO ARMED TARGETS', '', 'bad'); return; } for (const e of t.slice(0, 4)) { const d = new V3().subVectors(e.pos, this.pos).setY(0); FX.bolt(this.pos.clone().add(new V3(0, 1, 0)), e.pos.clone().add(new V3(0, 1.2, 0)), 0xffffff, 0.12); Foes.disarm(e); } const f = t[0]; const to = new V3().subVectors(f.pos, this.pos).setY(0).normalize(); this.pos.x = f.pos.x - to.x * 1.8; this.pos.z = f.pos.z - to.z * 1.8; Snd.sfx('zap'); },
  startRewind() { this.rewinding = 0.9; Snd.sfx('rewind'); G.rewindFx = 1; this.rewindFrom = this.hist.length - 1; const keep = Math.min(this.hist.length - 1, Math.floor((this.sk('t4') ? 8 : 5) / 0.1)); this.rewindTarget = Math.max(0, this.hist.length - 1 - keep); this.rewindStart = this.hist.length - 1; Missions.onRewind && Missions.onRewind(this.sk('t4') ? 8 : 5); },
  addGhost(color, op, delay = 0) { Timers.after(delay, () => { const g = Char.ghost(this.hum, color, op); g.position.copy(this.hum.group.position); g.rotation.copy(this.hum.group.rotation); G.scene.add(g); this.ghosts.push({ g, t: 0.4 }); }); },
  recordHistory(dtRaw) {
    if (this.rewinding > 0) { this.rewinding -= dtRaw; const f = 1 - clamp(this.rewinding / 0.9, 0, 1); const idx = Math.floor(lerp(this.rewindStart, this.rewindTarget, f)); const s = this.hist[idx]; if (s) { this.pos.copy(s.pos); this.hp = Math.max(this.hp, s.hp); this.vel.set(0, 0, 0); for (const r of s.foes) if (!r.e.removed && !r.e.ko) { r.e.pos.copy(r.pos); r.e.hp = Math.max(r.e.hp, r.hp); } } if (this.rewinding <= 0) { this.hist.length = this.rewindTarget + 1; G.rewindFx = 0; this.invuln = 1; FX.ring(this.pos, 0xffffff, 6, 0.4); } return; }
    this.histT -= dtRaw; if (this.histT <= 0) { this.histT = 0.1; this.hist.push({ pos: this.pos.clone(), hp: this.hp, foes: G.enemies.filter((e) => !e.ko && e.pos.distanceTo(this.pos) < 60).slice(0, 12).map((e) => ({ e, pos: e.pos.clone(), hp: e.hp })) }); if (this.hist.length > 90) this.hist.shift(); }
  },
  updateModel(dt) {
    const h = this.hum, a = h.a, g = h.group; g.position.copy(this.pos); g.rotation.y = this.yaw; a.spd = this.speed; a.spdN = this.speedN; a.vy = this.vel.y; a.swoosh = this.swoosh || 0; { const w = a.swoosh; g.scale.set(1 - 0.12 * w, 1 - 0.12 * w, 1 + 0.5 * w); }
    let mode = 'idle'; if (this.downed) mode = 'ko'; else if (this.mode === 'crash') mode = 'crash'; else if (this.mode === 'wallrun') mode = 'wallrun'; else if (this.mode === 'dodge') mode = 'dodge'; else if (this.sliding) mode = 'slide'; else if (!this.grounded) mode = 'air'; else if (this.speed > (this.hero ? 6.5 : 4.2)) mode = 'run'; else if (this.speed > 0.8) mode = 'walk'; else if (this.castT > 0) mode = 'cast';
    if (this.castT > 0) { this.castT -= dt; if (mode === 'idle' || mode === 'walk') mode = 'cast'; } if (this.tornado && this.tornado.t > 0) mode = 'idle'; if (this.forceMode) mode = this.forceMode;
    if (this.swim) mode = this.speed > 1 ? 'walk' : 'idle'; a.mode = mode; a.fight = this.fightT > 0 && this.hero; a.pitch = this.mode === 'wallrun' ? -Math.PI / 2 * 0.0 : 0; if (this.mode === 'wallrun') { a.pitch = 0; }
    this.hum.group.visible = !Cam.fp || this.mode === 'ko'; this.hum.group.position.y = this.pos.y - (this.swim ? 0.3 : 0); if ((this.grounded && this.vel.y < 2) || this.swim || G.interior !== this._blobInt || this.lastGroundY === undefined) this.lastGroundY = this.pos.y; this._blobInt = G.interior; this.hum.blobDrop = Math.max(0, this.pos.y - this.lastGroundY);
    Char.animate(h, dt);
    if (this.phaseT > 0) this.phaseT -= dt;
  },
  // "Swoosh": at super speed, sideways travel / sharp direction changes read as a streak (afterimages + light ribbon + camera bank) instead of a run cycle. Straight-line running is unchanged.
  updateSwoosh(dt) {
    const v = this.vel, hs = Math.hypot(v.x, v.z); let tgt = 0, lat = 0;
    if (this.hero && !this.swim && this.mode !== 'wallrun' && this.mode !== 'crash' && this.mode !== 'dash' && !this.downed && this.speedN > 0.42 && hs > 18) {
      const ang = Math.atan2(v.x, v.z), dA = this._swAng === undefined ? 0 : Math.atan2(Math.sin(ang - this._swAng), Math.cos(ang - this._swAng)); this._swAng = ang; const turn = Math.abs(dA) / Math.max(dt, 1e-3);
      lat = (v.x * Math.cos(this.yaw) - v.z * Math.sin(this.yaw)) / hs; // share of travel that is sideways relative to facing
      if (Math.abs(lat) > 0.12) this.swooshSide = Math.sign(lat); else if (dA) this.swooshSide = -Math.sign(dA);
      if (Math.abs(lat) > 0.32 || turn > 1.4) tgt = clamp(Math.max((Math.abs(lat) - 0.2) * 1.7, turn / 3.5), 0, 1);
    } else this._swAng = undefined;
    const prev = this.swoosh || 0; this.swoosh = damp(prev, tgt, tgt > prev ? 16 : 5, dt); if (this.swoosh < 0.003) this.swoosh = 0; const s = this.swoosh;
    this.swooshRoll = damp(this.swooshRoll || 0, -(this.swooshSide || 1) * 0.15 * s, 10, dt);
    if (!this.swHist) { this.swHist = []; this.swT = 0; this.swGT = 0; this.swCD = 0; this.swLast = null; }
    this.swT -= dt; if (this.swT <= 0) { this.swT = 0.05; this.swHist.push(this.pos.clone()); if (this.swHist.length > 4) this.swHist.shift(); }
    this.swCD -= dt; const col = new C3(G.prog.app.lightning).getHex(), chest = (q) => q.clone().add(new V3(0, 1.1, 0));
    if (prev < 0.45 && s >= 0.45 && this.swCD <= 0) { // the moment you whip into a new direction
      this.swCD = 0.3; Snd.sfx('swoosh'); Cam.kick = Math.max(Cam.kick || 0, 7); const a = this.swHist[0] || this.pos;
      FX.bolt(chest(a), chest(this.pos), 0xffffff, 0.28, 0.06); FX.bolt(chest(a), chest(this.pos), col, 0.4, 0.12); FX.ring(this.pos, col, 4.5, 0.35, 0.1); FX.burst(chest(this.pos), col, 10, 5, 0.14, 0.3);
      if (!Game.perfLight) for (let i = 0; i < 4; i++) this.addGhost(col, 0.5 - i * 0.08, i * 0.035);
    }
    if (s > 0.35) { this.swGT -= dt; if (this.swGT <= 0) { this.swGT = 0.04; const a = this.swLast || this.swHist[0] || this.pos; if (a.distanceTo(this.pos) > 0.6) { FX.bolt(chest(a), chest(this.pos), 0xffffff, 0.16 + 0.1 * s, 0.05); FX.bolt(chest(a).add(new V3(0, 0.25, 0)), chest(this.pos).add(new V3(0, 0.25, 0)), col, 0.22, 0.08); } this.swLast = this.pos.clone(); if (!Game.perfLight && Math.random() < 0.6) this.addGhost(col, 0.32 * s); } } else this.swLast = null;
  },
  updateEffects(dt, st) {
    this.updateSwoosh(dt);
    const p = this.pos, hero = this.hero, col = new C3(G.prog.app.lightning).getHex();
    if (typeof Snd.step !== 'function' && this.speed > 3 && this.grounded && !this.sliding && !this.swim) { this.stepT -= dt * Math.max(1, this.speed * 0.12); if (this.stepT <= 0) { this.stepT = 0.34; Snd.sfx('step', clamp(this.speed / 20, 0.3, 0.8)); } }
    if (hero) {
      const sN = this.speedN; if (sN > 0.2) { this.trailT -= dt; const rate = 0.02; while (this.trailT <= 0) { this.trailT += rate; const tr = G.prog.app.trail; FX.trail(p, this.vel, col, 0.18 + sN * 0.25, 0.3 + sN * 0.3); if (tr === 2 || tr === 3) FX.trail(p, this.vel, tr === 3 ? 0xff66ff : col, 0.2, 0.5); if (tr === 4) FX.trail(p, this.vel, 0xff8833, 0.25, 0.5); } if (sN > 0.4 && Math.random() < dt * 14 * sN) { const a = p.clone().add(new V3(rnd(-0.5, 0.5), rnd(0.2, 1.6), rnd(-0.5, 0.5))), b = a.clone().add(new V3(rnd(-1.5, 1.5), rnd(-0.8, 0.8), rnd(-1.5, 1.5))); FX.bolt(a, b, col, 0.1, 0.2); } if (G.prog.app.trail === 1 && sN > 0.35 && (this.afterT -= dt) <= 0) { this.afterT = 0.07; this.addGhost(col, 0.35); } if (this.grounded && sN > 0.3) { const fx = G.prog.app.runfx; if (fx === 0 && Math.random() < dt * 20) FX.spark(p, col, 1, 3, 0.1, 0.3); if (fx === 1 && Math.random() < dt * 4) FX.ring(p, col, 2.2, 0.35, 0.05); if (fx === 2 && Math.random() < dt * 30) FX.burst(p, 0xff7722, 1, 1, 0.25, 0.4, 1); if (fx === 3 && Math.random() < dt * 20) FX.smoke(p, 1, 0.8, 0x998866, 0.8); } }
      this.playerLight = World.playerLight; World.playerLight.color.set(col); World.playerLight.intensity = lerp(World.playerLight.intensity, sN * 120 + (this.castT > 0 ? 200 : 0), 10 * dt);
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) { const o = this.ghosts[i]; o.t -= dt; o.g.traverse((m) => { if (m.isMesh) m.visible = o.t > 0; }); if (o.t <= 0) { G.scene.remove(o.g); Char.freeGhost(o.g); this.ghosts.splice(i, 1); } }
    this.tickExtras(dt);
    for (let i = this.clones.length - 1; i >= 0; i--) { const c = this.clones[i]; c.t -= dt; c.pos.addScaledVector(c.vel, dt); const g = Col.groundAt(c.pos.x, c.pos.z, c.pos.y + 1, 0.3, 1); c.pos.y = g; c.g.position.copy(c.pos); c.g.rotation.y += 0; if (Math.random() < dt * 8) FX.spark(c.pos.clone().add(new V3(0, 1, 0)), col, 1, 2, 0.12, 0.3); c.vel.multiplyScalar(1 - dt * 0.2); if (c.t <= 0) { G.scene.remove(c.g); Char.freeGhost(c.g); FX.burst(c.pos.clone().add(new V3(0, 1, 0)), col, 10, 3, 0.15, 0.4); this.clones.splice(i, 1); } }
    if (this.phaseT > 0) { if (Math.random() < dt * 40) FX.spark(p.clone().add(new V3(rnd(-0.3, 0.3), rnd(0.2, 1.7), rnd(-0.3, 0.3))), 0xaaccff, 1, 1, 0.1, 0.4); G.phaseTint = damp(G.phaseTint || 0, 1, 8, dt); } else { G.phaseTint = damp(G.phaseTint || 0, 0, 6, dt); }
    if (this.phaseT > 0 !== this._ph) { this._ph = this.phaseT > 0; this.hum.group.traverse((m) => { if (m.isMesh && !m.userData.isBlob) { const ms = Array.isArray(m.material) ? m.material : [m.material]; for (const mm of ms) { mm.transparent = this._ph; mm.opacity = this._ph ? 0.35 : 1; } } }); if (!this._ph) this.ejectFromSolids(); }
    if (this.vision && Math.random() < dt * 10) FX.spark(p.clone().add(new V3(rnd(-1, 1), rnd(0, 2), rnd(-1, 1))), 0x88bbff, 1, 0.5, 0.1, 0.6);
    if (this.tornado) { }
  },
  ejectFromSolids() { const r = Col.resolve(this.pos, this.r, this.h, 0.55, false); if (r.hit) { FX.ring(this.pos, 0xffffff, 3, 0.3); this.hurt(6, null, 'phase', { cap: true, force: true }); } },
};
