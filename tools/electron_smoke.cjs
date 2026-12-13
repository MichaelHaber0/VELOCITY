// Real-Electron smoke test (Linux, software GL): launches the actual Electron shell (electron/main.js) and checks that the game reaches the menu, that the audio
// packs decode inside Electron's Chromium (including the fetch(data:) conversion path that only headless Chromium had verified), and that a sound and a new game
// run without page errors. This is NOT a Windows test and not a GPU test. usage: xvfb-run -a node tools/electron_smoke.cjs
const path = require('path');
const { _electron } = require('playwright');
(async () => {
  const t0 = Date.now(); const log = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6) + ' s  ' + m);
  let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
  const app = await _electron.launch({ executablePath: path.resolve(__dirname, '..', 'node_modules', 'electron', 'dist', 'electron'), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', path.resolve(__dirname, '..')] });
  const ver = await app.evaluate(({ app: a }) => ({ electron: process.versions.electron, chrome: process.versions.chrome, packaged: a.isPackaged }));
  log('launched Electron ' + ver.electron + ' (Chromium ' + ver.chrome + ')');
  const win = await app.firstWindow(); const errors = [];
  win.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message.slice(0, 300)));
  win.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/GPU stall|GL Driver|AudioContext/.test(t)) errors.push('console.error: ' + t.slice(0, 300)); });
  try {
    await win.waitForFunction(() => window.GAME && window.GAME.G.state === 'menu', null, { timeout: 120000 });
    log('menu reached');
    ok(true, 'game reaches the main menu inside Electron');
    // count fetch(data:) conversions and failures from now on (the big audio files are converted after the menu appears)
    await win.evaluate(() => { const of = window.fetch; window.__df = { ok: 0, bad: 0 }; window.fetch = function (u, ...r) { const p = of.call(this, u, ...r); if (typeof u === 'string' && u.startsWith('data:')) p.then(() => window.__df.ok++, () => window.__df.bad++); return p; }; });
    const t1 = Date.now(); let prog = null;
    while (Date.now() - t1 < 240000) { prog = await win.evaluate(() => { const S = window.GAME.Snd; return { frac: S.loadProgress(), loaded: S.loaded, total: S.total }; }); if (prog && prog.total > 0 && prog.frac >= 1) break; await new Promise((r) => setTimeout(r, 2000)); }
    log('audio load progress ' + JSON.stringify(prog));
    ok(prog && prog.total > 100 && prog.frac >= 1, 'the startup audio queue (essential + ambience samples) decodes inside Electron (' + (prog ? prog.loaded + '/' + prog.total : 'no progress') + ')');
    const st = await win.evaluate(() => { const S = window.GAME.Snd; return { failed: Object.keys(S.failed || {}).length, pumpMax: S.stats && S.stats.pumpMaxMs, df: window.__df, ctx: S.ctx && S.ctx.state, sr: S.ctx && S.ctx.sampleRate }; });
    log('engine stats ' + JSON.stringify(st));
    ok(st.df.ok > 0 && st.df.bad === 0, 'fetch(data:) conversion works in Electron (' + st.df.ok + ' ok, ' + st.df.bad + ' failed)');
    ok(!st.failed, 'no failed decodes (' + (st.failed || 0) + ')');
    const play = await win.evaluate(() => { const S = window.GAME.Snd; const r = S.play('ui.select', { vol: 1 }); return { r: r === false ? 'false' : r === null ? 'null' : 'handle', ctx: S.ctx && S.ctx.state }; });
    ok(play.r === 'handle', 'a one-shot plays through the engine (' + play.r + ', AudioContext ' + play.ctx + ')');
    await win.evaluate(() => { window.requestAnimationFrame = window.requestAnimationFrame; window.GAME.Game.newGame(); });
    await win.waitForTimeout(1500);
    const g = await win.evaluate(() => ({ state: window.GAME.G.state }));
    ok(!!g.state, 'new game starts (state ' + g.state + ')');
  } catch (e) { ok(false, 'smoke run threw: ' + e.message.slice(0, 300)); }
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : ''));
  await app.close(); process.exit(fails ? 1 : 0);
})();
