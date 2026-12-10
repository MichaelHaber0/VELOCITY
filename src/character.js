'use strict';
// ============================================================================
// CHARACTERS: procedural humanoids, customization data, suits, animation
// ============================================================================
const SKINS = ['#f6d9c3', '#efc3a0', '#d9a37c', '#b9805a', '#8d5a3b', '#5e3a26', '#3d2417'];
const HAIR_STYLES = ['Bald', 'Buzz Cut', 'Short', 'Swept', 'Long', 'Mohawk', 'Curly', 'Ponytail'];
const FACE_NAMES = ['Classic', 'Angular', 'Round', 'Strong Jaw', 'Soft'];
const BODY_NAMES = ['Slim', 'Average', 'Athletic', 'Heavy'];
const FACIAL_NAMES = ['None', 'Stubble', 'Mustache', 'Goatee', 'Full Beard'];
const OUTFIT_NAMES = ['Tee & Jeans', 'Hoodie', 'Jacket', 'Lab Coat', 'Business Suit', 'Tracksuit'];
const VOICE_NAMES = ['Calm', 'Bold', 'Youthful', 'Gravelly'];
const SUIT_NAMES = ['Classic', 'Sleek Split', 'Armored', 'Retro Band', 'Stealth Lines', 'Prime Bolt'];
const EMBLEM_NAMES = ['Bolt', 'Ring Bolt', 'V-Mark', 'Star', 'Hex', 'Wings', 'Flame', 'Atom', 'Shield', 'Hourglass'];
const MASK_NAMES = ['None', 'Domino', 'Cowl', 'Helmet', 'Visor', 'Full Mask'];
const BOOT_NAMES = ['Sprinter Boots', 'Armored Boots', 'Winged Boots', 'Sneakers'];
const GLOVE_NAMES = ['Gauntlets', 'Gloves', 'Bare Hands'];
const TRAIL_NAMES = ['Lightning Streak', 'Afterimage', 'Spark Ribbon', 'Plasma Wake', 'Ember Stream'];
const RUNFX_NAMES = ['Static Sparks', 'Shock Rings', 'Footfall Flames', 'Dust Burst', 'None'];
const DEFAULT_APP = {
  name: 'Alex Mercer', alias: 'Velocity', voice: 0, face: 0, skin: 2, body: 2, height: 0.5, hair: 2, hairColor: '#2b1a10', eye: '#5a3a1a', facial: 0,
  outfit: 0, outfitCol: '#3f6aa0', bottomCol: '#2a2f3d',
  suit: 0, c1: '#c8102e', c2: '#ffc61a', emblem: 0, emblemCol: '#ffffff', mask: 2, boots: 0, bootsCol: '#1a1a22', gloves: 0, glovesCol: '#1a1a22', lightning: '#66ddff', trail: 0, eyeGlow: '#66ddff', runfx: 0,
  costumes: [],
};
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());
const _emblemCache = {}, _suitCache = {};
function emblemTex(kind, col, c2) {
  const key = kind + col + c2; if (_emblemCache[key]) return _emblemCache[key];
  const t = canvasTex(128, 128, (g, w, h) => {
    g.translate(w / 2, h / 2); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 7; g.lineJoin = 'round'; g.shadowColor = col; g.shadowBlur = 6;
    const poly = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
    const bolt = () => poly([[8, -54], [-26, 6], [-4, 6], [-12, 54], [26, -10], [4, -10]]);
    switch (kind) {
      case 0: bolt(); break;
      case 1: g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke(); g.scale(0.7, 0.7); bolt(); break;
      case 2: poly([[-48, -40], [-26, -40], [0, 20], [26, -40], [48, -40], [0, 52]]); break;
      case 3: { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 52; p.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(p); break; }
      case 4: { const p = []; for (let i = 0; i < 6; i++) p.push([Math.cos(i * Math.PI / 3) * 52, Math.sin(i * Math.PI / 3) * 52]); g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.stroke(); g.scale(0.55, 0.55); bolt(); break; }
      case 5: poly([[0, -10], [-56, -34], [-40, 6], [-8, 14], [0, 40], [8, 14], [40, 6], [56, -34]]); break;
      case 6: poly([[0, -56], [30, -10], [40, 20], [20, 50], [0, 38], [-20, 50], [-40, 20], [-26, -10]]); break;
      case 7: g.beginPath(); g.ellipse(0, 0, 52, 20, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(0, 0, 52, 20, 1.05, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(0, 0, 52, 20, -1.05, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill(); break;
      case 8: poly([[-46, -48], [46, -48], [46, 6], [0, 56], [-46, 6]]); g.fillStyle = c2; g.scale(0.55, 0.55); bolt(); break;
      case 9: poly([[-36, -52], [36, -52], [6, 0], [36, 52], [-36, 52], [-6, 0]]); break;
    }
  }); _emblemCache[key] = t; return t;
}
function suitTex(design, c1, c2) {
  const key = design + c1 + c2; if (_suitCache[key]) return _suitCache[key];
  const t = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = c1; g.fillRect(0, 0, w, h);
    if (design === 1) { g.fillStyle = c2; g.fillRect(w / 2, 0, w / 2, h); }
    if (design === 3) { g.fillStyle = c2; g.fillRect(0, h * 0.3, w, h * 0.18); g.fillRect(0, h * 0.62, w, 6); }
    if (design === 4) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, w, h); g.strokeStyle = c2; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(i * 24 + 6, 0); g.lineTo(i * 24 - 8, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); }
    if (design === 5) { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, 10); g.lineTo(60, 50); g.lineTo(40, 55); g.lineTo(100, 118); g.stroke(); }
    if (design === 2) { g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }
    if (design === 0) { g.fillStyle = c2; g.fillRect(0, h * 0.88, w, h * 0.12); }
  }, true); _suitCache[key] = t; return t;
}
const BODY = [{ w: 0.36, t: 0.2, lr: 0.075, ar: 0.045 }, { w: 0.42, t: 0.22, lr: 0.085, ar: 0.05 }, { w: 0.48, t: 0.24, lr: 0.092, ar: 0.058 }, { w: 0.56, t: 0.3, lr: 0.105, ar: 0.062 }];
const Char = {
  mat(color, rough = 0.7, metal = 0.05, extra) { return new T.MeshStandardMaterial(Object.assign({ color: new C3(color), roughness: rough, metalness: metal }, extra)); },
  limb(len, r0, r1, mat) { const g = geo('limb' + len.toFixed(2) + r0.toFixed(3) + r1.toFixed(3), () => { const x = new T.CylinderGeometry(r0, r1, len, 10, 1); x.translate(0, -len / 2, 0); return x; }); const m = new T.Mesh(g, mat); m.castShadow = true; return m; },
  ball(r, mat, sx = 1, sy = 1, sz = 1) { const m = new T.Mesh(geo('ball', () => new T.SphereGeometry(1, 14, 10)), mat); m.scale.set(r * sx, r * sy, r * sz); m.castShadow = true; return m; },
  boxm(w, h, d, mat) { const m = new T.Mesh(geo('box', () => new T.BoxGeometry(1, 1, 1)), mat); m.scale.set(w, h, d); m.castShadow = true; return m; },
  // build(app, opts) → character handle
  build(app, o = {}) {
    app = Object.assign({}, DEFAULT_APP, app || {}); const hero = !!o.hero, detail = o.detail !== false; const B = BODY[app.body] || BODY[1];
    const root = new T.Group(); const scale = lerp(0.92, 1.08, app.height) * (o.scale || 1); const h = { group: root, app, hero, a: { mode: 'idle', phase: Math.random() * 6, spd: 0, spdN: 0, atkT: 0, atkKind: 0, hit: 0, pitch: 0, aim: 0, fight: false }, cur: {}, mats: {} };
    const skin = this.mat(SKINS[app.skin % SKINS.length] || app.skinHex || '#d9a37c', 0.55), hairM = this.mat(app.hairColor, 0.5);
    const suitMap = hero ? suitTex(app.suit, app.c1, app.c2) : null;
    const topM = hero ? this.mat(0xffffff, 0.4, 0.25, { map: suitMap }) : this.mat(app.outfitCol, 0.85), botM = hero ? this.mat(0xffffff, 0.4, 0.25, { map: suitMap }) : this.mat(app.bottomCol, 0.8);
    if (hero) { topM.map.colorSpace = T.SRGBColorSpace; } const bootM = this.mat(hero ? app.bootsCol : (o.shoe || '#2a2a2a'), 0.5, hero ? 0.4 : 0.1), gloveM = this.mat(hero ? app.glovesCol : app.skin, 0.5, 0.3);
    h.mats = { skin, hair: hairM, top: topM, bot: botM };
    const J = (p, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); p.add(g); return g; };
    const pelvis = J(root, 0, 0.93, 0); h.pelvis = pelvis; const spine = J(pelvis, 0, 0.04, 0); h.spine = spine;
    // pelvis & torso
    const hips = this.boxm(B.w * 0.9, 0.2, B.t * 0.95, botM); hips.position.y = -0.02; pelvis.add(hips);
    const torso = this.boxm(B.w, 0.5, B.t, topM); torso.position.y = 0.27; spine.add(torso); h.torso = torso;
    const chestTop = this.boxm(B.w * 1.06, 0.18, B.t * 1.02, topM); chestTop.position.y = 0.44; spine.add(chestTop);
    const shW = B.w / 2 + B.ar + 0.015, shY = 0.47;
    const neck = J(spine, 0, 0.55, 0); const nk = this.limb(0.08, 0.045, 0.05, skin); nk.position.y = 0.06; neck.add(nk); const headJ = J(neck, 0, 0.06, 0); h.head = headJ;
    // arms
    const mkArm = (s) => {
      const sh = J(spine, s * shW, shY, 0); sh.add(this.ball(B.ar * 1.35, topM)); const ua = this.limb(0.3, B.ar, B.ar * 0.88, (!hero && app.outfit === 0) ? skin : topM); sh.add(ua);
      const el = J(sh, 0, -0.3, 0); el.add(this.ball(B.ar * 0.95, (!hero && app.outfit === 0) ? skin : topM)); const la = this.limb(0.27, B.ar * 0.88, B.ar * 0.7, hero ? botM : (app.outfit === 0 || app.outfit === 5 ? skin : topM)); el.add(la);
      const hand = this.ball(B.ar * 0.95, hero ? gloveM : skin, 1, 1.15, 1); hand.position.y = -0.3; el.add(hand);
      if (hero && app.gloves === 0) { const gl = this.limb(0.12, B.ar * 1.0, B.ar * 0.85, gloveM); gl.position.y = -0.14; el.add(gl); }
      if (hero && app.suit === 2) { const pad = this.boxm(0.17, 0.12, 0.17, this.mat(app.c2, 0.4, 0.6)); pad.position.set(s * 0.02, 0.03, 0); sh.add(pad); }
      return { sh, el, hand };
    };
    h.aL = mkArm(-1); h.aR = mkArm(1);
    // legs
    const mkLeg = (s) => {
      const hp = J(pelvis, s * B.w * 0.26, -0.06, 0); hp.add(this.ball(B.lr * 1.05, botM)); const th = this.limb(0.46, B.lr, B.lr * 0.8, botM); hp.add(th);
      const kn = J(hp, 0, -0.46, 0); kn.add(this.ball(B.lr * 0.8, botM)); const sn = this.limb(0.44, B.lr * 0.78, B.lr * 0.6, (!hero && app.outfit === 5 && false) ? skin : botM); kn.add(sn);
      const ft = this.boxm(0.1, 0.07, 0.24, bootM); ft.position.set(0, -0.46, 0.05); kn.add(ft);
      if (hero && (app.boots === 0 || app.boots === 1 || app.boots === 2)) { const bt = this.limb(0.2, B.lr * 0.8, B.lr * 0.7, bootM); bt.position.y = -0.24; kn.add(bt); if (app.boots === 2) { const w = this.boxm(0.02, 0.1, 0.2, this.mat(app.c2, 0.4, 0.5)); w.position.set(s * 0.085, -0.3, -0.04); kn.add(w); } }
      if (hero && app.suit === 2) { const kp = this.boxm(0.13, 0.12, 0.08, this.mat(app.c2, 0.4, 0.6)); kp.position.set(0, 0, 0.07); kn.add(kp); }
      return { hp, kn };
    };
    h.lL = mkLeg(-1); h.lR = mkLeg(1);
    // outfit extras
    if (!hero) {
      if (app.outfit === 3) { const coat = this.boxm(B.w * 1.12, 0.62, B.t * 1.15, this.mat('#f2f4f6', 0.8)); coat.position.set(0, -0.13, 0); pelvis.add(coat); const c2 = this.boxm(B.w * 1.1, 0.34, B.t * 1.1, this.mat('#f2f4f6', 0.8)); c2.position.y = 0.37; spine.add(c2); }
      if (app.outfit === 1) { const hood = this.ball(0.13, topM, 1.1, 0.9, 1); hood.position.set(0, 0.02, -0.08); neck.add(hood); }
      if (app.outfit === 2 || app.outfit === 4) { const lap = this.boxm(B.w * 1.08, 0.5, B.t * 1.06, this.mat(app.outfit === 4 ? '#22262e' : app.outfitCol, 0.8)); lap.position.y = 0.27; spine.add(lap); const sl = this.boxm(0.1, 0.45, 0.02, this.mat('#e8e8e8', 0.8)); sl.position.set(0, 0.28, B.t / 2 + 0.01); spine.add(sl); if (app.outfit === 4) { const tie = this.boxm(0.05, 0.3, 0.02, this.mat('#a02030', 0.6)); tie.position.set(0, 0.3, B.t / 2 + 0.03); spine.add(tie); } }
    }
    // hero extras: emblem, belt, cape-less
    if (hero) {
      const em = new T.Mesh(geo('plane', () => new T.PlaneGeometry(1, 1)), new T.MeshBasicMaterial({ map: emblemTex(app.emblem, app.emblemCol, app.c2), transparent: true, toneMapped: false })); em.material.color.setScalar(1.4); em.scale.set(0.2, 0.2, 1); em.position.set(0, 0.34, B.t / 2 + 0.012); spine.add(em);
      const belt = this.boxm(B.w * 0.96, 0.06, B.t * 0.98, this.mat(app.c2, 0.4, 0.5)); belt.position.y = 0.02; spine.add(belt);
      if (app.suit === 2) { const pl = this.boxm(B.w * 1.0, 0.3, B.t * 1.08, this.mat(app.c2, 0.4, 0.6)); pl.position.y = 0.34; spine.add(pl); const pl2 = em.clone(); pl2.position.z = B.t / 2 + 0.065; spine.add(pl2); em.visible = false; }
    }
    // head
    const fv = [[1, 1, 1], [0.94, 1.06, 0.98], [1.06, 0.97, 1.04], [1.0, 1.0, 1.06], [1.04, 0.98, 1]][app.face % 5];
    const head = this.ball(0.112, skin, fv[0], 1.14 * fv[1], fv[2]); head.position.y = 0.11; headJ.add(head); h.headMesh = head;
    const jaw = this.boxm(0.15 * fv[0], 0.07, 0.15 * fv[2], skin); jaw.position.set(0, 0.04, 0.012); headJ.add(jaw);
    const eyeY = 0.125, hide = hero && app.mask >= 2;
    if (detail) {
      const iris = this.mat(app.eye, 0.3), white = this.mat('#eef0f0', 0.4), dark = this.mat('#1a1010', 0.5), glow = hero && app.mask >= 1 ? new T.MeshBasicMaterial({ color: new C3(app.eyeGlow).multiplyScalar(2.2), toneMapped: false }) : null;
      if (!(hero && app.mask >= 4) && !hide) for (const s of [-1, 1]) { const w = this.ball(0.021, white, 1, 0.8, 0.6); w.position.set(s * 0.04, eyeY, 0.098); headJ.add(w); const ir = this.ball(0.012, hero && glow ? glow : iris, 1, 1, 0.5); ir.position.set(s * 0.04, eyeY, 0.113); headJ.add(ir); const br = this.boxm(0.045, 0.01, 0.01, hairM); br.position.set(s * 0.042, eyeY + 0.03, 0.105); br.rotation.z = s * -0.1; headJ.add(br); }
      if (!hide) { const nose = this.boxm(0.02, 0.04, 0.03, skin); nose.position.set(0, eyeY - 0.03, 0.115); headJ.add(nose); const mo = this.boxm(0.05, 0.008, 0.01, dark); mo.position.set(0, eyeY - 0.075, 0.1); headJ.add(mo); for (const s of [-1, 1]) { const ear = this.ball(0.02, skin, 0.6, 1.2, 1); ear.position.set(s * 0.115 * fv[0], eyeY - 0.01, 0); headJ.add(ear); } }
    }
    // facial hair
    if (!hide && app.facial > 0 && !(hero && app.mask >= 3)) {
      if (app.facial === 1) { const s = this.ball(0.114, this.mat(app.hairColor, 0.9, 0, { transparent: true, opacity: 0.4 }), fv[0] * 1.0, 0.7, fv[2]); s.position.y = 0.065; headJ.add(s); }
      if (app.facial === 2 || app.facial >= 3) { const m = this.boxm(0.075, 0.016, 0.02, hairM); m.position.set(0, eyeY - 0.055, 0.108); headJ.add(m); }
      if (app.facial === 3) { const g = this.boxm(0.04, 0.05, 0.03, hairM); g.position.set(0, eyeY - 0.12, 0.1); headJ.add(g); }
      if (app.facial === 4) { const b = this.ball(0.12, hairM, fv[0], 0.65, fv[2] * 1.02); b.position.set(0, 0.055, 0.012); headJ.add(b); }
    }
    // hair
    if (!hide) {
      const hs = app.hair; const cap = (r, sy = 0.62, y = 0.15) => { const g = new T.Mesh(geo('cap' + sy, () => new T.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI * sy)), hairM); g.scale.set(r * fv[0], r * 1.14 * fv[1], r * fv[2]); g.position.y = 0.11; g.castShadow = true; headJ.add(g); return g; };
      if (hs === 1) cap(0.114, 0.5); else if (hs === 2) { cap(0.12, 0.58); const t = this.boxm(0.14, 0.04, 0.06, hairM); t.position.set(0, 0.215, 0.07); headJ.add(t); }
      else if (hs === 3) { cap(0.12, 0.6); const t = this.boxm(0.17, 0.05, 0.1, hairM); t.position.set(0.02, 0.225, 0.06); t.rotation.z = -0.25; headJ.add(t); }
      else if (hs === 4) { cap(0.124, 0.66); const b = this.boxm(0.24, 0.3, 0.07, hairM); b.position.set(0, 0.02, -0.09); headJ.add(b); for (const s of [-1, 1]) { const sd = this.boxm(0.03, 0.2, 0.15, hairM); sd.position.set(s * 0.115, 0.09, -0.02); headJ.add(sd); } }
      else if (hs === 5) { const m = this.boxm(0.04, 0.09, 0.22, hairM); m.position.set(0, 0.23, 0); headJ.add(m); cap(0.112, 0.4); }
      else if (hs === 6) { cap(0.115, 0.55); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, b = this.ball(0.05, hairM); b.position.set(Math.cos(a) * 0.09, 0.2 + (i % 2) * 0.02, Math.sin(a) * 0.09); headJ.add(b); } const t = this.ball(0.06, hairM); t.position.y = 0.245; headJ.add(t); }
      else if (hs === 7) { cap(0.12, 0.58); const p = this.ball(0.05, hairM); p.position.set(0, 0.17, -0.14); headJ.add(p); const q = this.limb(0.18, 0.035, 0.015, hairM); q.position.set(0, 0.16, -0.15); headJ.add(q); }
    }
    // masks
    if (hero && app.mask > 0) {
      const c1 = this.mat(app.c1, 0.35, 0.3), c2 = this.mat(app.c2, 0.35, 0.4), eyeM = new T.MeshBasicMaterial({ color: new C3(app.eyeGlow).multiplyScalar(2.4), toneMapped: false });
      if (app.mask === 1) { const b = this.boxm(0.235, 0.05, 0.215, c1); b.position.set(0, eyeY, 0.012); headJ.add(b); for (const s of [-1, 1]) { const e = this.boxm(0.04, 0.02, 0.01, eyeM); e.position.set(s * 0.042, eyeY, 0.111); headJ.add(e); } }
      else if (app.mask === 2) { const g = new T.Mesh(geo('cap0.8', () => new T.SphereGeometry(1, 16, 10, 0, TAU, 0, Math.PI * 0.8)), c1); g.scale.set(0.12 * fv[0], 0.133 * fv[1], 0.122 * fv[2]); g.position.y = 0.11; g.castShadow = true; headJ.add(g); for (const s of [-1, 1]) { const e = this.boxm(0.045, 0.016, 0.01, eyeM); e.position.set(s * 0.042, eyeY, 0.116); e.rotation.z = s * -0.18; headJ.add(e); const ear = this.boxm(0.02, 0.07, 0.03, c1); ear.position.set(s * 0.06, 0.25, -0.02); ear.rotation.z = s * -0.25; headJ.add(ear); } const fin = this.boxm(0.01, 0.07, 0.16, c2); fin.position.set(0, 0.25, -0.01); headJ.add(fin); }
      else if (app.mask === 3 || app.mask === 5) { const g = new T.Mesh(geo('ballh', () => new T.SphereGeometry(1, 16, 12)), c1); g.scale.set(0.125 * fv[0], 0.146 * fv[1], 0.13 * fv[2]); g.position.y = 0.11; g.castShadow = true; headJ.add(g); const v = this.boxm(0.19, app.mask === 3 ? 0.07 : 0.035, 0.05, eyeM); v.position.set(0, eyeY, 0.1); headJ.add(v); const crest = this.boxm(0.02, 0.05, 0.2, c2); crest.position.set(0, 0.26, 0); headJ.add(crest); }
      else if (app.mask === 4) { const v = this.boxm(0.21, 0.045, 0.1, eyeM); v.position.set(0, eyeY, 0.075); headJ.add(v); const band = this.boxm(0.235, 0.06, 0.22, c1); band.position.set(0, eyeY, 0.0); headJ.add(band); }
    }
    root.scale.setScalar(scale); h.scale = scale; h.shoW = shW; h.B = B;
    root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    return h;
  },
  // pose targets
  animate(h, dt) {
    const a = h.a, c = h.cur; a.phase += dt; const T0 = {};
    const set = (k, v) => (T0[k] = v);
    const B = h.B; const mode = a.mode; let bob = 0, rootPitch = 0, rootRoll = 0, rootYaw = 0, rootY = 0, k = 16;
    const spdN = a.spdN, freq = 2.2 + a.spd * 0.55; const ph = a.runPh = (a.runPh || 0) + dt * (mode === 'run' ? clamp(freq, 2.2, 15) : 0) * Math.PI * 2 * 0.5;
    const sw = Math.sin(ph), co = Math.cos(ph);
    // defaults (idle)
    const br = Math.sin(a.phase * 1.8) * 0.02;
    T0.pelvisX = 0; T0.spineX = br; T0.spineY = 0; T0.spineZ = 0; T0.headX = -br; T0.headY = 0; T0.aLsx = 0.04; T0.aLsz = 0.08; T0.aRsx = 0.04; T0.aRsz = -0.08; T0.aLe = -0.15; T0.aRe = -0.15; T0.lLh = 0; T0.lRh = 0; T0.lLk = 0; T0.lRk = 0; T0.aLsy = 0; T0.aRsy = 0;
    if (a.fight && mode === 'idle') { T0.aLsx = -1.1; T0.aRsx = -1.0; T0.aLsz = 0.2; T0.aRsz = -0.2; T0.aLe = -1.7; T0.aRe = -1.8; T0.lLh = -0.35; T0.lRh = 0.35; T0.lLk = 0.4; T0.lRk = 0.4; T0.spineX = 0.18; rootY = -0.06; }
    if (mode === 'run' || mode === 'walk') {
      const run = mode === 'run', n = a.spdN, sprint = h.hero && n > 0.55; const amp = run ? 0.55 + n * 0.6 : 0.35;
      T0.lLh = sw * amp; T0.lRh = -sw * amp; T0.lLk = Math.max(0, -co * (run ? 1.3 : 0.5) + (run ? 0.3 : 0)) * (0.7 + n * 0.5); T0.lRk = Math.max(0, co * (run ? 1.3 : 0.5) + (run ? 0.3 : 0)) * (0.7 + n * 0.5);
      if (sprint) { const q = clamp((n - 0.55) / 0.45, 0, 1); T0.lLh = sw * (0.9 + q * 0.5) - 0.2; T0.lRh = -sw * (0.9 + q * 0.5) - 0.2; T0.lLk = (0.9 + Math.max(0, -co) * 1.5); T0.lRk = (0.9 + Math.max(0, co) * 1.5); T0.aLsx = 1.15 + q * 0.5; T0.aRsx = 1.15 + q * 0.5; T0.aLsz = 0.15; T0.aRsz = -0.15; T0.aLe = -0.25; T0.aRe = -0.25; T0.spineX = 0.55 + q * 0.6; T0.headX = -0.4 - q * 0.45; rootPitch = 0; bob = 0.03; }
      else { T0.aLsx = -sw * amp * 0.9; T0.aRsx = sw * amp * 0.9; T0.aLe = -0.3 - (run ? 0.9 : 0.1) * (0.5 + n); T0.aRe = -0.3 - (run ? 0.9 : 0.1) * (0.5 + n); T0.spineX = (run ? 0.12 + n * 0.3 : 0.03); T0.spineY = sw * (run ? 0.15 : 0.06); bob = Math.abs(co) * (run ? 0.06 : 0.02); }
    } else if (mode === 'air') {
      const up = a.vy > 0; T0.lLh = up ? -0.9 : -0.4; T0.lRh = up ? 0.4 : 0.5; T0.lLk = up ? 1.1 : 0.4; T0.lRk = up ? 0.3 : 0.6; T0.aLsz = 0.9; T0.aRsz = -0.9; T0.aLsx = up ? -0.3 : 0.2; T0.aRsx = up ? -0.3 : 0.2; T0.spineX = a.spdN > 0.5 ? 0.6 : 0.1;
      if (h.hero && a.spdN > 0.55) { T0.aLsx = 1.2; T0.aRsx = 1.2; T0.aLsz = 0.15; T0.aRsz = -0.15; T0.lLh = 0.2; T0.lRh = -0.5; T0.lLk = 0.8; T0.lRk = 0.5; T0.spineX = 0.9; }
    } else if (mode === 'slide') { rootY = -0.45; T0.spineX = -0.55; T0.lLh = -1.35; T0.lRh = -1.1; T0.lLk = 0.1; T0.lRk = 0.5; T0.aLsx = 0.9; T0.aRsx = 0.9; T0.aLsz = 0.4; T0.aRsz = -0.4; T0.aLe = -0.4; T0.aRe = -0.4; }
    else if (mode === 'wallrun') { T0.lLh = sw * 0.9; T0.lRh = -sw * 0.9; T0.lLk = 0.5 + Math.max(0, -co); T0.lRk = 0.5 + Math.max(0, co); T0.aLsx = 1.6; T0.aRsx = 1.6; T0.aLe = -0.5; T0.aRe = -0.5; T0.spineX = 0.1; }
    else if (mode === 'dodge') { rootY = -0.2; T0.spineZ = a.side * 0.7; T0.spineX = 0.35; T0.aLsx = -0.9; T0.aRsx = -0.9; T0.aLe = -1.3; T0.aRe = -1.3; T0.lLh = -0.5; T0.lRh = 0.6; T0.lLk = 0.8; T0.lRk = 0.4; }
    else if (mode === 'crash') { rootPitch = Math.sin(a.phase * 14) * 0.15; T0.spineX = 0.3; T0.aLsz = 1.2; T0.aRsz = -1.2; T0.lLh = -0.8; T0.lRh = 0.6; T0.lLk = 1; T0.lRk = 0.4; rootY = -0.35; }
    else if (mode === 'ko') { rootPitch = -Math.PI / 2 * 0.98; rootY = 0.1; T0.aLsz = 0.5; T0.aRsz = -0.5; T0.lLh = 0.2; T0.lRh = -0.2; k = 10; }
    else if (mode === 'cheer') { const w = Math.sin(a.phase * 8); T0.aLsx = -2.7 + w * 0.2; T0.aRsx = -2.7 - w * 0.2; T0.aLsz = 0.3; T0.aRsz = -0.3; T0.aLe = -0.3; T0.aRe = -0.3; rootY = Math.abs(Math.sin(a.phase * 5)) * 0.05; }
    else if (mode === 'photo') { T0.aLsx = -1.35; T0.aRsx = -1.35; T0.aLe = -1.9; T0.aRe = -1.9; T0.aLsz = 0.15; T0.aRsz = -0.15; T0.headX = 0.1; }
    else if (mode === 'phone') { T0.aRsx = -1.7; T0.aRe = -1.9; T0.aRsz = -0.2; T0.headY = 0.2; }
    else if (mode === 'tied') { T0.aLsx = 0.6; T0.aRsx = 0.6; T0.aLsz = 0.1; T0.aRsz = -0.1; T0.aLe = -0.2; T0.aRe = -0.2; T0.spineX = 0.2; T0.headX = 0.3; rootY = -0.2; T0.lLh = -1.3; T0.lRh = -1.3; T0.lLk = 1.4; T0.lRk = 1.4; }
    else if (mode === 'help') { const w = Math.sin(a.phase * 7); T0.aLsx = -2.6 + w * 0.3; T0.aRsx = -2.6 - w * 0.3; T0.aLsz = 0.4; T0.aRsz = -0.4; T0.aLe = -0.2; T0.aRe = -0.2; }
    else if (mode === 'flee') { T0.lLh = sw * 0.8; T0.lRh = -sw * 0.8; T0.lLk = Math.max(0, -co) * 1.3; T0.lRk = Math.max(0, co) * 1.3; T0.aLsx = -1.2 + sw * 0.5; T0.aRsx = -1.2 - sw * 0.5; T0.aLe = -1.4; T0.aRe = -1.4; T0.spineX = 0.2; bob = Math.abs(co) * 0.05; }
    else if (mode === 'cast') { T0.aRsx = -1.55; T0.aRe = -0.05; T0.aLsx = 0.6; T0.aLsz = 0.5; T0.spineY = -0.4; T0.spineX = 0.15; }
    else if (mode === 'tornado') { T0.aLsz = 1.5; T0.aRsz = -1.5; T0.aLsx = 0; T0.aRsx = 0; rootYaw = a.phase * 18; T0.spineX = 0.1; }
    else if (mode === 'talk') { const g1 = Math.sin(a.phase * 3.1); T0.aRsx = -0.7 + g1 * 0.3; T0.aRe = -1.2 + g1 * 0.4; T0.aLsx = -0.3; T0.aLe = -0.8; T0.headY = Math.sin(a.phase * 1.3) * 0.12; }
    else if (mode === 'sleep') { rootPitch = -Math.PI / 2; rootY = 0.15; T0.aLsz = 0.1; T0.aRsz = -0.1; }
    else if (mode === 'hold') { T0.aLsx = -0.9; T0.aRsx = -0.9; T0.aLe = -1.2; T0.aRe = -1.2; }
    // attacks overlay
    if (a.atkT > 0) {
      const dur = a.atkDur || 0.35, f = 1 - a.atkT / dur, s = Math.sin(Math.min(1, f) * Math.PI); a.atkT -= dt; const kind = a.atkKind;
      if (kind === 0 || kind === 1) { const R = kind === 0; T0[R ? 'aRsx' : 'aLsx'] = -1.55 * s - 0.2; T0[R ? 'aRe' : 'aLe'] = -0.1; T0[R ? 'aLsx' : 'aRsx'] = -1.0; T0[R ? 'aLe' : 'aRe'] = -1.7; T0.spineY = (R ? -1 : 1) * 0.9 * s; T0.spineX = 0.25; T0.lLh = -0.4; T0.lRh = 0.4; T0.lLk = 0.3; T0.lRk = 0.3; }
      else if (kind === 2) { T0.lRh = -1.6 * s; T0.lRk = 0.2; T0.spineX = -0.25 * s; T0.aLsx = -0.9; T0.aRsx = -0.9; T0.aLe = -1.5; T0.aRe = -1.5; T0.lLk = 0.5; }
      else if (kind === 3) { const up = f < 0.4 ? f / 0.4 : 1, dn = f < 0.4 ? 0 : (f - 0.4) / 0.6; T0.aLsx = T0.aRsx = -2.6 * (1 - dn) - 0.3 * dn; T0.aLe = T0.aRe = -0.2; T0.spineX = -0.3 * up + 0.9 * dn; T0.lLk = T0.lRk = 0.4 * dn; rootY = -0.15 * dn; }
      else if (kind === 4) { T0.aRsx = -1.6; T0.aRe = 0; T0.aLsx = 1.2; T0.spineY = -0.5; T0.spineX = 0.9; T0.lLh = 0.9; T0.lRh = -0.9; T0.lLk = 0.6; T0.lRk = 0.2; }
    }
    if (a.hit > 0) { a.hit -= dt; T0.spineX = (T0.spineX || 0) - 0.5 * clamp(a.hit * 4, 0, 1); T0.headX = (T0.headX || 0) - 0.4 * clamp(a.hit * 4, 0, 1); }
    // apply with damping
    for (const key in T0) c[key] = c[key] === undefined ? T0[key] : damp(c[key], T0[key], k, dt);
    h.pelvis.position.y = 0.93 + rootY * 0.9 - bob * 0 + bob * 0.5; h.pelvis.rotation.x = c.pelvisX || 0;
    h.spine.rotation.set(c.spineX, c.spineY, c.spineZ); h.head.rotation.set(c.headX, c.headY, 0);
    h.aL.sh.rotation.set(c.aLsx, c.aLsy, c.aLsz); h.aR.sh.rotation.set(c.aRsx, c.aRsy, c.aRsz); h.aL.el.rotation.x = c.aLe; h.aR.el.rotation.x = c.aRe;
    h.lL.hp.rotation.x = c.lLh; h.lR.hp.rotation.x = c.lRh; h.lL.kn.rotation.x = c.lLk; h.lR.kn.rotation.x = c.lRk;
    if (mode === 'slide' || mode === 'crash') { h.pelvis.position.y = 0.55; }
    h.group.rotation.x = damp(h.group.rotation.x, rootPitch + a.pitch, 14, dt); h.group.rotation.z = damp(h.group.rotation.z, rootRoll + (a.roll || 0), 10, dt);
    h.inner = h.inner || 0; h.group.position.y += 0; if (rootYaw) h.spine.rotation.y += rootYaw;
  },
  ghostMat: {},
  ghost(h, color = 0x66ccff, opacity = 0.5) {
    const key = color + ':' + opacity; const gm = this.ghostMat[key] || (this.ghostMat[key] = new T.MeshBasicMaterial({ color: new C3(color).multiplyScalar(1.6), transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    const g = h.group.clone(true); g.traverse((m) => { if (m.isMesh) { m.material = gm; m.castShadow = false; } }); return g;
  },
};
// Preset NPC look generator
function randomNPCApp(kind) {
  const outf = kind === 'cop' ? 'cop' : null; const pal = ['#3f6aa0', '#a04040', '#4a8a5a', '#8a6a3a', '#6a4a8a', '#c9c9c9', '#2a2a2a', '#d0a030', '#4a9aaa'];
  return { skin: rndi(0, 6), body: rndi(0, 3), height: Math.random(), hair: rndi(0, 7), hairColor: pick(['#1a1008', '#3a2414', '#6a4a2a', '#b08a4a', '#c8c8c8', '#8a2a1a', '#0a0a0a']), eye: pick(['#3a2a1a', '#2a4a7a', '#3a6a3a']), facial: Math.random() < 0.2 ? rndi(1, 4) : 0, face: rndi(0, 4), outfit: rndi(0, 5), outfitCol: pick(pal), bottomCol: pick(['#2a2f3d', '#3a3a3a', '#4a3a2a', '#1a1a22', '#5a6a8a']), voice: rndi(0, 3) };
}
