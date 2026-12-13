// Repeatable in-game screenshot capture for the quality review (quality-review/). Loads the BUILT game (game/index.html) in headless Chromium with software GL and
// photographs a fixed list of scenes from fixed positions / times of day, so successive iterations can be compared like for like. The images come from the real game
// renderer (no offline renders). Software GL means colours/lighting are the real shader output but frame timing is meaningless.
// usage: node tools/capture_quality.cjs --out quality-review/baseline [--w 1920 --h 1080] [--only street_day,combat] [--toy 0] [--pre "GAME.World.envInt=1"]
//   --pre: JS run once in the page after the game starts (for lighting/material experiments; the committed baseline never uses it)
const path = require('path'); const fs = require('fs');
const { open, startPlay } = require(path.join(__dirname, '..', 'test', 'browser', 'harness.cjs'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg('out', 'quality-review/iterations/tmp')); const W = +arg('w', 1920), H = +arg('h', 1080); const ONLY = arg('only', '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });

// each scene: where (x,z), facing yaw (rad; forward = (sin yaw, cos yaw)), hour, weather (0 clear 1 overcast 2 rain ...), hud on/off, extra setup run in the page, optional camera
const SCENES = [
  { id: 'street_day', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: true, note: 'Founders Plaza, hero, default third-person camera, noon' },
  { id: 'hero_front', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'front', note: 'hero close-up, front' },
  { id: 'hero_side', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'side', note: 'hero close-up, side' },
  { id: 'hero_back', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'back', note: 'hero close-up, back' },
  { id: 'hero_closeup', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'close', note: 'benchmark: hero three-quarter close-up (head to hips), noon' },
  { id: 'civilian_front', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'front', civ: true, note: 'civilian outfit close-up' },
  { id: 'crowd_street', x: 60, z: 40, yaw: Math.PI, hour: 15, w: 0, hud: true, settle: 240, note: 'street with NPCs and traffic, mid-afternoon' },
  { id: 'dusk_bank', x: 60, z: -13 + 30, yaw: Math.PI, hour: 18.6, w: 0, hud: true, note: 'bank exterior at dusk' },
  { id: 'night_rain', x: 60, z: 112, yaw: 0, hour: 22.2, w: 2, hud: true, note: 'plaza at night in rain' },
  { id: 'aerial_downtown', x: 60, z: 112, yaw: Math.PI, hour: 10, w: 0, hud: false, cam: 'aerial', note: 'aerial over downtown' },
  { id: 'park_lake', x: 90, z: -740, yaw: Math.PI, hour: 9, w: 0, hud: true, note: 'Central Park lake' },
  { id: 'docks', x: 300, z: 920, yaw: Math.PI, hour: 17, w: 0, hud: true, note: 'Harbor Docks' },
  { id: 'industrial', x: -1020, z: 920, yaw: Math.PI, hour: 16, w: 1, hud: true, note: 'Foundry Row, overcast' },
  { id: 'combat', x: 60, z: 112, yaw: Math.PI, hour: 13, w: 0, hud: true, combat: true, settle: 70, note: 'fight against five enemies' },
  { id: 'interior_apartment', x: 0, z: 0, yaw: 0, hour: 12, w: 0, hud: true, interior: 'apartment', note: 'player apartment interior' },
  { id: 'interior_base', x: 0, z: 0, yaw: 0, hour: 12, w: 0, hud: true, interior: 'nexus', note: 'warehouse HQ interior' },
  { id: 'destruction', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: true, smash: true, settle: 20, note: 'brick destruction of street props' },
  // WS5 · additional gameplay, menu and director shots. Use --only <id>, e.g. ws5_prop,ws5_impact.
  ...['boot', 'menu', 'pause', 'settings', 'minimap', 'park', 'gallery', 'skills', 'journal', 'costumes',
    'prop', 'impact', 'settle', 'debris', 'windup', 'hit', 'day_hit', 'swoosh', 'creator'].map(job => ({ id: 'ws5_' + job, job, note: 'WS5 / ' + job })),
  ...Object.entries({ awakening: 10, rush: 2, wallrun: 4.6, waterrun: 5.5, phase: 4.9, lightning: 7,
    tornado: 3, clones: 3, rewind: 5.5, vision: 3, brawl: 5.4, boss_overload: 2.5, boss_frostbite: 4.5,
    rescue: 4.4, drift: 1.8, finale: 2 }).map(([cine, sec]) => ({ id: 'ws5_' + cine, job: 'cine', cine, sec, note: cine + ' at ' + sec + ' s' })),
  { id: 'ws5_wallrun_roof', job: 'cine', cine: 'wallrun', sec: 10.15, note: 'wallrun rooftop crossing at 10.15 s' },
  { id: 'ws5_finale_roof', job: 'cine', cine: 'finale', sec: 7.75, note: 'finale rooftop crossing at 7.75 s' },
];

// WS5 shots use real menus, camera paths, collisions and damage events. No overlays added for review.
async function ws5Shot(p, sc, file) {
  if (sc.job === 'boot') {
    // Use the built page before any script runs. No recreated loading UI.
    const loading = await p.context().browser().newPage({ viewport: p.viewportSize(), javaScriptEnabled: false });
    try {
      await loading.goto(p.url());
      await loading.locator('#boot').waitFor({ state: 'visible', timeout: 5000 });
      await loading.screenshot({ path: file, type: 'jpeg', quality: 90 });
    } finally { await loading.close(); }
    return;
  }
  await p.evaluate(sc => {
    const { Game, G, UI, Player: P, World, Foes, City, Cinema, Cam, T, Bricks, FX } = GAME;
    const V = T.Vector3, tick = n => { for (let i = 0; i < n; i++) Game.tick(1 / 60); };
    if (Cinema.active) Cinema.stop(true);
    UI.closePanels(false); UI.cinema(false); UI.bars.style.display = ''; UI.hideMenu(); UI.click.classList.add('hidden');
    document.getElementById('ui').style.display = ''; UI.banner.classList.add('hidden');
    if (G.interior) World.exitInterior();
    Foes.clear(); Bricks.clear(); Cam.override = Cam.lookOverride = null;
    G.state = 'play'; World.stormLock = false; World.setTime(15); World.setWeather(0, true);
    P.locked = false; P.teleport(new V(60, 0, 112), 0); Cam.yaw = 0; UI.showHud(true);
    const job = sc.job;
    if (job === 'menu') { Game.menu(); tick(2); }
    else if (job === 'cine') {
      UI.bars.style.display = 'block'; void UI.bars.offsetHeight;
      if (!Cinema.play(sc.cine)) throw Error('Cannot stage ' + sc.cine);
      tick(Math.round(sc.sec * 60));
    } else {
      G.prog.flags.suit = true; P.setHero(true, true); P.rebuild();
      if (job === 'minimap' || job === 'park') {
        P.teleport(job === 'park' ? new V(85, 0, -685) : new V(60, 0, 112), 0.44); Cam.yaw = 0.44;
        GAME.Settings.uiScale = 1.6; GAME.Access.apply();
      }
      tick(40);
      if (['prop', 'impact', 'settle', 'debris'].includes(job)) {
        const prop = City.props.filter(b => b.kind === 'news' && b.y < 1).sort((a,b) => Math.hypot(a.x,a.z) - Math.hypot(b.x,b.z))[0];
        const { x, y, z } = prop;
        // Reset the selected prop between samples, just as its respawn timer does.
        prop.alive = prop.mesh.visible = true; prop.col.dead = false;
        const side = Math.abs(x - Math.round(x / 120) * 120) < 15, dir = new V(side ? Math.sign(Math.round(x / 120) * 120 - x) : 0, 0, side ? 0 : Math.sign(Math.round(z / 120) * 120 - z));
        const across = new V(dir.z, 0, -dir.x), at = (d, h, a) => new V(x, y + h, z).addScaledVector(dir, d).addScaledVector(across, a);
        P.teleport(at(0.55, 0, -1.35), Math.atan2(dir.x + 2 * across.x, dir.z + 2 * across.z));
        Cam.override = { pos: at(3.55, 1.32, 0.92), look: at(0, 0.93, -0.46) }; tick(8);
        if (job !== 'prop') { World.breakProp(prop, P.pos); tick(job === 'impact' ? 9 : 104); }
        if (job === 'debris') {
          // Frame an actual resting piece near the news box. No rescaling,
          // re-lighting or repositioning of the randomly scattered pieces.
          const matrix = new T.Matrix4(), piece = new V(), look = new V();
          let closest = Infinity;
          for (let i = 0; i < Bricks.mesh.count; i++) {
            Bricks.mesh.getMatrixAt(i,matrix); piece.setFromMatrixPosition(matrix);
            const distance = Math.hypot(piece.x - x, piece.y - y, piece.z - z);
            if (distance < closest) { closest = distance; look.copy(piece); }
          }
          if (!Number.isFinite(closest)) throw Error('Missing resting debris');
          const pos = look.clone().addScaledVector(dir,.7).addScaledVector(across,.29); pos.y += .39;
          Cam.override = { pos, look }; Cam.update(1/60,P);
        }
      } else if (job === 'windup' || job === 'hit' || job === 'day_hit') {
        const day = job === 'day_hit'; World.setTime(day ? 13 : 19.5);
        const z = day ? 87 : 119; P.teleport(new V(60, 0, z), 0); Cam.yaw = 0;
        const lead = Foes.spawn('thug', new V(61.2, 0, z - 1.32), {});
        if (job === 'windup') lead.cd = 0;
        Foes.spawn('enhanced', new V(58.5, 0, z - 1.8), {});
        Foes.spawn('merc', new V(62.4, 0, z - 3.8), {});
        tick(14); if (job !== 'windup') { P.attack(P.stats(), true); tick(17); }
      } else if (job === 'creator') {
        UI.openCreator('suit', () => {}); tick(18);
      } else if (job === 'swoosh') {
        P.teleport(new V(47, 0, 120), 0); Cam.yaw = 0;
        for (let i = 0; i < 21; i++) {
          P.vel.set(38, 0, -3); P.pos.addScaledVector(P.vel, 1/60); P.speed = 38; P.speedN = 0.88;
          P.updateModel(1/60); P.updateEffects(1/60, P.stats()); World.update(1/60,G.camera,P); FX.update(1/60);
        }
        Cam.override = { pos: P.pos.clone().add(new V(1.8, 1.6, 5)), look: P.pos.clone().add(new V(-1, 1, 0)) };
        Cam.update(1/60, P); UI.update(1/60);
      } else if (job === 'pause') UI.showPause(true);
      else if (job === 'settings') { UI.showPause(true); UI.settingsMenu(() => UI.showPause(true)); }
      else if (job === 'gallery') Cinema.gallery(true);
      else if (job === 'skills') UI.openSkills();
      else if (job === 'journal') UI.openJournal();
      else if (job === 'costumes') UI.openCostumes();
    }
    UI.click.classList.add('hidden'); Game._pvOK = false; Game.render(1 / 60);
  }, sc);
  await p.waitForTimeout(sc.cine ? 850 : 300);
  const crop = ['minimap', 'park'].includes(sc.job);
  const clip = crop ? await p.locator('.mm-box').boundingBox() : undefined;
  if (clip) { clip.x-=7; clip.y-=7; clip.width+=14; clip.height+=18; }
  await p.screenshot({ path: file, type: 'jpeg', quality: 90, clip });
  if (crop) await p.evaluate(() => { GAME.Settings.uiScale = 1; GAME.Access.apply(); });
}

(async () => {
  const toy = arg('toy', '1') !== '0';
  const { b, p, errors } = await open(W, H);
  p.setDefaultTimeout(120000); // Large software-GL frames can stall the first layout.
  await startPlay(p);
  if (!toy) await p.evaluate(() => { GAME.Settings.toy = false; });
  if (arg('pre', '')) await p.evaluate(arg('pre', ''));
  const log = [];
  for (const sc of SCENES) {
    if (ONLY.length && !ONLY.includes(sc.id)) continue;
    if (sc.job) {
      await ws5Shot(p, sc, path.join(OUT, sc.id + '.jpg'));
      log.push(sc.id + ' — ' + sc.note); console.log('captured', sc.id); continue;
    }
    await p.evaluate((sc) => {
      const g = GAME, V = g.T.Vector3, P = g.Player; const $ = (id) => document.getElementById(id);
      if (g.Cinema && g.Cinema.active) g.Cinema.stop(true); g.UI.banner && g.UI.banner.classList.add('hidden'); g.UI.cinema && g.UI.cinema(false); if (g.UI.bars) g.UI.bars.style.display = 'none'; /* story letterbox can start after the first ticks */ g.G.state = 'play'; g.UI.closePanels && g.UI.closePanels(false); if (g.G.interior) g.World.exitInterior(); g.Cam.override = null; g.Cam.lookOverride = null; g.Foes.clear(); g.Bricks.clear && g.Bricks.clear();
      P.setHero(!sc.civ, true); g.World.setTime(sc.hour); g.World.setWeather(sc.w, true); g.Settings.view = 'third';
      if (sc.interior) g.World.enterInterior(sc.interior); else P.teleport(new V(sc.x, 0, sc.z), sc.yaw); g.Cam.yaw = P.yaw; g.Game._pvOK = false; /* camera cut: no motion-blur smear between unrelated scenes */
      document.getElementById('ui').style.display = sc.hud ? '' : 'none'; if (sc.hud) g.UI.showHud(true);
      if (g.UI.click) g.UI.click.classList.add('hidden'); /* the pointer-lock prompt is a headless artefact here; a real player sees it only until the first click */
    }, sc);
    await p.evaluate((n) => { for (let i = 0; i < n; i++) GAME.Game.tick(1 / 60); }, sc.settle || 90);
    if (sc.combat) await p.evaluate(() => { const g = GAME, V = g.T.Vector3, P = g.Player; const ty = ['merc', 'merc', 'shield', 'thug', 'enhanced']; ty.forEach((t, i) => { const a = P.yaw + (i - 2) * 0.55; g.Foes.spawn(t, new V(P.pos.x + Math.sin(a) * 6, P.pos.y, P.pos.z + Math.cos(a) * 6), {}); }); for (let i = 0; i < 70; i++) { if (i === 30) g.Input && (g.Input.pressedKeys = g.Input.pressedKeys || {}); g.Game.tick(1 / 60); } });
    // Bricks.burst takes (position, colour, count).
    if (sc.smash) await p.evaluate(() => { const g = GAME, P = g.Player; if (g.Bricks.burst) g.Bricks.burst(P.pos.clone().add(new g.T.Vector3(Math.sin(P.yaw) * 4, 1, Math.cos(P.yaw) * 4)), 0xd0302a, 36); else if (g.Bricks.spawn) g.Bricks.spawn(P.pos.clone(), 40); for (let i = 0; i < 20; i++) g.Game.tick(1 / 60); });
    if (sc.cam) await p.evaluate((cam) => { const g = GAME, V = g.T.Vector3, P = g.Player; const f = new V(Math.sin(P.yaw), 0, Math.cos(P.yaw)), s = new V(f.z, 0, -f.x); const c = P.pos.clone(); const look = c.clone().add(new V(0, 1.05, 0)); let pos;
      if (cam === 'front') pos = c.clone().add(f.clone().multiplyScalar(2.3)).add(new V(0, 1.25, 0)); else if (cam === 'side') pos = c.clone().add(s.clone().multiplyScalar(2.3)).add(new V(0, 1.2, 0)); else if (cam === 'close') { pos = c.clone().add(f.clone().multiplyScalar(1.15)).add(s.clone().multiplyScalar(0.55)).add(new V(0, 1.45, 0)); look.copy(c).add(new V(0, 1.3, 0)); } else if (cam === 'back') pos = c.clone().add(f.clone().multiplyScalar(-2.3)).add(new V(0, 1.3, 0));
      else { pos = c.clone().add(new V(0, 70, 0)).add(f.clone().multiplyScalar(-90)); look.copy(c).add(f.clone().multiplyScalar(60)); }
      g.Cam.override = { pos, look }; for (let i = 0; i < 8; i++) g.Game.tick(1 / 60); P.hum.group.visible = true; g.Game.render(1 / 60); }, sc.cam);
    else await p.evaluate(() => GAME.Game.render(1 / 60));
    const f = path.join(OUT, sc.id + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 90 }); log.push(sc.id + ' — ' + sc.note);
    console.log('captured', sc.id);
  }
  fs.writeFileSync(path.join(OUT, 'SCENES.txt'), `${W}x${H}, toy=${toy}\n` + log.join('\n') + '\n');
  console.log('page errors:', errors.length ? [...new Set(errors)].slice(0, 3) : 0); await b.close();
})();
