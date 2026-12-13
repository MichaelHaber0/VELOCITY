// Accessibility options: interface size, high-contrast HUD, calm mode (one switch that zeroes shake / motion / blur / flashes and restores them), minimum text size.
// usage: node test/browser/access.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(1280, 720); await startPlay(p);
  await p.evaluate(() => { const g = GAME; g.G.state = 'play'; g.World.setTime(12); for (let k = 0; k < 20; k++) g.Game.tick(1 / 60); });
  // ---- controls exist in the settings panel and drive the settings
  await p.evaluate(() => { const g = GAME; g.UI.showPause(true); g.UI.settingsMenu(() => g.UI.showPause(true)); });
  const has = await p.evaluate(() => ({ s: !!document.querySelector('#ui [data-k=uiScale]'), h: !!document.querySelector('#ui [data-k=hiCon]'), c: !!document.querySelector('#ui [data-k=calm]'), once: document.querySelectorAll('#ui [data-k=uiScale]').length }));
  ok(has.s && has.h && has.c && has.once === 1, 'Settings panel lists interface size, high-contrast HUD and calm mode (once each)');
  const setRange = (k, v) => p.evaluate(([k, v]) => { const el = document.querySelector(`#ui [data-k=${k}]`); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, [k, v]);
  const setChk = (k, v) => p.evaluate(([k, v]) => { const el = document.querySelector(`#ui [data-k=${k}]`); el.checked = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]);
  await setRange('uiScale', '1.5');
  let st = await p.evaluate(() => ({ s: GAME.Settings.uiScale, v: getComputedStyle(document.documentElement).getPropertyValue('--uis').trim(), z: getComputedStyle(document.querySelector('#ui')).zoom, saved: JSON.parse(localStorage.getItem('vats_settings') || '{}').uiScale }));
  ok(st.s === 1.5 && st.v === '1.5' && +st.z === 1.5 && st.saved === 1.5, `interface size 1.5 applies (--uis ${st.v}, #ui zoom ${st.z}) and is saved`);
  await setRange('uiScale', '1');
  // ---- high contrast
  await setChk('hiCon', true); let hc = await p.evaluate(() => document.body.classList.contains('hicon')); await setChk('hiCon', false); let hc2 = await p.evaluate(() => document.body.classList.contains('hicon'));
  ok(hc && !hc2, 'high-contrast switch adds and removes the body class');
  // ---- calm mode restores what the player had
  await p.evaluate(() => { const S = GAME.Settings; S.shake = 0.6; S.motion = 0.8; S.mblur = 0.4; S.flashing = true; S.reduceFx = false; });
  await setChk('calm', true); let c = await p.evaluate(() => { const S = GAME.Settings; return { shake: S.shake, motion: S.motion, mblur: S.mblur, flashing: S.flashing, reduceFx: S.reduceFx }; });
  ok(c.shake === 0 && c.motion === 0 && c.mblur === 0 && c.flashing === false && c.reduceFx === true, 'calm mode: no shake, streaks, blur or flashes, reduced effects');
  const shk = await p.evaluate(() => { const g = GAME; const before = g.Cam.shake || 0; g.FX.addShake(5); return { before, after: g.Cam.shake || 0 }; });
  ok(shk.after === shk.before, 'calm mode: addShake no longer moves the camera');
  await setChk('calm', false); c = await p.evaluate(() => { const S = GAME.Settings; return { shake: S.shake, motion: S.motion, mblur: S.mblur, flashing: S.flashing, reduceFx: S.reduceFx, pre: S._calmPre }; });
  ok(c.shake === 0.6 && c.motion === 0.8 && c.mblur === 0.4 && c.flashing === true && c.reduceFx === false && !c.pre, 'calm mode off: previous shake / motion / blur / flash / effects values come back');
  // the HUD itself (no panel open) must scale too: the hidden character-creator overlay keeps its class and must not disable the zoom
  await p.evaluate(() => { const g = GAME; g.UI.closePanels(true); g.G.state = 'play'; g.Settings.uiScale = 1.5; g.Access.apply(); });
  const hz = await p.evaluate(() => { const q = document.querySelector('.hud'); const w = () => document.querySelector('.hud').getBoundingClientRect().height; const z0 = getComputedStyle(document.querySelector('#ui')).zoom; return { z: z0, ovClass: GAME.UI.ov.className }; });
  ok(+hz.z === 1.5, `in play with no panel open the HUD zoom is 1.5 (overlay class "${hz.ovClass}")`);
  const cz = await p.evaluate(() => { const ov = GAME.UI.ov, keep = ov.className; ov.className = 'overlay creator'; const z = getComputedStyle(document.querySelector('#ui')).zoom; ov.className = keep; return z; });
  ok(+cz === 1, `while the character creator is showing the interface is drawn unzoomed (zoom ${cz})`);
  // ---- map and creator keep their own scaling (canvas coordinates must not be zoomed)
  await p.evaluate(() => { const g = GAME; g.UI.closePanels(true); g.G.state = 'play'; g.UI.openMap(); });
  const mz = await p.evaluate(() => getComputedStyle(document.querySelector('#ui')).zoom); ok(+mz === 1, `city map is drawn unzoomed even at interface size 1.5 (zoom ${mz})`);
  await p.evaluate(() => { const g = GAME; g.UI.closePanels(true); g.Settings.uiScale = 1; g.Settings.save(); g.Access.apply(); });
  // ---- minimum text size at 100 % across HUD and the main panels
  const minFont = (label) => p.evaluate((label) => { let min = 99, who = ''; document.querySelectorAll('#ui *').forEach((el) => { if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') return; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') return; let txt = ''; el.childNodes.forEach((n) => { if (n.nodeType === 3) txt += n.textContent.trim(); }); if (!txt) return; const f = parseFloat(cs.fontSize); if (f < min) { min = f; who = el.tagName + '.' + el.className + ' "' + txt.slice(0, 20) + '"'; } }); return { label, min, who }; }, label);
  const results = [];
  await p.evaluate(() => { const g = GAME; g.UI.closePanels(true); g.G.state = 'play'; g.UI.toast && g.UI.toast('TEST TOAST', 'message', 'info'); for (let k = 0; k < 5; k++) g.Game.tick(1 / 60); }); results.push(await minFont('HUD'));
  for (const [label, fn] of [['pause', 'g.UI.showPause(true)'], ['settings', 'g.UI.showPause(true); g.UI.settingsMenu(() => {})'], ['skills', 'g.UI.openSkills()'], ['journal', 'g.UI.openJournal()'], ['controls', 'g.UI.showPause(true); g.UI.controlsMenu(() => {})'], ['costumes', 'g.UI.openCostumes()']]) {
    await p.evaluate((fn) => { const g = GAME; g.UI.closePanels(true); g.G.state = 'play'; new Function('g', fn)(g); }, fn); results.push(await minFont(label)); }
  for (const r of results) ok(r.min >= 11, `smallest text in ${r.label} is ${r.min}px${r.min < 11 ? ' (' + r.who + ')' : ''} (minimum 11px)`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
