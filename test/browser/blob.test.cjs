// Contact-shadow blobs under toy figures: they exist only while shadow maps are off (Low preset / performance lighting), share one material,
// stay flat and on the ground while a figure is airborne, vanish when it is high above the ground, never leak into ghosts or dispose the shared
// geometry. usage: node test/browser/blob.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(640, 360); await startPlay(p);
  await p.evaluate(() => { const g = GAME; g.World.setTime(12); g.Player.teleport(new g.T.Vector3(122, 0, 40), 0); g.Game.render(1 / 60); for (let k = 0; k < 60; k++) g.Game.tick(1 / 60); });
  const blobs = () => p.evaluate(() => { const g = GAME; const l = []; g.Game.scene.traverse((o) => { if (o.userData && o.userData.isBlob) l.push(o); });
    return { n: l.length, mats: new Set(l.map((o) => o.material.uuid)).size, geos: new Set(l.map((o) => o.geometry.uuid)).size, shown: l.filter((o) => o.visible && o.material.visible).length, parentsAreFigures: l.every((o) => o.parent && o.parent.parent === g.Game.scene || o.parent), onScene: l.filter((o) => o.parent === g.Game.scene).length }; });
  await p.evaluate(() => { const g = GAME; g.Settings.perfLight = false; g.Settings.shadows = true; g.Game.applyQuality(); for (let k = 0; k < 5; k++) g.Game.tick(1 / 60); });
  let s = await blobs(); ok(s.n >= 2, `toy figures carry a blob (${s.n} in the scene)`); ok(s.mats === 1 && s.geos === 1, 'all blobs share one material and one geometry'); ok(s.onScene === 0, 'blobs hang under figure roots, not directly in the scene');
  { const op = await p.evaluate(() => { let m = null; GAME.Game.scene.traverse((o) => { if (!m && o.userData && o.userData.isBlob) m = o.material; }); return m.opacity; }); ok(s.shown === s.n && s.n > 0 && op > 0.3 && op < 0.7, `shadow maps on: blobs stay as faint contact shading (${s.shown}/${s.n} drawn, opacity ${op})`); }
  await p.evaluate(() => { const g = GAME; g.Settings.perfLight = true; g.Settings.shadows = false; g.Game.applyQuality(); for (let k = 0; k < 5; k++) g.Game.tick(1 / 60); });
  s = await blobs(); ok(s.shown === s.n && s.n > 0, `shadow maps off (performance lighting): all ${s.n} blobs are drawn`);
  const mat = await p.evaluate(() => { let m = null; GAME.Game.scene.traverse((o) => { if (!m && o.userData && o.userData.isBlob) m = o.material; }); return { tr: m.transparent, op: m.opacity, dw: m.depthWrite, alpha: m.map && m.map.image.getContext('2d').getImageData(32, 32, 1, 1).data[3], edge: m.map && m.map.image.getContext('2d').getImageData(1, 1, 1, 1).data[3] }; });
  ok(mat.tr && mat.op === 1 && !mat.dw && mat.alpha > 100 && mat.edge === 0, `blob material is soft and translucent (transparent=${mat.tr}, opacity=${mat.op}, centre alpha ${mat.alpha}, edge alpha ${mat.edge})`);
  // player phase toggling edits every material under the figure: it must not touch the shared blob material
  await p.evaluate(() => { const g = GAME; g.Player.phaseT = 0.5; for (let k = 0; k < 3; k++) g.Game.tick(1 / 60); g.Player.phaseT = 0; for (let k = 0; k < 3; k++) g.Game.tick(1 / 60); });
  const mat2 = await p.evaluate(() => { let m = null; GAME.Game.scene.traverse((o) => { if (!m && o.userData && o.userData.isBlob) m = o.material; }); return { tr: m.transparent, op: m.opacity }; });
  ok(mat2.tr && mat2.op === 1, 'phase-through effect leaves the shared blob material alone');
  // airborne player: blob stays near the last ground height, flat, then disappears when far above it
  const air = await p.evaluate(() => { const g = GAME, P = g.Player; const hb = () => { const l = []; P.hum.group.traverse((o) => { if (o.userData && o.userData.isBlob) l.push(o); }); return l[0]; };
    for (let k = 0; k < 10; k++) g.Game.tick(1 / 60); const ground = P.pos.y; P.vel.y = 9; const out = []; for (let k = 0; k < 20; k++) { g.Game.tick(1 / 60); const b = hb(); const w = b.getWorldPosition(new g.T.Vector3()); const n = new g.T.Vector3(0, 1, 0).applyQuaternion(b.getWorldQuaternion(new g.T.Quaternion()));
      out.push({ rise: +(P.pos.y - ground).toFixed(2), by: +(w.y - ground).toFixed(2), up: +n.y.toFixed(3), vis: b.visible }); } return out; });
  const rising = air.filter((a) => a.rise > 0.5); const worstY = Math.max(...rising.map((a) => Math.abs(a.by - 0.07))), flat = Math.min(...air.map((a) => a.up));
  ok(rising.length > 3 && worstY < 0.06, `airborne: blob stays on the ground (${rising.length} samples, worst offset ${worstY.toFixed(3)} m from ground+0.07)`); ok(flat > 0.99, `airborne: blob stays horizontal (min up-vector y ${flat})`);
  const high = await p.evaluate(() => { const g = GAME, P = g.Player; for (let k = 0; k < 120; k++) g.Game.tick(1 / 60); P.pos.y += 40; P.vel.set(0, 0, 0); P.grounded = false; g.Game.tick(1 / 60); const l = []; P.hum.group.traverse((o) => { if (o.userData && o.userData.isBlob) l.push(o); }); return { vis: l[0].visible, drop: P.hum.blobDrop }; });
  ok(!high.vis && high.drop > 6, `far above the ground (${high.drop.toFixed(1)} m) the blob is hidden`);
  // ghosts (afterimages) are clones of the figure: they must not carry a blob; disposing a figure must keep the shared blob geometry alive
  const gh = await p.evaluate(() => { const g = GAME; const gst = g.Char.ghost(g.Player.hum, 0x66ccff, 0.5); let n = 0; gst.traverse((o) => { if (o.userData && o.userData.isBlob) n++; }); const e = g.Foes.spawn('thug', g.Player.pos.clone().add(new g.T.Vector3(3, 0, 0))); g.Game.render(1 / 60); const geo = (() => { let q = null; e.mesh.traverse((o) => { if (o.userData && o.userData.isBlob) q = o.geometry; }); return q; })(); const before = g.Game.renderer.info.memory.geometries; g.Foes.remove && g.Foes.remove(e); g.Char.disposeFigure(e.mesh); g.Game.scene.remove(e.mesh); g.Game.render(1 / 60); const attrOk = !!geo.attributes.position; return { n, attrOk, before, after: g.Game.renderer.info.memory.geometries }; });
  ok(gh.n === 0, 'afterimage ghosts carry no blob'); ok(gh.attrOk && gh.after <= gh.before, `disposing a figure keeps the shared blob geometry (geometries ${gh.before} -> ${gh.after})`);
  // back to shadow maps on -> hidden again
  await p.evaluate(() => { const g = GAME; g.Settings.perfLight = false; g.Settings.shadows = true; g.Game.applyQuality(); });
  s = await blobs(); { const op = await p.evaluate(() => { let m = null; GAME.Game.scene.traverse((o) => { if (!m && o.userData && o.userData.isBlob) m = o.material; }); return m.opacity; }); ok(s.shown > 0 && s.shown >= s.n - 1 /* the player is still 40 m up from the airborne check: its blob is hidden by design */ && op > 0.3 && op < 0.7, `switching shadow maps back on drops the blobs to faint contact shading (${s.shown}/${s.n} drawn, opacity ${op})`); }
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
