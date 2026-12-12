// Settings + Controls panel layout: on common screen sizes every row and the Benchmark / Back buttons are visible without scrolling, on a very small window the panel scrolls and the
// buttons are reachable. Software GL; checks element geometry. usage: node test/browser/settings_layout.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  for (const [w, h, fits] of [[1920, 1080, true], [1600, 900, true], [1366, 768, true], [1280, 720, true], [1024, 600, false]]) {
    const { b, p, errors } = await open(w, h); await startPlay(p);
    await p.evaluate(() => { const g = GAME; g.G.state = 'play'; g.UI.showPause(true); g.UI.settingsMenu(() => g.UI.showPause(true)); });
    await p.waitForTimeout(400);
    const m = await p.evaluate(() => { const box = document.querySelector('#ui .pbox.settings'); const back = document.querySelector('#ui [data-a=back]'), bench = document.querySelector('#ui [data-a=bench]');
      const lastRow = [...document.querySelectorAll('#ui .srows label')].pop(); const rect = (e) => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right) }; };
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; };
      const ctl = [...document.querySelectorAll('#ui .srows [data-k]')]; const small = ctl.filter((e) => { const r = e.getBoundingClientRect(); return e.type === 'checkbox' ? r.width < 12 || r.height < 12 : r.width < 60 || r.height < 14; }).length;
      return { box: !!box, scroll: box ? box.scrollHeight - box.clientHeight : -1, backVis: back && vis(back), benchVis: bench && vis(bench), lastVis: lastRow && vis(lastRow), n: ctl.length, small, backRect: back && rect(back), cols: box ? getComputedStyle(box.querySelector('.srows')).gridTemplateColumns.split(' ').length : 0 }; });
    if (fits) ok(m.box && m.scroll <= 1 && m.backVis && m.benchVis && m.lastVis, `${w}x${h}: all ${m.n} controls and the Benchmark/Back buttons fit without scrolling (${m.cols} columns, overflow ${m.scroll}px)`);
    else {
      ok(m.box && m.scroll > 0, `${w}x${h}: panel is taller than the window and scrolls (${m.scroll}px of overflow)`);
      await p.evaluate(() => document.querySelector('#ui [data-a=back]').scrollIntoView({ block: 'end' })); await p.waitForTimeout(150);
      const v = await p.evaluate(() => { const r = document.querySelector('#ui [data-a=back]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }); ok(v, `${w}x${h}: scrolling brings the Back button into view`);
    }
    ok(m.small === 0, `${w}x${h}: no slider or drop-down is squeezed (>= 60x14 px) and checkboxes stay >= 12 px`);
    ok(errors.length === 0, `${w}x${h}: no page errors` + (errors.length ? ': ' + [...new Set(errors)].slice(0, 2).join(' | ') : ''));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/settings_${w}x${h}.png` });
    await b.close();
  }
  // Controls panel (about 28 bindings) and the small menus: Back / Resume must be on screen at common sizes
  for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 720]]) {
    const { b, p, errors } = await open(w, h); await startPlay(p);
    const panels = { controls: (g) => g.UI.controlsMenu(() => g.UI.showPause(true)), pause: (g) => g.UI.showPause(true), save: (g) => g.UI.saveMenu(), suit: (g) => g.UI.openCostumes(), updates: (g) => g.UI.updatesMenu && g.UI.updatesMenu() };
    for (const [name, fn] of Object.entries(panels)) {
      await p.evaluate(`(() => { const g = GAME; g.G.state = 'play'; g.UI.closePanels && g.UI.closePanels(false); g.UI.showPause(true); (${fn.toString()})(g); })()`); await p.waitForTimeout(300);
      const m = await p.evaluate(() => { const box = document.querySelector('#ui .pbox'); const btn = document.querySelector('#ui [data-a=back], #ui [data-a=resume]');
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; };
        return { box: !!box, scroll: box ? box.scrollHeight - box.clientHeight : -1, btn: !!btn && vis(btn), boxIn: box ? vis(box) : false }; });
      ok(m.box && m.btn && m.scroll <= 1 && m.boxIn, `${w}x${h}: ${name} panel fits on screen with its Back/Resume button visible (overflow ${m.scroll}px)`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/panel_${name}_${w}x${h}.png` });
    }
    ok(errors.length === 0, `${w}x${h}: panels - no page errors` + (errors.length ? ': ' + [...new Set(errors)].slice(0, 2).join(' | ') : ''));
    await b.close();
  }
  process.exit(fails ? 1 : 0);
})();
