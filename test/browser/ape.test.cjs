// Adaptive Performance Engine (third_party/adaptive-performance-engine): the opt-in booster must change nothing when off and must fall back
// to the stock game when the browser has no GPU timer. Headless Chromium here is software GL with no EXT_disjoint_timer_query_webgl2, so the
// active path is exercised with a stubbed timer: that checks the game's hooks and the APE wiring, never real GPU timing or frame rate.
// usage: node test/browser/ape.test.cjs
const { execFileSync } = require('child_process');
const path = require('path');
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// stand-in for EXT_disjoint_timer_query_webgl2 (queries finish at once and report window.__gpuNs nanoseconds)
const stubTimer = () => {
  window.__gpuNs = 5e6;
  const P = WebGL2RenderingContext.prototype, get = P.getExtension, getParameter = P.getParameter;
  P.getExtension = function (n) { return n === 'EXT_disjoint_timer_query_webgl2' ? { TIME_ELAPSED_EXT: 0x88BF, GPU_DISJOINT_EXT: 0x8FBB } : get.call(this, n); };
  P.getParameter = function (n) { return n === 0x8FBB ? false : getParameter.call(this, n); };
  P.getQuery = () => null; P.createQuery = () => ({ fake: 1 }); P.beginQuery = () => {}; P.endQuery = () => {}; P.deleteQuery = () => {};
  P.getQueryParameter = (q, pname) => (pname === 0x9192 ? true : window.__gpuNs); // QUERY_RESULT_AVAILABLE / QUERY_RESULT
};

