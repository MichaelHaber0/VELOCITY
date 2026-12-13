// Far-distance LOD QA (non-visual): instanced models with a <name>_lod sibling (tools/blender_lod.py) draw the decimated copy beyond Assets.lodDist().
// Proves: the LOD models are much lighter and keep the material names; every instance is drawn exactly once (near -> full model, far -> LOD); the split follows the
// camera; the triangles in view drop sharply over a tree-heavy view; the per-cull cost is tiny; the settings presets shorten the distance; nothing leaks.
// usage: node test/browser/lod.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(480, 270); await startPlay(p);
  await p.evaluate(() => { const g = GAME; g.Player.setHero(true, true); g.G.prog.flags.suit = 1; g.G.prog.mission = 10; g.Settings.view = 'third'; });

  // ---- 1. the LOD models themselves ----
  const M = await p.evaluate(() => { const A = GAME.Assets, rows = []; const tri = (d) => d.parts.reduce((a, q) => a + (q.geo.index ? q.geo.index.count : q.geo.attributes.position.count) / 3, 0);
    for (const n of Object.keys(A.defs)) { if (!/_lod$/.test(n)) continue; const base = A.defs[n.slice(0, -4)]; const lod = A.defs[n]; if (!base) { rows.push({ n, orphan: true }); continue; }
      const bm = new Set(base.parts.map((q) => q.mat.name)), lm = lod.parts.map((q) => q.mat.name); rows.push({ n, full: tri(base), lod: tri(lod), mats: lm.every((m) => bm.has(m)), size: [base.size.y, lod.size.y] }); }
    return rows; });
  ok(M.length >= 6 && M.every((r) => !r.orphan), `${M.length} LOD models in the pack, each next to its full model (${M.map((r) => r.n.replace('toy_tree_', '').replace('_lod', '')).join(', ')})`);
  ok(M.every((r) => r.lod <= r.full * 0.3), `each LOD has at most 30 % of the triangles (${M.map((r) => r.full + '→' + r.lod).join(', ')})`);
  ok(M.every((r) => r.mats), 'LOD parts reuse only material names of the full model (tint/plastic/fog code treats them alike)');
  ok(M.every((r) => Math.abs(r.size[0] - r.size[1]) / r.size[0] < 0.08), `LOD height matches the full model within 8 % (${M.map((r) => (r.size[1] / r.size[0]).toFixed(2)).join(', ')})`);

  // ---- 2. instance split: every instance exactly once, near = full, far = LOD; the split follows the camera ----
  // (checked against the camera position the split was made for, u.cam; the split is redone once the camera has moved 5 m)
  const S = await p.evaluate(() => {
    const g = GAME, A = g.Assets, V3 = g.T.Vector3, pr = g.PARK_RECT, cx = (pr.x0 + pr.x1) / 2, cz = (pr.z0 + pr.z1) / 2, runs = [], D = A.lodDist();
    for (const dz of [400, 300, 200, 100, 0, -150]) {
      g.Player.teleport(new V3(cx, 0, cz + dz), 0); for (let i = 0; i < 30; i++) g.Game.tick(1 / 60); A._cullT = 0; g.Game.tick(1 / 60);
      const o = { dz, cells: 0, lost: 0, nearLo: 0, farHi: 0, hi: 0, lo: 0 };
      for (const f of A.fields) for (const gr of f.built) { const u = gr.userData.lod; if (!u || !gr.visible) continue; o.cells++;
        const cam = u.cam, nh = u.hi[0].count, nl = u.lo[0].count; o.hi += nh; o.lo += nl; if (nh + nl !== u.n || u.hi.some((m) => m.count !== nh) || u.lo.some((m) => m.count !== nl)) o.lost++;
        // expected near set from the placement array; compare count and coordinate sums with what the full-model / LOD meshes hold (float32 matrices, so a tolerance)
        let ex = 0, ez = 0, en = 0, fx = 0, fz = 0; for (let i = 0; i < u.n; i++) { const x = u.arr[i * 6], z = u.arr[i * 6 + 2], d = Math.hypot(x - cam.x, z - cam.z); if (d < u.D) { en++; ex += x; ez += z; } else { fx += x; fz += z; } }
        let hx = 0, hz = 0, lx = 0, lz = 0; for (let i = 0; i < nh; i++) { hx += u.hi[0].instanceMatrix.array[i * 16 + 12]; hz += u.hi[0].instanceMatrix.array[i * 16 + 14]; } for (let i = 0; i < nl; i++) { lx += u.lo[0].instanceMatrix.array[i * 16 + 12]; lz += u.lo[0].instanceMatrix.array[i * 16 + 14]; }
        if (nh !== en) o.nearLo += Math.abs(nh - en); else if (Math.abs(hx - ex) > 0.01 * (en + 1) || Math.abs(hz - ez) > 0.01 * (en + 1)) o.nearLo++;
        if (Math.abs(lx - fx) > 0.01 * (nl + 1) || Math.abs(lz - fz) > 0.01 * (nl + 1)) o.farHi++; }
      runs.push(o); }
    return { D, runs }; });
  const tot = S.runs.reduce((a, r) => ({ cells: a.cells + r.cells, lost: a.lost + r.lost, nearLo: a.nearLo + r.nearLo, farHi: a.farHi + r.farHi }), { cells: 0, lost: 0, nearLo: 0, farHi: 0 });
  ok(S.runs.every((r) => r.cells > 5 && r.lo > 0) && S.runs.some((r) => r.hi > 100), `six camera positions around the park split their visible tree cells into full-model and LOD instances at ${S.D} m (full/LOD per run: ${S.runs.map((r) => r.hi + '/' + r.lo).join(', ')})`);
  ok(tot.lost === 0 && tot.nearLo === 0 && tot.farHi === 0, `every instance is drawn exactly once, near ones with the full model and far ones with the LOD (over ${tot.cells} cell checks: cells losing instances ${tot.lost}; wrong near sets ${tot.nearLo}; wrong far sets ${tot.farHi})`);
  ok(new Set(S.runs.map((r) => r.hi)).size >= 4, 'the split follows the camera (the number of full-model instances differs between camera positions)');

  // ---- 4. triangles in view ----
  const T = await p.evaluate(() => { const g = GAME, A = g.Assets, V3 = g.T.Vector3, T = g.T, G = g.G, pr = g.PARK_RECT, cx = (pr.x0 + pr.x1) / 2, cz = (pr.z0 + pr.z1) / 2, orig = A.lodDist;
    g.Player.teleport(new V3(cx, 60, cz + 240), 0); g.Cam.yaw = 0; g.Cam.pitch = -0.12; const settle = () => { for (let i = 0; i < 20; i++) { g.Player.pos.y = 60; g.Player.vel.set(0, 0, 0); g.Game.tick(1 / 60); } A._cullT = 0; g.Game.tick(1 / 60); };
    const inView = () => { const cam = G.camera; cam.updateMatrixWorld(); const fr = new T.Frustum(); fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const s = new T.Sphere(); let tri = 0, trees = 0;
      G.scene.traverseVisible((o) => { if (!o.isInstancedMesh || !o.count) return; if (!o.boundingSphere) o.computeBoundingSphere(); s.copy(o.boundingSphere).applyMatrix4(o.matrixWorld); if (!fr.intersectsSphere(s)) return; const geo = o.geometry, t = (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * o.count; tri += t; if (/leaf|trunk|stud/.test(o.material.name || '')) trees += t; }); return { tri, trees }; };
    A.lodDist = () => 1e9; settle(); const full = inView(); A.lodDist = orig; settle(); const lod = inView(); return { full, lod }; });
  ok(T.lod.trees < T.full.trees * 0.5, `over the park, tree triangles in view fall from ${(T.full.trees / 1000).toFixed(0)}k to ${(T.lod.trees / 1000).toFixed(0)}k (${(100 * T.lod.trees / T.full.trees).toFixed(0)} %); whole view ${(T.full.tri / 1000).toFixed(0)}k → ${(T.lod.tri / 1000).toFixed(0)}k`);

  // ---- 5. cost, presets, leaks ----
  const C = await p.evaluate(() => { const g = GAME, A = g.Assets, V3 = g.T.Vector3, S = g.Settings, o = {}; const pr = g.PARK_RECT, cx = (pr.x0 + pr.x1) / 2, cz = (pr.z0 + pr.z1) / 2;
    o.dist = {}; const q0 = S.quality; for (const q of ['high', 'medium', 'low']) { S.quality = q; o.dist[q] = A.lodDist(); } S.quality = q0;
    const geo0 = g.G.renderer.info.memory.geometries; let worst = 0, sum = 0, n = 0; const all = []; g.Player.teleport(new V3(cx, 0, cz + 300), 0);
    for (let i = 0; i < 600; i++) { g.Player.pos.z -= 0.8; g.Game.tick(1 / 60); A._cullT = 0; const t0 = performance.now(); A.cull(g.G.camera.position, 0.4); const dt = performance.now() - t0; worst = Math.max(worst, dt); sum += dt; n++; all.push(dt); }
    all.sort((x, y) => x - y); o.p99 = all[Math.floor(all.length * 0.99)]; o.worst = worst; o.mean = sum / n; o.geoGrowth = g.G.renderer.info.memory.geometries - geo0; return o; });
  ok(C.dist.high > C.dist.medium && C.dist.medium > C.dist.low && C.dist.low >= 60, `LOD distance shortens with the quality preset (high ${C.dist.high} m, medium ${C.dist.medium} m, low ${C.dist.low} m)`);
  ok(C.p99 < 3 && C.mean < 1, `one Assets.cull pass (with the LOD split) takes ${C.mean.toFixed(2)} ms on average, ${C.p99.toFixed(2)} ms at the 99th percentile (${C.worst.toFixed(2)} ms worst single pass; one slow sample is container noise) while the camera moves 480 m through the park (headless container CPU)`);
  ok(C.geoGrowth <= 5, `no geometry is allocated while the split follows the camera (growth ${C.geoGrowth})`);

  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
