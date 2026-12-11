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
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
