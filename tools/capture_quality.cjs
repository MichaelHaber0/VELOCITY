// Repeatable in-game screenshot capture for the quality review (quality-review/). Loads the BUILT game (game/index.html) in headless Chromium with software GL and
// photographs a fixed list of scenes from fixed positions / times of day, so successive iterations can be compared like for like. The images come from the real game
// renderer (no offline renders). Software GL means colours/lighting are the real shader output but frame timing is meaningless.
// usage: node tools/capture_quality.cjs --out quality-review/baseline [--w 1920 --h 1080] [--only street_day,combat] [--toy 0] [--pre "GAME.World.envInt=1"]
//   --stats: write STATS.json for all passes of the measured frame (never compare FPS on software GL).
//   --pre: JS run once in the page after the game starts (for lighting/material experiments; the committed baseline never uses it)
const path = require('path'); const fs = require('fs');
const { open, startPlay } = require(path.join(__dirname, '..', 'test', 'browser', 'harness.cjs'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg('out', 'quality-review/iterations/tmp')); const W = +arg('w', 1920), H = +arg('h', 1080); const ONLY = arg('only', '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });

// each scene: where (x,z), facing yaw (rad; forward = (-sin yaw, -cos yaw)), hour, weather (0 clear 1 overcast 2 rain ...), hud on/off, extra setup run in the page, optional camera
const SCENES = [
  { id: 'street_day', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: true, note: 'Founders Plaza, hero, default third-person camera, noon' },
  { id: 'hero_front', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'front', note: 'hero close-up, front' },
  { id: 'hero_side', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'side', note: 'hero close-up, side' },
  { id: 'hero_back', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'back', note: 'hero close-up, back' },
  { id: 'hero_closeup', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'close', note: 'benchmark: hero three-quarter close-up (head to hips), noon' },
  { id: 'civilian_front', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'front', civ: true, note: 'civilian outfit close-up' },
  { id: 'crowd_street', x: 60, z: 40, yaw: Math.PI, hour: 15, w: 0, hud: true, settle: 240, note: 'street with NPCs and traffic, mid-afternoon' },
  { id: 'dusk_bank', x: 53, z: -7, yaw: -0.22, cam: [48, 3.6, -1, 60, 10, -42], hour: 18.6, w: 0, hud: true, note: 'bank exterior at dusk' },
  { id: 'night_rain', x: 60, z: 112, yaw: 0, hour: 22.2, w: 2, hud: true, note: 'plaza at night in rain' },
  { id: 'aerial_downtown', x: 60, z: 112, yaw: Math.PI, hour: 10, w: 0, hud: false, cam: [124, 324, 215, 42, 15, 18], note: 'aerial over downtown' },
  { id: 'park_lake', x: 75, z: -761, yaw: 1.21, cam: [80, 4.1, -758, 22, 1.3, -780], hour: 9, w: 0, hud: true, note: 'Central Park lake' },
  { id: 'docks', x: 270, y: 1, z: 1222, yaw: -1.57, cam: [258, 6.4, 1224, 311, 10, 1224], hour: 17, w: 0, hud: true, note: 'Harbor Docks' },
  { id: 'industrial', x: -1007, z: 961, yaw: 0.38, cam: [-1003, 3.2, 968, -1024, 9, 924], hour: 16, w: 1, hud: true, note: 'Foundry Row, overcast' },
  { id: 'combat', x: 60, z: 112, yaw: Math.PI, hour: 13, w: 0, hud: true, combat: true, settle: 70, note: 'fight against five enemies' },
  { id: 'interior_apartment', x: 0, z: 0, yaw: 0, hour: 12, w: 0, hud: true, interior: 'apartment', note: 'player apartment interior' },
  { id: 'interior_base', x: 0, z: 0, yaw: 0, hour: 12, w: 0, hud: true, interior: 'nexus', note: 'warehouse HQ interior' },
  { id: 'destruction', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: true, smash: true, settle: 20, note: 'brick destruction of street props' },
  // WS4 environment — additional checks from the original alley, landmark approaches and rooms.
  { id: 'ws4_living', x: 0, z: 0, yaw: 0, cam: [6001.1, 2.05, 3.23, 5995.1, 1.55, -0.79], hour: 12, w: 0, hud: false, interior: 'apartment', note: 'Apartment, fixed view of the living area' },
  { id: 'ws4_workshop', x: 0, z: 0, yaw: 0, cam: [6202.1, 2.08, 10.1, 6208.4, 2.04, 3.1], hour: 12, w: 0, hud: false, interior: 'nexus', note: 'Warehouse, fixed view of the suit and workbench' },
  { id: 'ws4_alley', x: -1020, z: 920, yaw: Math.PI, hour: 16, w: 1, hud: true, note: 'Foundry Row, original alley' },
  { id: 'ws4_clock', x: -660, z: -131, yaw: 0, cam: [-647, 5, -114, -660, 33, -180], hour: 17, w: 0, hud: false, note: 'Old Meridian clock' },
  { id: 'ws4_horizon', x: 606, z: -534, yaw: -1.57, cam: [596, 3, -526, 627, 7, -541], hour: 17, w: 0, hud: false, note: 'Horizon west entrance' },
  { id: 'ws4_engine', x: 540, z: -729, yaw: 0, cam: [550, 5, -726, 540, 10, -780], hour: 19, w: 0, hud: false, note: 'Engine ruins' },
  { id: 'ws4_lab', x: 660, z: -251, yaw: 0, cam: [665, 3, -245, 660, 4, -262], hour: 14, w: 0, hud: false, note: 'Sub-lab gates' },
];

(async () => {
  const toy = arg('toy', '1') !== '0';
  const { b, p, errors } = await open(W, H); await startPlay(p);
  if (!toy) await p.evaluate(() => { GAME.Settings.toy = false; });
  if (arg('pre', '')) await p.evaluate(arg('pre', ''));
  const log = [], stats = {}, measure = process.argv.includes('--stats');
  for (const sc of SCENES) {
    if (ONLY.length && !ONLY.includes(sc.id)) continue;
    await p.evaluate((sc) => {
      const g = GAME, V = g.T.Vector3, P = g.Player; const $ = (id) => document.getElementById(id);
      if (g.Cinema && g.Cinema.active) g.Cinema.stop(true); g.UI.banner && g.UI.banner.classList.add('hidden'); g.UI.cinema && g.UI.cinema(false); if (g.UI.bars) g.UI.bars.style.display = 'none'; /* story letterbox can start after the first ticks */ g.G.state = 'play'; g.UI.closePanels && g.UI.closePanels(false); if (g.G.interior) g.World.exitInterior(); g.Cam.override = null; g.Cam.lookOverride = null; g.Foes.clear(); g.Bricks.clear && g.Bricks.clear();
      P.setHero(!sc.civ, true); g.World.setTime(sc.hour); g.World.setWeather(sc.w, true); g.Settings.view = 'third';
      if (sc.interior) g.World.enterInterior(sc.interior); else P.teleport(new V(sc.x, sc.y || 0, sc.z), sc.yaw); g.Cam.yaw = P.yaw; g.Game._pvOK = false; /* camera cut: no motion-blur smear between unrelated scenes */
      document.getElementById('ui').style.display = sc.hud ? '' : 'none'; if (sc.hud) g.UI.showHud(true);
      if (g.UI.click) g.UI.click.classList.add('hidden'); /* the pointer-lock prompt is a headless artefact here; a real player sees it only until the first click */
    }, sc);
    await p.evaluate((n) => { for (let i = 0; i < n; i++) GAME.Game.tick(1 / 60); }, sc.settle || 90);
    if (sc.combat) await p.evaluate(() => { const g = GAME, V = g.T.Vector3, P = g.Player; const ty = ['merc', 'merc', 'shield', 'thug', 'enhanced']; ty.forEach((t, i) => { const a = P.yaw + (i - 2) * 0.55; g.Foes.spawn(t, new V(P.pos.x + Math.sin(a) * 6, P.pos.y, P.pos.z + Math.cos(a) * 6), {}); }); for (let i = 0; i < 70; i++) { if (i === 30) g.Input && (g.Input.pressedKeys = g.Input.pressedKeys || {}); g.Game.tick(1 / 60); } });
    if (sc.smash) await p.evaluate(() => { const g = GAME, P = g.Player; if (g.Bricks.burst) g.Bricks.burst(P.pos.clone().add(new g.T.Vector3(Math.sin(P.yaw) * 4, 1, Math.cos(P.yaw) * 4)), 1.4, 0xd0302a); else if (g.Bricks.spawn) g.Bricks.spawn(P.pos.clone(), 40); for (let i = 0; i < 20; i++) g.Game.tick(1 / 60); });
    if (sc.cam) await p.evaluate((cam) => { const g = GAME, V = g.T.Vector3, P = g.Player; const f = new V(Math.sin(P.yaw), 0, Math.cos(P.yaw)), s = new V(f.z, 0, -f.x); const c = P.pos.clone(); const look = c.clone().add(new V(0, 1.05, 0)); let pos;
      if (Array.isArray(cam)) { pos = new V().fromArray(cam); look.fromArray(cam, 3); }
      else if (cam === 'front') pos = c.clone().add(f.clone().multiplyScalar(2.3)).add(new V(0, 1.25, 0)); else if (cam === 'side') pos = c.clone().add(s.clone().multiplyScalar(2.3)).add(new V(0, 1.2, 0)); else if (cam === 'close') { pos = c.clone().add(f.clone().multiplyScalar(1.15)).add(s.clone().multiplyScalar(0.55)).add(new V(0, 1.45, 0)); look.copy(c).add(new V(0, 1.3, 0)); } else if (cam === 'back') pos = c.clone().add(f.clone().multiplyScalar(-2.3)).add(new V(0, 1.3, 0));
      else { pos = c.clone().add(new V(0, 70, 0)).add(f.clone().multiplyScalar(-90)); look.copy(c).add(f.clone().multiplyScalar(60)); }
      g.Cam.override = { pos, look }; for (let i = 0; i < 8; i++) g.Game.tick(1 / 60); P.hum.group.visible = true; }, sc.cam);
    const sample = await p.evaluate((measure) => {
      const { Game, G, Player, Settings } = GAME;
      if (!measure) return Game.render(1 / 60);
      // The composer normally resets the counters on each pass, leaving just the final quad.
      const info = Game.renderer.info, reset = info.autoReset;
      info.autoReset = false; info.reset();
      try {
        Game.render(1 / 60);
        const near = (a) => a.filter(o => o.pos.distanceTo(Player.pos) <= 30).length;
        return { quality: Settings.quality, lite: !!Game.perfLight, calls: info.render.calls, triangles: info.render.triangles,
          people: G.npcs.length, people30m: near(G.npcs), vehicles: G.cars.length, vehicles30m: near(G.cars) };
      } finally { info.autoReset = reset; }
    }, measure);
    if (measure) { stats[sc.id] = sample; fs.writeFileSync(path.join(OUT, 'STATS.json'), JSON.stringify(stats, null, 2) + '\n'); }
    const f = path.join(OUT, sc.id + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 90, timeout: 120000 }); log.push(sc.id + ' — ' + sc.note);
    console.log('captured', sc.id);
  }
  fs.writeFileSync(path.join(OUT, 'SCENES.txt'), `${W}x${H}, toy=${toy}\n` + log.join('\n') + '\n');
  console.log('page errors:', errors.length ? [...new Set(errors)].slice(0, 3) : 0); await b.close();
})();
