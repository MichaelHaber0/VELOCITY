// Render-height cap (Settings > Render height cap): the canvas never gets more lines than the chosen height, whichever path sets the pixel ratio (quality presets, render scale,
// dynamic resolution, window resize), 'auto' removes the cap, and the choice persists. Software GL, so this checks buffer sizes, not speed. usage: node test/browser/resolution.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(1280, 720); await startPlay(p);
  const buf = () => p.evaluate(() => { const g = GAME, r = g.Game.renderer, c = r.domElement; return { pr: +r.getPixelRatio().toFixed(4), h: c.height, w: c.width, css: innerHeight }; });
  const apply = (v) => p.evaluate((v) => { const g = GAME; g.Settings.resCap = v; g.Game.applyQuality(); g.Game.resize(); }, v);
  await p.evaluate(() => { GAME.Settings.scale = 1; GAME.Settings.adaptive = false; GAME.Game.applyQuality(); GAME.Game.resize(); });
  let s = await buf(); const base = s.h;
  ok(base >= 540 && base <= 720, `default (auto): canvas height ${base} px in a 720 px window`);
  await apply('480'); s = await buf(); ok(Math.abs(s.h - 480) <= 1, `cap 480 -> canvas height ${s.h} (pixel ratio ${s.pr})`);
  await apply('576'); s = await buf(); ok(Math.abs(s.h - 576) <= 1, `cap 576 -> canvas height ${s.h}`);
  await apply('1080'); s = await buf(); ok(s.h === base, `cap above the window height changes nothing (${s.h} == ${base})`);
  await apply('auto'); s = await buf(); ok(s.h === base, `auto removes the cap (${s.h})`);
  // every path that sets the pixel ratio is capped: quality presets, render scale, dynamic-resolution steps, window resize
  await apply('480');
  const paths = await p.evaluate(() => { const g = GAME, r = g.Game.renderer, out = {}; const h = () => r.domElement.height;
    for (const q of ['low', 'medium', 'high', 'ultra']) { g.Settings.quality = q; g.Game.applyQuality(); out['quality ' + q] = h(); }
    g.Settings.quality = 'high'; g.Settings.scale = 1.5; g.Game.applyQuality(); out.scale15 = h(); g.Settings.scale = 1;
    r.setPixelRatio(2); out.direct = h(); g.Game.applyQuality(); return out; });
  ok(Object.values(paths).every((v) => v <= 481), `quality presets, render scale 1.5 and a direct setPixelRatio(2) all stay <= 480 lines (${JSON.stringify(paths)})`);
  await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(300); await p.evaluate(() => GAME.Game.resize()); s = await buf();
  ok(Math.abs(s.h - 480) <= 1 && s.css === 900, `after resizing the window to 900 px high the cap still gives ${s.h} lines (pixel ratio ${s.pr})`);
  await p.evaluate(() => { GAME.Settings.resCap = '720'; GAME.Game.applyQuality(); GAME.Game.resize(); }); s = await buf(); ok(Math.abs(s.h - 720) <= 1, `cap 720 in a 900 px window -> ${s.h} lines`);
  // the post-processing buffers follow
  const comp = await p.evaluate(() => { const g = GAME.Game; return { r: +g.renderer.getPixelRatio().toFixed(4), c: +g.composer._pixelRatio.toFixed(4) }; });
  ok(comp.r === comp.c, `the composer uses the same capped pixel ratio (${comp.r} / ${comp.c})`);
  // settings panel: the select exists once, changing it applies and persists
  await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(300); await p.evaluate(() => GAME.Game.resize());
  await p.evaluate(() => { const g = GAME; g.G.state = 'play'; g.UI.showPause(true); g.UI.settingsMenu(() => g.UI.showPause(true)); });
  const has = await p.evaluate(() => { const el = document.querySelector('#ui [data-k=resCap]'); return el ? { n: document.querySelectorAll('#ui [data-k=resCap]').length, opts: [...el.options].map((o) => o.value) } : null; });
  ok(has && has.n === 1 && has.opts.join() === 'auto,1440,1080,900,720,576,480', `Settings panel lists the render height cap once (${has ? has.opts.join('/') : 'missing'})`);
  await p.evaluate(() => { const el = document.querySelector('#ui [data-k=resCap]'); el.value = '576'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  s = await buf(); const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('vats_settings') || '{}').resCap);
  ok(Math.abs(s.h - 576) <= 1 && saved === '576', `choosing 576 in the panel applies at once (${s.h} lines) and is saved (${saved})`);
  // an invalid saved value is ignored instead of breaking the renderer
  await apply('garbage'); s = await buf(); ok(s.h === base && Number.isFinite(s.pr), `an unknown value means no cap (${s.h} lines)`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
