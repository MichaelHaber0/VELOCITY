// Footsteps: the stride animation drives the audio engine (Snd.step) with a surface, a gait kind and a weight; the old 0.34 s timer stays silent when the engine
// has Snd.step. Snd.step is replaced by a recorder, so this checks routing (who calls what when), not how anything sounds. usage: node test/browser/footsteps.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(640, 360); await startPlay(p);
  const has = await p.evaluate(() => typeof GAME.Snd.step === 'function');
  ok(has, 'the audio engine provides Snd.step');
  // 1. real run on a road: foot strikes reach Snd.step, the legacy timer does not also fire
  const run = await p.evaluate(() => { const g = GAME, S = g.Snd; const rec = [], sfx = []; const os = S.step, of = S.sfx;
    S.step = (s, k, pos, w) => { rec.push({ s, k, w, ok: pos === null || pos === undefined }); return true; }; S.sfx = function (n, ...r) { sfx.push(n); return of.call(this, n, ...r); };
    g.World.setTime(12); g.Player.teleport(new g.T.Vector3(122, 0, 40), 0); for (let k = 0; k < 60; k++) g.Game.tick(1 / 60);
    g.Input.virt = { down: { forward: true, sprint: true }, pressed: {} }; for (let k = 0; k < 240; k++) g.Game.tick(1 / 60); g.Input.virt = null; for (let k = 0; k < 90; k++) g.Game.tick(1 / 60);
    const n1 = rec.length; for (let k = 0; k < 120; k++) g.Game.tick(1 / 60); const n2 = rec.length;
    S.step = os; S.sfx = of; return { n: n1, still: n2 - n1, kinds: [...new Set(rec.map((r) => r.k))], surfaces: [...new Set(rec.map((r) => r.s))], posOk: rec.every((r) => r.ok), wMin: Math.min(...rec.map((r) => r.w)), wMax: Math.max(...rec.map((r) => r.w)), legacy: sfx.filter((n) => n === 'step').length, speed: g.Player.speed }; });
  ok(run.n >= 8, `sprinting for 4 s fires foot strikes (${run.n} calls, kinds ${run.kinds.join('/')})`);
  ok(run.surfaces.length === 1 && run.surfaces[0] === 'concrete', `road surface is concrete (${run.surfaces.join('/')})`);
  ok(run.posOk && run.wMin >= 0.3 && run.wMax <= 1, `steps are centred (no position, so the third-person camera distance does not attenuate them) and weights stay in 0.3..1 (${run.wMin.toFixed(2)}..${run.wMax.toFixed(2)})`);
  ok(run.legacy === 0, `the old timer stays silent when Snd.step exists (${run.legacy} legacy step sfx)`);
  ok(run.still <= 2, `footsteps stop when movement stops (${run.still} calls in the 2 s after stopping, speed ${run.speed.toFixed(2)})`);
  // 2. gait kinds and guards through Player.footstep directly
  const dir = await p.evaluate(() => { const g = GAME, P = g.Player, S = g.Snd; const rec = []; const os = S.step; S.step = (s, k, pos, w) => { rec.push(k); return true; };
    const saved = { grounded: P.grounded, sliding: P.sliding, swim: P.swim, downed: P.downed, state: g.G.state }; P.grounded = true; P.sliding = false; P.swim = false; P.downed = false; g.G.state = 'play';
    const out = {}; for (const [k, n] of [['walk', 0.05], ['run', 0.3], ['sprint', 0.8]]) { rec.length = 0; P.footstep({ spdN: n }, 0); out[k] = rec[0]; }
    rec.length = 0; P.grounded = false; P.footstep({ spdN: 0.5 }, 0); out.air = rec.length; P.grounded = true; P.sliding = true; P.footstep({ spdN: 0.5 }, 0); out.slide = rec.length; P.sliding = false;
    P.swim = true; P.footstep({ spdN: 0.5 }, 0); out.swim = rec.length; P.swim = false; P.downed = true; P.footstep({ spdN: 0.5 }, 0); out.downed = rec.length; P.downed = false; g.G.state = 'paused'; P.footstep({ spdN: 0.5 }, 0); out.paused = rec.length;
    Object.assign(P, { grounded: saved.grounded, sliding: saved.sliding, swim: saved.swim, downed: saved.downed }); g.G.state = saved.state; S.step = os; return out; });
  ok(dir.walk === 'walk' && dir.run === 'run' && dir.sprint === 'sprint', `gait kind follows normalised speed (walk ${dir.walk}, run ${dir.run}, sprint ${dir.sprint})`);
  ok(dir.air === 0 && dir.slide === 0 && dir.swim === 0 && dir.downed === 0 && dir.paused === 0, `no foot strikes while airborne, sliding, swimming, downed or paused`);
  // 3. surfaces
  const surf = await p.evaluate(() => { const g = GAME, P = g.Player; const out = {}; const R = g.PARK_RECT; const save = P.pos.clone();
    if (R) { let dry = null; for (let x = R.x0 + 6; x < R.x1 && !dry; x += 12) for (let z = R.z0 + 6; z < R.z1; z += 12) if (!g.waterAt(x, z)) { dry = [x, z]; break; } // the park centre is a lake
      if (dry) { P.pos.set(dry[0], 0, dry[1]); out.park = P.surfaceKind(); } else out.park = 'no dry point'; }
    P.pos.set(122, 0, 40); out.road = P.surfaceKind();
    let water = null; for (let x = -1400; x <= 1400 && !water; x += 40) for (let z = -1400; z <= 1400; z += 40) if (g.waterAt && g.waterAt(x, z)) { water = [x, z]; break; }
    if (water) { P.pos.set(water[0], 0, water[1]); out.water = P.surfaceKind(); }
    P.pos.copy(save); P.swim = true; out.swim = P.surfaceKind(); P.swim = false;
    for (const n of ['apartment', 'hospital', 'base']) { try { g.World.enterInterior(n); for (let k = 0; k < 3; k++) g.Game.tick(1 / 60); out[n] = P.surfaceKind(); g.World.exitInterior(); for (let k = 0; k < 3; k++) g.Game.tick(1 / 60); } catch (e) { out[n] = 'ERR ' + e.message; } }
    return out; });
  ok(surf.road === 'concrete', `road -> concrete (${surf.road})`);
  ok(surf.park === undefined || surf.park === 'grass', `park -> grass (${surf.park === undefined ? 'PARK_RECT not exported, skipped' : surf.park})`);
  ok(surf.water === undefined || surf.water === 'water', `water tile -> water (${surf.water === undefined ? 'no water tile found on the scan grid, skipped' : surf.water})`);
  ok(surf.swim === 'water', `swimming -> water (${surf.swim})`);
  ok(surf.apartment === 'wood' && surf.hospital === 'tile' && surf.base === 'metal', `interiors pick their floor (apartment ${surf.apartment}, hospital ${surf.hospital}, base ${surf.base})`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
