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

// each scene: where (x,z), facing yaw (rad; world forward = (-sin yaw, -cos yaw)), hour, weather (0 clear 1 overcast 2 rain ...), hud on/off, extra setup run in the page, optional camera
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
  // WS1 — figures. Force only the test fixture's unlock flag, never the story progression.
  ...['front','side','back','close'].map(cam => ({
    id: 'hero_suit_' + (cam === 'close' ? 'closeup' : cam), x: 60, z: 112, yaw: Math.PI,
    hour: 12, w: 0, hud: false, suit: true, cam, note: 'Unlocked default suit, ' + cam,
  })),
  { id: 'hero_guard', x: 60, z: 112, yaw: Math.PI, hour: 14, w: 0, hud: false, cam: 'front', suit: true, guard: true, note: 'Idle guard with an aware enemy nearby' },
  { id: 'hero_distance', x: 60, z: 112, yaw: Math.PI, hour: 12, w: 0, hud: false, cam: 'distance', suit: true, note: 'Suit silhouette from eight metres away' },
  ...['street_a','street_b','uniforms','foes','stride','accessories'].map((lineup,i) => ({
    id: 'ws1_' + lineup, x: 60, z: 112, yaw: Math.PI, hour: 13, w: 0, hud: false, lineup, start: i*6,
    note: ['Street looks 1–6','Street looks 7–12','Police, medic, builder, chef, courier, business',
      'Enemy gear and shield','Walk, run and sprint at fixed points in the stride',
      'Courier pack, Retro Band cape, armored suit and watch'][i],
  })),
  ...['hair','masks','faces'].map((inspect,i) => ({
    id: 'ws1_' + inspect, x: 60, z: 112, yaw: 0, hour: 12, w: 0, hud: false, inspect, settle: 1,
    note: ['Creator heads, 8 styles front/back/top','Creator masks, 6 options front/side/back/top',
      'Creator faces, 5 expressions by 7 skin tones'][i],
  })),
  // WS4 environment — additional checks from the original alley, landmark approaches and rooms.
  { id: 'ws4_living', x: 0, z: 0, yaw: 0, cam: [6001.1, 2.05, 3.23, 5995.1, 1.55, -0.79], hour: 12, w: 0, hud: false, interior: 'apartment', note: 'Apartment, fixed view of the living area' },
  { id: 'ws4_workshop', x: 0, z: 0, yaw: 0, cam: [6202.1, 2.08, 10.1, 6208.4, 2.04, 3.1], hour: 12, w: 0, hud: false, interior: 'nexus', note: 'Warehouse, fixed view of the suit and workbench' },
  { id: 'ws4_alley', x: -1020, z: 920, yaw: Math.PI, hour: 16, w: 1, hud: true, note: 'Foundry Row, original alley' },
  { id: 'ws4_clock', x: -660, z: -131, yaw: 0, cam: [-647, 5, -114, -660, 33, -180], hour: 17, w: 0, hud: false, note: 'Old Meridian clock' },
  { id: 'ws4_horizon', x: 606, z: -534, yaw: -1.57, cam: [596, 3, -526, 627, 7, -541], hour: 17, w: 0, hud: false, note: 'Horizon west entrance' },
  { id: 'ws4_engine', x: 540, z: -729, yaw: 0, cam: [550, 5, -726, 540, 10, -780], hour: 19, w: 0, hud: false, note: 'Engine ruins' },
  { id: 'ws4_lab', x: 660, z: -251, yaw: 0, cam: [665, 3, -245, 660, 4, -262], hour: 14, w: 0, hud: false, note: 'Sub-lab gates' },
  // WS5 · additional gameplay, menu and director shots. Use --only <id>, e.g. ws5_prop,ws5_impact.
  ...['boot', 'menu', 'pause', 'settings', 'minimap', 'park', 'gallery', 'skills', 'journal', 'costumes',
    'prop', 'impact', 'settle', 'debris', 'windup', 'hit', 'day_hit', 'swoosh', 'creator'].map(job => ({ id: 'ws5_' + job, job, note: 'WS5 / ' + job })),
  ...Object.entries({ awakening: 10, rush: 2, wallrun: 4.6, waterrun: 5.5, phase: 4.9, lightning: 7,
    tornado: 3, clones: 3, rewind: 5.5, vision: 3, brawl: 5.4, boss_overload: 2.5, boss_frostbite: 4.5,
    rescue: 4.4, drift: 1.8, finale: 2 }).map(([cine, sec]) => ({ id: 'ws5_' + cine, job: 'cine', cine, sec, note: cine + ' at ' + sec + ' s' })),
  { id: 'ws5_wallrun_roof', job: 'cine', cine: 'wallrun', sec: 10.15, note: 'wallrun rooftop crossing at 10.15 s' },
  { id: 'ws5_finale_roof', job: 'cine', cine: 'finale', sec: 7.75, note: 'finale rooftop crossing at 7.75 s' },
  // WS3 lighting — same street and exposure across all times and weather.
  ...[7, 12, 17, 19, 22].flatMap(hour => ['clear', 'overcast', 'rain'].map((weather, w) => ({
    id: 'lighting_' + String(hour).padStart(2, '0') + '_' + weather, x: 91, z: 116, yaw: -1.40,
    hour, w, hud: false, note: 'Plaza crossing, ' + hour + ':00, ' + weather,
  }))),
  { id: 'lighting_shore', x: -60, z: -689, yaw: 0, hour: 9, w: 0, hud: false, note: 'Central Park lake from the south shore' },
  { id: 'lighting_fountain', x: 60, z: 47.5, yaw: Math.PI, hour: 16, w: 0, hud: false, note: 'Founders Plaza fountain, near the basin' },
  // WS2 — fixed eye and target in world metres, independent of player height and yaw.
  { id: 'ws2_asphalt', x: 42, z: 116, yaw: 0, hour: 12, w: 0, hud: false, cam: [45.84, 2.04, 115.85, 48, 0.04, 115.25], note: 'Asphalt, service cover and dashed paint at 3 m' },
  { id: 'ws2_facade', x: 30, z: -128, yaw: Math.PI, hour: 14, w: 0, hud: false, cam: [30.5, 5.8, -133.117, 33.5, 5.8, -138.313], note: 'Brick, trim and glazing at 6 m' },
  { id: 'ws2_kerb', x: 37, z: 111, yaw: 0, hour: 14, w: 0, hud: false, cam: [40.6, 1.74, 110.08, 42, 0.09, 108], note: 'Paving, kerb and drain at 3 m' },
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
  const log = [], stats = {}, measure = process.argv.includes('--stats');
  const originalSuit = await p.evaluate(() => GAME.G.prog.flags.suit);
  for (const sc of SCENES) {
    if (ONLY.length && !ONLY.includes(sc.id)) continue;
    if (sc.job) {
      await ws5Shot(p, sc, path.join(OUT, sc.id + '.jpg'));
      log.push(sc.id + ' — ' + sc.note); console.log('captured', sc.id); continue;
    }
    await p.evaluate((sc) => {
      const g = GAME, V = g.T.Vector3, P = g.Player; const $ = (id) => document.getElementById(id);
      if (g.Cinema && g.Cinema.active) g.Cinema.stop(true); g.UI.banner && g.UI.banner.classList.add('hidden'); g.UI.cinema && g.UI.cinema(false); if (g.UI.bars) g.UI.bars.style.display = 'none'; /* story letterbox can start after the first ticks */ g.G.state = 'play'; g.UI.closePanels && g.UI.closePanels(false); if (g.G.interior) g.World.exitInterior(); g.Cam.override = null; g.Cam.lookOverride = null; g.Foes.clear(); g.Bricks.clear && g.Bricks.clear();
      if (sc.suit) g.G.prog.flags.suit = 1;
      P.setHero(!sc.civ, true);
      if (sc.suit && !P.hum.hero) P.rebuild();
      if (P.hum.toy) P.hum.a.phase = 0;
      g.World.setTime(sc.hour); g.World.setWeather(sc.w, true); g.Settings.view = 'third';
      if (sc.interior) g.World.enterInterior(sc.interior); else {
        // Keep portrait backgrounds constant after correcting the toy rig's world-facing axis.
        const portrait = sc.cam && sc.cam !== 'aerial' && P.hum.toy;
        P.teleport(new V(sc.x, sc.y || 0, sc.z), sc.yaw + (portrait ? Math.PI : 0));
      } g.Cam.yaw = P.yaw; g.Game._pvOK = false; /* camera cut: no motion-blur smear between unrelated scenes */
      document.getElementById('ui').style.display = sc.hud ? '' : 'none'; if (sc.hud) g.UI.showHud(true);
      if (g.UI.click) g.UI.click.classList.add('hidden'); /* the pointer-lock prompt is a headless artefact here; a real player sees it only until the first click */
    }, sc);
    await p.evaluate((n) => { for (let i = 0; i < n; i++) GAME.Game.tick(1 / 60); }, sc.settle || 90);
    if (sc.guard) await p.evaluate(() => {
      const {Player:P, Foes, T} = GAME;
      const e = Foes.spawn('thug', P.pos.clone().add(new T.Vector3(5,0,2)), {aware:true});
      e.still = true;
    });
    if (sc.combat) await p.evaluate(() => {
      // Set up the encounter in front of the player. Stagger the distances so the
      // shield and the second row are visible beyond the player's shoulder.
      const { Player:P, Foes, Game, T } = GAME;
      const formation = [['merc',-.94,6], ['shield',-.71,7.4], ['merc',-.04,8], ['thug',.44,6.5], ['enhanced',1.09,7.5]];
      for (const [type, offset, distance] of formation) {
        const a = P.yaw + Math.PI + offset;
        Foes.spawn(type, P.pos.clone().add(new T.Vector3(Math.sin(a)*distance,0,Math.cos(a)*distance)),{});
      }
      for (let i=0; i<70; i++) Game.tick(1/60);
    });
    // Bricks.burst takes (position, colour, count).
    if (sc.smash) await p.evaluate(() => { const g = GAME, P = g.Player; if (g.Bricks.burst) g.Bricks.burst(P.pos.clone().add(new g.T.Vector3(Math.sin(P.yaw) * 4, 1, Math.cos(P.yaw) * 4)), 0xd0302a, 36); else if (g.Bricks.spawn) g.Bricks.spawn(P.pos.clone(), 40); for (let i = 0; i < 20; i++) g.Game.tick(1 / 60); });
    // WS1 — controlled lineup using the production rig, materials, poses and city renderer.
    if (sc.lineup) await p.evaluate(({lineup,start}) => {
      const {G, T, Cam, Player:P, NPCs, Foes, Char, Game} = GAME;
      const foes = ['shield','thug','merc','scientist','enhanced'];
      const props = lineup === 'accessories';
      const count = lineup === 'foes' ? foes.length : lineup === 'stride' ? 3 : props ? 4 : 6;
      const centre = P.pos.clone(), spacing = lineup === 'stride' ? 1.52 : lineup === 'foes' ? 1.36 : 1.22;
      centre.z -= 5; // Stay off the traffic lane.
      const cast = [];
      P.hum.group.visible = false;
      for (let i = 0; i < count; i++) {
        const pos = centre.clone(); pos.x += (i - (count-1)/2)*spacing;
        const skin = (i*3+start+1)%7;
        let h;
        if (lineup === 'foes') {
          if (i===0) pos.x += .24;
          h = Foes.spawn(foes[i],pos,{}).hum; h.a.fight = true;
        } else if (props) {
          const app = [{...NPCs.streetLook(16),height:.5,body:1}, {suit:3,mask:1},
            {suit:2,mask:3,boots:2,gloves:1}, {}][i];
          h = Char.build(app,{hero:i===1 || i===2,detail:true}); G.scene.add(h.group);
        } else if (lineup === 'stride') {
          h = Char.build(G.prog.app,{hero:true}); G.scene.add(h.group);
          h.a.mode = i ? 'run' : 'walk'; h.a.spd = [2,7,21][i]; h.a.spdN = [.08,.37,.78][i];
        } else {
          const look = NPCs.streetLook(start+i);
          Object.assign(look,{skin,face:i%5,gender:i%2?'f':'m',height:.5,body:i%3,facial:i===2?1:0,
            hairColor:['#3e2116','#a04722','#211521','#38231d','#865439','#2b1a10'][i]});
          h = NPCs.make(look).hum;
        }
        h.group.position.copy(pos); h.group.rotation.y = Math.PI + (lineup==='stride' ? -1.03 : (2-i)*.113);
        if (props) h.group.rotation.y = [-.58,.55,Math.PI-.57,Math.PI+.87][i];
        h.a.phase = i*.7;
        const speed = i ? Math.min(15,2.2 + h.a.spd*.55) : 1.2 + h.a.spd*.7;
        h.a.runPh = Math.PI * (1 - speed/3);
        for (let n=0; n<20; n++) Char.animate(h,1/60);
        cast.push(h);
      }
      const look = centre.clone().add(new T.Vector3(0,1,0));
      Cam.override = {pos: centre.clone().add(new T.Vector3(0,1.33,spacing*count*(lineup==='stride' ? .49 : .474))), look};
      Cam.update(0,P); Game._pvOK = false; Game.render(1/60);
      // Rendering is synchronous and the next scene must not inherit the lineup.
      if (lineup==='foes') Foes.clear();
      else for (const h of cast) { G.scene.remove(h.group); Char.disposeFigure(h.group); }
      P.hum.group.visible = true;
    }, sc);
    else if (sc.inspect) await p.evaluate((test) => {
      // Reuse the character creator's actual lights and head joints. This orthographic view
      // exposes every crown and seam without adding a test room or spawning extra NPCs.
      const {Game, G, T, Char} = GAME;
      const s = new T.Scene(), rows = test === 'faces' ? 5 : test === 'masks' ? 4 : 3;
      const cols = test === 'faces' ? 7 : test === 'masks' ? 6 : 8;
      s.background = new T.Color(0x354759);
      for (const c of Game.preview.scene.children) if (c.isLight) s.add(c.clone());
      const aspect = innerWidth / innerHeight, width = Math.max(cols*.68, rows*.69*aspect);
      const cam = new T.OrthographicCamera(-width/2,width/2,width/aspect/2,-width/aspect/2,.1,20);
      cam.position.z = 6;
      const figures = [];
      for (let row=0; row<rows; row++) for (let col=0; col<cols; col++) {
        const opts = test === 'faces' ? {face:row,skin:col,gender:col%2?'f':'m',hair:1}
          : test === 'hair' ? {hair:col,hairColor:'#6f412c',outfit:1} : {mask:col};
        const h = Char.build(opts,{hero:test==='masks',detail:true});
        const pivot = new T.Group(); pivot.add(h.head); h.head.position.set(0,-.21,0);
        const top = row===rows-1 && test!=='faces';
        pivot.position.set((col-(cols-1)/2)*width/cols, ((rows-1)/2-row)*width/aspect/rows, 0);
        pivot.rotation.set(top ? Math.PI/2 : .055, top || test==='faces' ? 0 : row===0 ? 0 :
          (row===1 && test==='masks' ? Math.PI/2 : Math.PI), 0);
        s.add(pivot); figures.push(h);
      }
      G.renderer.render(s,cam);
      for (const h of figures) { Char.disposeFigure(h.head); Char.disposeFigure(h.group); }
    }, sc.inspect);
    else if (sc.cam) await p.evaluate((cam) => { const g = GAME, V = g.T.Vector3, P = g.Player; const yaw = P.yaw + (P.hum.toy && cam !== 'aerial' ? P.hum.pelvis.rotation.y : 0);
      const f = new V(Math.sin(yaw), 0, Math.cos(yaw)), s = new V(f.z, 0, -f.x); const c = P.pos.clone(); const look = c.clone().add(new V(0, 1.05, 0)); let pos;
      if (Array.isArray(cam)) { pos = new V().fromArray(cam); look.fromArray(cam, 3); }
      else if (cam === 'distance') pos = look.clone().addScaledVector(f,8);
      else if (cam === 'front') pos = c.clone().add(f.clone().multiplyScalar(2.3)).add(new V(0, 1.25, 0)); else if (cam === 'side') pos = c.clone().add(s.clone().multiplyScalar(2.3)).add(new V(0, 1.2, 0)); else if (cam === 'close') { pos = c.clone().add(f.clone().multiplyScalar(1.15)).add(s.clone().multiplyScalar(0.55)).add(new V(0, 1.45, 0)); look.copy(c).add(new V(0, 1.3, 0)); } else if (cam === 'back') pos = c.clone().add(f.clone().multiplyScalar(-2.3)).add(new V(0, 1.3, 0));
      else { pos = c.clone().add(new V(0, 70, 0)).add(f.clone().multiplyScalar(-90)); look.copy(c).add(f.clone().multiplyScalar(60)); }
      g.Cam.override = { pos, look }; for (let i = 0; i < 8; i++) g.Game.tick(1 / 60); P.hum.group.visible = true; g.Game.render(1 / 60); }, sc.cam);
    else await p.evaluate(() => GAME.Game.render(1 / 60));
    // WS4 — full-frame draw-call / triangle sample (needs --stats); the composer resets the counters on each pass, so render once more with autoReset off.
    if (measure && !sc.lineup && !sc.inspect) {
      const sample = await p.evaluate(() => {
        const { Game, G, Player, Settings } = GAME;
        const info = Game.renderer.info, reset = info.autoReset;
        info.autoReset = false; info.reset();
        try {
          Game.render(1 / 60);
          const near = (a) => a.filter(o => o.pos.distanceTo(Player.pos) <= 30).length;
          return { quality: Settings.quality, lite: !!Game.perfLight, calls: info.render.calls, triangles: info.render.triangles,
            people: G.npcs.length, people30m: near(G.npcs), vehicles: G.cars.length, vehicles30m: near(G.cars) };
        } finally { info.autoReset = reset; }
      });
      stats[sc.id] = sample; fs.writeFileSync(path.join(OUT, 'STATS.json'), JSON.stringify(stats, null, 2) + '\n');
    }
    const f = path.join(OUT, sc.id + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 90, timeout: 120000 }); log.push(sc.id + ' — ' + sc.note);
    if (sc.suit && !originalSuit) await p.evaluate((value) => {
      if (value === undefined) delete GAME.G.prog.flags.suit;
      else GAME.G.prog.flags.suit = value;
      GAME.Player.rebuild();
    },originalSuit);
    console.log('captured', sc.id);
  }
  fs.writeFileSync(path.join(OUT, 'SCENES.txt'), `${W}x${H}, toy=${toy}\n` + log.join('\n') + '\n');
  console.log('page errors:', errors.length ? [...new Set(errors)].slice(0, 3) : 0); await b.close();
})();
