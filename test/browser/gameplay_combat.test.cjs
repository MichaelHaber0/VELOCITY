// Combat / enemy AI QA (non-visual): hit detection (range, cone, camera-facing auto-aim), light/heavy damage, combo chain with human-speed clicking (input buffer),
// no damage multiplication by spamming, adaptive resistance, every enemy type is alive (approaches and hurts an idle player), telegraph lengths vs reaction time,
// every melee/ranged attack can be dodged within a window a human can hit, perfect-dodge counter, attacker limit, knock-out and respawn.
// It drives the real game through the virtual input layer with frame-stepped ticks. It proves the systems behave; it cannot say whether combat FEELS good (no human playtest).
// usage: node test/browser/gameplay_combat.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(480, 270); await startPlay(p);
  await p.evaluate(() => {
    const g = GAME, P = g.Player; P.setHero(true, true); g.G.prog.flags.suit = 1; g.G.prog.mission = 10; g.G.prog.tier = 1; g.Settings.difficulty = 'normal';
    window.T = { tick(n, dt = 1 / 60) { for (let i = 0; i < n; i++) g.Game.tick(dt); },
      reset() { for (const e of g.G.enemies.slice()) g.Foes.remove(e); g.G.combatT = 0; g.Input.virt = null; g.Input.mouse.lp = g.Input.mouse.rp = g.Input.mouse.l = g.Input.mouse.r = false; P.downed = false; P.teleport(new g.T.Vector3(122, 0, 40), 0); g.Cam.yaw = 0; P.hp = P.maxHp; P.en = P.maxEn; P.atkCd = 0; P.atkBuf = 0; P.combo = 0; P.comboT = 0; P.counterT = 0; P.dodgeCd = 0; P.dodgeT = 0; P.invuln = 0; P.fightT = 0; P.fightFace = undefined; P.mode = 'normal'; window.T.tick(30); },
      dummy(dx, dz, type = 'thug', hp) { const e = g.Foes.spawn(type, new g.T.Vector3(122 + dx, 0, 40 + dz)); e.stun = 1e6; e.state = 'stagger'; e.aware = true; if (hp) e.hp = e.maxHp = hp; return e; },
      click(heavy) { g.Input.mouse[heavy ? 'rp' : 'lp'] = true; g.Input.mouse[heavy ? 'r' : 'l'] = true; window.T.tick(1); g.Input.mouse.lp = g.Input.mouse.rp = g.Input.mouse.l = g.Input.mouse.r = false; } };
  });

  // ---------- hit detection ----------
  const H = await p.evaluate(() => { const g = GAME, P = g.Player, o = {}, T = window.T;
    T.reset(); let e = T.dummy(0, -2); T.click(false); T.tick(10); o.light = e.maxHp - e.hp;
    T.reset(); e = T.dummy(0, -2); T.click(true); T.tick(30); o.heavy = e.maxHp - e.hp;
    T.reset(); e = T.dummy(0, -9); T.click(false); T.tick(20); o.far = e.maxHp - e.hp;
    T.reset(); e = T.dummy(0, 3); T.click(false); T.tick(20); o.behind = e.maxHp - e.hp;
    T.reset(); P.yaw = Math.PI / 2; e = T.dummy(0, -2.5); T.click(false); T.tick(15); o.camFront = e.maxHp - e.hp;
    T.reset(); e = T.dummy(0, -2); T.click(false); T.click(false); T.tick(20); o.oneHitPerPress = e.maxHp - e.hp; // 2nd click is inside the cooldown (>0.2 s left): must not hit twice at once
    return o; });
  ok(Math.abs(H.light - 11) < 0.01 && Math.abs(H.heavy - 30) < 0.01, `light attack deals ${H.light} and heavy ${H.heavy} to an enemy in front (heavy ≈ 2.7× light)`);
  ok(H.far === 0 && H.behind === 0, `enemies 9 m away or behind the player are not hit (${H.far} / ${H.behind})`);
  ok(H.camFront > 0, `an enemy in front of the CAMERA is hit even while the body faces sideways (${H.camFront} damage): auto-aim follows the camera`);
  ok(H.oneHitPerPress === 11, `two clicks inside one cooldown deal one hit (${H.oneHitPerPress})`);

  // ---------- combo chain with human-speed clicking ----------
  const K = await p.evaluate(() => { const g = GAME, P = g.Player, T = window.T, o = {};
    T.reset(); let e = T.dummy(0, -2, 'thug', 1e5); const seq = []; for (let i = 0; i < 8; i++) { const h = e.hp; T.click(false); T.tick(13); e.stun = 1e6; e.pos.set(122, e.pos.y, 38); e.vel.set(0, 0, 0); seq.push({ combo: P.combo, dmg: +(h - e.hp).toFixed(1) }); }
    o.seq = seq; // a click every 0.217 s (4.6 clicks/s)
    T.reset(); e = T.dummy(0, -2, 'thug', 1e5); let presses = 0, hits = 0, last = e.hp; for (let i = 0; i < 60 * 3; i++) { if (i % 10 === 0) { g.Input.mouse.lp = true; g.Input.mouse.l = true; presses++; } T.tick(1); g.Input.mouse.lp = g.Input.mouse.l = false; if (e.hp < last) { hits++; last = e.hp; } e.stun = 1e6; e.pos.set(122, e.pos.y, 38); e.vel.set(0, 0, 0); }
    o.presses = presses; o.hits = hits; // 6 clicks/s mashing
    T.reset(); e = T.dummy(0, -2, 'thug', 1e6); const h0 = e.hp; for (let i = 0; i < 180; i++) { g.Input.mouse.lp = true; g.Input.mouse.l = true; T.tick(1); e.stun = 1e6; e.pos.set(122, e.pos.y, 38); e.vel.set(0, 0, 0); } g.Input.mouse.lp = g.Input.mouse.l = false; o.spamLight = (h0 - e.hp) / 3;
    T.reset(); e = T.dummy(0, -2, 'thug', 1e6); const h1 = e.hp; for (let i = 0; i < 180; i++) { g.Input.mouse.rp = true; g.Input.mouse.r = true; T.tick(1); e.stun = 1e6; e.pos.set(122, e.pos.y, 38); e.vel.set(0, 0, 0); } g.Input.mouse.rp = g.Input.mouse.r = false; o.spamHeavy = (h1 - e.hp) / 3;
    return o; });
  ok(K.seq.slice(0, 4).every((s, i) => s.combo === [1, 2, 3, 1][i] && s.dmg > 0) && K.seq[2].dmg > K.seq[0].dmg, `clicking every 0.22 s registers every click and runs the combo 1-2-3-1 (damage ${K.seq.slice(0, 4).map((s) => s.dmg).join('/')}, finisher hits harder)`);
  const maxHits = Math.floor(3 / 0.267) + 1; ok(K.hits >= maxHits - 1, `mashing at 6 clicks/s lands ${K.hits} of ${K.presses} clicks, the most the 0.26 s cooldown allows is ${maxHits} (input buffer: no cooldown time is wasted)`);
  ok(K.spamLight <= 50 && K.spamHeavy <= 45, `holding the button cannot multiply damage (light ${K.spamLight.toFixed(1)} /s, heavy ${K.spamHeavy.toFixed(1)} /s)`);

  // ---------- adaptive enemies resist repeated attacks ----------
  const AD = await p.evaluate(() => { const T = window.T; T.reset(); const e = T.dummy(0, -2, 'merc', 1e5); const d = []; for (let i = 0; i < 5; i++) { const h = e.hp; T.click(true); T.tick(50); e.stun = 1e6; e.pos.set(122, e.pos.y, 38); e.vel.set(0, 0, 0); e.shieldUp = false; d.push(+(h - e.hp).toFixed(1)); } return d; });
  ok(AD[0] > AD[4] * 2, `armoured enemies adapt to spam: five heavy attacks in a row deal ${AD.join(' / ')}`);

  // ---------- liveness: every non-boss enemy type approaches and hurts a player who stands still ----------
  const L = await p.evaluate(() => { const g = GAME, P = g.Player, T = window.T, out = {};
    for (const type of ['thug', 'gangster', 'merc', 'shield', 'scientist', 'drone', 'enhanced', 'speedster']) {
      T.reset(); const e = g.Foes.spawn(type, new g.T.Vector3(122, 0, 28)); e.aware = true; e.state = 'approach'; e.cd = 0; const p0 = e.pos.clone(); let firstHurt = -1, t = 0; const orig = P.hurt; P.hurt = function (...a) { if (firstHurt < 0) firstHurt = t; return orig.apply(this, a); };
      const states = new Set(); for (let i = 0; i < 60 * 15 && firstHurt < 0; i++) { T.tick(1); t += 1 / 60; P.invuln = 0; states.add(e.state); } P.hurt = orig; out[type] = { moved: +e.pos.distanceTo(p0).toFixed(1), firstHurt: +firstHurt.toFixed(2), states: [...states].join('>') }; }
    return out; });
  const dead = Object.entries(L).filter(([k, v]) => v.firstHurt < 0);
  ok(dead.length === 0, `all 8 enemy types are alive: each acts and damages a motionless player within 15 s (first damage after ${Object.entries(L).map(([k, v]) => k + ' ' + v.firstHurt + 's').join(', ')})${dead.length ? ' — PASSIVE: ' + dead.map(([k]) => k).join(',') : ''}`);

  // ---------- telegraph vs reaction time ----------
  const W = await p.evaluate(() => { const g = GAME, P = g.Player, T = window.T, out = {};
    for (const type of ['thug', 'shield', 'speedster', 'gangster', 'merc', 'scientist']) { T.reset(); const e = g.Foes.spawn(type, new g.T.Vector3(122, 0, type === 'thug' || type === 'shield' || type === 'speedster' ? 37 : 28)); e.aware = true; e.state = 'approach'; e.cd = 0; let w = 0; for (let i = 0; i < 60 * 10 && !w; i++) { T.tick(1); P.invuln = 0; if (e.state === 'windup') w = e.windT; } out[type] = +w.toFixed(2); }
    return out; });
  ok(Object.values(W).every((w) => w >= 0.25), `every enemy attack is telegraphed for at least 0.25 s, the usual human reaction time (${Object.entries(W).map(([k, v]) => k + ' ' + v + 's').join(', ')})`);

  // ---------- every attack can be dodged: sweep dodge-press times ----------
  const D = await p.evaluate(() => { const g = GAME, P = g.Player, T = window.T, out = {};
    for (const type of ['thug', 'shield', 'speedster', 'gangster']) {
      const melee = type !== 'gangster'; const safe = [], perfect = [], dmgs = []; const N = 60;
      for (let k = 0; k < N; k++) { T.reset(); const e = g.Foes.spawn(type, new g.T.Vector3(122, 0, melee ? 38.4 : 31)); e.aware = true; e.cd = 99; e.state = 'windup'; e.t = 0; e.windT = melee ? (type === 'speedster' ? 0.3 : 0.55) : 0.8; e.shots = 1; const wt = e.windT; let pressed = false, cnt = 0; P.counterT = 0; const hp0 = P.hp; let sawPerfect = false;
        for (let i = 0; i < 120; i++) { if (i === k) { g.Input.virt = { down: melee ? {} : { left: true }, pressed: { dodge: true } }; pressed = true; } else if (g.Input.virt) g.Input.virt = null; T.tick(1); e.cd = 99; if (P.counterT > 0) sawPerfect = true; }
        safe.push(P.hp >= hp0 - 0.01 ? 1 : 0); perfect.push(sawPerfect ? 1 : 0); dmgs.push(hp0 - P.hp); }
      const width = (arr) => { let best = 0, cur = 0; for (const v of arr) { cur = v ? cur + 1 : 0; best = Math.max(best, cur); } return best / 60; };
      out[type] = { minDmg: Math.min(...dmgs), maxDmg: Math.max(...dmgs), windT: melee ? (type === 'speedster' ? 0.3 : 0.55) : 0.8, safeWindow: width(safe), perfectWindow: width(perfect), firstSafe: safe.indexOf(1) / 60, lastSafe: safe.lastIndexOf(1) / 60 }; }
    return out; });
  ok(['thug', 'shield', 'gangster'].every((k) => D[k].safeWindow >= 0.2), `single attacks can be fully dodged: safe dodge-press window ${['thug', 'shield', 'gangster'].map((k) => k + ' ' + D[k].safeWindow.toFixed(2) + ' s (' + D[k].firstSafe.toFixed(2) + '–' + D[k].lastSafe.toFixed(2) + ')').join(', ')} after the wind-up starts (≥ 0.2 s needed)`);
  ok(D.speedster.minDmg <= 10.01, `the speedster's 3-hit blink chain can be cut to one hit by a single dodge (best case ${D.speedster.minDmg.toFixed(0)} damage of a possible ${D.speedster.maxDmg.toFixed(0)}); fully avoiding it needs a second dodge or movement`);
  ok(Object.values(D).every((d) => d.perfectWindow > 0), `a well-timed dodge triggers the perfect-dodge counter for every attack type (windows ${Object.entries(D).map(([k, v]) => k + ' ' + v.perfectWindow.toFixed(2) + ' s').join(', ')})`);

  // ---------- perfect dodge -> counter strike ----------
  const CS = await p.evaluate(() => { const g = GAME, P = g.Player, T = window.T; T.reset(); const e = g.Foes.spawn('thug', new g.T.Vector3(122, 0, 38.4)); e.aware = true; e.cd = 99; e.state = 'windup'; e.t = 0; e.windT = 0.55; let counter = false;
    for (let i = 0; i < 120; i++) { if (i === 36) g.Input.virt = { down: {}, pressed: { dodge: true } }; else g.Input.virt = null; T.tick(1); e.cd = 99; if (P.counterT > 0) { counter = true; break; } }
    g.Input.virt = null; const hp0 = e.hp; if (counter) { T.tick(2); T.click(false); T.tick(10); } return { counter, dmg: hp0 - e.hp, hurt: P.maxHp - P.hp, tele: P.pos.distanceTo(e.pos) }; });
  ok(CS.counter && CS.dmg >= 50 && CS.hurt === 0, `perfect dodge opens a counter: the next attack teleports behind the enemy for ${CS.dmg.toFixed(0)} damage and the dodge took no damage (${CS.hurt})`);

  // ---------- walls stop blows (both ways) ----------
  const WL = await p.evaluate(() => { const g = GAME, P = g.Player, T = window.T, V3 = g.T.Vector3, o = {};
    for (const wallOn of [false, true]) { T.reset(); const wall = wallOn ? g.Col.box(122, 38.9, 12, 0.4, 0, 6, { kind: 'testwall' }) : null; const e = g.Foes.spawn('thug', new V3(122, 0, 36.9)); e.aware = true; e.state = 'windup'; e.t = 0; e.windT = 0.2; const hp0 = P.hp; for (let i = 0; i < 40; i++) T.tick(1); o['enemyHits' + (wallOn ? 'Wall' : 'Open')] = hp0 - P.hp; if (wall) wall.dead = true; }
    for (const wallOn of [false, true]) { T.reset(); const wall = wallOn ? g.Col.box(122, 38.9, 12, 0.4, 0, 6, { kind: 'testwall' }) : null; const e = g.Foes.spawn('thug', new V3(122, 0, 37.0)); e.stun = 1e6; e.state = 'stagger'; e.aware = true; e.pos.set(122, e.pos.y, 37.4); T.click(false); T.tick(15); o['playerHits' + (wallOn ? 'Wall' : 'Open')] = e.maxHp - e.hp; if (wall) wall.dead = true; }
    for (const wallOn of [false, true]) { T.reset(); const wall = wallOn ? g.Col.box(122, 38.9, 12, 0.4, 0, 6, { kind: 'testwall' }) : null; const e = g.Foes.spawn('gangster', new V3(122, 0, 28)); e.stun = 1e6; e.state = 'stagger'; e.aware = true; const hp0 = P.hp; for (let k = 0; k < 8; k++) { g.Foes.fire(e, P.pos, e.def); T.tick(8); } o['shotHits' + (wallOn ? 'Wall' : 'Open')] = hp0 - P.hp; if (wall) wall.dead = true; }
    return o; });
  ok(WL.shotHitsOpen > 0 && WL.shotHitsWall === 0, `a gangster's bullets hurt in the open (${WL.shotHitsOpen} damage from 8 shots) but are stopped by a wall (${WL.shotHitsWall})`);
  ok(WL.enemyHitsOpen > 0 && WL.enemyHitsWall === 0, `an enemy's melee blow lands in the open (${WL.enemyHitsOpen} damage) but not through a 0.4 m wall (${WL.enemyHitsWall}); before the line-of-sight check it did`);
  ok(WL.playerHitsOpen > 0 && WL.playerHitsWall === 0, `the player's blow lands in the open (${WL.playerHitsOpen}) but not through a wall (${WL.playerHitsWall})`);

  // ---------- attacker limit ----------
  const TK = await p.evaluate(() => { const g = GAME, P = g.Player, T = window.T, o = {};
    for (const diff of ['normal', 'hard']) { g.Settings.difficulty = diff; T.reset(); const ring = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const e = g.Foes.spawn('thug', new g.T.Vector3(122 + Math.cos(a) * 5, 0, 40 + Math.sin(a) * 5)); e.aware = true; e.state = 'approach'; ring.push(e); }
      let maxBusy = 0, hits = 0; const orig = P.hurt; P.hurt = function (...a) { hits++; return orig.apply(this, a); }; for (let i = 0; i < 60 * 12; i++) { T.tick(1); P.invuln = 0.01; P.hp = P.maxHp; let busy = 0; for (const e of ring) if (e.state === 'windup' || e.state === 'attack') busy++; maxBusy = Math.max(maxBusy, busy); } P.hurt = orig; o[diff] = { maxBusy, hits }; }
    g.Settings.difficulty = 'normal'; return o; });
  ok(TK.normal.maxBusy <= 2 && TK.hard.maxBusy <= 3 && TK.normal.hits > 0, `a crowd of 6 melee enemies never has more than 2 (normal) / 3 (hard) attacking at once (max ${TK.normal.maxBusy} / ${TK.hard.maxBusy}; ${TK.normal.hits} hits landed on normal, so they do attack)`);

  // ---------- knock-out and respawn ----------
  const KO = await p.evaluate(() => { const g = GAME, P = g.Player, T = window.T; T.reset(); const mh = P.maxHp; g.G.checkpoint = { pos: new g.T.Vector3(122, 0, 40), yaw: 0, interior: null }; P.hp = 5; P.hurt(50, null, 'hit', { force: true }); const downed = P.downed, hp = P.hp; T.tick(60 * 3); return { mh, downed, hp, afterDowned: P.downed, afterHp: P.hp, inv: P.invuln, d: Math.hypot(P.pos.x - 122, P.pos.z - 40) }; });
  ok(KO.downed && KO.hp === 0 && !KO.afterDowned && KO.afterHp >= KO.mh - 0.01 && KO.d < 1.5, `a lethal hit knocks the player out and respawns them at the checkpoint with full health (hp ${KO.hp} -> ${KO.afterHp.toFixed(0)} of ${KO.mh}, ${KO.d.toFixed(1)} m from checkpoint)`);

  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
