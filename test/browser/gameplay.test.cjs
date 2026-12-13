// Gameplay QA (non-visual): movement is frame-rate independent and smooth, the player never ends up inside solids or under the ground at any speed tier or
// frame time the game loop can produce (dt is clamped to 0.05 s there), landing/jump are repeatable, every point of interest is a safe place to stand.
// Combat checks live in gameplay_combat.test.cjs. Everything here drives the real game through its virtual input layer (Input.virt) with frame-stepped ticks:
// it proves the SYSTEM behaves; it cannot say whether it FEELS good (no human playtest exists).
// usage: node test/browser/gameplay.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(480, 270); await startPlay(p);
  await p.evaluate(() => { const g = GAME; g.Player.setHero(true, true); g.G.prog.flags.suit = 1; g.G.prog.mission = Math.max(g.G.prog.mission, 10); g.Settings.difficulty = 'normal';
    // random traffic crossing the road legitimately knocks a sprinting player (34 -> 21 m/s, seen in ~8 % of 3-second sprints at the start position): park the cars so the measurements only see the movement code
    g.Cars.update = () => {}; for (const c of g.G.cars) c.pos.set(9e4, 0, 9e4); });

  // ---------- A. frame-rate independence + smoothness ----------
  const A = await p.evaluate(() => {
    const g = GAME, P = g.Player, V3 = g.T.Vector3; const out = {};
    const run = (dt, secs, sprint) => {
      P.teleport(new V3(122, 0, 40), 0); g.Cam.yaw = 0; P.en = P.maxEn; P.vel.set(0, 0, 0); g.Input.virt = { down: { forward: true, sprint }, pressed: {} };
      const n = Math.round(secs / dt), t0 = P.pos.clone(); let maxJump = 0, prev = 0, neg = 0, nonMono = 0, vPrev = 0;
      for (let i = 0; i < n; i++) { g.Game.tick(dt); const s = P.speed; maxJump = Math.max(maxJump, Math.abs(s - prev) / dt); if (s + 0.05 < vPrev && i < n * 0.6) nonMono++; vPrev = s; prev = s; }
      g.Input.virt = null; return { d: Math.hypot(P.pos.x - t0.x, P.pos.z - t0.z), v: P.speed, maxAcc: maxJump, nonMono };
    };
    for (const [k, sprint] of [['walk', false], ['sprint', true]]) for (const fps of [20, 30, 60, 144]) out[k + fps] = run(1 / fps, 3, sprint);
    // release: stop smoothly, never reverse
    P.teleport(new V3(122, 0, 40), 0); P.vel.set(0, 0, 0); g.Input.virt = { down: { forward: true, sprint: true }, pressed: {} }; for (let i = 0; i < 180; i++) g.Game.tick(1 / 60);
    g.Input.virt = { down: {}, pressed: {} }; let t = 0, stopT = -1, minDot = 1; const fwd = new V3(0, 0, -1);
    for (let i = 0; i < 240; i++) { g.Game.tick(1 / 60); t += 1 / 60; const d = P.vel.x * fwd.x + P.vel.z * fwd.z; minDot = Math.min(minDot, d); if (stopT < 0 && P.speed < 0.3) stopT = t; }
    out.stop = { stopT, minDot, v: P.speed }; g.Input.virt = null; return out;
  });
  const dists = (k) => [20, 30, 60, 144].map((f) => A[k + f].d);
  const spread = (a) => (Math.max(...a) - Math.min(...a)) / Math.max(...a);
  ok(spread(dists('walk')) < 0.03, `walking covers the same distance at 20/30/60/144 fps (${dists('walk').map((x) => x.toFixed(1)).join(' / ')} m in 3 s, spread ${(spread(dists('walk')) * 100).toFixed(2)} %)`);
  ok(spread(dists('sprint')) < 0.03, `sprinting covers the same distance at 20/30/60/144 fps (${dists('sprint').map((x) => x.toFixed(1)).join(' / ')} m, spread ${(spread(dists('sprint')) * 100).toFixed(2)} %)`);
  ok(Math.abs(A.sprint60.v - A.sprint144.v) < 0.5 && Math.abs(A.walk20.v - A.walk144.v) < 0.5, `final speeds agree across frame rates (sprint ${A.sprint60.v.toFixed(1)}/${A.sprint144.v.toFixed(1)}, walk ${A.walk20.v.toFixed(1)}/${A.walk144.v.toFixed(1)} m/s)`);
  ok(A.sprint60.maxAcc < 200 && A.walk60.maxAcc < 200, `no speed snapping while accelerating (largest acceleration ${A.sprint60.maxAcc.toFixed(0)} m/s² sprint, ${A.walk60.maxAcc.toFixed(0)} walk)`);
  ok(A.sprint60.nonMono === 0 && A.walk60.nonMono === 0, `speed rises monotonically from rest to the cap (no stutter)`);
  ok(A.stop.stopT > 0 && A.stop.stopT < 1.2 && A.stop.minDot > -0.5, `releasing the keys stops in ${A.stop.stopT.toFixed(2)} s without sliding backwards (min forward velocity ${A.stop.minDot.toFixed(2)} m/s)`);

  // ---------- B. jump + landing repeatability ----------
  const B = await p.evaluate(() => {
    const g = GAME, P = g.Player, V3 = g.T.Vector3; const res = [];
    for (const fps of [30, 60, 144, 60, 60]) {
      P.teleport(new V3(122, 0, 40), 0); P.vel.set(0, 0, 0); for (let i = 0; i < 30; i++) g.Game.tick(1 / 60); const dt = 1 / fps; g.Input.virt = { down: {}, pressed: { jump: true } }; g.Game.tick(dt); g.Input.virt = { down: {}, pressed: {} };
      let apex = 0, air = 0, bounced = 0, wasGround = false; for (let i = 0; i < fps * 3; i++) { g.Game.tick(dt); apex = Math.max(apex, P.pos.y); if (!P.grounded) air += dt; if (wasGround && !P.grounded && i > 3) bounced++; wasGround = P.grounded; }
      res.push({ fps, apex, air, grounded: P.grounded, y: P.pos.y, bounced });
    }
    return res;
  });
  const ap = B.map((x) => x.apex); const apSpread = (Math.max(...ap) - Math.min(...ap)) / Math.max(...ap);
  ok(ap[0] > 1.5 && apSpread < 0.02, `jump apex is identical across frame rates (${B.map((x) => x.fps + 'fps ' + x.apex.toFixed(2) + ' m').join(', ')}; spread ${(apSpread * 100).toFixed(1)} %; was 6.5 % with the old Euler step)`);
  ok(Math.abs(B[1].apex - 2.30) < 0.05, `jump height at 60 fps is unchanged by the integrator fix (${B[1].apex.toFixed(2)} m, previously 2.30 m)`);
  ok(B.every((x) => x.grounded && Math.abs(x.y) < 0.05 && x.bounced === 0), `every jump lands exactly back on the ground and stays there (no bounce / hover): y ${B.map((x) => x.y.toFixed(3)).join(', ')}`);

  // ---------- C. collision / floor integrity at every tier and a hitch-sized frame ----------
  const C = await p.evaluate(() => {
    const g = GAME, P = g.Player, V3 = g.T.Vector3, Col = g.Col; const bad = []; let runs = 0, ticks = 0, wallHits = 0; let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const inside = () => { const q = P.pos.clone(); const r = Col.resolve(q, P.r, P.h, 0.55, false); return r.hit ? Math.hypot(q.x - P.pos.x, q.z - P.pos.z) : 0; };
    const gh = (x, z) => (g.G.interior ? 0 : (window.__gh ? window.__gh(x, z) : 0));
    for (let tier = 0; tier <= 7; tier++) {
      g.G.prog.tier = tier;
      for (const dt of [1 / 60, 0.05]) {
        for (let k = 0; k < 8; k++) {
          const x = (rnd() - 0.5) * 1800, z = (rnd() - 0.5) * 1800, yaw = rnd() * 6.283; P.teleport(new V3(x, 0, z), yaw); g.Cam.yaw = yaw; P.en = P.maxEn; P.hp = P.maxHp; P.vel.set(0, 0, 0);
          for (let i = 0; i < 40; i++) g.Game.tick(1 / 60); g.Input.virt = { down: { forward: true, sprint: true }, pressed: {} }; runs++;
          const n = Math.round(4 / dt); for (let i = 0; i < n; i++) {
            g.Game.tick(dt); ticks++; const q = P.pos;
            if (!Number.isFinite(q.x + q.y + q.z)) { bad.push({ t: 'nan', tier, dt, x, z }); break; }
            const pen = inside(); if (pen > 0.2) { bad.push({ t: 'inside', tier, dt, pen: +pen.toFixed(2), x: +q.x.toFixed(1), z: +q.z.toFixed(1), y: +q.y.toFixed(1) }); break; }
            if (q.y < -3 && !P.swim) { bad.push({ t: 'under', tier, dt, y: q.y, x: +q.x.toFixed(1), z: +q.z.toFixed(1) }); break; }
            if (P.mode === 'crash') wallHits++;
          }
          g.Input.virt = null; if (P.downed) { g.Game.tick(0.05); }
        }
      }
    }
    return { bad: bad.slice(0, 8), nbad: bad.length, runs, ticks, wallHits };
  });
  ok(C.nbad === 0, `${C.runs} sprints from random points (all 8 speed tiers, 60 fps and 20 fps, ${C.ticks} ticks): none ended up inside a solid, under the ground or NaN${C.nbad ? ' — ' + JSON.stringify(C.bad) : ''}`);
  ok(C.wallHits > 0, `the runs really hit walls (${C.wallHits} crash ticks), so the check above is not vacuous`);

  // ---------- D. every point of interest is a safe place to stand ----------
  const D = await p.evaluate(() => {
    const g = GAME, P = g.Player, V3 = g.T.Vector3, Col = g.Col; const out = []; g.G.prog.tier = 0; g.Input.virt = null;
    for (const [name, poi] of Object.entries(g.World.pois)) { if (!poi || !poi.pos) continue; if (g.G.interior) g.World.exitInterior(); P.teleport(poi.pos.clone().add(new V3(0, 0.5, 0)), 0); P.hp = P.maxHp; for (let i = 0; i < 90; i++) g.Game.tick(1 / 60); const q = P.pos.clone(); const r = Col.resolve(q, P.r, P.h, 0.55, false); out.push({ name, y: +P.pos.y.toFixed(2), grounded: P.grounded, inside: r.hit ? +Math.hypot(q.x - P.pos.x, q.z - P.pos.z).toFixed(2) : 0, hpLost: +(P.maxHp - P.hp).toFixed(1), swim: P.swim }); }
    return out;
  });
  const badD = D.filter((x) => !(x.grounded || x.swim) || x.inside > 0.2 || x.y < -3 || x.hpLost > 0);
  ok(D.length >= 10 && badD.length === 0, `all ${D.length} points of interest are safe to stand on (grounded, not inside a solid, no damage after 1.5 s)${badD.length ? ' — ' + JSON.stringify(badD) : ''}`);

  // ---------- E. stuck test: corners / narrow gaps ----------
  const E = await p.evaluate(() => {
    const g = GAME, P = g.Player, V3 = g.T.Vector3, Col = g.Col; g.G.prog.tier = 2; let seed = 777; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); const stuck = []; let tested = 0;
    const boxes = Col.all.filter((b) => !b.noBlock && !b.dead && b.y1 - b.y0 > 8 && (b.x1 - b.x0) > 12 && (b.z1 - b.z0) > 12);
    for (let k = 0; k < 24 && boxes.length; k++) {
      const bx = boxes[(rnd() * boxes.length) | 0]; const cornerX = rnd() < 0.5 ? bx.x0 : bx.x1, cornerZ = rnd() < 0.5 ? bx.z0 : bx.z1; const sx = cornerX === bx.x0 ? -1 : 1, sz = cornerZ === bx.z0 ? -1 : 1;
      P.teleport(new V3(cornerX + sx * 0.6, 0, cornerZ + sz * 0.6), 0); P.vel.set(0, 0, 0); P.en = P.maxEn; for (let i = 0; i < 20; i++) g.Game.tick(1 / 60);
      const start = P.pos.clone(); let best = 0; tested++;
      for (const a of [0, 1, 2, 3, 4, 5, 6, 7]) { P.teleport(start.clone(), 0); P.vel.set(0, 0, 0); const yaw = a * Math.PI / 4; g.Cam.yaw = yaw; g.Input.virt = { down: { forward: true }, pressed: {} }; for (let i = 0; i < 120; i++) g.Game.tick(1 / 60); best = Math.max(best, Math.hypot(P.pos.x - start.x, P.pos.z - start.z)); }
      g.Input.virt = null; if (best < 4) stuck.push({ x: +cornerX.toFixed(1), z: +cornerZ.toFixed(1), best: +best.toFixed(2) });
    }
    return { stuck, tested };
  });
  ok(E.tested >= 10 && E.stuck.length === 0, `starting hard against ${E.tested} building corners, walking in 8 directions always leads away (> 4 m in 2 s)${E.stuck.length ? ' — stuck at ' + JSON.stringify(E.stuck) : ''}`);

  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
