// Repeated interior enter/exit and new-game cycles; compares renderer resource counts and JS heap before/after to catch leaks.
// Software GL, stepped simulation: this finds unbounded growth, it is NOT a two-hour soak test. usage: node test/browser/transitions.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(640, 360); await startPlay(p);
  const snap = () => p.evaluate(async () => { const r = GAME.Game.renderer.info; return { geo: r.memory.geometries, tex: r.memory.textures, prog: r.programs ? r.programs.length : 0, heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0, kids: GAME.World.scene ? GAME.World.scene.children.length : 0 }; });
  const cycleInteriors = (n) => p.evaluate((n) => { const g = GAME, keys = Object.keys(g.Interiors.specs); let bad = 0; for (let i = 0; i < n; i++) for (const k of keys) { try { g.World.enterInterior(k); for (let j = 0; j < 3; j++) g.Game.tick(1 / 60); g.Game.render(1 / 60); g.World.exitInterior(); g.Game.tick(1 / 60); } catch (e) { bad++; } } return bad; }, n);
  // Deterministic: every despawned figure must release its own GPU geometry (regression test for the per-NPC leak: 11 geometries per figure were never disposed).
  const npc = await p.evaluate(() => { const g = GAME, r = g.Game.renderer.info; g.NPCs.clearAll(); g.Game.render(1 / 60); const rows = [];
    for (let i = 0; i < 5; i++) { const c0 = r.memory.geometries; const n = g.NPCs.make(g.randomNPCApp(), {}); n.pos.set(g.Player.pos.x + 2, 0, g.Player.pos.z + 3); n.mesh.position.copy(n.pos); g.G.npcs.push(n); g.Game.render(1 / 60); const c1 = r.memory.geometries; g.NPCs.clearAll(); rows.push({ up: c1 - c0, left: r.memory.geometries - c0 }); } return rows; });
  ok(npc.every((x) => x.up >= 5) && npc.every((x) => x.left === 0), `NPC spawn -> render -> despawn returns renderer geometry count to baseline (${npc.map((x) => '+' + x.up + '/' + x.left).join(' ')})`);
  // Regression: several figures alive at once. BufferGeometry.clone() shares userData with its source, so the 'own' dispose flag used to be shared between figures:
  // the first figure removed cleared it for all the others and their single-piece parts (arms, legs, torso) leaked 5 geometries per figure.
  const multi = await p.evaluate(() => { const g = GAME, r = g.Game.renderer.info; g.NPCs.clearAll(); g.Game.render(1 / 60); const rows = [];
    for (let round = 0; round < 3; round++) { const c0 = r.memory.geometries; const ns = []; for (let i = 0; i < 12; i++) { const n = g.NPCs.make(g.randomNPCApp(), {}); n.pos.set(g.Player.pos.x + 2 + i * 0.5, 0, g.Player.pos.z + 3); n.mesh.position.copy(n.pos); g.G.npcs.push(n); ns.push(n); } g.Game.render(1 / 60); const c1 = r.memory.geometries;
      for (const n of ns) { n.removed = true; g.G.scene.remove(n.mesh); g.Char.disposeFigure(n.mesh); } g.NPCs.clearAll(); g.Game.render(1 / 60); rows.push({ up: c1 - c0, left: r.memory.geometries - c0 }); } return rows; });
  ok(multi.every((x) => x.up >= 12 * 5) && multi.every((x) => x.left === 0), `12 simultaneous figures spawn -> render -> despawn x 3 rounds returns geometry count to baseline (${multi.map((x) => '+' + x.up + '/' + x.left).join(' ')})`);
  await cycleInteriors(2); const a = await snap();
  const bad = await cycleInteriors(8); const c = await snap();
  ok(bad === 0, 'interior enter/exit x 8 passes over all 7 interiors without exceptions');
  ok(c.geo - a.geo <= 120, `geometries after 8 more passes: ${a.geo} -> ${c.geo} (growth <= 120; this was ~+250 before figure disposal was added)`);
  ok(c.tex - a.tex <= 40, `textures after 8 more passes: ${a.tex} -> ${c.tex} (growth <= 40)`);
  ok(c.kids - a.kids <= 5, `scene root children: ${a.kids} -> ${c.kids}`);
  const g0 = await snap();
  for (let i = 0; i < 2; i++) { await p.evaluate(() => { GAME.Game.newGame(); }); await p.waitForTimeout(500); await p.click('button[data-a=done]').catch(() => {}); await p.waitForTimeout(500); await p.evaluate(() => { const g = GAME; g.G.state = 'play'; g.Cam.override = null; g.Cut.q = []; g.Cut.active = false; g.Cut.camFn = null; g.Player.locked = false; g.UI.cinema(false); for (let k = 0; k < 20; k++) g.Game.tick(1 / 60); g.Game.render(1 / 60); }); }
  const g1 = await snap();
  ok(g1.geo - g0.geo <= 600, `geometries across 2 new-game cycles: ${g0.geo} -> ${g1.geo} (growth <= 600)`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
