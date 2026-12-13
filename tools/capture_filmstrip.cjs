// Frame-stepped ANIMATION capture (contact sheets), for the animation / first-person / item workstreams.
// Still images (capture_quality.cjs) cannot show motion. This drives the BUILT game (game/index.html) in headless Chromium with software GL through the same virtual
// input layer the cinematics use (Input.virt), steps the simulation at a fixed 60 Hz (Game.tick(1/60), no real time), photographs every Nth step and writes
//   <out>/<scenario>/f_00.jpg ... + sheet.jpg (labelled contact sheet: time, animation mode, speed, attack/hit state per frame) [+ clip.mp4 with --mp4 when ffmpeg exists]
// Software GL: colours/poses are the real game output, frame TIMING is meaningless (steps are fixed, not real time). Nobody has watched these on a real display.
// (row cameras sit on the hero's side of the row: enemies and NPCs turn to face the hero)
// usage: node tools/capture_filmstrip.cjs --scenario run [--out quality-review/anim/ws6_run] [--cam three|side|front|follow] [--view third|first] [--every 6] [--max 24] [--cols 6] [--w 480 --h 360] [--mp4] [--blur] [--civ]
//   (post-process motion blur and speed warp are switched OFF for readable poses; pass --blur to keep the real post stack)
//        node tools/capture_filmstrip.cjs --list
// Scenarios are the SCEN table below. ADD your own (append, never edit another workstream's) so before/after sheets stay comparable.
const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
const { open, startPlay } = require(path.join(__dirname, '..', 'test', 'browser', 'harness.cjs'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes('--' + k);

// Each scenario: { secs, note, cam (default camera), view, setup: 'js run once before the 1.5 s settle', go: 'js run once right after the settle', step: 'js body run before every 1/60 s step: (t, V, ctx) => ...' }
// V = Input.virt {down:{forward,sprint,jump,brake,dodge,lightning,storm,phase,tornado,clones,boom,flash,vortex,mirage,interact...}, pressed:{...}}; P = Player, g = window.GAME.
// Helpers in the page: tap(name) = one-frame press; hit(heavy) = one left/right mouse click; foe(type, dx, dz, o) = spawn relative to the hero (+z behind the hero at yaw 0 is "dz>0"; use fwd(m)).
const SCEN = {
  idle:        { secs: 5,   cam: 'three', note: 'standing still: breathing, weight shift, look-around', step: '' },
  walk:        { secs: 4,   cam: 'side',  note: 'low-speed forward movement (walk branch)', step: 'V.down.forward = true; P.speedCap = 3;' },
  run:         { secs: 4,   cam: 'side',  note: 'run from standstill', step: 'V.down.forward = true;' },
  sprint:      { secs: 5,   cam: 'side',  note: 'super-speed sprint from standstill (swoosh)', step: 'V.down.forward = true; V.down.sprint = t > 0.3;' },
  turn_run:    { secs: 5,   cam: 'follow', note: 'running while the camera/yaw swings left then right (lean, turn-in)', step: 'V.down.forward = true; g.Cam.yaw += Math.sin(t * 1.6) * 0.03;' },
  jump:        { secs: 3.2, cam: 'side',  note: 'run, jump at 0.8 s, air time, landing', step: 'V.down.forward = t < 2.2; if (Math.abs(t - 0.8) < 0.009) tap("jump");' },
  fall_land:   { secs: 4,   cam: 'side',  note: 'drop from 30 m: fall pose and hard landing', go: 'P.teleport(P.pos.clone().add(new g.T.Vector3(0, 30, 0)));', step: '' },
  slide:       { secs: 4,   cam: 'side',  note: 'sprint 1.4 s then brake / slide', step: 'V.down.forward = t < 3; V.down.sprint = t < 1.4; V.down.brake = t > 1.4 && t < 2.2;' },
  strafe:      { secs: 4,   cam: 'three', note: 'strafe left then right (camera locked forward)', step: 'V.down.left = t < 2; V.down.right = t >= 2;' },
  melee:       { secs: 5,   cam: 'three', note: 'light combo x3 then heavy against a tough thug', setup: 'foe("thug", 0, -2.2, { hpMul: 1e5, aware: true, still: true });',
                 step: 'for (const [tt, hv] of [[0.4,0],[1.1,0],[1.8,0],[2.8,1]]) if (Math.abs(t - tt) < 0.009) hit(hv);' },
  melee_ko:    { secs: 5,   cam: 'three', note: 'light attacks until a weak thug is knocked out (enemy hit-reaction + KO)', setup: 'foe("thug", 0, -2.2, { hpMul: 0.2, aware: true, still: true });',
                 step: 'for (const tt of [0.4,1.0,1.6,2.2]) if (Math.abs(t - tt) < 0.009) hit(0);' },
  dash_strike: { secs: 4,   cam: 'three', note: 'sprint into an enemy 9 m away (dash strike / speed punch)', setup: 'foe("thug", 0, -9, { hpMul: 1e5, aware: true, still: true });', step: 'V.down.forward = true; V.down.sprint = true; if (t > 1.2 && t < 1.25) hit(0);' },
  dodge:       { secs: 4,   cam: 'three', note: 'enemy shoots/attacks, hero dodges twice', setup: 'foe("merc", 0, -9, { hpMul: 1e5, aware: true });', step: 'for (const tt of [1.0, 2.4]) if (Math.abs(t - tt) < 0.009) tap("dodge");' },
  foe_attack:  { secs: 6,   cam: 'three', note: 'three aware enemies close in and attack (wind-ups, telegraphs); hero is invulnerable here', setup: 'foe("thug", -3, -7, { hpMul: 1e5, aware: true }); foe("merc", 3, -8, { hpMul: 1e5, aware: true }); foe("shield", 0, -9, { hpMul: 1e5, aware: true });', step: 'P.hp = P.maxHp; P.invuln = 1;' },
  hurt:        { secs: 3,   cam: 'three', note: 'hero takes two hits (hit reaction, flinch)', step: 'if (Math.abs(t - 0.6) < 0.009 || Math.abs(t - 1.6) < 0.009) { P.hurt(8, null, "hit"); }' },
  power_lightning: { secs: 4, cam: 'three', note: 'lightning attack', setup: 'foe("thug", 0, -6, { hpMul: 1e5, aware: true, still: true });', step: 'P.en = P.maxEn; if (Math.abs(t - 0.6) < 0.009) tap("lightning");' },
  power_storm: { secs: 4,   cam: 'three', note: 'lightning storm', setup: 'foe("thug", 0, -6, { hpMul: 1e5, aware: true, still: true });', step: 'P.en = P.maxEn; if (Math.abs(t - 0.6) < 0.009) tap("storm");' },
  power_boom:  { secs: 4,   cam: 'three', note: 'sonic boom', setup: 'foe("thug", 0, -6, { hpMul: 1e5, aware: true, still: true });', step: 'P.en = P.maxEn; if (Math.abs(t - 0.6) < 0.009) tap("boom");' },
  power_flash: { secs: 4,   cam: 'three', note: 'flash step', setup: 'foe("thug", 0, -8, { hpMul: 1e5, aware: true, still: true });', step: 'P.en = P.maxEn; if (Math.abs(t - 0.6) < 0.009) tap("flash");' },
  power_vortex:{ secs: 4,   cam: 'three', note: 'vortex pull', setup: 'foe("thug", 0, -6, { hpMul: 1e5, aware: true, still: true });', step: 'P.en = P.maxEn; if (Math.abs(t - 0.6) < 0.009) tap("vortex");' },
  power_phase: { secs: 4,   cam: 'three', note: 'phase (vibrate through) while moving', step: 'P.en = P.maxEn; V.down.forward = true; if (Math.abs(t - 0.6) < 0.009) tap("phase");' },
  power_clones:{ secs: 4,   cam: 'three', note: 'speed clones', step: 'P.en = P.maxEn; if (Math.abs(t - 0.6) < 0.009) tap("clones");' },
  power_tornado:{ secs: 4,  cam: 'three', note: 'tornado (spinning run)', step: 'P.en = P.maxEn; if (Math.abs(t - 0.6) < 0.009) tap("tornado");' },
  npc_row:     { secs: 5,   cam: 'row',   note: 'five different civilians standing in a row (rest-pose reference; NPC AI pinned with `still`)', setup: 'npcRow();', step: '' },
  modes_row:   { secs: 4,   cam: 'row',   note: 'POSE LIBRARY: one figure per animation mode, animated through Char.animate (override with --modes idle,walk,run,...)', setup: 'modesRow();', step: 'animModes();' },
  foes_row:    { secs: 5,   cam: 'row',   note: 'one of every enemy type standing idle facing the hero (rest-pose reference; `still` pins them to idle, use melee/foe_attack for behaviour)', setup: 'foesRow();', step: '' },
  pickups:     { secs: 4,   cam: 'three', note: 'drop a health and an energy pickup ahead and run through them', setup: 'g.Pickups.drop(P.pos.clone().add(fwd(6)), "health"); g.Pickups.drop(P.pos.clone().add(fwd(10)), "energy");', step: 'V.down.forward = t > 0.5;' },
  fp_idle:     { secs: 5,   view: 'first', note: 'first person: standing', step: '' },
  fp_run:      { secs: 4,   view: 'first', note: 'first person: run', step: 'V.down.forward = true;' },
  fp_sprint:   { secs: 4,   view: 'first', note: 'first person: super-speed sprint', step: 'V.down.forward = true; V.down.sprint = t > 0.3;' },
  fp_jump:     { secs: 3.2, view: 'first', note: 'first person: run, jump, land', step: 'V.down.forward = t < 2.2; if (Math.abs(t - 0.8) < 0.009) tap("jump");' },
  fp_slide:    { secs: 4,   view: 'first', note: 'first person: sprint then brake / slide', step: 'V.down.forward = t < 3; V.down.sprint = t < 1.4; V.down.brake = t > 1.4 && t < 2.2;' },
  fp_melee:    { secs: 5,   view: 'first', note: 'first person: combo + heavy against a thug', setup: 'foe("thug", 0, -2.2, { hpMul: 1e5, aware: true, still: true });', step: 'for (const [tt, hv] of [[0.4,0],[1.1,0],[1.8,0],[2.8,1]]) if (Math.abs(t - tt) < 0.009) hit(hv);' },
  fp_power:    { secs: 4,   view: 'first', note: 'first person: lightning attack', setup: 'foe("thug", 0, -6, { hpMul: 1e5, aware: true, still: true });', step: 'P.en = P.maxEn; if (Math.abs(t - 0.6) < 0.009) tap("lightning");' },
  fp_dodge:    { secs: 3,   view: 'first', note: 'first person: dodge', step: 'if (Math.abs(t - 0.6) < 0.009) tap("dodge");' },
  fp_hurt:     { secs: 3,   view: 'first', note: 'first person: take two hits', step: 'if (Math.abs(t - 0.6) < 0.009 || Math.abs(t - 1.6) < 0.009) { P.hurt(8, null, "hit"); }' },
  fp_interact: { secs: 3,   view: 'first', note: 'first person: pick up items ahead (health/energy)', setup: 'g.Pickups.drop(P.pos.clone().add(fwd(4)), "health"); g.Pickups.drop(P.pos.clone().add(fwd(7)), "energy");', step: 'V.down.forward = t > 0.4;' },
};
if (flag('list')) { for (const [k, v] of Object.entries(SCEN)) console.log(k.padEnd(16), (v.view === 'first' ? '[first person] ' : '') + v.note); process.exit(0); }
const name = arg('scenario', ''); if (!SCEN[name]) { console.error('unknown --scenario "' + name + '" (use --list)'); process.exit(2); }
const S = SCEN[name]; const W = +arg('w', 480), H = +arg('h', 360), EVERY = +arg('every', 6), MAX = +arg('max', 24), COLS = +arg('cols', 6);
const VIEW = arg('view', S.view || 'third'); const CAM = arg('cam', S.cam || 'three');
const OUT = path.resolve(arg('out', path.join('quality-review', 'anim', name))); const DIR = path.join(OUT, name); fs.mkdirSync(DIR, { recursive: true });

(async () => {
  const { b, p, errors } = await open(W, H); p.setDefaultTimeout(120000);
  await startPlay(p);
  await p.evaluate(({ S, VIEW, CAM, hero, blur, modes }) => {
    const g = GAME, V3 = g.T.Vector3, P = g.Player; const $ = (id) => document.getElementById(id);
    if (g.Cinema && g.Cinema.active) g.Cinema.stop(true); g.UI.banner && g.UI.banner.classList.add('hidden'); g.UI.cinema && g.UI.cinema(false); if (g.UI.bars) g.UI.bars.style.display = 'none';
    g.G.state = 'play'; g.UI.closePanels && g.UI.closePanels(false); if (g.G.interior) g.World.exitInterior(); g.Cam.override = null; g.Cam.lookOverride = null; g.Foes.clear(); g.Bricks.clear && g.Bricks.clear();
    if (hero) { g.G.prog.flags.suit = 1; for (const id of ['wallrun', 'waterrun', 'vision', 'phase', 'lightning', 'storm', 'mirage', 'disarm', 'healing', 'tornado', 'clones', 'time', 'temporal', 'boom', 'flash', 'vortex', 'trail']) g.G.prog.abilities[id] = true; }
    P.setHero(hero, true); if (hero && !P.hum.hero) P.rebuild(); P.hp = P.maxHp; P.en = P.maxEn; g.World.setTime(12); g.World.setWeather(0, true); g.Settings.view = VIEW;
    if (!blur) { g.Settings.mblur = 0; g.Settings.motion = 0; } // post-process motion blur / speed warp smear the figure; judge poses without them (use --blur to keep the game's real post)
    P.teleport(new V3(60, 0, 112), Math.PI); g.Cam.yaw = P.yaw; g.Game._pvOK = false;
    document.getElementById('ui').style.display = 'none'; if (g.UI.click) g.UI.click.classList.add('hidden');
    // park traffic so the sheet is deterministic
    g.Cars.update = () => {}; for (const c of g.G.cars) c.pos.set(9e4, 0, 9e4);
    window.__fs = { S, CAM, t: 0 };
    window.fwd = (m) => new V3(-Math.sin(P.yaw) * m, 0, -Math.cos(P.yaw) * m);
    window.tap = (n) => { g.Input.virt.pressed[n] = true; };
    window.hit = (heavy) => { if (heavy) { g.Input.mouse.rp = true; g.Input.mouse.r = true; } else { g.Input.mouse.lp = true; g.Input.mouse.l = true; } };
    // dz < 0 = in front of the hero (the hero starts facing yaw PI, world forward = (-sin yaw, -cos yaw)).
    window.foe = (type, dx, dz, o) => { const f = fwd(-dz); const side = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)).multiplyScalar(dx); const e = g.Foes.spawn(type, P.pos.clone().add(f).add(side), o || {}); if (e && o && o.still) e.still = true; return e; };
    window.npcRow = () => { const { NPCs, G, Char } = g; const base = P.pos.clone().add(fwd(12)); window.__row = base; const fx = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); P.hum.group.visible = false;
      for (let i = 0; i < 5; i++) { const n = NPCs.make(NPCs.streetLook(i * 3)); const h = n.hum; const pos = base.clone().add(fx.clone().multiplyScalar((i - 2) * 1.5)); h.group.position.copy(pos); h.group.rotation.y = P.yaw + Math.PI; if (n.pos) n.pos.copy(pos); n.home && n.home.copy && n.home.copy(pos); n.still = true; } };
    window.foesRow = () => { const base = P.pos.clone().add(fwd(12)); window.__row = base; const fx = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); P.hum.group.visible = false;
      ['thug', 'merc', 'shield', 'scientist', 'enhanced'].forEach((t, i) => { const e = g.Foes.spawn(t, base.clone().add(fx.clone().multiplyScalar((i - 2) * 1.6)), { hpMul: 1e5, aware: false }); if (e) { e.still = true; e.hum.group.rotation.y = P.yaw + Math.PI; } }); };
    // pose library: figures built with Char.build and driven only by Char.animate (no NPC / enemy AI), one per mode
    window.modesRow = () => { const base = P.pos.clone().add(fwd(12)); window.__row = base; const fx = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); P.hum.group.visible = false; const list = (modes || 'idle,walk,run,air,dodge,cast,cheer,talk,ko').split(',');
      window.__pl = list.map((m, i) => { const h = g.Char.build(g.NPCs.streetLook((i * 3) % 12), { hero: false, detail: true }); g.G.scene.add(h.group); const pos = base.clone().add(fx.clone().multiplyScalar((i - (list.length - 1) / 2) * 1.15)); h.group.position.copy(pos); h.group.rotation.y = P.yaw + Math.PI; h.a.mode = m; h.a.phase = i * 0.7;
        const sp = { walk: [2, 0.1], run: [9, 0.45], sprint: [22, 0.85], flee: [8, 0.4] }[m] || [0, 0]; h.a.spd = sp[0]; h.a.spdN = sp[1]; return h; }); };
    window.animModes = () => { for (const h of window.__pl || []) { if (h.a.mode === 'air') h.a.vy = -3; g.Char.animate(h, 1 / 60); } };
    g.Input.virt = { down: {}, pressed: {} };
    if (S.setup) new Function('g', 'P', 'foe', 'fwd', 'npcRow', 'foesRow', 'tap', 'modesRow', S.setup)(g, P, window.foe, window.fwd, window.npcRow, window.foesRow, window.tap, window.modesRow);
    window.__go = S.go ? new Function('g', 'P', 'foe', 'fwd', 'tap', S.go) : null;
    window.__stepFn = new Function('t', 'V', 'g', 'P', 'foe', 'fwd', 'tap', 'hit', 'animModes', S.step || '');
    // fixed rig cameras follow the hero (or the row) so the same framing is used for before/after
    window.__cam = () => { if (CAM === 'follow' || VIEW === 'first') { g.Cam.override = null; return; } const c = window.__row || P.pos, y = P.yaw;
      const fx = new V3(Math.cos(y), 0, -Math.sin(y)), fw = new V3(-Math.sin(y), 0, -Math.cos(y)); let pos, look = c.clone().add(new V3(0, 0.95, 0));
      if (CAM === 'side') pos = c.clone().add(new V3(0, 1.25, 0)).add(fx.clone().multiplyScalar(3.3)); else if (CAM === 'front') pos = c.clone().add(new V3(0, 1.25, 0)).add(fw.clone().multiplyScalar(3.6));
      else if (CAM === 'row') { pos = c.clone().add(new V3(0, 1.3, 0)).add(fw.clone().multiplyScalar(-6.4)); look = c.clone().add(new V3(0, 0.9, 0)); } else pos = c.clone().add(new V3(0, 1.35, 0)).add(fx.clone().multiplyScalar(2.1)).add(fw.clone().multiplyScalar(-2.5));
      g.Cam.override = { pos, look }; };
  }, { S, VIEW, CAM, hero: !flag('civ'), blur: flag('blur'), modes: arg('modes', '') });
  await p.evaluate(() => { for (let i = 0; i < 90; i++) GAME.Game.tick(1 / 60); if (window.__go) window.__go(GAME, GAME.Player, window.foe, window.fwd, window.tap); }); // settle: let the hero stand, traffic parked, foes aware; then `go` (e.g. the fall) starts
  const total = Math.round(S.secs * 60); const shots = []; let n = 0;
  for (let i = 0; i < total; i++) {
    const want = (i % EVERY === 0) && n < MAX; // shots are taken AFTER the step so the label matches the picture
    const info = await p.evaluate((i) => { const g = GAME, P = g.Player, V = g.Input.virt, t = i / 60; V.down = {};
      if (g.Input.mouse.l && !window.__keepL) g.Input.mouse.l = false; if (g.Input.mouse.r) g.Input.mouse.r = false;
      window.__stepFn(t, V, g, P, window.foe, window.fwd, window.tap, window.hit, window.animModes); window.__cam && window.__cam();
      g.Game.tick(1 / 60); window.__cam && window.__cam();
      const a = P.hum && P.hum.a || {}; return { t: +t.toFixed(2), mode: (a.mode || '?') + (a.atkT > 0 ? '+atk' + (a.atkKind !== undefined ? ':' + a.atkKind : '') : '') + (a.hit > 0 ? '+hit' : ''), spd: +(P.speed || 0).toFixed(1), y: +P.pos.y.toFixed(1), pm: P.mode, fm: g.G.enemies.slice(0, 5).map((e) => (e.hum && e.hum.a ? e.hum.a.mode : '?') + (e.state ? '(' + e.state + ')' : '')).join(' ') }; }, i);
    if (want) { await p.evaluate(() => GAME.Game.render(1 / 60)); const f = path.join(DIR, 'f_' + String(n).padStart(2, '0') + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); shots.push({ f, ...info }); n++; }
  }
  const plModes = await p.evaluate(() => (window.__pl || []).map((h) => h.a.mode)); // pose library: figure order left -> right
  // contact sheet: second page, labelled frames in a grid
  const imgs = shots.map((s) => 'data:image/jpeg;base64,' + fs.readFileSync(s.f).toString('base64'));
  const labels = shots.map((s) => `${s.t.toFixed(2)}s  ${s.mode}  v${s.spd}${s.y > 0.3 ? '  y' + s.y : ''}${s.fm ? '  | foes: ' + s.fm : ''}`);
  const sp = await b.newPage({ viewport: { width: COLS * W, height: Math.ceil(shots.length / COLS) * (H + 22) + 30 } });
  await sp.setContent(`<body style="margin:0;background:#111;color:#ddd;font:13px monospace"><div style="padding:6px 8px">${name} — ${S.note} | view=${VIEW} cam=${CAM} | every ${EVERY} steps @60 Hz | software GL, frame-stepped${plModes.length ? ' | figures left to right: ' + plModes.join(', ') : ''}</div><div style="display:grid;grid-template-columns:repeat(${COLS},${W}px)">${imgs.map((u, i) => `<div style="position:relative"><img src="${u}" width="${W}" height="${H}" style="display:block"><div style="height:22px;line-height:22px;padding-left:6px;background:#222">#${i} ${labels[i]}</div></div>`).join('')}</div></body>`);
  await sp.waitForTimeout(400); await sp.screenshot({ path: path.join(OUT, name + '_sheet.jpg'), type: 'jpeg', quality: 90, fullPage: true }); await sp.close();
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ scenario: name, note: S.note, view: VIEW, cam: CAM, every: EVERY, figuresLeftToRight: plModes, frames: shots.map((s) => ({ t: s.t, mode: s.mode, spd: s.spd, y: s.y, pm: s.pm, foes: s.fm })), pageErrors: errors }, null, 1));
  if (flag('mp4')) { try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(Math.max(1, Math.round(60 / EVERY))), '-i', path.join(DIR, 'f_%02d.jpg'), '-pix_fmt', 'yuv420p', path.join(OUT, name + '.mp4')]); } catch (e) { console.log('no mp4 (ffmpeg missing?)'); } }
  console.log(`${name}: ${shots.length} frames -> ${path.join(OUT, name + '_sheet.jpg')}; modes seen: ${[...new Set(shots.map((s) => s.mode))].join(', ')}; page errors: ${errors.length}`); if (errors.length) console.log(errors.join('\n'));
  await b.close(); process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