(async () => {
  // ---- the committed bundle matches the vendored sources
  try { execFileSync('node', [path.join(__dirname, '..', '..', 'tools', 'build_ape.mjs'), '--check'], { stdio: 'pipe' }); ok(true, 'src/ape.bundle.js matches third_party/adaptive-performance-engine'); }
  catch (e) { ok(false, 'src/ape.bundle.js is out of date: ' + String(e.stderr || e.message).trim()); }

  // ---- 1. default: nothing of APE runs
  {
    const { b, p, errors } = await open(640, 360);
    const r = await p.evaluate(() => ({ ape: GAME.Game._ape, diag: typeof window.velocityApeDiagnostics, setting: GAME.Settings.ape }));
    ok(r.ape === undefined && r.diag === 'undefined' && r.setting === false, `default: APE absent and setting off (${JSON.stringify(r)})`);
    await startPlay(p);
    const n = await p.evaluate(() => { const G = GAME.Game; let t = 20000; G.last = 0; for (let i = 0; i < 90; i++) G.frame(t += 16.7); return { frame: GAME.G.frame, dyn: G._dyn, ape: G._ape }; });
    ok(n.frame > 60 && n.ape === undefined, `default: 90 play frames run without APE (game frame counter ${n.frame})`);

    // the Settings row exists, starts unticked, persists, and takes effect on the next launch
    await p.evaluate(() => GAME.Game.menu());
    await p.evaluate(() => GAME.UI.settingsMenu(() => {}));
    const row = await p.evaluate(() => { const e = document.querySelector('input[data-k="ape"]'); return e ? { checked: e.checked, label: e.parentElement.textContent.trim() } : null; });
    ok(row && row.checked === false && /Adaptive Performance Engine/.test(row.label), `Settings row exists and is unticked (${JSON.stringify(row)})`);
    await p.evaluate(() => { const e = document.querySelector('input[data-k="ape"]'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); });
    ok(await p.evaluate(() => GAME.Settings.ape === true), 'ticking the row sets Settings.ape');
    await p.reload(); await p.waitForFunction(() => window.GAME && window.GAME.G.state === 'menu', null, { timeout: 60000 });
    const re = await p.evaluate(() => ({ setting: GAME.Settings.ape, diag: typeof window.velocityApeDiagnostics }));
    ok(re.setting === true && re.diag === 'function', `after a relaunch the saved setting turns the adapter path on (${JSON.stringify(re)})`);
    await p.evaluate(() => { GAME.Settings.ape = false; GAME.Settings.save(); });
    await p.reload(); await p.waitForFunction(() => window.GAME && window.GAME.G.state === 'menu', null, { timeout: 60000 });
    ok(await p.evaluate(() => GAME.Game._ape === undefined && typeof window.velocityApeDiagnostics === 'undefined'), 'unticking it and relaunching removes APE again');
    ok(errors.length === 0, 'default path: no page errors' + (errors.length ? ': ' + errors.join(' | ') : '')); await b.close();
  }

  // ---- 2. opted in but no GPU timer in this browser: stock behaviour
  {
    const { b, p, errors } = await open(640, 360, { query: '?ape=1' });
    const hasExt = await p.evaluate(() => !!document.createElement('canvas').getContext('webgl2')?.getExtension('EXT_disjoint_timer_query_webgl2'));
    const r = await p.evaluate(() => ({ ape: GAME.Game._ape === null ? 'null' : typeof GAME.Game._ape, diag: window.velocityApeDiagnostics ? window.velocityApeDiagnostics() : 'missing' }));
    if (hasExt) console.log('NOTE this browser exposes a GPU timer; the no-timer fallback case is not exercised');
    else ok(r.ape === 'null' && r.diag === null, `?ape=1 without a GPU timer: adapter is null, diagnostics null (${JSON.stringify(r)})`);
    await startPlay(p);
    const n = await p.evaluate(() => { const G = GAME.Game; let t = 20000; G.last = 0; for (let i = 0; i < 120; i++) G.frame(t += 50); return { frame: GAME.G.frame, di: G._di, dyn: G._dyn }; });
    ok(n.frame > 60, `no GPU timer: the game keeps running and its own dynamic resolution still works (frame ${n.frame}, step ${n.di}, scale ${n.dyn})`);
    ok(errors.length === 0, 'no-timer path: no page errors' + (errors.length ? ': ' + errors.join(' | ') : '')); await b.close();
  }

  // ---- 3. opted in with a stubbed GPU timer: the active path
  {
    const { b, p, errors } = await open(640, 360, { query: '?ape=1', init: stubTimer });
    const d0 = await p.evaluate(() => { const d = window.velocityApeDiagnostics(); return d && { active: d.active, phase: d.phase, target: d.targetFps }; });
    ok(d0 && d0.active === true && d0.phase === 'menu' && d0.target === 60, `adapter active in the menu, 60 fps target (${JSON.stringify(d0)})`);
    await startPlay(p);
    const step = (n, dt) => p.evaluate(({ n, dt }) => { const G = GAME.Game; G.last = G.last || 0; let t = (window.__t = (window.__t || 30000)); for (let i = 0; i < n; i++) G.frame(t += dt); window.__t = t; const d = window.velocityApeDiagnostics(); return { phase: d.phase, active: d.active, scene: d.scene, brick: d.brickUpdate, hasMetrics: !!d.metrics, dyn: GAME.Game._dyn, pr: GAME.Game.renderer.getPixelRatio() }; }, { n, dt });
    let s = await step(90, 16.7);
    ok(s.phase === 'play' && s.active && s.scene === 'city', `in play: phase play, scene city, still active (${s.phase}/${s.scene})`);
    ok(s.brick && typeof s.brick.ms === 'number', `brick update timing is reported (${JSON.stringify(s.brick)})`);
    ok(s.hasMetrics, 'frame metrics are collected');
    await p.evaluate(() => { GAME.Game._noAdapt = true; }); s = await step(6, 16.7);
    ok(s.phase === 'cutscene', `scripted benchmark / cinematic flag isolates adaptation (phase ${s.phase})`);
    await p.evaluate(() => { GAME.Game._noAdapt = false; GAME.G.state = 'paused'; }); s = await step(6, 16.7);
    ok(s.phase === 'paused', `pause is reported as paused (phase ${s.phase})`);
    await p.evaluate(() => { GAME.G.state = 'play'; });
    // slow frames + slow GPU: APE should lower the scale, the pixel ratio must follow it and stay inside the render-height cap
    await p.evaluate(() => { window.__gpuNs = 40e6; GAME.Settings.resCap = '480'; GAME.Game.applyQuality(); });
    let lo = 1; let last;
    for (let k = 0; k < 14; k++) { last = await step(40, 45); lo = Math.min(lo, last.dyn || 1); }
    const capOk = await p.evaluate(() => GAME.Game.renderer.getPixelRatio() * innerHeight <= 480.5);
    ok(lo < 1, `slow frames and a slow GPU lower the render scale (lowest ${lo})`);
    ok(capOk, 'the render-height cap still bounds the pixel ratio while APE changes the scale');
    ok(last.active, 'adapter stayed active through the slow section (not retired)');
    // turning the game's adaptive setting off gives the scale back
    await p.evaluate(() => { GAME.Settings.adaptive = false; }); s = await step(6, 16.7);
    ok(s.dyn === 1 && s.active === false, `Settings.adaptive off restores scale 1 and stands APE down (scale ${s.dyn}, active ${s.active})`);
    await p.evaluate(() => { GAME.Settings.adaptive = true; GAME.Settings.resCap = 'auto'; GAME.Game.applyQuality(); });
    ok(errors.length === 0, 'active path: no page errors' + (errors.length ? ': ' + errors.join(' | ') : '')); await b.close();
  }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
