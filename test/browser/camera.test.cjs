// Third-person camera QA (non-visual): the camera never rests inside a building when running along facades, keeps a stable distance while sprinting, turns exactly with
// the mouse (no added latency), does not spin by itself, and shake is bounded and switchable. Frame-stepped ticks through the real camera code; the images themselves are
// judged in quality-review/, this test only proves the geometry (position in space, rates).
// usage: node test/browser/camera.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(480, 270); await startPlay(p);
  await p.evaluate(() => { const g = GAME, P = g.Player; P.setHero(true, true); g.G.prog.flags.suit = 1; g.G.prog.mission = 10; g.G.prog.tier = 0; g.Settings.view = 'third'; g.Settings.shake = 1;
    // random traffic crossing the road can knock a sprinting player (34 -> 22 m/s, seen once in the merged-tree chain run) and then the distance check measures the knock, not the camera: park the cars
    g.Cars.update = () => {}; for (const c of g.G.cars) c.pos.set(9e4, 0, 9e4); });

  // ---- 1. wall hugging: camera never inside a solid, never closer than 0.7 m to the head ----
  const W = await p.evaluate(() => {
    const g = GAME, P = g.Player, V3 = g.T.Vector3, Col = g.Col; const o = { runs: 0, frames: 0, inside: 0, worst: 0, close: 0, minD: 99 }; const tmp = [];
    const camInside = () => { const c = g.G.camera.position; let worst = 0; for (const b of Col.near(c.x, c.z, 1, tmp)) { if (b.noBlock || b.dead || b.kind === 'rail') continue; if (c.y < b.y0 + 0.1 || c.y > b.y1 - 0.1) continue; if (c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1) worst = Math.max(worst, Math.min(c.x - b.x0, b.x1 - c.x, c.z - b.z0, b.z1 - c.z)); } return worst; };
    let seed = 99; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const boxes = Col.all.filter((b) => !b.noBlock && !b.dead && b.y1 - b.y0 > 8 && (b.x1 - b.x0) > 12 && (b.z1 - b.z0) > 12);
    for (let k = 0; k < 60; k++) {
      const bx = boxes[(rnd() * boxes.length) | 0], side = (rnd() * 4) | 0, off = 0.45 + rnd() * 0.5; let x, z, yaw;
      if (side === 0) { x = bx.x0 + 3; z = bx.z1 + off; yaw = -Math.PI / 2; } else if (side === 1) { x = bx.x1 - 3; z = bx.z0 - off; yaw = Math.PI / 2; } else if (side === 2) { x = bx.x1 + off; z = bx.z1 - 3; yaw = Math.PI; } else { x = bx.x0 - off; z = bx.z0 + 3; yaw = 0; }
      P.teleport(new V3(x, 0, z), yaw); g.Cam.yaw = yaw; P.vel.set(0, 0, 0); P.en = P.maxEn; for (let i = 0; i < 20; i++) g.Game.tick(1 / 60);
      g.Input.virt = { down: { forward: true, sprint: k % 2 === 0, right: side === 0 || side === 3 }, pressed: {} }; o.runs++;
      for (let i = 0; i < 150; i++) { g.Game.tick(1 / 60); o.frames++; const pen = camInside(); if (pen > 0.05) { o.inside++; o.worst = Math.max(o.worst, pen); } const d = g.G.camera.position.distanceTo(new V3(P.pos.x, P.pos.y + 1.5, P.pos.z)); o.minD = Math.min(o.minD, d); if (d < 0.7) o.close++; }
      g.Input.virt = null;
    }
    return o; });
  ok(W.inside === 0, `running along ${W.runs} facades (${W.frames} frames, 0.45–0.95 m from the wall, jog and sprint): the camera was inside a building in ${W.inside} frames (worst ${W.worst.toFixed(2)} m; before the fix 11 % of frames, up to 0.5 m)`);
  ok(W.close === 0 && W.minD > 0.7, `the camera never comes closer than 0.7 m to the player's head (closest ${W.minD.toFixed(2)} m)`);

  // ---- 2. sprint tracking: steady distance, no jerk ----
  const S = await p.evaluate(() => { const g = GAME, P = g.Player, V3 = g.T.Vector3; P.teleport(new V3(122, 0, 40), 0); g.Cam.yaw = 0; P.vel.set(0, 0, 0); P.en = P.maxEn; for (let i = 0; i < 30; i++) g.Game.tick(1 / 60);
    g.Input.virt = { down: { forward: true, sprint: true }, pressed: {} }; const d = [], jerk = []; let prev = null, prevP = null; for (let i = 0; i < 240; i++) { g.Game.tick(1 / 60); const c = g.G.camera.position.clone(), q = P.pos.clone(); if (i > 100) d.push(c.distanceTo(new V3(q.x, q.y + 1.5, q.z))); if (prev && i > 60) jerk.push(Math.hypot(c.x - prev.x - (q.x - prevP.x), c.z - prev.z - (q.z - prevP.z))); prev = c; prevP = q; } g.Input.virt = null;
    return { min: Math.min(...d), max: Math.max(...d), jerk: Math.max(...jerk), speed: P.speed }; });
  ok(S.max - S.min < 0.8, `while sprinting at ${S.speed.toFixed(0)} m/s the camera distance stays within ${(S.max - S.min).toFixed(2)} m (${S.min.toFixed(2)}–${S.max.toFixed(2)} m)`);
  ok(S.jerk < 0.5, `the camera never jumps relative to the player between frames (largest ${S.jerk.toFixed(3)} m per frame)`);

  // ---- 3. mouse look is immediate and exact; Invert Y flips pitch ----
  const M = await p.evaluate(() => { const g = GAME, P = g.Player, V3 = g.T.Vector3, I = g.Input; P.teleport(new V3(122, 0, 40), 0); for (let i = 0; i < 20; i++) g.Game.tick(1 / 60); I.locked = true; g.Cam.yaw = 0; g.Cam.pitch = 0.15; I.mouse.dx = 100; I.mouse.dy = 40; g.Game.tick(1 / 60); const dy1 = g.Cam.yaw, dp1 = g.Cam.pitch - 0.15; const expY = -100 * 0.0022 * g.Settings.sens, expP = 40 * 0.0022 * g.Settings.sens;
    g.Settings.invertY = true; g.Cam.pitch = 0.15; I.mouse.dx = 0; I.mouse.dy = 40; g.Game.tick(1 / 60); const dp2 = g.Cam.pitch - 0.15; g.Settings.invertY = false; I.locked = false; return { dy1, dp1, expY, expP, dp2 }; });
  ok(Math.abs(M.dy1 - M.expY) < 1e-6 && Math.abs(M.dp1 - M.expP) < 1e-6, `a mouse movement turns the camera in the same frame by exactly sensitivity × pixels (yaw ${M.dy1.toFixed(4)} = ${M.expY.toFixed(4)}, pitch ${M.dp1.toFixed(4)} = ${M.expP.toFixed(4)})`);
  ok(M.dp2 * M.dp1 < 0 && Math.abs(Math.abs(M.dp2) - Math.abs(M.dp1)) < 1e-6, `Invert Y flips the pitch direction (${M.dp1.toFixed(4)} -> ${M.dp2.toFixed(4)})`);

  // ---- 4. no spinning by itself ----
  const R = await p.evaluate(() => { const g = GAME, P = g.Player, V3 = g.T.Vector3; const o = {}; P.teleport(new V3(122, 0, 40), 0); g.Cam.yaw = 1; P.vel.set(0, 0, 0); for (let i = 0; i < 20; i++) g.Game.tick(1 / 60);
    const y0 = g.Cam.yaw; for (let i = 0; i < 300; i++) g.Game.tick(1 / 60); o.idleDrift = Math.abs(g.Cam.yaw - y0);
    let maxRate = 0; for (const tier of [0, 2, 4]) { g.G.prog.tier = tier; P.teleport(new V3(122, 0, 100), 0); g.Cam.yaw = 0; P.vel.set(0, 0, 0); P.en = P.maxEn; for (let i = 0; i < 20; i++) g.Game.tick(1 / 60); g.Input.virt = { down: { forward: true, right: true, sprint: true }, pressed: {} }; let prev = g.Cam.yaw; for (let i = 0; i < 600; i++) { g.Game.tick(1 / 60); P.en = P.maxEn; let dy = g.Cam.yaw - prev; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); maxRate = Math.max(maxRate, Math.abs(dy) * 60); prev = g.Cam.yaw; if (Math.abs(P.pos.x) > 900 || Math.abs(P.pos.z) > 900) P.teleport(new V3(122, 0, 100), 0); } g.Input.virt = null; }
    g.G.prog.tier = 0; o.maxRate = maxRate; return o; });
  ok(R.idleDrift < 1e-6, `a standing player's camera does not drift (${R.idleDrift.toExponential(1)} rad in 5 s)`);
  ok(R.maxRate < 2.0, `holding forward+right while sprinting (tiers 0/2/4, 10 s each) the camera auto-align turns at most ${R.maxRate.toFixed(2)} rad/s — a slow follow, not a spin`);

  // ---- 5. shake is bounded and switchable ----
  const SH = await p.evaluate(() => { const g = GAME, P = g.Player, V3 = g.T.Vector3, FX = g.FX; P.teleport(new V3(122, 0, 40), 0); for (let i = 0; i < 20; i++) g.Game.tick(1 / 60); const rec = (shakeSetting, amount) => { g.Settings.shake = shakeSetting; FX.shake = 0; FX.addShake(amount); let mx = 0; const base = g.G.camera.position.clone(); for (let i = 0; i < 6; i++) { g.Game.tick(1 / 60); mx = Math.max(mx, g.G.camera.position.distanceTo(base)); } return mx; };
    const o = { full: rec(1, 1), off: (() => { g.Settings.shake = 0; FX.shake = 0; FX.addShake(1); return FX.shake; })() }; g.Settings.shake = 1; FX.shake = 0; return o; });
  ok(SH.off === 0, `Screen shake = 0 removes shake entirely (shake value ${SH.off})`);
  ok(SH.full < 1.2, `the strongest shake (setting 1, full-strength hit) moves the camera at most ${SH.full.toFixed(2)} m`);

  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
