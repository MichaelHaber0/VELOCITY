// Save-system regression: validation, backup rotation, corrupt-save recovery, erase. Run: node test/browser/save.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(960, 540); await startPlay(p);
  const r = await p.evaluate(() => {
    const P = GAME.Prog, S = (k) => localStorage.getItem(k), out = {}; const key = P.slotKey(2);
    P.erase(2); out.emptyNull = P.read(2) === null;
    out.save1 = P.save(2, true); const first = S(key); out.mainValid = !!P.parseSave(first); out.noBakYet = S(key + '_bak') === null;
    GAME.G.prog.__marker = 'B'; out.save2 = P.save(2, true); out.bakIsFirst = S(key + '_bak') === first; out.mainIsSecond = S(key) !== first && JSON.parse(S(key)).prog.__marker === 'B';
    localStorage.setItem(key, '{"v":1,"prog":{'); const d1 = P.read(2); out.truncatedRecovered = !!d1 && d1.prog.__marker === undefined && P.recovered === 1; out.mainRepaired = !!P.parseSave(S(key));
    localStorage.setItem(key, JSON.stringify({ v: 1, prog: {}, pos: [1, 2] })); out.badShapeRejected = P.parseSave(S(key)) === null;
    localStorage.setItem(key, JSON.stringify({ v: 1, prog: {}, pos: [1, NaN, 3] })); out.nanPosRejected = P.parseSave(S(key)) === null;
    localStorage.setItem(key, 'garbage'); localStorage.setItem(key + '_bak', 'garbage'); out.bothBadNull = P.read(2) === null;
    P.save(2, true); P.erase(2); out.eraseClearsBoth = S(key) === null && S(key + '_bak') === null;
    return out;
  });
  for (const [k, v] of Object.entries(r)) ok(v === true, 'save: ' + k);
  // Persistence across a real page reload (same storage as an app restart): settings, remapped key and a saved slot.
  await p.evaluate(() => { const S = GAME.Settings; S.fpsCap = '30'; S.aa = '4x'; S.shadowQ = 'low'; S.toy = false; S.reduceFx = true; S.fov = 85; S.shake = 0.3; S.flashing = 0.2; S.mblur = 0; S.sens = 1.7; S.bind.forward = ['KeyI']; S.save(); GAME.G.prog.__marker = 'RELOAD'; GAME.Prog.save(2, true); });
  await p.reload(); await p.waitForFunction(() => window.GAME && window.GAME.G.state === 'menu', null, { timeout: 60000 });
  const after = await p.evaluate(() => { const S = GAME.Settings, d = GAME.Prog.read(2); return { fpsCap: S.fpsCap, aa: S.aa, shadowQ: S.shadowQ, toy: S.toy, reduceFx: S.reduceFx, fov: S.fov, shake: S.shake, flashing: S.flashing, mblur: S.mblur, sens: S.sens, fwd: S.bind.forward.join(), back: S.bind.back ? S.bind.back.join() : '', marker: d && d.prog.__marker }; });
  ok(after.fpsCap === '30' && after.aa === '4x' && after.shadowQ === 'low', `graphics settings persist after reload (fpsCap ${after.fpsCap}, aa ${after.aa}, shadows ${after.shadowQ})`);
  ok(after.toy === false && after.reduceFx === true, `toy-style / reduce-effects persist after reload (${after.toy}, ${after.reduceFx})`);
  ok(after.fov === 85 && after.shake === 0.3 && after.flashing === 0.2 && after.mblur === 0 && after.sens === 1.7, `accessibility + camera settings persist after reload (fov ${after.fov}, shake ${after.shake}, flashing ${after.flashing}, mblur ${after.mblur}, sens ${after.sens})`);
  ok(after.fwd === 'KeyI' && after.back === 'KeyS', `key remap persists and other bindings keep defaults (forward ${after.fwd}, back ${after.back})`);
  ok(after.marker === 'RELOAD', 'saved slot (progress marker) survives reload');
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
