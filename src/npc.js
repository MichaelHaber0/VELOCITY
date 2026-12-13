'use strict';
// ============================================================================
// NPC: pedestrians, traffic, police, monorail, reputation, news, interaction
// ============================================================================
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function segValid(kx, kz, dir) {
  const nx = kx + DIRS[dir][0], nz = kz + DIRS[dir][1]; if (Math.abs(nx) > 12 || Math.abs(nz) > 12) return false;
  const mx = (kx + nx) * 60, mz = (kz + nz) * 60; if (mx > PARK_RECT.x0 + 1 && mx < PARK_RECT.x1 - 1 && mz > PARK_RECT.z0 + 1 && mz < PARK_RECT.z1 - 1) return false;
  if (waterAt(mx, mz) && !onBridge(mx, mz)) return false; if (waterAt(kx * 120, kz * 120) || waterAt(nx * 120, nz * 120)) { if (!(onBridge(mx, mz))) return false; }
  return true;
}
function randomNode() { for (let i = 0; i < 40; i++) { const kx = rndi(-11, 11), kz = rndi(-11, 11); for (let d = 0; d < 4; d++) if (segValid(kx, kz, d)) return { kx, kz }; } return { kx: 0, kz: 0 }; }
function nearestNode(x, z) { return { kx: clamp(Math.round(x / 120), -12, 12), kz: clamp(Math.round(z / 120), -12, 12) }; }
const Rep = {
  tiers: ['Unknown', 'Local Rumor', 'Neighborhood Hero', 'City Guardian', 'Icon of Meridian', 'Living Legend'],
  tierName() { const r = G.prog.rep; return this.tiers[r < 8 ? 0 : r < 25 ? 1 : r < 45 ? 2 : r < 65 ? 3 : r < 85 ? 4 : 5]; },
  add(v, why) { const p = G.prog; const before = this.tierName(); p.rep = clamp(p.rep + v, -100, 100); if (v > 0) p.trust = clamp(p.trust + v * 0.6, 0, 100); else p.trust = clamp(p.trust + v * 1.2, 0, 100); if (this.tierName() !== before && v > 0) { UI.toast('REPUTATION: ' + this.tierName().toUpperCase(), 'The city is starting to notice.', 'good'); } if (why && Math.abs(v) >= 1) UI.feed((v > 0 ? '+' : '') + v.toFixed(1) + ' reputation · ' + why); },
};
const News = {
  log: [], push(head, body) { this.log.unshift({ head, body, t: Date.now() }); if (this.log.length > 40) this.log.pop(); UI.news(head, body); G.prog.newsLog = this.log.slice(0, 40); },
};
const Interact = {
  items: [], cur: null,
  add(o) { o.radius = o.radius || 3; o.enabled = o.enabled || (() => true); this.items.push(o); return o; },
  remove(o) { const i = this.items.indexOf(o); if (i >= 0) this.items.splice(i, 1); if (o.marker) { G.scene.remove(o.marker); } },
  clear(tag) { for (const o of this.items.slice()) if (!tag || o.tag === tag) this.remove(o); },
  update(dt) {
    const P = Player; let best = null, bd = 1e9; if (G.state !== 'play' || P.downed) { this.cur = null; UI.prompt(null); return; }
    for (const o of this.items) { if (!o.enabled()) { if (o.marker) o.marker.visible = false; continue; } const p = o.pos || (o.npc && o.npc.pos); const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z) + Math.abs(p.y - P.pos.y) * 0.3; if (o.marker) { o.marker.visible = d < 220; o.marker.position.set(p.x, p.y + (o.my ?? 2.6) + Math.sin(G.time * 3) * 0.12, p.z); o.marker.rotation.y += dt * 2; } if (d < o.radius + 0.5 && d < bd) { best = o; bd = d; } }
    // dazed takedown
    let dz = null, dzd = 3.4; for (const e of G.enemies) if (!e.ko && e.dazed > 0 && !e.boss) { const d = e.pos.distanceTo(P.pos); if (d < dzd) { dz = e; dzd = d; } }
    if (dz) { UI.prompt('Takedown', 'interact'); if (Input.pressed('interact')) Foes.takedown(dz); this.cur = null; return; }
    this.cur = best; UI.prompt(best ? best.label : null, 'interact'); if (best && Input.pressed('interact')) { Snd.sfx('ui'); best.onUse(best); }
  },
  beacon(pos, color = 0xffd23a, h = 2.6) { const g = new T.Group(); if (Assets.has('quest_beacon')) { const bm = Assets.make(Assets.tn('quest_beacon'), { shadow: false }), tm = new T.MeshBasicMaterial({ color: new C3(color).multiplyScalar(2.2), toneMapped: false }); bm.traverse((o) => { if (o.isMesh && /greenled/.test(o.material.name || '')) o.material = tm; }); g.add(bm); G.scene.add(g); return g; } const m = new T.Mesh(new T.OctahedronGeometry(0.35), new T.MeshBasicMaterial({ color: new C3(color).multiplyScalar(2.2), toneMapped: false })); m.scale.y = 1.6; g.add(m); G.scene.add(g); return g; },
};
// Outfit, hair, jacket, trousers, trim, sleeve, job, hat. Keep story and mission
// appearances independent of the ambient street wardrobe.
const STREET_WARDROBE = [
  [0, 3, '#c63c39', '#2d4867', '#ffd759', '#fff1d6'],
  [1, 6, '#4d3081', '#282440', '#ff9e4a'],
  [2, 1, '#128178', '#70463c', '#ffe5a8', '#164047'],
  [4, 4, '#532e48', '#362744', '#eda476'],
  [5, 5, '#0e568b', '#173565', '#91eff2'],
  [0, 7, '#f19a2b', '#635c90', '#74eeef', '#136881'],
  [1, 2, '#b13b65', '#3e4758', '#e9b5cf'],
  [2, 0, '#865336', '#203e64', '#e2a747'],
  [3, 7, '#c4e3ea', '#30575a', '#24668a'],
  [5, 3, '#358046', '#1e4434', '#ffe9b8', '#b3d98b'],
  [0, 6, '#2361a0', '#302943', '#ffab37', '#eff1f4'],
  [2, 4, '#344652', '#834537', '#d9e2a8', '#dd9a39'],
  [2, 2, '#224e84', '#1d324d', '#ffd45b', '#244673', 'cop', '#19345d'],
  [5, 7, '#087478', '#15434b', '#99fff0', '#f2fffb', 'medic'],
  [2, 1, '#f67524', '#444a61', '#ffef79', '#334e65', 'builder', '#ffbf2a'],
  [3, 2, '#fff5e6', '#283149', '#cf3727', '#f2e6db', 'chef', '#fcf9ed'],
  [5, 1, '#ffb022', '#433046', '#7a3944', '#b34a3a', 'courier', '#f58322'],
  [4, 3, '#315378', '#233655', '#f8d4a1', '#315378', 'business'],
];
const NPCs = {
  streetLook(index = rndi(0, STREET_WARDROBE.length - 1)) {
    const [outfit, hair, outfitCol, bottomCol, trim, sleeve, job, hatCol] = STREET_WARDROBE[index];
    return Object.assign(randomNPCApp(), { outfit, hair, outfitCol, bottomCol, trim, sleeve, job, hatCol });
  },
  targetCount: 28, spawnT: 0, named: {},
  barks: { cheer: ["It's Velocity!", 'Thank you!', 'My hero!', 'Go get em!', 'We love you!', 'Amazing!'], neutral: ['Whoa, was that a person?', 'Did you see that?!', 'Too fast...', 'Wow!', 'Hey, slow down!'], bad: ['Watch it!', 'Reckless!', 'Hey! My car!', 'Somebody stop him!', 'Menace!'], early: ['What was that?', 'A blur... ', 'Freak!'] },
  make(app, o = {}) {
    const h = Char.build(app, { hero: false, detail: o.detail ?? false, real: true, civil: true, lod: true }); const n = { hum: h, mesh: h.group, pos: new V3(), vel: new V3(), yaw: rnd(0, TAU), state: 'walk', t: rnd(0, 6), mode: 'walk', kx: 0, kz: 0, dir: 0, prog: 0, side: rnd() < 0.5 ? 1 : -1, speed: rnd(1.1, 1.6), type: o.type || 'civ', flee: 0, bark: rnd(6, 20), kind: o.kind || 'civ', name: o.name, startle(from) { if (this.locked || this.kind === 'cop' && Math.random() < 0.7) return; this.flee = rnd(3, 5); this.fleeFrom = from.clone(); this.mode = 'flee'; }, ko: false };
    G.scene.add(h.group); return n;
  },
  spawnPed(near) {
    const spot = City.nearbyMeetup();
    if (spot) {
      const n = this.make(this.streetLook(), { detail: false });
      n.pos.copy(spot.pos); n.yaw = spot.yaw; n.mode = n.restMode = spot.mode;
      n.mesh.position.copy(n.pos); n.mesh.rotation.y = n.yaw;
      G.npcs.push(n); return n;
    }
    const P = Player; let x, z; for (let k = 0; k < 8; k++) { const a = rnd(0, TAU), d = rnd(35, 150); x = P.pos.x + Math.cos(a) * d; z = P.pos.z + Math.sin(a) * d; const nd = nearestNode(x, z); const dir = rndi(0, 3); if (!segValid(nd.kx, nd.kz, dir)) continue; const dis = districtOf(bidx(x), bidx(z)); if (dis === 'water') continue; if (dis === 'industrial' && Math.random() < 0.6) continue; if (dis === 'heights' && Math.random() < 0.7) continue; const n = this.make(this.streetLook(), { detail: false }); n.kx = nd.kx; n.kz = nd.kz; n.dir = dir; n.prog = rnd(0, 120); n.mode = Math.random() < 0.08 ? 'idle' : 'walk'; this.place(n); n.mesh.position.copy(n.pos); G.npcs.push(n); return n; }
    return null;
  },
  place(n) { const d = DIRS[n.dir], px = n.kx * 120 + d[0] * n.prog, pz = n.kz * 120 + d[1] * n.prog; const rx = -d[1], rz = d[0]; const off = 13.5 * n.side; n.pos.set(px + rx * off, 0, pz + rz * off); n.pos.y = Col.groundAt(n.pos.x, n.pos.z, 2, 0.3, 3); n.yaw = Math.atan2(-d[0], -d[1]); },
  update(dt) {
    const P = Player; this.spawnT -= dt; if (this.spawnT <= 0 && G.npcs.length < this.targetCount * (Settings.quality === 'low' ? 0.5 : 1) && !G.interior && G.dimension === 'city') { this.spawnT = 0.15; this.spawnPed(); }
    const hero = P.hero, rep = G.prog.rep;
    for (let i = G.npcs.length - 1; i >= 0; i--) {
      const n = G.npcs[i]; if (n.removed) { if (n.mesh.parent) { G.scene.remove(n.mesh); Char.disposeFigure(n.mesh); } G.npcs.splice(i, 1); continue; } const dist = n.pos.distanceTo(P.pos);
      if (!n.persistent && (dist > 154 || (G.interior && !n.interior))) { G.scene.remove(n.mesh); Char.disposeFigure(n.mesh); G.npcs.splice(i, 1); continue; } n.mesh.visible = dist < (n.persistent ? 190 : 100);
      if (dist > 120 && !n.persistent && n.mode !== 'flee') { continue; }
      n.t += dt; n.bark -= dt;
      if (n.ko) { n.hum.a.mode = 'ko'; Char.animate(n.hum, dt); n.mesh.position.copy(n.pos); n.mesh.rotation.y = n.yaw; continue; }
      // player proximity reactions
      if (n.kind !== 'story' && !n.locked) {
        const sp = P.speed;
        if (hero && dist < 4 && sp > 25 && n.mode !== 'flee') { n.startle(P.pos); if (dist < 1.6) { n.vel.set(n.pos.x - P.pos.x, 0, n.pos.z - P.pos.z).normalize().multiplyScalar(6); n.vel.y = 3; n.hum.a.hit = 0.4; if (n.bumpT === undefined || G.time - n.bumpT > 3) { n.bumpT = G.time; Rep.add(-0.6, 'Knocked into a civilian'); G.stats.bumps = (G.stats.bumps || 0) + 1; } } }
        if (hero && n.mode !== 'flee' && dist < 28 && n.mode !== 'cheer' && n.mode !== 'photo' && n.bark < 0 && !G.combatActive) { n.bark = rnd(10, 22); if (rep > 14) { n.mode = Math.random() < 0.5 ? 'photo' : 'cheer'; n.modeT = rnd(3, 5); if (Math.random() < 0.6) this.say(n, pick(this.barks.cheer)); } else if (rep < -10) { this.say(n, pick(this.barks.bad)); } else if (dist < 14) { this.say(n, pick(rep < 8 ? this.barks.early : this.barks.neutral)); } }
        if (G.combatActive && dist < 45 && n.mode !== 'flee' && n.mode !== 'help') n.startle(P.pos);
      }
      if (n.modeT !== undefined) { n.modeT -= dt; if (n.modeT <= 0) { n.modeT = undefined; if (n.mode === 'cheer' || n.mode === 'photo') n.mode = n.restMode || 'walk'; } }
      // movement
      let mode = n.mode; const h = n.hum.a;
      if (n.vel.lengthSq() > 0.1) { n.pos.addScaledVector(n.vel, dt); n.vel.multiplyScalar(Math.exp(-4 * dt)); n.vel.y -= 20 * dt; const g = Col.groundAt(n.pos.x, n.pos.z, n.pos.y + 1, 0.3, 2); if (n.pos.y <= g) { n.pos.y = g; n.vel.y = 0; } }
      if (mode === 'walk') {
        n.prog += n.speed * dt; h.mode = 'walk'; h.spd = n.speed; if (n.prog >= 120) { n.kx += DIRS[n.dir][0]; n.kz += DIRS[n.dir][1]; n.prog = 0; const opts = []; for (let d = 0; d < 4; d++) if (d !== (n.dir + 2) % 4 && segValid(n.kx, n.kz, d)) opts.push(d); if (!opts.length) { for (let d = 0; d < 4; d++) if (segValid(n.kx, n.kz, d)) opts.push(d); } if (!opts.length) { n.removed = true; continue; } const nd = Math.random() < 0.7 && opts.includes(n.dir) ? n.dir : pick(opts); if (nd !== n.dir) n.side = Math.random() < 0.5 ? 1 : -1; n.dir = nd; }
        const old = n.pos.clone(); this.place(n); n.mesh.rotation.y = n.yaw; n.pos.y = Math.max(n.pos.y, old.y * 0 + n.pos.y);
      } else if (mode === 'flee') {
        n.flee -= dt; const a = new V3().subVectors(n.pos, n.fleeFrom || P.pos).setY(0).normalize(); n.pos.addScaledVector(a, 5.2 * dt); n.yaw = Math.atan2(-a.x, -a.z); h.mode = 'flee'; Col.resolve(n.pos, 0.4, 1.7, 0.5, false); n.pos.y = Col.groundAt(n.pos.x, n.pos.z, n.pos.y + 1, 0.3, 2);
        if (n.flee <= 0) { n.restMode = null; n.mode = 'walk'; const nd = nearestNode(n.pos.x, n.pos.z); n.kx = nd.kx; n.kz = nd.kz; n.prog = 0; n.dir = rndi(0, 3); let tries = 0; while (!segValid(n.kx, n.kz, n.dir) && tries++ < 5) n.dir = rndi(0, 3); }
      } else if (mode === 'idle' || mode === 'talk') { h.mode = mode === 'talk' ? 'talk' : 'idle'; } else if (mode === 'cheer' || mode === 'photo' || mode === 'help' || mode === 'tied' || mode === 'sit' || mode === 'phone' || mode === 'hold') { h.mode = mode; const to = new V3().subVectors(P.pos, n.pos); if (mode !== 'tied' && mode !== 'sit') n.yaw = dampAng(n.yaw, Math.atan2(-to.x, -to.z), 6, dt); }
      else if (mode === 'face') { h.mode = 'idle'; const to = new V3().subVectors(P.pos, n.pos); n.yaw = dampAng(n.yaw, Math.atan2(-to.x, -to.z), 5, dt); }
      n.mesh.position.copy(n.pos); n.mesh.rotation.y = n.yaw; if (dist < 60 || n.persistent) Char.animate(n.hum, dt);
      if (n.kind === 'cop' && dist < 20 && hero && n.mode === 'idle') { n.yaw = dampAng(n.yaw, Math.atan2(-(P.pos.x - n.pos.x), -(P.pos.z - n.pos.z)), 4, dt); if (G.prog.trust < 25) { h.mode = 'hold'; } else if (G.prog.trust > 60) h.mode = 'cheer'; }
    }
  },
  say(n, txt, color = '#fff') { FX.text(n.pos.clone().add(new V3(0, 2.2, 0)), txt, color, 15); },
  spawnNamed(id, pos, app, o = {}) {
    const n = this.make(Object.assign(randomNPCApp(), app), { detail: true, name: o.name || id, kind: 'story' }); n.pos.copy(pos); n.persistent = true; n.mode = o.mode || 'idle'; n.yaw = o.yaw || 0; n.interior = o.interior; n.locked = true; n.id = id; n.mesh.position.copy(pos); n.mesh.scale.multiplyScalar(o.scale || 1); G.npcs.push(n); this.named[id] = n; return n;
  },
  civilian(pos, mode = 'help', o = {}) { const n = this.make(randomNPCApp(), { detail: true, kind: 'civ' }); n.pos.copy(pos); n.persistent = true; n.mode = mode; n.locked = true; n.mesh.position.copy(pos); n.tag = o.tag; G.npcs.push(n); return n; },
  removeNamed(id) { const n = this.named[id]; if (n) { G.scene.remove(n.mesh); Char.disposeFigure(n.mesh); n.removed = true; delete this.named[id]; } },
  clearTag(tag) { for (const n of G.npcs) if (n.tag === tag) { G.scene.remove(n.mesh); Char.disposeFigure(n.mesh); n.removed = true; } },
  clearAll(keepNamed) { for (const n of G.npcs) if (!(keepNamed && n.persistent)) { G.scene.remove(n.mesh); Char.disposeFigure(n.mesh); n.removed = true; } G.npcs = G.npcs.filter((n) => !n.removed); },
  cop(pos, yaw = 0) { const app = this.streetLook(12); app.cop = true; const n = this.make(app, { kind: 'cop', detail: false }); n.pos.copy(pos); n.yaw = yaw; n.mode = 'idle'; n.persistent = true; n.mesh.position.copy(pos);
    if (!n.hum.toy || !Assets.has('figure_gear')) {
      const cap = Assets.has('gear_cap') ? Assets.make('gear_cap', { shadow: false }) : Char.boxm(0.25, 0.06, 0.26, Char.mat('#101a30', 0.5)); if (!Assets.has('gear_cap')) cap.position.set(0, 0.24, 0); n.hum.head.add(cap);
    }
    G.npcs.push(n); return n;
  },
};
// ---- cars ----
const CAR_COLORS = [0xb22a2a, 0x2a4a9a, 0xe8e8e8, 0x1a1a1e, 0xd8a020, 0x4a7a4a, 0x8a8a92, 0x6a2a7a, 0xe86a1a];
const Cars = {
  glass: new T.MeshStandardMaterial({ color: 0x0a1218, roughness: 0.05, metalness: 0.8 }), tail: null, head: null, wheelM: new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }),
  makeModel(type, color) {
    const names = { car: ['car_sedan', 'car_hatch', 'car_suv', 'car_sport'], police: ['police'], van: ['van'], truck: ['truck'] }[type] || ['car_sedan']; const toyN = { car_sedan: 'toy_car_sedan', car_hatch: 'toy_car_hatch', car_suv: 'toy_car_suv', car_sport: 'toy_car_sport', van: 'toy_van', police: 'toy_police', truck: 'toy_truck' }; const have = names.map((n) => (Settings.toy !== false && Assets.has(toyN[n])) ? toyN[n] : n).filter((n) => Assets.has(n)); if (!have.length) return null;
    const g = Assets.make(have[Math.floor(Math.random() * have.length)]); const col = type === 'police' ? 0x16181d : (color ?? pick(CAR_COLORS));
    g.traverse((m) => { if (m.isMesh && m.material.name === 'paint') { m.material = m.material.clone(); m.material.color.set(col); } });
    if (type === 'police') g.userData.bars = ['bar_red', 'bar_blue'].map((n) => g.getObjectByName(n)).filter(Boolean);
    const sz = g.userData.size; return { g, L: sz.z, W: sz.x, H: sz.y * 0.55, type };
  },
  make(type = 'car', color) {
    const mm = this.makeModel(type, color); if (mm) return mm;
    this.tail = this.tail || new T.MeshBasicMaterial({ color: new C3(0xff1111).multiplyScalar(1.4) }); this.head = this.head || new T.MeshBasicMaterial({ color: new C3(0xffeecc).multiplyScalar(2.2) });
    const g = new T.Group(); const col = color ?? pick(CAR_COLORS); const bm = new T.MeshStandardMaterial({ color: col, roughness: 0.3, metalness: 0.6 });
    const L = type === 'truck' ? 7.5 : type === 'van' ? 5.2 : 4.4, W = 1.95, H = type === 'truck' ? 2.8 : type === 'van' ? 1.5 : 0.85;
    const body = Char.boxm(W, H, L, bm); body.position.y = 0.35 + H / 2; g.add(body);
    if (type === 'car' || type === 'police') { const cab = Char.boxm(W * 0.9, 0.62, L * 0.5, this.glass); cab.position.set(0, 0.35 + H + 0.31, -0.2); g.add(cab); const roof = Char.boxm(W * 0.88, 0.06, L * 0.46, bm); roof.position.set(0, 0.35 + H + 0.64, -0.2); g.add(roof); }
    else if (type === 'van') { const win = Char.boxm(W * 1.01, 0.5, 1.4, this.glass); win.position.set(0, 1.55, L * 0.25); g.add(win); }
    else if (type === 'truck') { const cab = Char.boxm(W, 1.4, 2.0, bm); cab.position.set(0, 1.3, L / 2 - 1.1); g.add(cab); body.scale.z = (L - 2.4); body.position.z = -1.2; }
    for (const s of [-1, 1]) { const hl = Char.boxm(0.4, 0.18, 0.06, this.head); hl.position.set(s * 0.65, 0.65, L / 2); g.add(hl); const tl = Char.boxm(0.4, 0.18, 0.06, this.tail); tl.position.set(s * 0.65, 0.7, -L / 2); g.add(tl); for (const z of [-1, 1]) { const w = new T.Mesh(geo('wheel', () => { const q = new T.CylinderGeometry(0.36, 0.36, 0.28, 12); q.rotateZ(Math.PI / 2); return q; }), this.wheelM); w.position.set(s * (W / 2 - 0.05), 0.36, z * L * 0.32); g.add(w); } }
    if (type === 'police') { const bar1 = Char.boxm(0.5, 0.14, 0.3, new T.MeshBasicMaterial({ color: new C3(0xff2222).multiplyScalar(2.5) })), bar2 = Char.boxm(0.5, 0.14, 0.3, new T.MeshBasicMaterial({ color: new C3(0x2244ff).multiplyScalar(2.5) })); bar1.position.set(-0.3, 1.95, -0.2); bar2.position.set(0.3, 1.95, -0.2); g.add(bar1, bar2); g.userData.bars = [bar1, bar2]; const stripe = Char.boxm(W * 1.01, 0.3, L * 0.9, Char.mat('#f4f4f4', 0.4)); stripe.position.y = 0.75; g.add(stripe); }
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return { g, L, W, H, type };
  },
  spawn(near, type) {
    // Typed spawns (police and scripted traffic) keep their original placement.
    const lane = !type && City.nearbyLane();
    for (let k = 0; k < 10; k++) {
      let nd = lane;
      if (!nd) {
        const a = rnd(0, TAU), d = rnd(60, 220);
        const x = Player.pos.x + Math.cos(a) * d, z = Player.pos.z + Math.sin(a) * d;
        if (districtOf(bidx(x), bidx(z)) === 'water') continue;
        nd = nearestNode(x, z);
      }
      const dir = lane ? lane.dir : rndi(0, 3);
      if (!segValid(nd.kx, nd.kz, dir)) continue;
      const t = type || (Math.random() < 0.08 ? 'police' : Math.random() < 0.12 ? 'van' : Math.random() < 0.05 ? 'truck' : 'car');
      const m = this.make(t);
      const c = { g: m.g, type: t, L: m.L, W: m.W, kx: nd.kx, kz: nd.kz, dir,
        prog: lane ? lane.prog : rnd(0, 110), lane: lane ? lane.lane : (rnd() < 0.5 ? 3.5 : 8.5),
        speed: 0, maxSpeed: rnd(9, 15) * (t === 'police' ? 1.2 : 1), pos: new V3(), vel: new V3(), yaw: 0, thrown: false, wreck: 0, hp: 60, spin: new V3(), target: null, honk: 0, rect: {} };
      this.attach(c); this.place(c, true); G.scene.add(c.g); G.cars.push(c); return c;
    }
    return null;
  },
  attach(c) { c.knock = (from, force) => this.knock(c, from, force); c.height = 1.5; },
  place(c, snap) { const d = DIRS[c.dir], px = c.kx * 120 + d[0] * c.prog, pz = c.kz * 120 + d[1] * c.prog; const rx = -d[1], rz = d[0]; const off = c.lane; const tx = px - rx * off * -1, tz = pz - rz * off * -1; const want = new V3(px + rx * off * -1 * -1, 0, pz + rz * off * -1 * -1); want.set(px + rx * off, 0, pz + rz * off); if (snap) c.pos.copy(want); else { c.pos.x = damp(c.pos.x, want.x, 6, G.dt); c.pos.z = damp(c.pos.z, want.z, 6, G.dt); } c.pos.y = groundHeight(c.pos.x, c.pos.z) + (onBridge(c.pos.x, c.pos.z) ? 0.5 : 0); c.yawT = Math.atan2(d[0], d[1]); if (snap) c.yaw = c.yawT; },
  knock(c, from, force) {
    if (c.type === 'train') return; const away = new V3().subVectors(c.pos, from).setY(0); if (away.lengthSq() < 0.01) away.set(rnd(-1, 1), 0, rnd(-1, 1)); away.normalize(); c.thrown = true; c.vel.x = away.x * force * 1.4; c.vel.z = away.z * force * 1.4; c.vel.y = force * 0.55; c.spin.set(rnd(-1, 1) * force * 0.1, rnd(-1, 1) * force * 0.15, rnd(-1, 1) * force * 0.1); c.hp -= force * 3; if (!c.hurtT || G.time - c.hurtT > 4) { c.hurtT = G.time; Rep.add(-0.5, 'Property damage'); G.stats.cars = (G.stats.cars || 0) + 1; } Snd.sfx('crash', clamp(force / 20, 0.3, 0.9), c.pos); FX.debris(c.pos.clone().add(new V3(0, 1, 0)), 0x777777, 8); FX.addShake(0.2, c.pos); if (force > 14 && Math.random() < 0.35) { c.fire = FX.fireAt(c.pos.clone().add(new V3(0, 0.8, 0)), 0.8); } for (const n of G.npcs) if (n.pos.distanceTo(c.pos) < 30) n.startle(c.pos);
  },
  update(dt) {
    const P = Player; const cap = Settings.quality === 'low' ? 10 : 20; if (G.cars.length < cap && !G.interior && G.dimension === 'city' && Math.random() < dt * 4) this.spawn();
    for (let i = G.cars.length - 1; i >= 0; i--) {
      const c = G.cars[i]; const dist = c.pos.distanceTo(P.pos); if (dist > 320 && !c.persistent) { G.scene.remove(c.g); G.cars.splice(i, 1); continue; } c.g.visible = dist < (c.persistent || c.mode === 'scripted' ? 280 : 166); if (c.removed) { G.scene.remove(c.g); G.cars.splice(i, 1); continue; }
      if (c.thrown) { c.vel.y -= 26 * dt; c.pos.addScaledVector(c.vel, dt); const g = Col.groundAt(c.pos.x, c.pos.z, c.pos.y + 1, 1, 2); if (c.pos.y < g) { c.pos.y = g; if (c.vel.y < -4) { Snd.sfx('crash', 0.4, c.pos); FX.debris(c.pos, 0x777777, 6); Bricks.shatter(c.pos, 2, 1, 4, undefined, 12); } c.vel.y *= -0.3; c.vel.x *= 0.7; c.vel.z *= 0.7; c.spin.multiplyScalar(0.6); } Col.resolve(c.pos, 1.3, 1.2, 0.3, false); c.yaw += c.spin.y * dt; c.g.rotation.x += c.spin.x * dt; c.g.rotation.z += c.spin.z * dt; if (c.vel.lengthSq() < 0.6 && c.pos.y <= groundHeight(c.pos.x, c.pos.z) + 0.2) { c.thrown = false; c.wreck = 25; c.persistent = false; c.g.rotation.x = 0; c.g.rotation.z = (Math.random() < 0.3 ? Math.PI : 0) * 0 + c.g.rotation.z * 0.3; c.speed = 0; } }
      else if (c.wreck > 0) { c.wreck -= dt; if (Math.random() < dt * 4) FX.smoke(c.pos.clone().add(new V3(0, 1, 0)), 1, 1, 0x333333, 1.5); if (c.fire && c.wreck < 3) c.fire.on = false; if (c.wreck <= 0) { if (c.fire) c.fire.on = false; G.scene.remove(c.g); G.cars.splice(i, 1); continue; } }
      else if (c.mode === 'scripted') { c.scripted && c.scripted(c, dt); }
      else {
        // follow lane; stop for obstacles
        let blocked = false; const fd = new V3(Math.sin(c.yaw), 0, Math.cos(c.yaw)); for (const o of G.cars) { if (o === c || o.thrown) continue; const to = new V3().subVectors(o.pos, c.pos); const along = to.dot(fd); if (along > 0 && along < 13 && Math.abs(to.x * fd.z - to.z * fd.x) < 2.6) { blocked = true; break; } }
        const toP = new V3().subVectors(P.pos, c.pos); const alP = toP.dot(fd); if (alP > 0 && alP < 9 && Math.abs(toP.x * fd.z - toP.z * fd.x) < 2.2 && Math.abs(P.pos.y - c.pos.y) < 2 && P.speed < 6) { blocked = true; if (c.honk <= 0) { c.honk = 3; Snd.honk(c.pos); } }
        c.honk -= dt; for (const n of G.npcs) if (!n.ko) { const to = new V3().subVectors(n.pos, c.pos); const al = to.dot(fd); if (al > 0 && al < 7 && Math.abs(to.x * fd.z - to.z * fd.x) < 2) { blocked = true; break; } }
        const want = blocked ? 0 : c.maxSpeed; c.speed = damp(c.speed, want, blocked ? 3 : 0.9, dt); c.prog += c.speed * dt;
        if (c.prog >= 120) { c.kx += DIRS[c.dir][0]; c.kz += DIRS[c.dir][1]; c.prog = 0; const opts = []; for (let d = 0; d < 4; d++) if (d !== (c.dir + 2) % 4 && segValid(c.kx, c.kz, d)) opts.push(d); if (!opts.length) { c.dir = (c.dir + 2) % 4; if (!segValid(c.kx, c.kz, c.dir)) { G.scene.remove(c.g); G.cars.splice(i, 1); continue; } } else { c.dir = Math.random() < 0.65 && opts.includes(c.dir) ? c.dir : pick(opts); } }
        this.place(c, false); c.yaw = dampAng(c.yaw, c.yawT, 5, dt);
        if (c.target) { }
      }
      c.g.position.copy(c.pos); c.g.rotation.y = c.yaw;
      // player collision
      if (!c.thrown && c.wreck <= 0 || c.wreck > 0) { const rel = new V3().subVectors(P.pos, c.pos); if (rel.y > -2 && Math.abs(rel.y) < 2.2) { const loc = new V3(rel.x * Math.cos(c.yaw) - rel.z * Math.sin(c.yaw), 0, rel.x * Math.sin(c.yaw) + rel.z * Math.cos(c.yaw)); if (Math.abs(loc.x) < c.W / 2 + 0.5 && Math.abs(loc.z) < c.L / 2 + 0.5 && P.pos.y < c.pos.y + 1.6) { if (P.speed > 14 && P.hero) { if (!c.thrown) { c.knock(P.pos, clamp(P.speed * 0.35, 6, 40)); P.vel.x *= 0.6; P.vel.z *= 0.6; P.hurt(2, null, 'crash', { cap: true, knock: 0 }); } } else { const push = rel.setY(0).normalize(); P.pos.x = c.pos.x + push.x * (Math.max(c.W, c.L) / 2 + 0.5) * 0.75 + (P.pos.x - c.pos.x) * 0.25; P.pos.z = c.pos.z + push.z * (Math.max(c.W, c.L) / 2 + 0.5) * 0.75 + (P.pos.z - c.pos.z) * 0.25; } } else if (P.pos.y <= c.pos.y + 1.8 && P.pos.y > c.pos.y + 1.0 && Math.abs(loc.x) < c.W / 2 && Math.abs(loc.z) < c.L / 2 && P.vel.y <= 0) { P.pos.y = c.pos.y + 1.7; P.vel.y = 0; P.grounded = true; } } }
      if (c.type === 'police' && c.g.userData.bars) { const f = Math.floor(G.time * 6) % 2; c.g.userData.bars[0].visible = f === 0; c.g.userData.bars[1].visible = f === 1; }
      if (c.g.rotation.x && !c.thrown) { c.g.rotation.x = damp(c.g.rotation.x, 0, 3, dt); c.g.rotation.z = damp(c.g.rotation.z, 0, 3, dt); }
    }
  },
};
// ---- monorail ----
const Train = {
  s: 0, speed: 22, cars: [], group: null, runaway: false, braking: false, stopped: false, active: true, brakeProg: 0,
  init() {
    this.group = new T.Group(); const bm = Char.mat('#cfd8e0', 0.3, 0.5), wm = new T.MeshBasicMaterial({ color: new C3(0xaaddff).multiplyScalar(0.9) });
    for (let i = 0; i < 4; i++) { if (Assets.has('metro_car')) { const c = new T.Group(); c.add(Assets.make(Assets.tn('metro_car'), { shadow: false })); c.userData.len = 15; this.group.add(c); this.cars.push(c); continue; } const c = new T.Group(); const b = Char.boxm(3.4, 3.1, 14, bm); b.position.y = 1.55; c.add(b); const w = Char.boxm(3.45, 0.9, 12.5, wm); w.position.y = 2.0; c.add(w); const st = Char.boxm(3.5, 0.2, 14.1, Char.mat('#c8102e', 0.4)); st.position.y = 0.7; c.add(st); c.userData.len = 15; this.group.add(c); this.cars.push(c); } G.scene.add(this.group); City.trainRef = this;
  },
  update(dt) {
    if (!this.group) return; if (this.stopped) { this.speed = damp(this.speed, 0, 3, dt); } else if (this.braking) { this.speed = Math.max(0, this.speed - this.brakeRate * dt); if (this.speed <= 0.5) { this.speed = 0; this.stopped = true; Bus.emit('trainStopped'); } } else if (this.runaway) { this.speed = Math.min(78, this.speed + 2.4 * dt); }
    this.s += this.speed * dt; this.cars.forEach((c, i) => { const r = City.railPos(this.s - i * 15); c.position.copy(r.pos).add(new V3(0, 0.6, 0)); c.rotation.y = Math.atan2(r.dir.x, r.dir.z); });
    this.front = City.railPos(this.s).pos;
  },
};
// ---- police response ----
const Police = {
  respond(pos, n = 2) { for (let i = 0; i < n; i++) { const c = Cars.spawn(null, 'police'); if (!c) continue; const nd = nearestNode(pos.x + rnd(-80, 80), pos.z + rnd(-80, 80)); c.kx = nd.kx; c.kz = nd.kz; c.prog = 40; c.persistent = false; } },
};
