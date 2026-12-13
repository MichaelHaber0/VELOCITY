// Enemy navigation QA (non-visual): ground enemies must walk AROUND a building to reach a player on its far side instead of grinding against the facade
// (before src/nav.js 13 of 14 enemies never arrived in 30 s). Also: the planner is cheap and rate-limited, open ground needs no detour, flying enemies are
// hovering drones fly round too (they hover at head height, below roofs), ranged enemies find a firing line, hills are handled (solids are judged relative to the walker's height).
// usage: node test/browser/enemy_nav.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(480, 270); await startPlay(p);
  await p.evaluate(() => { const g = GAME, P = g.Player; P.setHero(true, true); g.G.prog.flags.suit = 1; g.G.prog.mission = 10; g.G.prog.tier = 1; g.Settings.difficulty = 'normal'; });

  // ---- 1. a building between enemy and player: 16 seeded buildings (incl. big ones and one on a hill), enemy 2.5 m from the south facade, player 2.5 m from the north facade ----
  const A = await p.evaluate(() => {
    const g = GAME, P = g.Player, V3 = g.T.Vector3, F = g.Foes, Col = g.Col, N = g.Nav, out = { runs: [], calls0: N.calls, maxPerTick: 0 };
    const tick = (n) => { for (let i = 0; i < n; i++) g.Game.tick(1 / 60); };
    let seed = 4242; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const boxes = Col.all.filter((b) => !b.noBlock && !b.dead && b.y1 - b.y0 > 8 && (b.x1 - b.x0) > 14 && (b.z1 - b.z0) > 14 && (b.x1 - b.x0) < 60 && (b.z1 - b.z0) < 60);
    for (let k = 0; k < 16; k++) {
      const bx = boxes[(rnd() * boxes.length) | 0]; const cx = (bx.x0 + bx.x1) / 2, w = bx.x1 - bx.x0, d = bx.z1 - bx.z0;
      for (const e of g.G.enemies.slice()) F.remove(e);
      P.teleport(new V3(cx, 0, bx.z0 - 2.5), 0); P.hp = P.maxHp; P.invuln = 5; P.vel.set(0, 0, 0); g.Input.virt = { down: {}, pressed: {} }; tick(20);
      const e = F.spawn('thug', new V3(cx, 0, bx.z1 + 2.5)); e.aware = true; e.state = 'approach'; e.cd = 0; const d0 = e.pos.distanceTo(P.pos); let tReach = -1, minD = 999, prevCalls = N.calls;
      for (let i = 0; i < 60 * 30; i++) { g.Game.tick(1 / 60); P.invuln = 5; P.pos.set(cx, P.pos.y, bx.z0 - 2.5); const dd = e.pos.distanceTo(P.pos); minD = Math.min(minD, dd); out.maxPerTick = Math.max(out.maxPerTick, N.calls - prevCalls); prevCalls = N.calls; if (dd < 3.5 && tReach < 0) { tReach = i / 60; break; } }
      out.runs.push({ w: +w.toFixed(0), d: +d.toFixed(0), ground: +P.pos.y.toFixed(1), d0: +d0.toFixed(0), minD: +minD.toFixed(1), tReach: +tReach.toFixed(1) });
      g.Input.virt = null;
    }
    out.maxMs = N.maxMs; out.calls = N.calls - out.calls0; return out; });
  const reached = A.runs.filter((r) => r.tReach >= 0);
  console.log('   ' + A.runs.map((r) => `${r.w}x${r.d}@${r.ground}m:${r.tReach < 0 ? 'STUCK(' + r.minD + 'm)' : r.tReach + 's'}`).join('  '));
  ok(reached.length === A.runs.length, `${reached.length}/${A.runs.length} enemies walked around a ${Math.min(...A.runs.map((r) => Math.min(r.w, r.d)))}–${Math.max(...A.runs.map((r) => Math.max(r.w, r.d)))} m building and reached the player within 30 s (slowest ${Math.max(...reached.map((r) => r.tReach))} s; before the fix 1 of 14)`);
  ok(A.runs.some((r) => r.ground > 3), `the set includes a building on raised ground (${A.runs.filter((r) => r.ground > 3).length} run(s) at y > 3 m)`);
  ok(A.maxPerTick <= 1, `the planner is rate-limited: at most ${A.maxPerTick} path search(es) per frame`);
  ok(A.maxMs < 20, `the slowest single path search took ${A.maxMs.toFixed(1)} ms (software renderer machine; ${A.calls} searches over the run)`);

  // ---- 2. open ground needs no detour; no route is reported honestly ----
  const O = await p.evaluate(() => { const N = GAME.Nav; const open = N.path(122, 40, 122, 70, 0.65, 0, 0); const far = N.path(0, 0, 900, 900, 0.65, 0, 0); return { open: open && open.length, far }; });
  ok(O.open === 0, `a straight, clear line needs no waypoints (got ${O.open})`);
  ok(O.far === null, 'a goal further than the planner range reports no route (the enemy falls back to plain chasing)');

  // ---- 3. a hovering drone and ranged ground enemies end up with a firing line ----
  const T = await p.evaluate(() => {
    const g = GAME, P = g.Player, V3 = g.T.Vector3, F = g.Foes, Col = g.Col, N = g.Nav, out = {};
    const tick = (n) => { for (let i = 0; i < n; i++) g.Game.tick(1 / 60); };
    const bx = Col.all.find((b) => !b.noBlock && !b.dead && b.y0 < 0.5 && b.y1 - b.y0 > 8 && (b.x1 - b.x0) > 18 && (b.x1 - b.x0) < 45 && (b.z1 - b.z0) > 18 && (b.z1 - b.z0) < 45); const cx = (bx.x0 + bx.x1) / 2;
    for (const type of ['drone', 'gangster', 'merc']) {
      for (const e of g.G.enemies.slice()) F.remove(e);
      P.teleport(new V3(cx, 0, bx.z0 - 2.5), 0); P.hp = P.maxHp; P.invuln = 99; P.vel.set(0, 0, 0); g.Input.virt = { down: {}, pressed: {} }; tick(20);
      const e = F.spawn(type, new V3(cx, 0, bx.z1 + 2.5)); e.aware = true; e.state = 'approach'; e.cd = 0; const c0 = N.calls; let t = -1, los = false;
      for (let i = 0; i < 60 * 30; i++) { g.Game.tick(1 / 60); P.invuln = 99; P.pos.set(cx, P.pos.y, bx.z0 - 2.5); if (e.ko) break; const dd = e.pos.distanceTo(P.pos); if (F.los(e.pos.clone().setY(e.pos.y + 1.2), P.pos.clone().setY(P.pos.y + 1.2)) && dd < 45) { los = true; t = i / 60; break; } }
      out[type] = { t, los, fly: !!e.def.fly, searches: N.calls - c0 };
    }
    for (const e of g.G.enemies.slice()) F.remove(e); g.Input.virt = null; return out; });
  ok(T.drone.los, `a hovering drone behind a building flies round it to a clear line (${T.drone.t.toFixed(1)} s; before the fix it pressed against the facade forever)`);
  ok(T.gangster.los, `a gangster behind a building walks to a position with a clear line of fire (${T.gangster.t.toFixed(1)} s)`);
  ok(T.merc.los, `a mercenary behind a building walks to a position with a clear line of fire (${T.merc.t.toFixed(1)} s)`);

  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
