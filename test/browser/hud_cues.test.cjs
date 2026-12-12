// Checklist 25.8: important gameplay information must not rely on colour alone. Minimap markers differ by SHAPE (enemy diamond, point of interest hollow ring,
// mission waypoint disc with a dark core, own waypoint square) and the three HUD bars carry text labels. Software GL; inspects the 2D canvas calls and the DOM.
// This does not replace a review by colour-blind players. usage: node test/browser/hud_cues.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(1280, 720); await startPlay(p);
  // Draw the minimap once with a chosen set of markers and return the canvas path signatures (one per beginPath).
  const draw = (cfg) => p.evaluate((cfg) => {
    const g = GAME, ctx = g.UI.mm, G = g.G, P = g.Player.pos; G.state = 'play';
    const saved = { e: G.enemies, w: G.waypoints, u: G.userWP, pois: g.World.pois };
    G.enemies = cfg.enemy ? [{ pos: { x: P.x + 8, z: P.z + 6 }, ko: false, aware: true }] : [];
    G.waypoints = cfg.mission ? [{ pos: { x: P.x - 10, z: P.z + 4 }, color: '#ffd23a' }] : [];
    G.userWP = cfg.own ? { x: P.x + 4, z: P.z - 12 } : null;
    g.World.pois = cfg.poi ? { __t: { pos: { x: P.x + 12, z: P.z - 3 }, label: 't' } } : {};
    const groups = []; let cur = null; const ops = ['beginPath', 'moveTo', 'lineTo', 'closePath', 'arc', 'rect', 'fill', 'stroke']; const orig = {};
    for (const o of ops) { orig[o] = ctx[o]; ctx[o] = function (...a) { if (o === 'beginPath') { cur = []; groups.push(cur); } else if (cur) cur.push(o); return orig[o].apply(this, a); }; }
    try { g.UI.minimap(); } finally { for (const o of ops) ctx[o] = orig[o]; G.enemies = saved.e; G.waypoints = saved.w; G.userWP = saved.u; g.World.pois = saved.pois; }
    return groups.map((x) => x.join(','));
  }, cfg);
  const count = (sigs, s) => sigs.filter((x) => x === s).length;
  const base = await draw({});
  const enemy = await draw({ enemy: true }), own = await draw({ own: true }), mission = await draw({ mission: true }), poi = await draw({ poi: true });
  ok(base.length > 0, `minimap draws its frame (${base.length} paths without markers)`);
  ok(count(enemy, 'moveTo,lineTo,lineTo,lineTo,closePath,fill') === count(base, 'moveTo,lineTo,lineTo,lineTo,closePath,fill') + 1, 'an aware enemy adds one diamond (not just a red dot)');
  ok(count(own, 'rect,fill,stroke') === count(base, 'rect,fill,stroke') + 1, 'the own waypoint adds one outlined square');
  ok(count(mission, 'arc,fill') === count(base, 'arc,fill') + 2, 'a mission waypoint adds a disc plus a dark core (two filled arcs)');
  ok(count(poi, 'arc,stroke') === count(base, 'arc,stroke') + 1, 'a point of interest adds one hollow ring');
  ok(count(enemy, 'arc,fill') === count(base, 'arc,fill') && count(own, 'arc,fill') === count(base, 'arc,fill'), 'enemy and own-waypoint markers are not plain dots any more');
  const bars = await p.evaluate(() => [...document.querySelectorAll('#ui .hp-box .bar')].map((bar) => { const l = bar.querySelector('em.bl'); const fs = l ? parseFloat(getComputedStyle(l).fontSize) : 0; return { label: l ? l.textContent : '', fs }; }));
  ok(bars.length === 3 && bars.every((x) => x.label.length > 0), `health, energy and XP bars each carry a text label (${bars.map((x) => x.label).join(' / ')})`);
  ok(bars.every((x) => x.fs >= 11), `bar labels are at least 11 px (${bars.map((x) => x.fs).join(', ')})`);
  ok(new Set(bars.map((x) => x.label)).size === 3, 'bar labels are all different');
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
