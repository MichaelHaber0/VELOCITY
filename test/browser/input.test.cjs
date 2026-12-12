// Real keyboard events through Playwright -> Input handlers -> Player. Checks movement, sprint, jump, camera-view toggle, pause, remapping.
// (The simulation is stepped manually, so this verifies input wiring and response, not real-time feel.) usage: node test/browser/input.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(960, 540); await startPlay(p);
  const tick = (n) => p.evaluate((n) => { for (let i = 0; i < n; i++) GAME.Game.tick(1 / 60); return { x: GAME.Player.pos.x, z: GAME.Player.pos.z, y: GAME.Player.pos.y, sp: GAME.Player.speed, gr: GAME.Player.grounded }; }, n);
  await p.evaluate(() => { GAME.Player.teleport(new GAME.T.Vector3(122, 0, 40), 0); GAME.Settings.view = 'third'; }); const a = await tick(20);
  await p.keyboard.down('KeyW'); const m1 = await tick(60); ok(Math.hypot(m1.x - a.x, m1.z - a.z) > 3 && m1.sp > 2, `W moves the player (${Math.hypot(m1.x - a.x, m1.z - a.z).toFixed(1)} m, speed ${m1.sp.toFixed(1)})`);
  await p.keyboard.down('ShiftLeft'); const m2 = await tick(90); ok(m2.sp > m1.sp, `Shift sprint raises speed (${m1.sp.toFixed(1)} -> ${m2.sp.toFixed(1)})`); await p.keyboard.up('ShiftLeft');
  await p.keyboard.up('KeyW'); const m3 = await tick(180); ok(m3.sp < 1.5, `releasing keys stops the player (speed ${m3.sp.toFixed(2)})`);
  await p.keyboard.down('Space'); await tick(6); const j = await p.evaluate(() => ({ g: GAME.Player.grounded, vy: GAME.Player.vel.y, y: GAME.Player.pos.y })); await p.keyboard.up('Space'); ok(!j.g || j.y > 0.05, `Space jumps (grounded=${j.g}, y=${j.y.toFixed(2)})`); await tick(120);
  await p.keyboard.press('KeyV'); await tick(2); const v1 = await p.evaluate(() => GAME.Settings.view); await p.keyboard.press('KeyV'); await tick(2); const v2 = await p.evaluate(() => GAME.Settings.view); ok(v1 === 'first' && v2 === 'third', `V toggles camera view (${v1} -> ${v2})`);
  // Esc is polled by the game loop (Input.pressed('pause') in UI.update), so measure from the key event to the end of the first tick that handles it.
  await p.keyboard.down('Escape'); const pause = await p.evaluate(() => { const t0 = performance.now(); GAME.Game.tick(1 / 60); const el = performance.now() - t0; return { st: GAME.G.state, el, vis: !!document.querySelector('.panel:not(.hidden), .pausemenu, .menu:not(.hidden), .pbox') }; }); await p.keyboard.up('Escape');
  ok(pause.st === 'paused' && pause.vis, `Esc opens the pause menu (state ${pause.st}, panel visible ${pause.vis}) in ${pause.el.toFixed(1)} ms`); ok(pause.el < 250, `pause opens in under 250 ms (DOM-side, one tick = ${pause.el.toFixed(1)} ms; software GL render not included)`);
  await tick(2); await p.keyboard.down('Escape'); await tick(2); await p.keyboard.up('Escape'); const res = await p.evaluate(() => GAME.G.state); ok(res === 'play', `Esc again resumes play (state ${res})`);
  const sane = await p.evaluate(() => ({ yaw: Number.isFinite(GAME.Player.yaw), px: Number.isFinite(GAME.Player.pos.x), vis: GAME.Settings.view === 'third' ? GAME.Player.hum.group.visible : true })); ok(sane.yaw && sane.px && sane.vis, `player yaw/position finite and figure visible in third person (${JSON.stringify(sane)})`);
  await p.evaluate(() => { GAME.Player.teleport(new GAME.T.Vector3(122, 0, 40), 0); GAME.Settings.bind.forward = ['KeyI']; }); const r0 = await tick(10); await p.keyboard.down('KeyW'); const r1 = await tick(40); await p.keyboard.up('KeyW');
  ok(Math.hypot(r1.x - r0.x, r1.z - r0.z) < 0.5, 'after remapping forward to I, W no side effect'); await p.keyboard.down('KeyI'); const r2 = await tick(60); await p.keyboard.up('KeyI'); ok(Math.hypot(r2.x - r1.x, r2.z - r1.z) > 2, 'remapped key I moves the player');
  // Gamepad: stub the Gamepad API. A stick pushed to 0.2 must be ignored at dead zone 0.3 and honoured at 0.05; look speed scales with the controller-sensitivity setting.
  const pad = await p.evaluate(() => { const S = GAME.Settings, I = GAME.Input; const fake = (rx) => ({ axes: [0.2, 0, rx, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }); const out = {};
    const orig = navigator.getGamepads; navigator.getGamepads = () => [fake(0.2)];
    S.padDead = 0.3; I.pollPad(); out.ignored = I.pad.lx === 0 && I.pad.rx === 0; S.padDead = 0.05; I.pollPad(); out.honoured = I.pad.lx === 0.2 && I.pad.rx === 0.2;
    S.padDead = 0.15; navigator.getGamepads = () => [fake(1)]; const yawAfter = (sens) => { S.padSens = sens; GAME.Player.teleport(new GAME.T.Vector3(122, 0, 40), 0); GAME.Settings.view = 'third'; const y0 = GAME.Cam.yaw; I.pollPad(); for (let i = 0; i < 20; i++) { I.pollPad(); GAME.Game.tick(1 / 60); } return Math.abs(GAME.Cam.yaw - y0); };
    const slow = yawAfter(0.5), fast = yawAfter(2); out.slow = slow; out.fast = fast; out.scales = fast > slow * 2.5 && slow > 0.01;
    navigator.getGamepads = orig; S.padSens = 1; S.padDead = 0.15; I.pollPad(); return out; });
  ok(pad.ignored, 'controller stick inside the configured dead zone is ignored'); ok(pad.honoured, 'controller stick outside a smaller dead zone is honoured');
  ok(pad.scales, `controller look speed scales with the sensitivity setting (0.5x -> ${pad.slow.toFixed(3)} rad, 2x -> ${pad.fast.toFixed(3)} rad)`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
