'use strict';
// ============================================================================
// INTERIORS + destructible props. Interiors live far from the city at x ~ 6000.
// ============================================================================
World.breakProp = function (p, from) {
  if (!p || !p.alive) return; p.alive = false; p.mesh.visible = false; if (p.col) p.col.dead = true; const pos = new V3(p.x, p.y + 0.6, p.z);
  const col = { barrel: 0x3a5f8a, bench: 0x6a4a2a, bin: 0x3a3a3e, crate2: 0x8a6a3a, cone: 0xff6a1a }[p.kind] || 0x777777; FX.debris(pos, col, 10); Snd.sfx('crash', 0.35); G.stats.props = (G.stats.props || 0) + 1;
  if (p.kind === 'barrel' && Math.random() < 0.5) { FX.explosion(pos, 0.7); FX.fireAt && FX.fireAt(pos, 0.8); for (const e of G.enemies) if (!e.ko && e.pos.distanceTo(pos) < 6) Foes.hurt(e, 28, 'explosion', pos, { knock: 8, stun: 0.8 }); if (Player.pos.distanceTo(pos) < 5) Player.hurt(10, pos, 'explosion', { knock: 8, cap: true }); for (const n of G.npcs) if (n.pos.distanceTo(pos) < 20) n.startle(pos); Rep.add(-0.3); }
  Timers.after(40, () => { p.alive = true; p.mesh.visible = true; if (p.col) p.col.dead = false; });
};
World.hitProps = function (pos, r, strong) { if (!City.props) return; for (const p of City.props) { if (!p.alive) continue; const dx = p.x - pos.x, dz = p.z - pos.z; if (dx * dx + dz * dz < r * r && Math.abs(p.y - pos.y) < 4) { World.breakProp(p, pos); } } };
World.damageWall = function (pos) { if (Math.random() < 0.5) { FX.debris(pos.clone().add(new V3(0, 1, 0)), 0x999999, 6); FX.addShake(0.2, pos); } };
World.lightningAt = function (pos) { for (const p of (City.props || [])) { if (p.alive && p.kind === 'barrel' && Math.hypot(p.x - pos.x, p.z - pos.z) < 3) World.breakProp(p, pos); } };

