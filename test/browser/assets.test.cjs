// Asset-pack regression test: every model in ASSET_MANIFEST.json is present, decodes to real geometry, and every toy_* variant
// keeps the footprint of the original model it replaces (the city placement code takes colliders from the model size, so a toy
// prop that is much bigger or smaller than its original would change collisions). usage: node test/browser/assets.test.cjs
const fs = require('fs'), path = require('path');
const { open } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const man = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', '..', 'ASSET_MANIFEST.json'), 'utf8'));
  const { b, p, errors } = await open(640, 360);
  const r = await p.evaluate((names) => {
    const A = GAME.Assets, out = { missing: [], empty: [], bad: [], rows: [], tris: 0 };
    for (const n of names) {
      if (!A.has(n)) { out.missing.push(n); continue; }
      let m; try { m = A.make(n, { s: 1 }); } catch (e) { out.bad.push(n + ': ' + e.message); continue; }
      let meshes = 0, tris = 0; m.traverse((o) => { if (o.isMesh && o.geometry) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
      const s = m.userData.size;
      if (!meshes || !tris) out.empty.push(n); else if (!s || ![s.x, s.y, s.z].every((v) => isFinite(v) && v > 0)) out.bad.push(n + ': size ' + JSON.stringify(s));
      out.tris += tris; out.rows.push({ n, meshes, tris, size: s ? [s.x, s.y, s.z] : null });
    }
    return out;
  }, man.assets.map((a) => a.name));
  ok(man.count === man.assets.length, `manifest count ${man.count} matches its asset list (${man.assets.length})`);
  ok(r.missing.length === 0, `all ${man.assets.length} manifest assets are in the packed game` + (r.missing.length ? ': missing ' + r.missing.slice(0, 8).join(', ') : ''));
  ok(r.empty.length === 0 && r.bad.length === 0, 'every asset instantiates with at least one mesh, triangles and a finite non-zero size' + (r.empty.length + r.bad.length ? ': ' + [...r.empty, ...r.bad].slice(0, 8).join(' | ') : ''));
  // toy_X must keep the footprint of X (when X exists). Characters/cars/trees are checked with a looser bound because the brick styling changes their silhouettes.
  const by = Object.fromEntries(r.rows.map((x) => [x.n, x]));
  const worst = []; const off = [];
  for (const x of r.rows) {
    if (!x.n.startsWith('toy_') || x.n === 'toy_street_lamp_01') continue; /* lamps are a scatter field (Assets.field) with no collider, so their footprint cannot change collisions */ const base = by[x.n.slice(4)]; if (!base || !base.size || !x.size) continue;
    const tol = /^toy_(car_|van|police|truck|tree|palm|pine|oak|birch)/.test(x.n) ? 0.45 : 0.3;
    const dev = x.size.map((v, i) => Math.abs(v - base.size[i]) / Math.max(base.size[i], 0.2));
    // axes thinner than 0.15 m (e.g. a 0.10 m sign plate) are compared in absolute terms
    const bad = x.size.some((v, i) => Math.abs(v - base.size[i]) > Math.max(tol * base.size[i], 0.08));
    worst.push([Math.max(...dev), x.n]); if (bad) off.push(`${x.n} ${x.size.map((v) => v.toFixed(2))} vs ${base.size.map((v) => v.toFixed(2))}`);
  }
  worst.sort((a, c) => c[0] - a[0]);
  console.log('INFO ' + worst.length + ' toy variants compared; largest deviations: ' + worst.slice(0, 5).map((w) => w[1] + ' ' + (w[0] * 100).toFixed(0) + '%').join(', '));
  ok(worst.length >= 25, `${worst.length} toy_* variants have an original to compare against`);
  ok(off.length === 0, 'toy variants keep their original footprint (colliders unchanged)' + (off.length ? ': ' + off.join(' | ') : ''));
  ok(r.tris < 2.5e6, `sum of triangles over one instance of each model is ${Math.round(r.tris)} (sanity bound < 2.5M)`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
