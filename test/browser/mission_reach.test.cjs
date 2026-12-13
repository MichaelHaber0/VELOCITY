// Mission objective reachability: walks through all 25 story missions (steps force-advanced like missions.test.cjs), records every objective position the
// scripts create (goto targets, waypoints, interactables), then flood-fills the city's on-foot walkable ground (2 m grid, buildings judged RELATIVE to the terrain
// height like Nav does, water is swimmable so it does not block) from the start street and checks that each city objective lies on, or within 5 m of, that
// connected ground. Rooftop objectives (>3 m above the terrain) are only counted; positions outside the city grid belong to interiors / the Field dimension.
// It proves no objective sits inside a building or in a sealed pocket; it does NOT prove a human can find or complete them.
// usage: node test/browser/mission_reach.test.cjs
const { open } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(480, 270);
  await p.evaluate(() => { GAME.Game.newGame(); }); await p.waitForTimeout(800); await p.click('button[data-a=done]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { GAME.UI.dialogue = function (lines, cb) { setTimeout(() => cb && cb(), 30); }; });
  const col = await p.evaluate(async () => {
    const g = GAME, M = g.Missions, out = { pts: [], errs: [] };
    Object.keys(g.Interiors.specs).forEach((k) => g.Interiors.build(k));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const grab = (m, s, what, v, text) => { if (v && isFinite(v.x) && isFinite(v.y) && isFinite(v.z)) out.pts.push({ m, s, what, text: String(text || '').slice(0, 40), x: v.x, y: v.y, z: v.z }); };
    for (let i = 0; i < M.defs.length; i++) {
      g.G.prog.mission = i; M.start(i); await sleep(300); let n = 0;
      while (M.active && n < 40) {
        n++; const si = M.si, st = M.step;
        if (st) { if (st.p && st.p.x !== undefined) grab(i, si, 'goto', st.p, st.text); for (const w of (g.G.waypoints || [])) grab(i, si, 'waypoint', w.pos, st.text); for (const it of g.Interact.items) if (it.tag === 'step') grab(i, si, 'interact', it.pos, it.label); }
        await sleep(250); if (M.si === si && M.active) { try { M.next(); } catch (e) { out.errs.push('m' + i + ' step ' + si + ': ' + e.message); break; } } await sleep(100);
      }
      g.Player.hp = g.Player.maxHp; if (g.G.state !== 'play' && g.G.state !== 'cutscene') g.G.state = 'play';
    }
    return out;
  });
  ok(col.errs.length === 0, 'all 25 missions run while collecting objective positions' + (col.errs.length ? ': ' + col.errs.join(' | ') : ''));
  ok(col.pts.length >= 150, `objective positions collected: ${col.pts.length}`);
  const r = await p.evaluate((pts) => {
    const g = GAME, C = 2, H = 1480, N = Math.ceil(2 * H / C), blocked = new Uint8Array(N * N), rad = 0.7, list = [];
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const x = -H + (ix + 0.5) * C, z = -H + (iz + 0.5) * C, y = g.groundHeight(x, z); list.length = 0; const l = g.Col.near(x, z, rad + 1, list);
      for (const bx of l) if (x > bx.x0 - rad && x < bx.x1 + rad && z > bx.z0 - rad && z < bx.z1 + rad && g.Nav.solid(bx, y, y + 1.8)) { blocked[iz * N + ix] = 1; break; }
    }
    const idx = (x, z) => { const ix = Math.floor((x + H) / C), iz = Math.floor((z + H) / C); return ix < 0 || iz < 0 || ix >= N || iz >= N ? -1 : iz * N + ix; };
    const seed = idx(122, 40), comp = new Uint8Array(N * N), q = [seed]; comp[seed] = 1;
    for (let h = 0; h < q.length; h++) { const c = q[h], ix = c % N, iz = (c / N) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = ix + dx, nz = iz + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; const k = nz * N + nx; if (comp[k] || blocked[k]) continue; comp[k] = 1; q.push(k); } }
    let free = 0; for (let i = 0; i < blocked.length; i++) if (!blocked[i]) free++;
    const res = { seedFree: !blocked[seed], comp: q.length, free, outside: 0, roof: 0, ground: 0, bad: [], inBuilding: [] };
    for (const pt of pts) {
      if (Math.abs(pt.x) > H || Math.abs(pt.z) > H) { res.outside++; continue; }
      const gy = g.groundHeight(pt.x, pt.z); if (pt.y - gy > 3) { res.roof++; continue; } res.ground++;
      let best = 1e9; for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const kk = idx(pt.x + dx * C, pt.z + dz * C); if (kk >= 0 && comp[kk]) best = Math.min(best, Math.hypot(dx, dz) * C); }
      if (best > 5) res.bad.push(`m${pt.m + 1} step ${pt.s} ${pt.what} "${pt.text}" at (${Math.round(pt.x)}, ${Math.round(pt.z)})`);
      const k = idx(pt.x, pt.z); if (k >= 0 && blocked[k] && pt.what !== 'goto') res.inBuilding.push(`m${pt.m + 1} step ${pt.s} ${pt.what} "${pt.text}" at (${Math.round(pt.x)}, ${Math.round(pt.z)})`);
    }
    return res;
  }, col.pts);
  ok(r.seedFree && r.comp > 0.5 * r.free, `walkable ground connected to the start street covers ${(100 * r.comp / r.free).toFixed(1)} % of all free ground cells (${r.comp} of ${r.free} at 2 m)`);
  ok(r.ground >= 100, `${r.ground} ground-level city objectives checked (${r.roof} rooftop/air positions only counted, ${r.outside} in interiors / the Field outside the city grid)`);
  ok(r.bad.length === 0, `every ground-level objective lies on, or within 5 m of, the connected walkable ground` + (r.bad.length ? ': ' + r.bad.join(' | ') : ''));
  ok(r.inBuilding.length === 0, `no waypoint or interactable sits inside a building footprint` + (r.inBuilding.length ? ': ' + r.inBuilding.join(' | ') : ''));
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
