// Perf tools: percentile maths, F3 overlay, the scripted 60 s benchmark (run with simulated time) and its cancel path.
// The numbers it produces here are meaningless (software GL, stepped time); this proves the mechanism and that the game state is restored. usage: node test/browser/bench.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(640, 360); await startPlay(p);
  // 1. percentile maths on a known series: 99 frames of 10 ms + one 50 ms frame
  const s = await p.evaluate(() => { const a = new Array(99).fill(0.010); a.push(0.050); return GAME.Perf.stats(a); });
  ok(Math.abs(s.avgFps - 100 / 1.04) < 0.01, `average FPS = frames / seconds (${s.avgFps.toFixed(2)}, want ${(100 / 1.04).toFixed(2)})`);
  ok(Math.abs(s.low1Fps - 20) < 0.01, `1% low FPS = FPS of the slowest 1% of frames (${s.low1Fps.toFixed(2)}, want 20)`);
  ok(Math.abs(s.p95ms - 10) < 0.01 && Math.abs(s.maxMs - 50) < 0.01 && s.over33ms === 1, `p95 ${s.p95ms.toFixed(1)} ms, max ${s.maxMs.toFixed(1)} ms, frames > 33 ms: ${s.over33ms}`);
  // 2. frame recorder and overlay through the real Game.frame path (tick/render stubbed)
  const ov = await p.evaluate(() => { const g = GAME, G = g.Game, t = G.tick, r = G.render; G.tick = () => {}; G.render = () => {}; g.Settings.fpsCap = 'off'; g.Settings.showFps = true; G.last = 0; g.Perf.n = 0; g.Perf.i = 0; g.Perf.hudT = 0;
    let ts = 5000; for (let i = 0; i < 90; i++) { G.frame(ts); ts += 16.7; } G.frame(ts + 120); G.tick = t; G.render = r; const e = document.getElementById('perfHud'); const st = g.Perf.stats(g.Perf.recent()); return { text: e && e.textContent, shown: e && e.style.display, n: g.Perf.n, max: st.maxMs }; });
  ok(ov.n >= 90 && ov.max > 100, `every real frame is recorded (${ov.n} frames, worst ${ov.max.toFixed(0)} ms)`);
  ok(ov.shown === 'block' && /FPS/.test(ov.text) && /1% low/.test(ov.text), `overlay shows FPS and 1% low: ${JSON.stringify((ov.text || '').split('\n')[0])}`);
  await p.evaluate(() => { GAME.Game.tick = () => GAME.Input.endFrame(); GAME.Game.render = () => {}; }); await p.keyboard.press('F3'); await p.evaluate(() => { const G = GAME.Game; G.last = 0; G.frame(9000); G.frame(9020); }); const off = await p.evaluate(() => ({ s: GAME.Settings.showFps, d: document.getElementById('perfHud').style.display }));
  ok(off.s === false && off.d === 'none', `F3 toggles the overlay off (showFps ${off.s}, display ${off.d})`);
  await p.reload(); await p.waitForFunction(() => window.GAME && window.GAME.G.state === 'menu', null, { timeout: 60000 }); await startPlay(p);
  // 3. full scripted benchmark with simulated time (20 steps per simulated second)
  const run = await p.evaluate(() => { const g = GAME, G = g.G, P = g.Player; g.Settings.showFps = false; P.teleport(new g.T.Vector3(122, 0, 40), 0); for (let i = 0; i < 30; i++) g.Game.tick(1 / 60); const start = P.pos.clone(), hp0 = P.hp, hour0 = g.World.hour; const out = {};
    g.Game.pause(); out.started = g.Perf.start(60); out.stateAfterStart = G.state; out.virt = !!g.Input.virt; let foesMax = 0, maxDist = 0, steps = 0;
    while (g.Perf.B && steps < 3000) { g.Perf.push(1 / 40); g.Perf.step(0.05); g.Game.tick(0.05); steps++; foesMax = Math.max(foesMax, G.enemies.length); maxDist = Math.max(maxDist, Math.hypot(P.pos.x - start.x, P.pos.z - start.z)); }
    out.steps = steps; out.foesMax = foesMax; out.maxDist = maxDist; out.virtAfter = !!g.Input.virt; out.stateAfter = G.state; out.enemiesAfter = G.enemies.length; out.backDist = Math.hypot(P.pos.x - start.x, P.pos.z - start.z); out.hp = P.hp === hp0; out.hour = g.World.hour === hour0;
    out.panel = /BENCHMARK RESULT/.test(document.body.innerText); out.saved = JSON.parse(localStorage.getItem('vats_bench') || 'null'); return out; });
  ok(run.started && run.stateAfterStart === 'play' && run.virt, 'benchmark starts from the pause menu and takes over input');
  ok(run.maxDist > 100, `sprint phase moves the player along the streets (${run.maxDist.toFixed(0)} m from start)`);
  ok(run.foesMax >= 3, `combat phase spawns enemies (${run.foesMax} at peak)`);
  ok(run.steps > 1100 && run.steps < 1300, `runs for the configured 60 simulated seconds (${run.steps} steps of 50 ms)`);
  ok(!run.virtAfter && run.enemiesAfter === 0 && run.backDist < 1 && run.hp && run.hour, `game state restored afterwards (virtual input off, enemies ${run.enemiesAfter}, back at start ${run.backDist.toFixed(2)} m, hp and time of day unchanged)`);
  ok(run.stateAfter === 'paused' && run.panel, 'result panel is shown in the pause state');
  ok(run.saved && run.saved.stats && run.saved.stats.frames > 1000 && Math.abs(run.saved.stats.avgFps - 40) < 0.5 && /\w/.test(run.saved.env.gpu), `result stored locally with stats and environment (avg ${run.saved && run.saved.stats ? run.saved.stats.avgFps.toFixed(1) : '?'} FPS from 40 FPS input, gpu "${run.saved && run.saved.env.gpu}")`);
  // 4. cancel with Esc
  const can = await p.evaluate(() => { const g = GAME, G = g.G; g.UI.closePanels(); G.state = 'play'; g.Game.pause(); const a = g.Perf.start(60); for (let i = 0; i < 40; i++) { g.Perf.step(0.05); g.Game.tick(0.05); } g.Input.keys.Escape = true; g.Perf.step(0.05); g.Input.keys.Escape = false; return { a, running: !!g.Perf.B, virt: !!g.Input.virt, state: G.state }; });
  ok(can.a && !can.running && !can.virt && can.state === 'play', `Esc cancels the benchmark and restores control (running ${can.running}, virt ${can.virt}, state ${can.state})`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