const IM = (c, r = 0.8, m = 0, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, o || {}));
const Interiors = {
  built: {}, active: null, items: [], idx: 0,
  specs: {
    apartment: { size: [18, 12, 4], floor: '#5a4a3a', wall: '#8a8478', accent: '#ff9a3a', label: 'Your Apartment', entry: [0, 4.5], music: 'calm' },
    nexus: { size: [44, 34, 8], floor: '#1a2028', wall: '#2a3340', accent: '#3ad0ff', label: 'The Nexus', entry: [0, 14], music: 'calm', high: true },
    hospital: { size: [34, 22, 4], floor: '#c8d0d4', wall: '#e4ecee', accent: '#46d0a8', label: 'Meridian General', entry: [0, 8], music: 'calm' },
    lab: { size: [40, 30, 9], floor: '#cfd4d8', wall: '#dfe4e8', accent: '#3a8aff', label: 'Horizon Dynamics', entry: [0, 12], music: 'calm', high: true },
    ruinlab: { size: [54, 34, 10], floor: '#2a2a2e', wall: '#3a3a40', accent: '#ff6a2a', label: 'Sub-Lab (Ruined)', entry: [0, 14], music: 'ruin', high: true, ruin: true },
    underground: { size: [64, 20, 6], floor: '#2a2a30', wall: '#4a4a52', accent: '#ffd23a', label: 'Underground Network', entry: [-26, 0], music: 'night' },
    base: { size: [46, 34, 9], floor: '#202428', wall: '#2c3238', accent: '#3affc8', label: 'Deadlock Compound', entry: [0, 14], music: 'action', high: true },
  },
  origin(name) { const i = Object.keys(this.specs).indexOf(name); return new V3(6000 + i * 200, 0, 0); },
  build(name) {
    if (this.built[name]) return this.built[name]; const s = this.specs[name]; const O = this.origin(name); const [W, D, H] = s.size; const g = new T.Group(); g.position.copy(O); G.scene.add(g); g.visible = false;
    const I = { name, g, O, spec: s, cols: [], pts: {}, W, D, H };
    const fm = IM(s.floor, 0.5, 0.1), wm = IM(s.wall, 0.9), am = new T.MeshBasicMaterial({ color: new C3(s.accent).multiplyScalar(2.4), toneMapped: false });
    const box = (w, h, d, x, y, z, mat, solid = true, kind = 'bld') => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; g.add(m); if (solid) { const c = Col.box(O.x + x, O.z + z, w, d, y, y + h, { kind }); I.cols.push(c); } return m; };
    I.box = box;
    // floor and ceiling and walls
    box(W, 0.4, D, 0, -0.4, 0, fm, true); box(W + 2, 1, D + 2, 0, H, 0, wm, true);
    const wh = H + 1; box(W + 2, wh, 1, 0, 0, -D / 2 - 0.5, wm); box(W + 2, wh, 1, 0, 0, D / 2 + 0.5, wm); box(1, wh, D, -W / 2 - 0.5, 0, 0, wm); box(1, wh, D, W / 2 + 0.5, 0, 0, wm);
    // accent strips and ceiling lights
    box(W, 0.12, 0.12, 0, H - 0.3, -D / 2 + 0.2, am, false); box(W, 0.12, 0.12, 0, H - 0.3, D / 2 - 0.2, am, false);
    const nl = Math.max(2, Math.round(W / 14)); for (let i = 0; i < nl; i++) { const x = (i + 0.5) / nl * W - W / 2; const pl = new T.PointLight(new C3(s.accent).lerp(new C3(1, 1, 1), 0.65), s.high ? 90 : 55, s.high ? 34 : 22, 1.6); pl.position.set(x, H - 1.2, 0); g.add(pl); box(2.4, 0.08, 1.2, x, H - 0.12, 0, new T.MeshBasicMaterial({ color: new C3(1, 0.97, 0.9).multiplyScalar(2.4), toneMapped: false }), false); }
    // entry door marker (exit)
    const ex = s.entry[0], ez = s.entry[1]; I.pts.entry = new V3(O.x + ex, 0.5, O.z + ez * 0.55); I.pts.exit = new V3(O.x + ex, 0.5, O.z + (ez >= 0 ? D / 2 - 1.6 : -D / 2 + 1.6)); if (name === 'underground') I.pts.exit = new V3(O.x - W / 2 + 2, 0.5, O.z);
    box(3.2, 3, 0.1, ex, 0, name === 'underground' ? 0 : (ez >= 0 ? D / 2 - 0.1 : -D / 2 + 0.1), am, false);
    if (this['dress_' + name]) this['dress_' + name](I, box, am, wm, O, W, D, H);
    if (s.ruin) { g.traverse((m) => { if (m.material && m.material.color && m.isMesh && m.material !== am) m.material.color.multiplyScalar(0.7); }); for (let i = 0; i < 14; i++) box(rnd(1, 3), rnd(0.5, 3), rnd(1, 3), rnd(-W / 2 + 3, W / 2 - 3), 0, rnd(-D / 2 + 3, D / 2 - 3), IM('#3a3632', 1), true); }
    this.built[name] = I; return I;
  },
  desk(I, x, z, w, mat) { return I.box(w, 0.9, 1.6, x, 0, z, mat); },
  dress_apartment(I, box, am, wm, O, W, D) { const wood = IM('#6a4a2e'), cloth = IM('#3a4a6a'), grey = IM('#2e2e34');
    box(4, 0.7, 2.2, -6, 0, -3.6, cloth); box(4, 0.2, 2.2, -6, 0.7, -3.6, IM('#d8d0c0')); box(1, 0.4, 0.8, -8.6, 0.7, -3.6, IM('#f0f0f0'), false); I.pts.bed = new V3(O.x - 6, 0.5, O.z - 1.8);
    box(2.2, 2.6, 0.9, 6.8, 0, -5.2, wood); I.pts.wardrobe = new V3(O.x + 6.8, 0.5, O.z - 4);
    box(5, 0.9, 1.8, 2, 0, 4.6, grey); box(3.6, 0.7, 0.12, 2, 1.1, 5.3, new T.MeshBasicMaterial({ color: new C3(0.6, 0.8, 1).multiplyScalar(1.8), toneMapped: false }), false); I.pts.tv = new V3(O.x + 2, 0.5, O.z + 3.2);
    box(2.4, 0.8, 1.2, 4.5, 0, 0.5, wood); box(1.6, 0.05, 0.8, -1, 0.8, 0.5, IM('#2a2a30'), false); I.pts.desk = new V3(O.x + 4.5, 0.5, O.z + 1.8);
    const win = new T.Mesh(new T.PlaneGeometry(6, 2.4), new T.MeshBasicMaterial({ color: new C3(0.12, 0.2, 0.4).multiplyScalar(1.4), toneMapped: false })); win.position.set(-8.9, 2, 1); win.rotation.y = Math.PI / 2; I.g.add(win); I.pts.window = new V3(O.x - 7.4, 0.5, O.z + 1); },
  dress_nexus(I, box, am, wm, O, W, D, H) { const m = IM('#3a4350', 0.4, 0.6), gl = new T.MeshBasicMaterial({ color: new C3(0.2, 0.7, 1).multiplyScalar(2), toneMapped: false });
    const st = (k, x, z, label) => { box(3.2, 1, 1.6, x, 0, z, m); box(3.0, 1.8, 0.1, x, 1.0, z - 0.6, gl, false); I.pts[k] = new V3(O.x + x, 0.5, O.z + z + 2.2); };
    st('suit', -14, -12); st('skills', -5, -12); st('board', 5, -12); st('archive', 14, -12); st('sim', -16, 4); st('news', 16, 4);
    box(4, 5, 4, 0, 0, 0, IM('#10242e', 0.2, 0.8), true); const core = new T.Mesh(new T.IcosahedronGeometry(1.2, 1), new T.MeshBasicMaterial({ color: new C3(0.3, 0.8, 1).multiplyScalar(3), toneMapped: false })); core.position.set(0, 5.8, 0); I.g.add(core); I.core = core; I.pts.core = new V3(O.x, 0.5, O.z + 3.4); box(0.4, 2, 0.4, -17, 0, 12, m); box(14, 0.15, 0.4, 0, 3.5, -16.6, gl, false); },
  dress_hospital(I, box, am, wm, O) { const bm = IM('#e8eef0'), cm = IM('#3a8a9a');
    for (let i = 0; i < 4; i++) { box(2.2, 0.7, 1.1, -12 + i * 8, 0, -8.5, bm); box(2.2, 0.15, 1.1, -12 + i * 8, 0.7, -8.5, cm); box(0.4, 1.4, 0.3, -12 + i * 8 + 1.4, 0, -8.5, IM('#999aa4', 0.4, 0.6), false); }
    I.pts.bed = new V3(O.x - 12, 0.5, O.z - 6.8); box(6, 1, 1.4, 6, 0, 2, IM('#6a7a80')); I.pts.desk = new V3(O.x + 6, 0.5, O.z + 3.8); box(0.15, 3, 12, 2, 0, -2, IM('#aab8bc'), false); I.pts.window = new V3(O.x + 14, 0.5, O.z - 2); I.pts.cross = new V3(O.x - 7.5, 0.5, O.z - 6.5); },
  dress_lab(I, box, am, wm, O) { const m = IM('#9aa4ac', 0.4, 0.5), gl = new T.MeshBasicMaterial({ color: new C3(0.2, 0.55, 1).multiplyScalar(2), toneMapped: false });
    box(10, 1, 10, 0, 0, -2, IM('#dde2e6', 0.5, 0.2)); const ring = new T.Mesh(new T.TorusGeometry(3.4, 0.35, 12, 40), gl); ring.position.set(0, 4, -2); I.g.add(ring); I.ring = ring; const core = new T.Mesh(new T.SphereGeometry(1.1, 20, 14), new T.MeshBasicMaterial({ color: new C3(0.4, 0.8, 1).multiplyScalar(3), toneMapped: false })); core.position.set(0, 4, -2); I.g.add(core); I.core = core; I.pts.engine = new V3(O.x, 1.4, O.z + 4); for (let i = -1; i <= 1; i += 2) for (let j = 0; j < 3; j++) box(2.4, 1, 1.4, i * 12, 0, -8 + j * 5, m); I.pts.console = new V3(O.x + 12, 0.5, O.z - 3); I.pts.elena = new V3(O.x - 6, 0.5, O.z + 4); I.pts.marcus = new V3(O.x + 6, 0.5, O.z + 4); },
  dress_ruinlab(I, box, am, wm, O) { const gl = new T.MeshBasicMaterial({ color: new C3(1, 0.4, 0.15).multiplyScalar(2), toneMapped: false }); const core = new T.Mesh(new T.IcosahedronGeometry(1.3, 1), gl); core.position.set(0, 3, -4); I.g.add(core); I.core = core; I.pts.engine = new V3(O.x, 1.4, O.z - 0.6); for (let i = 0; i < 8; i++) box(0.6, rnd(2, 6), 0.6, rnd(-22, 22), 0, rnd(-14, 6), IM('#2a2a2e', 1), true); I.pts.arena = new V3(O.x, 0.5, O.z - 4); },
  dress_underground(I, box, am, wm, O, W, D) { const rail = IM('#6a5a4a', 0.5, 0.6); box(W - 2, 0.15, 0.2, 0, 0.0, -2, rail, false); box(W - 2, 0.15, 0.2, 0, 0.0, 2, rail, false); for (let i = 0; i < 9; i++) box(0.8, 5.6, 0.8, -28 + i * 7, 0, -6.5, IM('#5a5a64'), true); I.pts.hub = new V3(O.x + 22, 0.5, O.z + 6); box(5, 1, 2, 22, 0, 8, IM('#2a3040', 0.4, 0.5)); I.pts.market = new V3(O.x + 10, 0.5, O.z + 6); box(3, 1.2, 1.5, 10, 0, 8, IM('#4a3a2a')); I.pts.arena = new V3(O.x, 0.5, O.z); },
  dress_base(I, box, am, wm, O) { const m = IM('#262b32', 0.5, 0.5), gl = new T.MeshBasicMaterial({ color: new C3(0.2, 1, 0.8).multiplyScalar(2), toneMapped: false });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const x = Math.cos(a) * 10, z = Math.sin(a) * 8 - 2; box(1.2, 4, 1.2, x, 0, z, m); box(0.2, 3.4, 0.2, x, 0.3, z + 0.65, gl, false); } I.pts.arena = new V3(O.x, 0.5, O.z - 2); I.pts.deadlock = new V3(O.x, 0.5, O.z - 10); const c = new T.Mesh(new T.TorusGeometry(2.5, 0.12, 8, 40), gl); c.position.set(0, 4, -2); I.g.add(c); I.ring = c; },
  // ---- enter / leave ----
  populate(I) {
    const O = I.O, add = (o) => { o.tag = 'int'; o.marker = Interact.beacon(o.pos); o.marker.visible = false; G.scene.add(o.marker); return Interact.add(o); };
    add({ pos: I.pts.exit.clone().setY(1), label: 'Exit', radius: 3.2, onUse: () => World.exitInterior(), my: 1.6 });
    for (const f of (Interiors.hooks[I.name] || [])) f(I, add);
    Bus.emit('interior', I.name, I, add);
  },
  hooks: {},
  update(dt) { const I = this.active; if (!I) return; if (I.core) { I.core.rotation.y += dt; I.core.rotation.x += dt * 0.6; I.core.scale.setScalar(1 + Math.sin(G.time * 3) * 0.06); } if (I.ring) { I.ring.rotation.y += dt * 1.5; I.ring.rotation.x += dt * 0.7; } if (I.spec.ruin && Math.random() < dt * 5) FX.spark(I.O.clone().add(new V3(rnd(-20, 20), rnd(3, 8), rnd(-14, 14))), 0xff8844, 1, 2, 0.1, 0.5, 1); },
};
World.enterInterior = function (name, spawn) {
  const I = Interiors.build(name); if (G.interior === name) return I; if (G.interior) { Interiors.leave(); }
  G.interiorReturn = G.interior ? G.interiorReturn : (World.pois[name] ? World.pois[name].pos.clone() : Player.pos.clone()); if (!G.interior) G.preInteriorPos = Player.pos.clone();
  G.interior = name; Interiors.active = I; I.g.visible = true; World.cityGroup.visible = false; World.group.visible = false; if (World.interiorLit) World.interiorLit(true);
  NPCs.clearAll(true); Cars.clearAll && Cars.clearAll(); for (const c of G.cars.slice()) { G.scene.remove(c.g); } G.cars.length = 0;
  Player.teleport((spawn || I.pts.entry).clone().setY(I.O.y + 0.6), Math.PI); Interiors.populate(I); Snd.music(I.spec.music); UI.zone && UI.zone(I.spec.label); Bus.emit('enterInterior', name); return I;
};
Interiors.leave = function () { const I = this.active; if (!I) return; I.g.visible = false; Interact.clear('int'); this.active = null; };
World.exitInterior = function () {
  const I = Interiors.active; if (!I) return; const name = G.interior; Interiors.leave(); G.interior = null; World.cityGroup.visible = true; World.group.visible = true; if (World.interiorLit) World.interiorLit(false);
  const door = World.pois[name] ? World.pois[name].pos.clone() : (G.interiorReturn || G.preInteriorPos || World.pois.apartment.pos.clone()); const back = World.pois[name] ? door.clone().add(new V3(0, 0.5, 0)) : door;
  // step out away from the building
  const ps = World.pois[name]; if (ps) { const c = new V3(bc(bidx(door.x)), 0, bc(bidx(door.z))); const out = new V3().subVectors(door, c).setY(0).normalize(); back.addScaledVector(out, 3); back.y = groundHeight(back.x, back.z) + 0.5; }
  Player.teleport(back, Math.atan2(0, 1)); Snd.music(G.musicTheme || 'city'); Bus.emit('exitInterior', name); UI.zone && UI.zone(null);
};
