// City static-subtree freeze: world matrices must stay exactly what a full recompute would give, late additions must be picked up, and the per-frame
// matrix cost must drop. Timing is a software-GL container proxy (relative change only); correctness is the point. usage: node test/browser/freeze.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(640, 360); await startPlay(p);
  // max deviation between each node's stored matrixWorld and parent.matrixWorld * matrix over the whole city subtree
  const dev = () => p.evaluate(() => { const g = GAME, grp = g.City.group; let worst = 0, n = 0; const m = new g.T.Matrix4();
    grp.traverse((o) => { if (o === grp) return; n++; m.multiplyMatrices(o.parent.matrixWorld, o.matrix); const a = m.elements, e = o.matrixWorld.elements; for (let i = 0; i < 16; i++) worst = Math.max(worst, Math.abs(a[i] - e[i])); }); return { worst, n }; });
  await p.evaluate(() => { const g = GAME; g.World.setTime(12); g.Player.teleport(new g.T.Vector3(122, 0, 40), 0); for (let k = 0; k < 60; k++) g.Game.tick(1 / 60); g.Game.render(1 / 60); });
  const info = await p.evaluate(() => ({ frozen: !!GAME.City.group._frozen, own: Object.prototype.hasOwnProperty.call(GAME.City.group, 'updateMatrixWorld') }));
  ok(info.frozen && info.own, 'city group is frozen after generation');
  let d = await dev(); ok(d.n > 1000 && d.worst < 1e-5, `frozen subtree world matrices match a full recompute (${d.n} nodes, max deviation ${d.worst.toExponential(1)})`);
  // drive gameplay: sprint with turns, brick shatters, prop breaking
  await p.evaluate(() => { const g = GAME; g.Input.virt = { down: { forward: true, sprint: true }, pressed: {} }; for (let k = 0; k < 400; k++) { if (k % 80 === 0) g.Cam.yaw += 1.3; g.Game.tick(1 / 60); if (k % 40 === 0) g.Game.render(1 / 60); }
    for (const pr of (g.City.props || []).slice(0, 80)) { try { g.World.breakProp(pr, g.Player.pos); } catch (e) {} } for (let k = 0; k < 60; k++) g.Game.tick(1 / 60); g.Input.virt = null; g.Game.render(1 / 60); });
  d = await dev(); ok(d.worst < 1e-5, `still exact after 400 frames of sprinting and breaking 80 props (max deviation ${d.worst.toExponential(1)})`);
  // late child (like lazy window instancing) must be positioned: child-list change thaws the group
  const late = await p.evaluate(() => { const g = GAME, T = g.T; const o = new T.Object3D(); o.position.set(7, 3, -5); g.City.group.add(o); g.Game.render(1 / 60); const e = o.matrixWorld.elements; const r = [e[12], e[13], e[14]]; g.City.group.remove(o); g.Game.render(1 / 60); return r; });
  ok(late[0] === 7 && late[1] === 3 && late[2] === -5, 'object added to the frozen group later gets a correct world matrix on the next render');
  // moving a city descendant needs City.thaw(); afterwards it is honoured
  const mv = await p.evaluate(() => { const g = GAME, grp = g.City.group; let t = null; grp.traverse((o) => { if (!t && o.isMesh && o.parent && o.parent !== grp && o.parent.parent === grp) t = o; }); if (!t) return null; const before = t.matrixWorld.elements[12]; t.position.x += 11; g.Game.render(1 / 60); const stale = t.matrixWorld.elements[12]; g.City.thaw(); g.Game.render(1 / 60); const after = t.matrixWorld.elements[12]; t.position.x -= 11; g.City.thaw(); g.Game.render(1 / 60); return { before, stale, after, back: t.matrixWorld.elements[12] }; });
  ok(mv && Math.abs(mv.stale - mv.before) < 1e-6 && Math.abs(mv.after - mv.before - 11) < 1e-4 && Math.abs(mv.back - mv.before) < 1e-4, 'City.thaw() makes a moved descendant update (and it is stale without it, by design)');
  // interior enter/exit then exact again
  await p.evaluate(() => { const g = GAME; g.World.enterInterior('apartment'); for (let k = 0; k < 5; k++) g.Game.tick(1 / 60); g.Game.render(1 / 60); g.World.exitInterior(); for (let k = 0; k < 5; k++) g.Game.tick(1 / 60); g.Game.render(1 / 60); });
  d = await dev(); ok(d.worst < 1e-5, `exact after an interior enter/exit (max deviation ${d.worst.toExponential(1)})`);
  // timing: whole-scene matrix update, frozen vs unfrozen (relative proxy)
  const tm = await p.evaluate(() => { const g = GAME, sc = g.Game.scene, grp = g.City.group; const run = () => { const t0 = performance.now(); for (let k = 0; k < 200; k++) sc.updateMatrixWorld(); return (performance.now() - t0) / 200; };
    run(); const frozen = run(); const own = grp.updateMatrixWorld; delete grp.updateMatrixWorld; run(); const live = run(); grp.updateMatrixWorld = own; return { frozen, live }; });
  console.log(`INFO scene.updateMatrixWorld: frozen ${tm.frozen.toFixed(3)} ms vs live ${tm.live.toFixed(3)} ms per call (container CPU)`);
  ok(tm.frozen < tm.live * 0.6, `freeze cuts the per-frame matrix update cost (${(tm.live / Math.max(tm.frozen, 1e-6)).toFixed(1)}x)`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
