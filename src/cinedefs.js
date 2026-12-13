'use strict';
// ============================================================================
// CINEMATIC SCRIPTS. Each scene stages the hero somewhere in Meridian City,
// then drives him with the virtual input layer (see cinematics.js).
// Camera shots: c.shot(from, to, Cn.xxx(...)). Timed actions: c.at / c.span.
// ============================================================================
const CINE_TOWER = () => (City.blds.reduce((b, o) => (o.h > (b ? b.h : 0) && Math.abs(o.x - 60) < 2 && Math.abs(o.z - 180) < 2 ? o : b), null)) || { x: 60, z: 180, w: 48, d: 44, h: 163, y: 9 };
const CINE_CROWN = () => { const t = CINE_TOWER(); let best = null; for (const b of Col.near(t.x, t.z, 4, [])) if (!best || b.y1 > best.y1) best = b; return best || { x0: t.x - 14, x1: t.x + 14, z0: t.z - 13, z1: t.z + 13, y1: t.y + t.h }; };
// The Blender kit has a solid coping slab above the structural collider.
// Keep the staged figure and lens on its visible surface without moving the city.
const cineRoof = c => {
  const k = CINE_CROWN();
  if (City.kitMat) {
    const building = City.blds.find(b => b.col === k);
    const type = building && City.archetype(building);
    const height = { tower_glass: 1.74, tower_slab: 1.14, mid_stone: 1.04, mid_brick: .94 }[type];
    if (height) { c.roof = k; c.capHeight = height; }
  }
  return k;
};
// Crane above the lip before the runner reaches the top, then track across
// the clear strip beside the penthouse. Key this to height, not frame rate.
const cineClimb = roof => (u, st, c, dt) => {
  const p = Player.pos;
  st.y = st.y == null ? p.y : damp(st.y,p.y,12,dt);
  const rise = Cn.ease(clamp((p.y-roof.y1+26)/26,0,1));
  const pos = new V3(p.x+3+rise*1.8,lerp(st.y-3+u*4,p.y+6,rise),p.z+14-rise*7);
  const look = new V3(p.x,p.y+4-rise*2.8,p.z-1.2);
  return { pos, look, fov: 62-rise*13, shake: .03, follow: true };
};
const flashStrike = (pos, col = 0xbfe6ff) => { const top = pos.clone().add(new V3(rnd(-3, 3), 90, rnd(-3, 3))); FX.bolt(top, pos.clone().add(new V3(0, 0.2, 0)), col, 0.5, 4); FX.bolt(top, pos.clone().add(new V3(0, 0.2, 0)), 0xffffff, 0.3, 2); FX.flashScreen(0.9); FX.addShake(1.2); Snd.sfx('thunder', 1); Snd.sfx('zap'); FX.ring(pos, col, 14, 0.9, 0.2); FX.spark(pos.clone().add(new V3(0, 1, 0)), col, 40, 14, 0.25, 0.9); };
const crackle = (n = 2, col = 0x66ddff) => { const p = Player.pos; for (let i = 0; i < n; i++) { const a = new V3(p.x + rnd(-0.4, 0.4), p.y + Cinema.lift + rnd(0.2, 1.8), p.z + rnd(-0.4, 0.4)); const b = a.clone().add(new V3(rnd(-1.6, 1.6), rnd(-0.6, 1.2), rnd(-1.6, 1.6))); FX.bolt(a, b, col, 0.1, 0.5); } };

