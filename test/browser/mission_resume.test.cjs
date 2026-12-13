// Save/resume at every step of every story mission: runs each mission with the scripts' steps force-advanced (like missions.test.cjs); at every step it
// writes slot 1 through Prog.save, loads it back through Game.loadGame (world reset + Missions.resume) and checks that the same mission and step are
// active again with no exceptions; the mission is then continued from the RESUMED state, so a resume that leaves a mission unfinishable shows up too.
// Steps that are cutscenes are not saved (the game only saves in play). Proves the resume path runs; it does not prove the world looks identical.
// usage: S0=0 S1=25 node test/browser/mission_resume.test.cjs
const { open } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(480, 270);
  await p.evaluate(() => { GAME.Game.newGame(); }); await p.waitForTimeout(800); await p.click('button[data-a=done]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { GAME.UI.dialogue = function (lines, cb) { setTimeout(() => cb && cb(), 30); }; });
  const r = await p.evaluate(async ([s0, s1]) => {
    const g = GAME, M = g.Missions, out = { cycles: 0, skipped: 0, bad: [], done: [], notDone: [] };
    Object.keys(g.Interiors.specs).forEach((k) => g.Interiors.build(k));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = +s0; i < Math.min(+s1, M.defs.length); i++) {
      g.G.prog.mission = i; M.start(i); await sleep(300); let n = 0; const doneBefore = g.G.prog.done.length;
      while (M.active && n < 60) {
        n++; const si = M.si, txt = M.step && M.step.text;
        await sleep(200);
        if (M.si === si && M.active && g.G.state === 'play' && !g.Cut.active) {
          // save + reload this exact step
          try {
            g.Prog.save(1, true); g.Player.downed = false; const okLoad = g.Game.loadGame(1); await sleep(250);
            out.cycles++;
            if (!okLoad || !M.active || M.idx !== i || M.si !== si) out.bad.push(`m${i + 1} step ${si} "${txt}": after resume active=${M.active} idx=${M.idx} step=${M.si}`);
          } catch (e) { out.bad.push(`m${i + 1} step ${si} "${txt}": ${e.message}`); break; }
        } else out.skipped++;
        await sleep(100);
        if (M.si === si && M.active) { try { M.next(); } catch (e) { out.bad.push(`m${i + 1} step ${si} next(): ${e.message}`); break; } }
        await sleep(100);
      }
      if (g.G.prog.done.length > doneBefore || g.G.prog.done.includes(i)) out.done.push(i + 1); else out.notDone.push(i + 1);
      g.Player.hp = g.Player.maxHp; if (g.G.state !== 'play' && g.G.state !== 'cutscene') g.G.state = 'play';
    }
    return out;
  }, [process.env.S0 || 0, process.env.S1 || 25]);
  ok(r.cycles >= 80, `${r.cycles} save → load → resume cycles run (${r.skipped} cutscene/transition steps not saved)`);
  ok(r.bad.length === 0, 'every resume restores the same mission and step without exceptions' + (r.bad.length ? ': ' + r.bad.slice(0, 8).join(' | ') : ''));
  ok(r.notDone.length === 0, `every mission still completes when continued from a resumed state (${r.done.length} of ${r.done.length + r.notDone.length})` + (r.notDone.length ? ', not completed: ' + r.notDone.join(', ') : ''));
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 6).join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
