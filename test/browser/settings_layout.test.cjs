// Settings + Controls panel layout (also at the largest Interface size): on common screen sizes every row and the Benchmark / Back buttons are visible without scrolling, on a very small window the panel scrolls and the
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
  // Interface size 1.6 (the zoom on #ui also scales the vh/vw caps, which used to push tall panels off the top of the window with no way to reach Back):
  // every panel must stay inside the window, and when it is taller than the window it must scroll so that its Back / Close button can be brought into view.
  const P = { pause: 'g.UI.showPause(true)', settings: 'g.UI.settingsMenu(() => g.UI.showPause(true))', controls: 'g.UI.controlsMenu(() => g.UI.showPause(true))', save: 'g.UI.saveMenu()', load: 'g.UI.loadMenu(true)', costumes: 'g.UI.openCostumes()',
    journal: 'g.UI.openJournal()', skills: 'g.UI.openSkills()', updates: 'g.UI.updatesMenu()', cinema: 'g.Cinema.gallery(true)', choice: "g.UI.choice('Pick one', ['Alpha', 'Beta', 'Gamma'], () => {})" };
  for (const [w, h] of [[1280, 720], [1366, 768], [1920, 1080]]) {
    const { b, p, errors } = await open(w, h); await startPlay(p);
    await p.evaluate(() => { GAME.Settings.uiScale = 1.6; GAME.Access.apply(); });
    const bad = [], noteFit = {};
    for (const [name, code] of Object.entries(P)) {
      await p.evaluate(`(() => { const g = GAME; g.G.state = 'play'; g.UI.closePanels && g.UI.closePanels(false); ${code}; })()`); await p.waitForTimeout(220);
      const m = await p.evaluate(() => { const box = [...document.querySelectorAll('#ui .pbox, #ui .skillwrap')].find((e) => e.getBoundingClientRect().width > 0); if (!box) return { none: true };
        const btns = [...document.querySelectorAll('#ui [data-a=back], #ui [data-a=close], #ui [data-a=resume]')].filter((e) => e.getBoundingClientRect().width > 0); const btn = btns.pop() || [...box.querySelectorAll('button')].filter((e) => e.getBoundingClientRect().width > 0).pop(); // a panel without Back / Close (the choice popup) is checked on its last option button
        const r = box.getBoundingClientRect(); const inside = r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1;
        const vis = (e) => { const q = e.getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth; };
        let reach = !!btn && vis(btn); if (btn && !reach) { btn.scrollIntoView({ block: 'end' }); reach = vis(btn); }
        return { inside, reach, btn: !!btn, over: box.scrollHeight - box.clientHeight };
      });
      if (m.none || !m.inside || !m.btn || !m.reach) bad.push(`${name}${m.none ? ' (no panel)' : !m.inside ? ' (outside window)' : ' (Back unreachable)'}`); noteFit[name] = m.over;
    }
    ok(bad.length === 0, `${w}x${h} at Interface size 1.6: all ${Object.keys(P).length} panels stay inside the window and their Back/Close (or last option) button can be reached` + (bad.length ? ': ' + bad.join(', ') : ''));
    if (w === 1920) ok(noteFit.settings <= 1 && noteFit.controls <= 1, `${w}x${h} at Interface size 1.6: Settings and Controls still fit without scrolling (overflow ${noteFit.settings}px / ${noteFit.controls}px)`);
    ok(errors.length === 0, `${w}x${h} at Interface size 1.6: no page errors` + (errors.length ? ': ' + [...new Set(errors)].slice(0, 2).join(' | ') : ''));
    await b.close();
  }
  process.exit(fails ? 1 : 0);
})();
