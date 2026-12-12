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
  // WS3 lighting — same street and exposure across all times and weather.
  ...[7, 12, 17, 19, 22].flatMap(hour => ['clear', 'overcast', 'rain'].map((weather, w) => ({
    id: 'lighting_' + String(hour).padStart(2, '0') + '_' + weather, x: 91, z: 116, yaw: -1.40,
    hour, w, hud: false, note: 'Plaza crossing, ' + hour + ':00, ' + weather,
  }))),
  { id: 'lighting_shore', x: -60, z: -689, yaw: 0, hour: 9, w: 0, hud: false, note: 'Central Park lake from the south shore' },
  { id: 'lighting_fountain', x: 60, z: 47.5, yaw: Math.PI, hour: 16, w: 0, hud: false, note: 'Founders Plaza fountain, near the basin' },
];

(async () => {
  const toy = arg('toy', '1') !== '0';
  const { b, p, errors } = await open(W, H); await startPlay(p);
  if (!toy) await p.evaluate(() => { GAME.Settings.toy = false; });
  if (arg('pre', '')) await p.evaluate(arg('pre', ''));
  const log = [];
  for (const sc of SCENES) {
    if (ONLY.length && !ONLY.includes(sc.id)) continue;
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
    if (sc.smash) await p.evaluate(() => { const g = GAME, P = g.Player; if (g.Bricks.burst) g.Bricks.burst(P.pos.clone().add(new g.T.Vector3(Math.sin(P.yaw) * 4, 1, Math.cos(P.yaw) * 4)), 1.4, 0xd0302a); else if (g.Bricks.spawn) g.Bricks.spawn(P.pos.clone(), 40); for (let i = 0; i < 20; i++) g.Game.tick(1 / 60); });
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
