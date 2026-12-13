// Frame-rate limiter and quality-setting plumbing. Feeds Game.frame() synthetic 120 Hz timestamps and counts how many simulation ticks run.
// usage: node test/browser/limiter.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(640, 360); await startPlay(p);
  const run = (cap) => p.evaluate((cap) => { const G = GAME.Game; const t = G.tick, r = G.render; let n = 0; G.tick = () => { n++; }; G.render = () => {}; GAME.Settings.fpsCap = cap; G.last = 0;
    for (let i = 0; i < 240; i++) G.frame(10000 + i * (1000 / 120)); G.tick = t; G.render = r; GAME.Settings.fpsCap = 'off'; return n; }, cap);
  const off = await run('off'), c60 = await run('60'), c30 = await run('30'), c120 = await run('120');
  ok(off === 240, `cap off: every 120 Hz frame runs (${off}/240)`);
  ok(c120 >= 230, `cap 120: no frames dropped at 120 Hz input (${c120}/240)`);
  ok(Math.abs(c60 - 120) <= 6, `cap 60: about half of 120 Hz frames run (${c60}/240, want ~120)`);
  ok(Math.abs(c30 - 60) <= 4, `cap 30: about a quarter of 120 Hz frames run (${c30}/240, want ~60)`);
  const msaa = await p.evaluate(() => { const G = GAME.Game; const out = {}; for (const v of ['off', '2x', '4x']) { GAME.Settings.aa = v; out[v] = G.msaaFor ? G.msaaFor() : 'n/a'; } GAME.Settings.aa = 'auto'; return out; });
  ok(msaa.off === 0 && msaa['2x'] === 2 && msaa['4x'] === 4, `AA setting maps to MSAA samples ${JSON.stringify(msaa)}`);
  const tq = await p.evaluate(() => { const g = GAME, G = g.Game, S = g.Settings, out = {}; const maxA = (() => { let m = 0; g.G.scene.traverse((o) => { const mt = o.material; if (!mt) return; for (const x of Array.isArray(mt) ? mt : [mt]) if (x.map) m = Math.max(m, x.map.anisotropy); }); return m; });
    const mx = G.renderer.capabilities.getMaxAnisotropy(); out.hwMax = mx; S.texQ = 'high'; G.applyQuality(); out.high = maxA(); S.texQ = 'low'; G.applyQuality(); out.low = maxA(); out.lowCap = G._texCap; S.texQ = 'high'; G.applyQuality(); out.back = maxA(); S.texQ = 'auto'; G.applyQuality();
    S.reflQ = 'low'; G.applyQuality(); out.rl = g.World.envSize; S.reflQ = 'medium'; G.applyQuality(); out.rm = g.World.envSize; S.reflQ = 'high'; G.applyQuality(); out.rh = g.World.envSize; S.reflQ = 'auto'; G.applyQuality(); return out; });
  ok(tq.low <= 1 && tq.lowCap === 1, `texture quality low caps anisotropy to 1 (max seen ${tq.low}, hardware max ${tq.hwMax})`);
  ok(tq.back >= Math.min(tq.high, tq.hwMax, 8) && tq.back > tq.low - 1, `texture quality can be raised again (low ${tq.low} -> high ${tq.back})`);
  ok(tq.rl === 64 && tq.rm === 128 && tq.rh === 256, `reflection quality maps to environment-map size (${tq.rl} / ${tq.rm} / ${tq.rh})`);
  const sh = await p.evaluate(() => { const g = GAME, G = g.Game, S = g.Settings, out = {}; for (const v of ['low', 'medium', 'high']) { S.shadowQ = v; G.applyQuality(); out[v] = g.World.sun.shadow.mapSize.x; } S.shadowQ = 'auto'; G.applyQuality(); return out; });
  ok(sh.low === 1024 && sh.medium === 2048 && sh.high === 4096, `shadow resolution setting applies live (${sh.low} / ${sh.medium} / ${sh.high})`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
