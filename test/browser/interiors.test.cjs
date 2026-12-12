// Builds and enters every interior and renders it once. usage: node test/browser/interiors.test.cjs
const { open, startPlay } = require('./harness.cjs');
(async () => {
  const { b, p, errors } = await open(960, 540); await startPlay(p);
  const res = await p.evaluate(() => { const g = GAME, out = []; for (const k of Object.keys(g.Interiors.specs)) { try { g.World.enterInterior ? g.World.enterInterior(k) : g.Interiors.enter(k); for (let i = 0; i < 10; i++) g.Game.tick(1 / 60); g.Game.render(1 / 60); out.push(k + ': ok'); g.World.exitInterior && g.World.exitInterior(); } catch (e) { out.push(k + ': ERR ' + e.message); } } return out; });
  console.log(res.join('\n')); const bad = res.filter((l) => l.includes('ERR')).length + errors.length; if (errors.length) console.log([...new Set(errors)].join('\n'));
  console.log(bad ? 'FAIL' : 'PASS: all interiors built and rendered, no page errors'); await b.close(); process.exit(bad ? 1 : 0);
})();
