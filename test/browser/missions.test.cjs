// Mission-script smoke test: starts each story mission and force-advances every step with Missions.next() (dialogue auto-skipped).
// It proves the mission scripts, spawns and cutscene hooks execute without exceptions. It does NOT prove a human can complete the objectives.
// usage: S0=0 S1=25 node test/browser/missions.test.cjs     (S0/S1 = first/last+1 mission index)
const { open } = require('./harness.cjs');
(async () => {
  const { b, p, errors } = await open();
  await p.evaluate(() => { GAME.Game.newGame(); }); await p.waitForTimeout(800); await p.click('button[data-a=done]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { GAME.UI.dialogue = function (lines, cb) { setTimeout(() => cb && cb(), 30); }; });
  const res = await p.evaluate(async ([s0, s1]) => {
    const M = GAME.Missions, out = []; Object.keys(GAME.Interiors.specs).forEach((k) => GAME.Interiors.build(k));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = +s0; i < Math.min(+s1, M.defs.length); i++) {
      GAME.G.prog.mission = i; M.start(i); await sleep(300); let n = 0;
      while (M.active && n < 40) { n++; const si = M.si, txt = M.step && M.step.text; await sleep(250); if (M.si === si && M.active) { try { M.next(); } catch (e) { out.push('ERR m' + i + ' step ' + si + ' (' + txt + '): ' + e.message); break; } } }
      out.push(i + ':' + (M.def && M.def.title) + ' steps=' + M.steps.length + ' loops=' + n + ' state=' + GAME.G.state);
      GAME.Player.hp = GAME.Player.maxHp; if (GAME.G.state !== 'play' && GAME.G.state !== 'cutscene') GAME.G.state = 'play';
    }
    return out;
  }, [process.env.S0 || 0, process.env.S1 || 25]);
  console.log(res.join('\n')); const bad = res.filter((l) => l.startsWith('ERR')).length + errors.length;
  if (errors.length) console.log([...new Set(errors)].slice(0, 20).join('\n'));
  console.log(bad ? 'FAIL: ' + bad + ' problem(s)' : 'PASS: no mission exceptions, no page errors'); await b.close(); process.exit(bad ? 1 : 0);
})();
