// Gamepad menu navigation (src/padnav.js) with a SYNTHETIC gamepad: D-pad moves a focus ring over the visible menu buttons, A activates,
// B goes back, left/right changes a slider, the ring survives a panel redraw, and gameplay input is untouched while no menu is open.
// No real controller was used. usage: node test/browser/padnav.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(1280, 720); await startPlay(p);
  await p.evaluate(() => {
    window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad];
    window.press = (i, down) => { window.__pad.buttons[i].pressed = !!down; window.__pad.buttons[i].value = down ? 1 : 0; };
    window.frame = (n = 1) => { for (let k = 0; k < n; k++) GAME.Game.tick(1 / 60); };
    window.tap = (i) => { window.press(i, true); window.frame(1); window.press(i, false); window.frame(1); };
    window.focused = () => { const e = document.querySelector('.padfocus'); return e ? (e.dataset.a || e.dataset.k || e.dataset.i || e.tagName) : null; };
    GAME.Player.teleport(new GAME.T.Vector3(122, 0, 40), 0); GAME.Settings.view = 'third'; GAME.Game.tick(1 / 60);
  });
  // 1. nothing is highlighted and gameplay is untouched while no menu is open
  const idle = await p.evaluate(() => { window.frame(3); return { ring: !!document.querySelector('.padfocus'), state: GAME.G.state }; });
  ok(!idle.ring && idle.state === 'play', `no focus ring while playing (state ${idle.state})`);
  // 2. Start opens the pause menu (existing mapping); the ring appears on the first D-pad press
  const paused = await p.evaluate(() => { window.tap(9); return GAME.G.state; }); ok(paused === 'paused', `Start pauses (state ${paused})`);
  const r1 = await p.evaluate(() => { const before = window.focused(); window.tap(13); return { before, after: window.focused() }; });
  ok(r1.before === null && r1.after === 'resume', `first D-pad press shows the ring on the first button (${r1.before} -> ${r1.after})`);
  const r2 = await p.evaluate(() => { window.tap(13); return window.focused(); }); ok(r2 === 'skills' || r2 === 'journal', `D-pad down moves to the next button (${r2})`);
  const r3 = await p.evaluate(() => { window.tap(15); return window.focused(); }); ok(r3 && r3 !== r2, `D-pad right moves sideways in the 2-column grid (${r2} -> ${r3})`);
  const r4 = await p.evaluate(() => { window.tap(14); return window.focused(); }); ok(r4 === r2, `D-pad left returns (${r4})`);
  const r5 = await p.evaluate(() => { window.tap(12); return window.focused(); }); ok(r5 === 'resume', `D-pad up returns to the first button (${r5})`);
  // 3. left stick also navigates, with a repeat delay
  const st = await p.evaluate(() => { window.__pad.axes[1] = 0.9; window.frame(1); const a = window.focused(); window.frame(10); const b2 = window.focused(); window.frame(40); const c = window.focused(); window.__pad.axes[1] = 0; window.frame(2); return { a, b2, c }; });
  ok(st.a !== 'resume' && st.c !== st.a, `holding the stick moves once, then repeats after a delay (${st.a} ${st.b2} ${st.c})`);
  // 4. A activates the focused button: open Settings, adjust a slider, B goes back to the pause menu
  const opened = await p.evaluate(() => { // move onto Settings with real D-pad presses starting from wherever the ring is
    for (let i = 0; i < 14; i++) window.tap(12); for (let i = 0; i < 14 && window.focused() !== 'settings'; i++) window.tap(13); const f = window.focused(); window.tap(0); return { f, sub: GAME.UI.sub, hasSlider: !!document.querySelector('input[type=range]') };
  });
  ok(opened.f === 'settings' && opened.sub === 1 && opened.hasSlider, `A on Settings opens the settings panel with sliders (focus ${opened.f}, sub ${opened.sub})`);
  const slider = await p.evaluate(() => {
    let guard = 0; while (!(document.querySelector('.padfocus') && document.querySelector('.padfocus').type === 'range') && guard++ < 40) window.tap(13);
    const r = document.querySelector('.padfocus'); if (!r || r.type !== 'range') return { none: true, guard };
    const v0 = +r.value; window.tap(15); const v1 = +r.value; window.tap(14); window.tap(14); const v2 = +r.value; return { v0, v1, v2, key: r.dataset.k || r.id || r.name || '' };
  });
  ok(!slider.none && slider.v1 > slider.v0 && slider.v2 < slider.v1, `right/left on a slider changes its value (${slider.v0} -> ${slider.v1} -> ${slider.v2})`);
  const back = await p.evaluate(() => { window.tap(1); return { sub: GAME.UI.sub, state: GAME.G.state }; });
  ok(back.state === 'paused' && !back.sub, `B leaves the settings panel back to the pause menu (state ${back.state}, sub ${back.sub})`);
  // 5. redraw: focus stays near its old place instead of vanishing
  const redraw = await p.evaluate(() => { for (let i = 0; i < 14; i++) window.tap(12); for (let i = 0; i < 14 && window.focused() !== 'settings'; i++) window.tap(13); const before = window.focused(); GAME.UI.showPause(true); window.frame(2); const after = window.focused(); return { before, after }; });
  ok(redraw.after !== null, `ring survives a panel redraw (${redraw.before} -> ${redraw.after})`);
  // 6. mouse movement hides the ring; B on the pause menu resumes; gameplay moves again with the pad
  await p.mouse.move(300, 300); const hidden = await p.evaluate(() => !document.querySelector('.padfocus')); ok(hidden, 'moving the mouse hides the focus ring');
  const resumed = await p.evaluate(() => { window.tap(13); window.tap(1); window.frame(3); return GAME.G.state; }); ok(resumed === 'play', `B on the pause menu resumes the game (state ${resumed})`);
  const walk = await p.evaluate(() => { const x0 = GAME.Player.pos.x, z0 = GAME.Player.pos.z; window.__pad.axes[1] = -1; window.frame(60); window.__pad.axes[1] = 0; return Math.hypot(GAME.Player.pos.x - x0, GAME.Player.pos.z - z0); });
  ok(walk > 1.5, `after closing the menu the stick walks the player again (${walk.toFixed(1)} m)`);
  // 6b. the Skill Tree: D-pad right is bound to 'skills' in gameplay and would close the panel; in a menu it must only move the ring
  const sk = await p.evaluate(() => { GAME.UI.openSkills(); window.frame(2); window.tap(13); const st0 = GAME.G.state; window.tap(15); window.tap(15); const st1 = GAME.G.state; window.tap(1); window.frame(2); return { st0, st1, after: GAME.G.state }; });
  ok(sk.st0 === 'skills' && sk.st1 === 'skills', `D-pad right inside the Skill Tree moves the ring and does not close it (${sk.st0} -> ${sk.st1})`);
  ok(sk.after === 'play', `B closes the Skill Tree (${sk.after})`);
  // 7. main menu
  const mm = await p.evaluate(() => { GAME.UI.showMenu(); window.frame(2); window.tap(13); const f = window.focused(); window.tap(13); const f2 = window.focused(); return { f, f2, state: GAME.G.state }; });
  ok(mm.f && mm.f2 && mm.f !== mm.f2, `main menu is navigable (${mm.f} -> ${mm.f2})`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : '')); await b.close();
  // 8. reachability: in the dense Settings grid (3 columns on short windows) and the Controls grid every control must be reachable by D-pad / stick alone.
  // The graph mirrors PadNav.step: left/right on a slider or drop-down changes its value, so those only move up/down; other controls also fall back to previous / next row.
  for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 720], [1024, 600]]) {
    const pg = await open(w, h); await startPlay(pg.p);
    for (const panel of ['settings', 'controls']) {
      const r = await pg.p.evaluate((panel) => {
        const g = GAME, N = g.PadNav; g.G.state = 'play'; g.UI.closePanels && g.UI.closePanels(false); g.UI.showPause(true); if (panel === 'settings') g.UI.settingsMenu(() => g.UI.showPause(true)); else g.UI.controlsMenu(() => g.UI.showPause(true));
        const root = N.menuRoot(); N.root = root; N.list = N.items(root); const L = N.list; const edges = new Map(); const id = (e) => (e.dataset.k || e.dataset.act || e.dataset.a || e.tagName);
        for (const e of L) { const out = []; for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { N.el = e; if (dx && (e.type === 'range' || e.tagName === 'SELECT')) continue; const moved = N.move(dx, dy) || (dx && N.move(0, dx)); if (moved && N.el !== e) out.push(N.el); } edges.set(e, out); }
        const seen = new Set([L[0]]), q = [L[0]]; while (q.length) { const c = q.shift(); for (const n of edges.get(c)) if (!seen.has(n)) { seen.add(n); q.push(n); } }
        // and the way back: from the last control, B / Back must exist
        return { total: L.length, reach: seen.size, lost: L.filter((e) => !seen.has(e)).map(id), hasBack: !!root.querySelector('[data-a=back]') };
      }, panel);
      ok(r.total > 10 && r.reach === r.total && r.hasBack, `${w}x${h}: every ${panel} control is reachable with the D-pad (${r.reach}/${r.total}${r.lost.length ? ', unreachable: ' + r.lost.join(',') : ''})`);
    }
    await pg.b.close();
  }
  process.exit(fails ? 1 : 0);
})();