// ---------------------------------------------------------------------------
Cinema.define({
  id: 'awakening', title: 'The Awakening', desc: 'The top of the world. A thunderstorm. Something answers.', len: 42, hour: 23.2, weather: 3, music: 'night', tier: 3,
  stage() { const k = CINE_CROWN(); return { x: k.x1 - 5.8, z: k.z1 - 6, y: k.y1 + 0.1, yaw: 0 }; },
  script(c) {
    const P = Player, k = cineRoof(c), top = k.y1, cx = (k.x0 + k.x1) / 2, cz = (k.z0 + k.z1) / 2; const roof = (x, z) => new V3(cx + x, top, cz + z);
    c.cap(1.2, 'Three months in a coma. The Meridian Engine took everything — and gave something back.', 5);
    c.shot(0, 7.5, Cn.dolly(() => roof(-60, 70).add(new V3(0, 46, 0)), () => roof(-11, 14).add(new V3(0, 2.5, 0)), () => Cn.hp(1.5), { fov0: 72, fov1: 42, shake: 0.03 }));
    c.at(6.3, () => { flashStrike(Cn.hp(Cinema.lift)); P.castT = 1.2; });
    c.span(6.3, 12.8, () => { P.hum.a.mode = 'cast'; if (Math.random() < 0.7) crackle(2); if (Math.random() < 0.08) FX.bolt(Cn.hp(.2+Cinema.lift).add(new V3(0, 90, 0)), Cn.hp(.2+Cinema.lift), 0xbfe6ff, 0.3, 3); });
    c.shot(7.5, 13, Cn.orbit(() => Cn.hp(0), 5.2, 3.9, 1.86, 1.18, .76, 2.14, { lh: 1.19, fov0: 42, fov1: 38, shake: .024 }));
    c.at(9.8, () => { FX.flashScreen(0.5); Snd.sfx('thunder', 0.7); });
    c.cap(8.6, 'My hands… they’re shaking. No — the whole world is slowing down.', 4.2, 'YOU', '#fff');
    c.at(13, () => { P.hum.a.mode = 'idle'; });
    c.shot(13, 16.2, Cn.rel(8, 3.2, 1.5, { fov: 58, lag: 7, ahead: 8 }));
    c.span(13.1, 15.4, () => { c.speed(0.13); c.key('forward'); Cam.yaw = 0; });
    c.at(14.55, () => c.tap('jump')); c.at(15.0, () => c.tap('jump'));
    c.span(15.0, 22, () => { Cam.yaw = 0; c.key('forward'); c.key('sprint'); c.speed(0.16); });
    c.shot(16.2, 21.5, (u, st, cc, dt) => { const p = P.pos; st.y = st.y === undefined ? p.y : damp(st.y, p.y, 14, dt); return { pos: new V3(p.x - 11 + u * 7, st.y + 4, p.z + 22 - u * 6), look: new V3(p.x, Math.max(p.y-1,groundHeight(p.x,p.z)+1.14), p.z), follow: true, fov: 62 + u * 14, shake: 0.05 }; });
    c.cap(17.3, 'Fall. Don’t think. Run.', 2.8, 'YOU', '#fff');
    c.shot(21.5, 28, Cn.rel(8, 2.4, 1.8, { fov: 66, lag: 11 }));
    const go = c.path([new V3(122, 0, 38), new V3(122, 0, -900)], { stop: 6 });
    c.span(21.2, 34, () => { if (P.grounded) { go(); c.speed(Math.min(0.75, 0.16 + (Cinema.T - 21.2) * 0.07)); } else { c.key('forward'); Cam.yaw = 0; } });
    c.shot(28, 34, Cn.rel(-13, 3, 1.6, { fov: 74, lag: 14 }));
    c.shot(34, 42, Cn.orbit(() => Cn.hp(0), 9, 13, 1.4, 6, 3.6, 5.6, { lh: 1.4, fov: 55 }));
    c.cap(33.5, 'Whatever I am now — Meridian is going to need it.', 4.2, 'YOU', '#fff');
    c.span(33, 42, () => { c.key('brake'); });
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'rush', title: 'Mach Rush', desc: 'Two and a half kilometres of Meridian Avenue at the speed of sound.', len: 36, hour: 17.3, weather: 0, music: 'action', tier: 4, clearTraffic: 140,
  stage() { return { x: 120, z: 1090, yaw: 0 }; },
  script(c) {
    const P = Player; const ramp = (t) => (t < 3 ? 0.1 : Math.min(0.6, 0.1 + (t - 3) * 0.045));
    c.span(0, 36, () => { const t = Cinema.T; c.speed(t < 29 ? ramp(t) : lerp(1, 0.08, clamp((t - 29) / 3, 0, 1))); if (t > 2.4 && t < 30.5) { c.runTo(new V3(120, 0, -1420), { sprint: true }); } else if (t >= 30.5) { c.key('brake'); Cam.yaw = 0; } else { Cam.yaw = 0; } });
    c.cap(0.8, 'Mach 1 is seven hundred and sixty-seven miles an hour.', 3.2);
    c.cap(4.5, 'The city doesn’t slow down. It just… falls behind.', 3.4, 'YOU', '#fff');
    c.shot(0, 3.2, Cn.dolly(() => P.pos.clone().add(new V3(2.5, .68, 5.6)), () => P.pos.clone().add(new V3(1.23, 1.28, 3.75)), () => Cn.hp(1.18), { fov0: 39, fov1: 34 }));
    c.shot(3.2, 8, Cn.rel(6.5, 0.7, 1.5, { fov0: 58, fov1: 70, lag: 8 }));
    c.shot(8, 12.5, Cn.rel(0, 8, 1.8, { fov0: 62, fov1: 72, lag: 12, ahead: 2 }));
    c.shot(12.5, 17, Cn.rel(-13, 1.6, 1.1, { fov0: 72, fov1: 80, lag: 18, ahead: 0, lh: 1.3, shake: 0.06 }));
    c.shot(17, 22.5, Cn.rel(14, 0, 34, { fov: 72, lag: 10, ahead: 12, lh: 0 }));
    c.shot(22.5, 28, Cn.orbit(() => Cn.hp(0), 10, 18, 2, 5, 0, 5.2, { ease: false, lh: 1.2, fov: 72, shake: 0.06 }));
    c.shot(28, 31.5, Cn.rel(5, 1.8, 1.4, { fov0: 80, fov1: 55, lag: 4 }));
    c.shot(31.5, 36, Cn.pan(() => P.pos.clone().add(new V3(-9, 1.6, -11)), { fov0: 40, fov1: 34, rate: 6 }));
    c.cap(31.8, 'Top speed. Brake — and breathe.', 3, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'wallrun', title: 'Vertical', desc: 'Run at a two-hundred-and-eighty-metre tower. Don’t stop.', len: 38, hour: 18.2, weather: 0, music: 'action', tier: 4, clearTraffic: 100,
  stage() { const t = CINE_TOWER(); return { x: CINE_CROWN().x1 - 5.8, z: t.z + t.d / 2 + 62, yaw: 0 }; },
  script(c) {
    const P = Player, t = CINE_TOWER(), k = cineRoof(c), topY = k.y1;
    c.cap(0.6, 'Gravity is a suggestion. Momentum is the rule.', 3.2);
    const go = c.path([new V3(122, 0, 38), new V3(122, 0, -900)], { stop: 6 }); const js = {};
    c.span(0, 40, () => {
      Cam.yaw = 0;
      if (P.pos.y > topY - 3 && P.mode !== 'wallrun') { c.speed(0.11); c.key('forward'); c.key('sprint'); if (!js.a && P.grounded && P.pos.z < k.z0 + 4) { js.a = Cinema.T; c.tap('jump'); } else if (js.a && !js.b && Cinema.T - js.a > 0.4) { js.b = 1; c.tap('jump'); } return; }
      if (js.a && P.grounded && P.pos.y < 20) { go(); c.speed(0.3); return; } if (js.a) { c.key('forward'); return; }
      c.speed(0.3); if (Cinema.T > 1.2) { c.key('forward'); c.key('sprint'); } });
    c.shot(0, 2.1, Cn.dolly(() => P.pos.clone().add(new V3(-2.4, .62, 5)), () => P.pos.clone().add(new V3(-1.5, .94, 3.6)), () => Cn.hp(1.15), { fov: 42 }));
    c.shot(2.1, 6.3, (u) => { const p = P.pos; return { pos: new V3(p.x-4.3-u*1.2, p.y+.9+u*1.4, p.z+5.3), look: new V3(p.x,p.y+1.75,p.z+.68), fov: 41+u*6, roll: -.08, shake: .025 }; });
    c.shot(6.3, 9.5, cineClimb(k));
    c.cap(3.4, 'Every window is a handhold at this speed.', 3.2, 'YOU', '#fff');
    c.cap(7, 'Higher.', 1.6, 'YOU', '#fff');
    c.shot(9.5, 11.6, Cn.rel(9, 4, 2.4, { fov: 62, lag: 7, ahead: 5 }));
    c.shot(11.6, 18, (u, st, cc, dt) => { const p = P.pos; st.y = st.y === undefined ? p.y : damp(st.y, p.y, 14, dt); return { pos: new V3(p.x - 10 + u * 6, st.y + 5, p.z + 26), look: new V3(p.x, Math.max(p.y-1,groundHeight(p.x,p.z)+1.14), p.z), follow: true, fov: 66 + u * 10, shake: 0.05 }; });
    c.cap(12.4, 'And down is just another direction.', 3.2, 'YOU', '#fff');
    c.shot(18, 27, Cn.rel(8, 2.5, 1.6, { fov: 68, lag: 12 }));
    c.shot(27, 33, Cn.rel(-12, 2.4, 1.3, { fov: 74, lag: 14 }));
    c.shot(33, 38, Cn.orbit(() => Cn.hp(0), 8, 10, 1.4, 4, 2.2, 4.2, { fov: 52 }));
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'waterrun', title: 'Across the Bay', desc: 'The river is just a very long, very wet road.', len: 18, hour: 18.4, weather: 0, music: 'calm', tier: 4,
  stage() { return { x: 770, z: 300, yaw: -Math.PI / 2 }; },
  script(c) {
    const P = Player; const go = c.path([new V3(840, 0, 292), new V3(890, 0, 262), new V3(925, 0, 205), new V3(905, 0, 140), new V3(915, 0, 80), new V3(950, 0, 45), new V3(995, 0, 40)], { stop: 10 }); let done = false;
    c.cap(0.8, 'Run fast enough and water forgets it’s a liquid.', 3.5);
    c.span(0, 18, () => { const t = Cinema.T; c.speed(0.18); if (t < 1.5) { Cam.yaw = -Math.PI / 2; c.key('forward'); c.key('sprint'); } else if (!done && t < 15) { if (go()) done = true; if (P.pos.x > 958) done = true; } else { c.key('brake'); } });
    c.shot(0, 3, Cn.dolly(() => P.pos.clone().add(new V3(3, 3.3, 7)), () => P.pos.clone().add(new V3(4, 1.2, 4)), () => Cn.hp(1.1), { fov: 48 }));
    c.shot(3, 6.5, Cn.rel(0, 6.8, 1.15, { fov: 46, lag: 17, ahead: 1.25, roll: -.035 }));
    c.shot(6.5, 9.2, Cn.rel(8, 1.5, 0.7, { fov0: 62, fov1: 76, lag: 10 }));
    c.shot(9.2, 11.8, Cn.rel(-10, -2, 0.5, { fov: 70, lag: 12, ahead: 0, shake: 0.03 }));
    c.shot(11.8, 14, Cn.rel(14, 6, 26, { fov: 60, lag: 6, ahead: 8, lh: 0 }));
    c.shot(14, 18, Cn.orbit(() => Cn.hp(0), 7, 11, 0.9, 3.5, 1.2, 3.6, { fov: 50, lh: 1.1 }));
    c.cap(6.6, 'Don’t look down. Don’t slow down.', 3.2, 'YOU', '#fff');
    c.cap(13.2, 'Sunset on the river. Not a bad commute.', 3.6, 'YOU', '#fff');
  },
});
// ===========================================================================
// Batch 2 — powers and combat
// ===========================================================================
const PLAZA = { x: 60, z: 60 };
const ring = (n, cx, cz, r, a0 = 0, arc = TAU) => { const out = []; for (let i = 0; i < n; i++) { const a = a0 + (n > 1 ? (i / (n - (arc >= TAU ? 0 : 1))) * arc : 0); out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return out; };
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'phase', title: 'Phase Shift', desc: 'Vibrate every atom at the same frequency as the wall.', len: 22, hour: 17.8, weather: 0, music: 'night', tier: 4, clearTraffic: 100,
  stage() { const t = CINE_TOWER(); return { x: t.x, z: t.z + t.d / 2 + 66, yaw: 0 }; },
  script(c) {
    const P = Player, t = CINE_TOWER(); const st = {};
    c.cap(0.8, 'Every solid thing is mostly empty space.', 3.2);
    c.span(0, 22, () => { Cam.yaw = 0; c.speed(0.17); const T = Cinema.T; if (T > 1.4 && T < 9) { c.key('forward'); c.key('sprint'); } else if (T >= 9) c.key('brake'); if (!st.ph && P.pos.z < t.z + t.d / 2 + 16) { st.ph = 1; P.phase(P.stats()); } });
    c.shot(0, 1.8, Cn.dolly(() => P.pos.clone().add(new V3(2.2, 0.5, 4.4)), () => P.pos.clone().add(new V3(1.4, 0.7, 3.2)), () => Cn.hp(1.1), { fov: 40 }));
    c.shot(1.8, 3.45, Cn.rel(5.4, 3.5, 1.86, { fov: 49, lag: 17, ahead: 2 }));
    c.shot(3.45, 6.4, (u) => {
      // Travel through the threshold beside the actor, never wait outside
      // looking back at a solid wall for the entire crossing.
      const p = P.pos;
      return { pos: new V3(p.x+4.7,p.y+1.39,p.z-.5), look: new V3(p.x,p.y+1.08,p.z-1.12), fov: 45, roll: -.05*Math.sin(Math.PI*u) };
    });
    c.shot(6.4, 8.8, Cn.rel(7, 2.4, 1.6, { fov: 62, lag: 8 }));
    c.shot(8.8, 13, Cn.orbit(() => Cn.hp(0), 6, 8, 1.2, 3, 0.5, 2.6, { fov: 50 }));
    c.shot(13, 22, Cn.orbit(() => Cn.hp(0), 9, 12, 2, 5, 2.6, 4.6, { fov: 52 }));
    c.cap(4.8, '…and for a moment, so am I.', 3, 'YOU', '#fff');
    c.cap(14, 'Two seconds. That’s all it lasts. Make them count.', 4, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'lightning', title: 'Chain Lightning', desc: 'Throw it. Watch it jump. Then call down the storm.', len: 34, hour: 20.3, weather: 2, music: 'action', tier: 3,
  stage() { return { x: PLAZA.x, z: PLAZA.z - 14, yaw: Math.PI }; },
  script(c) {
    const P = Player; const T0 = Cinema.T;
    const spots = ring(5, PLAZA.x, PLAZA.z + 14, 11, Math.PI * 0.2, Math.PI * 0.6);
    const kinds = ['gangster', 'thug', 'gangster', 'thug', 'merc'];
    spots.forEach((s, i) => c.foe(kinds[i], s[0], s[1], { still: true }));
    c.foe('drone', PLAZA.x - 6, PLAZA.z + 40, { still: true }); const F = c.foes;
    c.at(0.1, () => { P.hum.a.mode = 'idle'; });
    c.cap(0.8, 'Five armed men. One storm.', 3);
    c.shot(0, 4.5, Cn.dolly(() => new V3(PLAZA.x-20, 10, PLAZA.z-26), () => new V3(PLAZA.x-9, 3, PLAZA.z-23), () => new V3(PLAZA.x, 1.45, PLAZA.z+4), { fov0: 58, fov1: 43 }));
    c.shot(4.5, 10, Cn.rel(5.8, 2.35, 3.8, { fov: 48, lag: 14, ahead: 1.5, lh: 1.49 }));
    c.bolt(5.0, () => F[0]); c.bolt(6.4, () => F[1]); c.bolt(7.8, () => F[2]);
    c.at(4.7, () => { for (const e of F) { e.still = false; e.aware = true; e.state = 'approach'; } });
    c.shot(10, 15, Cn.orbit(() => Cn.hp(0), 5, 7, 0.8, 2.4, 3.8, 5.2, { fov: 48, lh: 1.5 }));
    c.bolt(10.5, () => F[3]); c.bolt(12, () => F[4]); c.bolt(13.4, () => F[5]);
    c.shot(15, 20, Cn.fixed(() => new V3(PLAZA.x + 30, 6, PLAZA.z - 12), () => Cn.hp(1.4).lerp(new V3(PLAZA.x, 2, PLAZA.z + 12), 0.4), { fov: 48 }));
    // the finale: summon the storm over the plaza
    c.at(16, () => { for (const [i, s] of ring(7, PLAZA.x, PLAZA.z + 6, 14, 0, TAU).entries()) { const e = c.foe(i % 2 ? 'thug' : 'gangster', s[0], s[1], { aware: true }); } });
    c.shot(20, 27, Cn.orbit(() => Cn.hp(0), 12, 6, 7, 3, 0.2, 2.6, { fov: 50, lh: 1.6 }));
    c.at(21.5, () => { P.castT = 0.8; P.storm(P.stats()); });
    c.at(24, () => { P.castT = 0.8; P.storm(P.stats()); });
    c.shot(27, 34, Cn.rel(9, 3, 5, { fov: 58, lag: 6, lh: 1.4, ahead: 0 }));
    c.cap(9, 'Lightning doesn’t pick sides. It picks the shortest path.', 3.6, 'YOU', '#fff');
    c.cap(21, 'Storm’s here.', 2.4, 'YOU', '#fff');
    c.span(16, 34, (dt) => { if (!c.nearest()) return; if (Cinema.T > 25.5) c.brawl(dt, { rush: true }); });
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'tornado', title: 'Cyclone', desc: 'Spin fast enough and you stop being a runner. You become weather.', len: 30, hour: 19.2, weather: 1, music: 'action', tier: 4,
  stage() { return { x: PLAZA.x, z: PLAZA.z - 26, yaw: Math.PI }; },
  script(c) {
    const P = Player;
    ring(9, PLAZA.x, PLAZA.z + 4, 22, 0, TAU).forEach((s, i) => c.foe(i % 3 === 0 ? 'merc' : 'thug', s[0], s[1], { aware: i > 4 }));
    c.cap(0.8, 'Nine against one. Fine — I brought the wind.', 3.4, 'YOU', '#fff');
    c.shot(0, 5, Cn.orbit(() => Cn.hp(0), 8.7, 5.7, 2.3, 1.25, .4, 2, { fov0: 52, fov1: 41, lh: 1.16 }));
    c.at(2, () => { for (const e of c.foes) { e.aware = true; e.state = 'approach'; } });
    c.span(4.8, 7.2, () => { P.forceMode = 'tornado'; P.hum.a.mode = 'tornado'; });
    c.at(5.2, () => { Cam.yaw = Math.PI; P.makeTornado(P.stats()); });
    c.at(7.6, () => { P.forceMode = null; });
    c.shot(5, 9, Cn.fixed(() => new V3(PLAZA.x + 22, 14, PLAZA.z - 22), () => new V3(PLAZA.x, 4, PLAZA.z - 8), { fov0: 56, fov1: 46 }));
    c.shot(9, 14, Cn.orbit(() => new V3(PLAZA.x, 0, PLAZA.z - 8), 26, 18, 9, 5, 0.6, 2.6, { fov: 52, lh: 4 }));
    c.at(12.5, () => { Cam.yaw = Math.PI * 0.8; P.forceMode = 'tornado'; }); c.at(13.2, () => { P.makeTornado(P.stats()); }); c.at(15.2, () => { P.forceMode = null; });
    c.shot(14, 20, Cn.pan(() => new V3(PLAZA.x - 26, 3.2, PLAZA.z - 36), { fov0: 52, fov1: 42, lh: 3, rate: 6 }));
    c.span(15.5, 30, (dt) => { if (c.nearest()) c.brawl(dt, { rush: true }); });
    c.shot(20, 26, Cn.rel(7, 2.4, 2.2, { fov: 62, lag: 8 }));
    c.shot(26, 30, Cn.orbit(() => Cn.hp(0), 8, 11, 1.4, 4, 1.4, 3.4, { fov: 52 }));
    c.cap(21, 'The trick is knowing when to stop spinning.', 3.4, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'clones', title: 'Afterimages', desc: 'Faster than light can carry the picture: five of him, one real.', len: 30, hour: 20.4, weather: 0, music: 'action', tier: 5,
  stage() { return { x: PLAZA.x, z: PLAZA.z - 26, yaw: Math.PI }; },
  script(c) {
    const P = Player;
    ring(8, PLAZA.x, PLAZA.z + 6, 20, 0.3, TAU).forEach((s, i) => c.foe(i % 4 === 0 ? 'shield' : i % 2 ? 'thug' : 'gangster', s[0], s[1], { aware: true }));
    c.cap(0.8, 'They can’t shoot what they can’t pick out.', 3.4, 'YOU', '#fff');
    c.shot(0, 5, Cn.orbit(() => Cn.hp(0), 7.5, 5.9, 2.1, 1.5, 4.2, 5.8, { fov0: 50, fov1: 42, lh: 1.16 }));
    c.at(3.4, () => { Cam.yaw = Math.PI; P.castT = 0.6; P.makeClones(P.stats()); });
    c.shot(5, 12, Cn.orbit(() => Cn.hp(0), 9, 14, 3, 4.5, 5.8, 7.1, { fov: 56, lh: 1.3 }));
    c.at(12.5, () => { Cam.yaw = Math.PI; P.makeClones(P.stats()); });
    c.span(5.2, 30, (dt) => { if (c.nearest()) c.brawl(dt, { rush: true }); });
    c.shot(12, 18, Cn.rel(8, 3, 2.6, { fov: 60, lag: 8 }));
    c.shot(18, 24, Cn.orbit(() => Cn.hp(0), 10, 6, 3, 1.6, 1, 3.6, { fov: 52 }));
    c.at(22, () => { Cam.yaw = Math.PI; P.makeClones(P.stats()); });
    c.shot(24, 30, Cn.rel(-9, 3.4, 2.2, { fov: 66, lag: 8 }));
    c.cap(13, 'One of them is me. Guess.', 2.8, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'rewind', title: 'Time Reversal', desc: 'Run it again. Better.', len: 26, hour: 18.8, weather: 0, music: 'calm', tier: 4,
  stage() { return { x: PLAZA.x - 30, z: PLAZA.z + 30, yaw: 0 }; },
  script(c) {
    const P = Player; const loop = [[PLAZA.x + 30, PLAZA.z + 30], [PLAZA.x + 30, PLAZA.z - 30], [PLAZA.x - 30, PLAZA.z - 30], [PLAZA.x - 30, PLAZA.z + 30]];
    const go = c.path(loop.concat(loop).map((q) => new V3(q[0], 0, q[1])), { stop: 9 });
    c.cap(0.8, 'Five seconds. Maybe eight, if I’m rested.', 3, 'YOU', '#fff');
    c.span(0.4, 8.6, () => { c.speed(0.17); go(); });
    c.at(8.8, () => { P.startRewind(); Snd.sfx('rewind'); });
    c.span(8.8, 26, () => { if (!P.rewinding) { c.key('brake'); } });
    c.shot(0, 4, Cn.orbit(() => Cn.hp(0), 13, 9, 6, 2, .25, 1.6, { fov: 52, lh: 1.28, ease: false }));
    c.shot(4, 8.7, Cn.rel(5.8, 3.1, 1.48, { fov: 48, lag: 15, ahead: 1.2 }));
    c.shot(8.7, 12.8, Cn.orbit(() => Cn.hp(0), 5, 9, 1.8, 4, 0.5, 3.2, { fov0: 44, fov1: 60, lh: 1.4, shake: 0.03 }));
    c.shot(12.8, 26, Cn.orbit(() => Cn.hp(0), 9, 14, 3, 7, 3.2, 5.4, { fov: 52 }));
    c.cap(9.4, 'Rewind.', 1.8, 'YOU', '#fff'); c.cap(12.5, 'The world remembers. I just remember it faster.', 4, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'vision', title: 'Speed Vision', desc: 'The world goes quiet. Bullets just hang there, waiting.', len: 32, hour: 21.6, weather: 0, music: 'night', tier: 4,
  stage() { return { x: PLAZA.x, z: PLAZA.z - 22, yaw: Math.PI }; },
  script(c) {
    const P = Player;
    const gs = ring(4, PLAZA.x, PLAZA.z + 14, 18, Math.PI * 0.25, Math.PI * 0.5).map((s) => c.foe('gangster', s[0], s[1], { aware: true }));
    c.foe('merc', PLAZA.x, PLAZA.z + 30, { aware: true });
    const proj = () => { let b = null, bd = 1e9; for (const q of Proj.list) { if (q.reflected) continue; const d = q.pos.distanceTo(P.pos); if (d < bd) { bd = d; b = q; } } return b; };
    c.cap(0.8, 'Muzzle flash. Now.', 2.4, 'YOU', '#fff');
    c.shot(0, 6, Cn.rel(4.8, 1.64, 1.54, { fov0: 48, fov1: 39, lag: 14, ahead: .9, lh: 1.09 }));
    c.at(3.2, () => P.setVision(true));
    c.shot(6, 13, (u, st, cc, dt) => { const q = proj(); if (!q) return Cn.orbit(() => Cn.hp(0), 6, 8, 1.4, 3, 0.3, 2.5, { fov: 50 })(u, st, cc, dt); const look = q.pos.clone(); const dir = q.vel.clone().normalize(); const pos = q.pos.clone().addScaledVector(dir, -4.5).add(new V3(2.2, 0.6, 0)); st.p = st.p ? st.p.lerp(pos, 1 - Math.exp(-6 * dt)) : pos; return { pos: st.p.clone(), look, fov: 38 }; });
    c.cap(7, 'Bullets, hanging in the air like fruit. I could just… walk.', 4.2, 'YOU', '#fff');
    c.span(7, 22, (dt) => { if (c.nearest()) c.brawl(dt, { range: 3.2 }); });
    c.at(15, () => { P.disarm(P.stats()); });
    c.shot(13, 20, Cn.orbit(() => Cn.hp(0), 7, 4, 2.4, 1.2, 4, 6.4, { fov: 46, lh: 1.4 }));
    c.at(21, () => P.setVision(false));
    c.shot(20, 26, Cn.rel(7, 2.8, 2, { fov: 62, lag: 8 }));
    c.shot(26, 32, Cn.orbit(() => Cn.hp(0), 8, 11, 1.5, 4, 3, 5, { fov: 52 }));
    c.span(23, 32, (dt) => { if (c.nearest()) c.brawl(dt, { rush: true }); });
    c.cap(21.4, 'Time catches up. They don’t.', 3, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'brawl', title: 'Street Fight', desc: 'Combos, counters, dodges and a speed punch to finish.', len: 42, hour: 19.6, weather: 2, music: 'action', tier: 3,
  stage() { return { x: PLAZA.x, z: PLAZA.z - 18, yaw: Math.PI }; },
  script(c) {
    const P = Player; let phase = 0;
    const spawn = (n, kinds) => ring(n, PLAZA.x, PLAZA.z + 4, 17, rnd(0, 1), TAU).forEach((s, i) => c.foe(kinds[i % kinds.length], s[0], s[1], { aware: true }));
    spawn(4, ['thug', 'thug', 'gangster']);
    c.at(10, () => spawn(3, ['shield', 'merc', 'thug'])); c.at(21, () => spawn(3, ['thug', 'enhanced', 'gangster']));
    c.span(0.4, 42, (dt) => { if (c.nearest()) c.brawl(dt, { rush: Cinema.T > 3 }); });
    const cuts = [[Cn.orbit(() => Cn.hp(0), 9, 6, 2.6, 1.8, 0.2, 1.6, { fov: 52, lh: 1.4 }), 0, 5], [Cn.rel(4.9, 2.6, 1.75, { fov: 51, lag: 10, ahead: 1.6 }), 5, 10], [Cn.two(() => { const e = c.nearest(); return e ? e.pos : null; }, 4, 1.6, { fov: 52 }), 10, 16],
      [Cn.orbit(() => Cn.hp(0), 5.5, 5.5, 1.6, 3.2, 2, 5, { fov: 50, lh: 1.3 }), 16, 21], [Cn.pan(() => new V3(PLAZA.x + 22, 4, PLAZA.z - 14), { fov: 46, lh: 1.3, rate: 7 }), 21, 26], [Cn.two(() => { const e = c.nearest(); return e ? e.pos : null; }, 3.6, 1.2, { fov: 54, flip: true }), 26, 32], [Cn.rel(-6, 1.8, 1.6, { fov: 62, lag: 8 }), 32, 37], [Cn.orbit(() => Cn.hp(0), 8, 12, 1.5, 5, 3, 5.6, { fov: 54 }), 37, 42]];
    for (const [f, a, b] of cuts) c.shot(a, b, f);
    c.cap(0.8, 'Light, light, heavy. Move. Repeat.', 3.2, 'YOU', '#fff'); c.cap(14, 'More. Of course there’s more.', 2.6, 'YOU', '#fff'); c.cap(24, 'Dodge, counter, finish.', 2.8, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
const bossCine = (o) => Cinema.define({
  id: o.id, title: o.title, desc: o.desc, len: 44, hour: o.hour, weather: o.weather, music: 'boss', tier: 4,
  stage() { return { x: PLAZA.x, z: PLAZA.z - 26, yaw: Math.PI }; },
  script(c) {
    const P = Player; const e = Bosses.spawn(o.boss, new V3(PLAZA.x, groundHeight(PLAZA.x, PLAZA.z + 12), PLAZA.z + 12), { hpMul: 1.0 }); e.noXp = true; e.still = true; e.aware = true; c.foes.push(e);
    const B = () => e; const bp = () => new V3(e.pos.x, e.pos.y, e.pos.z);
    c.cap(0.6, o.line1, 4, o.name, o.col);
    c.shot(0, 3.5, Cn.dolly(() => bp().add(new V3(4, .82, 8.7)), () => bp().add(new V3(1.9, 1.29, 5.6)), () => bp().add(new V3(0, 1.09 * e.def.scale, 0)), { fov0: 43, fov1: 36 }));
    c.shot(3.5, 6.5, Cn.orbit(() => bp(), 6, 5.4, 1.12, 1.9, .4, 2.2, { lh: 1.06 * e.def.scale, fov: 41 }));
    c.at(7, () => { e.still = false; e.state = 'approach'; });
    c.span(7.4, 44, (dt) => { if (!e.ko) c.brawl(dt, { range: 4, close: 3 }); else if (c.nearest()) c.brawl(dt); });
    c.shot(6.5, 12, Cn.two(() => bp(), 6, 2.4, { fov: 54 }));
    c.shot(12, 18, Cn.orbit(() => Cn.hp(0), 9, 7, 3, 2.2, 0.5, 2.2, { fov: 52, lh: 1.6 }));
    c.shot(18, 24, Cn.rel(8, 3.4, 2.6, { fov: 60, lag: 6 }));
    c.shot(24, 30, Cn.two(() => bp(), 5, 1.8, { fov: 50, flip: true }));
    c.shot(30, 36, Cn.orbit(() => bp(), 11, 8, 4, 2.4, 3, 5.6, { lh: 2, fov: 52 }));
    c.at(34.5, () => { if (!e.ko) { e.hp = Math.min(e.hp, 30); } });
    c.at(37, () => { if (!e.ko) { c.aim(e.pos); Foes.hurt(e, 99999, 'speedpunch', P.pos, { knock: 14 }); Game.slowmo(0.2, 1.4); FX.flashScreen(0.6); } });
    c.shot(36, 44, Cn.orbit(() => bp(), 9, 13, 2, 6, 5.6, 8.0, { lh: 1.8, fov: 48 }));
    c.cap(20, o.line2, 3.4, 'YOU', '#fff'); c.cap(38.4, o.line3, 3.6, o.name, o.col);
  },
});
bossCine({ id: 'boss_overload', boss: 'overload', title: 'Overload', desc: 'A living capacitor the size of a doorway. Don’t touch the arcs.', hour: 19.9, weather: 2, name: 'OVERLOAD', col: '#ff9a3a', line1: 'You’re the one they’re calling the Streak? I’ve been charging for three months.', line2: 'He telegraphs the slam. Wait for it — then go.', line3: 'Too… much… current…' });
bossCine({ id: 'boss_frostbite', boss: 'frostbite', title: 'Frostbite', desc: 'Another speedster. This one runs cold.', hour: 6.1, weather: 1, name: 'FROSTBITE', col: '#8fdcff', line1: 'Everything slows down eventually. I just help it along.', line2: 'Shards, then the freeze. Keep moving.', line3: 'Impossible… I was faster… once…' });
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'rescue', title: 'Runaway', desc: 'A brakeless van. Three people in the crosswalk. Four seconds.', len: 17, hour: 17.6, weather: 0, music: 'action', tier: 4, clearTraffic: 90,
  stage() { return { x: 96, z: -14, yaw: -Math.PI / 2 }; },
  script(c) {
    const P = Player; const Z = -14;
    // civilians frozen in the crosswalk
    const civs = [[118.5, Z - 3], [121, Z + 1], [123.5, Z - 2]].map(([x, z]) => { const n = NPCs.civilian(new V3(x, groundHeight(x, z), z), 'help', { tag: 'cine' }); n.mesh.rotation.y = 1; return n; });
    // the van — a scripted car that ignores traffic rules
    const m = Cars.make('van'); const car = { g: m.g, type: 'van', L: m.L, W: m.W, kx: 0, kz: 0, dir: 0, prog: 0, lane: 0, speed: 30, maxSpeed: 30, pos: new V3(121, groundHeight(121, 150), 150), vel: new V3(), yaw: Math.PI, thrown: false, wreck: 0, hp: 60, spin: new V3(), target: null, honk: 0, rect: {}, persistent: true, cine: true, mode: 'scripted' };
    Cars.attach(car); car.scripted = (k, dt) => { k.pos.z -= 30 * dt; k.pos.y = groundHeight(k.pos.x, k.pos.z); if (!k.honked && k.pos.z < 60) { k.honked = 1; Snd.honk(k.pos); } }; G.scene.add(car.g); G.cars.push(car);
    const st = {};
    c.cap(0.6, 'Brake lines cut. Thirty metres a second. And a crosswalk full of people.', 3.6, 'YOU', '#fff');
    c.span(0, 17, () => {
      if (!st.go && car.pos.z < Z + 18) { st.go = Cinema.T; }
      if (st.go && !car.thrown && Cinema.T - st.go < 1.4) { c.speed(0.3); c.runTo(new V3(121, 0, Z), { stop: 1 }); c.key('forward'); }
      if (car.thrown && !st.hit) { st.hit = Cinema.T; Game.slowmo(0.2, 1.1); FX.flashScreen(0.35); }
      if (st.hit && Cinema.T - st.hit < 2) c.key('brake'); else if (st.hit) { for (const n of civs) n.mode = 'cheer'; }
      if (st.hit) c.key('brake');
    });
    c.shot(0, 3.4, Cn.dolly(() => new V3(110, 1.6, Z + 14), () => new V3(118, 2.2, Z + 8), () => new V3(121, 1.5, Z + 40), { fov0: 40, fov1: 28 }));
    c.shot(3.4, 5.2, Cn.dolly(() => P.pos.clone().add(new V3(-5,1.7,-2.1)), () => P.pos.clone().add(new V3(-3.7,1.24,-.6)), () => Cn.hp(1.2), { fov0: 45, fov1: 36 }));
    c.shot(5.2, 8.6, Cn.orbit(() => new V3(121, 0, Z), 12, 9, 2.0, 2.6, 1.6, 3.4, { fov: 50, lh: 1.4 }));
    c.shot(8.6, 17, Cn.orbit(() => Cn.hp(0), 7, 9, 1.4, 3.2, 3.2, 5.2, { fov: 52 }));
    c.cap(9, 'Everyone alright? Good. Maybe walk the other way.', 3.6, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'drift', title: 'Sunrise Run', desc: 'First light on an empty city. Sprint the avenues, brake into the turns.', len: 28, hour: 6.2, weather: 0, music: 'city', tier: 3, clearTraffic: 120,
  stage() { return { x: 122, z: 700, yaw: 0 }; },
  script(c) {
    const P = Player; const corners = [[122, 120, 240], [0, 120, -120], [0, -120, 120]]; // [x, z, turn-to] helper unused; waypoints below
    // an S-route down real avenues: north on x=122, west on z=0 road, north on x=0 road
    const wp = [new V3(122, 0, 360), new V3(122, 0, 12), new V3(0, 0, 0), new V3(2, 0, -400), new V3(2, 0, -520)];
    const go = c.path(wp, { stop: 14 }); let slideUntil = 0;
    c.cap(0.8, 'Empty streets. Perfect light. Nowhere to be.', 3.4, 'YOU', '#fff');
    c.span(0, 28, () => { const T = Cinema.T; c.speed(T < 3 ? 0.14 : 0.36); if (T < 1.6) { Cam.yaw = 0; c.key('forward'); c.key('sprint'); return; } if (T > 22) { c.key('brake'); return; } go();
      // power-slide into each corner: brake while still turning
      for (const q of [new V3(122, 0, 12), new V3(0, 0, 0)]) { const d = Math.hypot(P.pos.x - q.x, P.pos.z - q.z); if (d < 70 && d > 8 && P.speed > 25) c.key('brake'); } });
    c.shot(0, 2.4, Cn.dolly(() => P.pos.clone().add(new V3(2.3,.78,5.1)), () => P.pos.clone().add(new V3(1.32,1.09,4.1)), () => Cn.hp(1.12), { fov: 42 }));
    c.shot(2.4, 7, Cn.rel(8, 1.5, 1.7, { fov0: 58, fov1: 72, lag: 8 }));
    c.shot(7, 11, Cn.pan(() => new V3(105, 3, 70), { fov: 44, lh: 1.2, rate: 8 }));
    c.shot(11, 15, Cn.rel(0, 8, 1.2, { fov: 66, lag: 10, ahead: 3 }));
    c.shot(15, 19, Cn.rel(-10, 1.5, 1.1, { fov: 74, lag: 12, shake: 0.04 }));
    c.shot(19, 22.5, Cn.rel(10, 0, 22, { fov: 64, lag: 6, ahead: 10, lh: 0 }));
    c.shot(22.5, 28, Cn.orbit(() => Cn.hp(0), 6, 10, 1.1, 3.4, 2, 5, { fov: 50 }));
    c.cap(15.4, 'Sunrise on Meridian. Nobody’s even awake yet.', 3.6, 'YOU', '#fff');
  },
});
// ---------------------------------------------------------------------------
Cinema.define({
  id: 'finale', title: 'Velocity Master', desc: 'Dawn over Meridian. Sprint, climb, leap, and run on.', len: 40, hour: 5.9, weather: 0, music: 'epic', tier: 7, clearTraffic: 140,
  stage() { const t = CINE_TOWER(); return { x: CINE_CROWN().x1 - 5.8, z: t.z + t.d / 2 + 170, yaw: 0 }; },
  script(c) {
    const P = Player, t = CINE_TOWER(), k = cineRoof(c), topY = k.y1, js = {};
    const go = c.path([new V3(122, 0, 38), new V3(122, 0, -900)], { stop: 6 });
    c.cap(0.8, 'Three months in a coma. Three more learning to stand.', 3.4, 'YOU', '#fff');
    c.cap(4.6, 'Now I outrun the sound of my own name.', 3.2, 'YOU', '#fff');
    c.span(0, 40, () => {
      Cam.yaw = 0;
      if (P.pos.y > topY - 3 && P.mode !== 'wallrun') { c.speed(0.11); c.key('forward'); c.key('sprint'); if (!js.a && P.grounded && P.pos.z < k.z0 + 4) { js.a = Cinema.T; c.tap('jump'); } else if (js.a && !js.b && Cinema.T - js.a > 0.4) { js.b = 1; c.tap('jump'); } return; }
      if (js.a && P.grounded && P.pos.y < 20) { go(); c.speed(0.3); return; } if (js.a) { c.key('forward'); return; }
      c.speed(0.3); if (Cinema.T > 1.2) { c.key('forward'); c.key('sprint'); } });
    c.shot(0, 2.6, Cn.dolly(() => P.pos.clone().add(new V3(2.3,.95,5.3)), () => P.pos.clone().add(new V3(1.4,1.3,3.7)), () => Cn.hp(1.18), { fov: 40 }));
    c.shot(2.6, 6, Cn.rel(9, 2, 2.2, { fov0: 60, fov1: 80, lag: 8, shake: 0.03 }));
    c.shot(6, 11, cineClimb(k));
    c.shot(11, 19, (u, st, cc, dt) => { const p = P.pos; st.y = st.y === undefined ? p.y : damp(st.y, p.y, 14, dt); return { pos: new V3(p.x - 12 + u * 8, st.y + 6, p.z + 28), look: new V3(p.x, Math.max(p.y-1,groundHeight(p.x,p.z)+1.14), p.z), follow: true, fov: 64 + u * 10, shake: 0.05 }; });
    c.shot(19, 28, Cn.rel(8, 2.5, 1.6, { fov: 70, lag: 12 }));
    c.shot(28, 34, Cn.rel(-12, 2.4, 1.3, { fov: 76, lag: 14 }));
    c.shot(34, 40, Cn.orbit(() => Cn.hp(0), 9, 14, 1.2, 5, 2.2, 4.6, { fov: 48 }));
    c.cap(12, 'Every wall is a road.', 2.8, 'YOU', '#fff');
    c.cap(33, 'VELOCITY MASTER', 5, '', '#8ff');
  },
});
