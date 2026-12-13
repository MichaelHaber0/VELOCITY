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
  outfit: 0, outfitCol: '#2567aa', bottomCol: '#344461',
  suit: 0, c1: '#17597e', c2: '#ffad27', emblem: 2, emblemCol: '#fafdff', mask: 2, boots: 0, bootsCol: '#203752', gloves: 0, glovesCol: '#ffad27', lightning: '#66ddff', trail: 0, eyeGlow: '#66ddff', runfx: 0,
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

// grayscale relief map for the torso: pecs, abs, linea alba, ribs (u=0.5 is the chest centre line)
let _torsoBump = null;
function torsoBump() {
  if (_torsoBump) return _torsoBump;
  const W = 256, H = 512, tx = new T.CanvasTexture(makeCanvas(W, H, (g) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); const cx = W / 2;
    const groove = (w, a, fn) => { g.save(); g.strokeStyle = `rgba(0,0,0,${a})`; g.lineWidth = w; g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 5; g.beginPath(); fn(); g.stroke(); g.restore(); };
    const bulge = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.scale(rx, ry); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, `rgba(255,255,255,${a})`); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); };
    for (const sd of [-1, 1]) { bulge(cx + sd * 33, 190, 36, 30, 0.55); for (let r = 0; r < 3; r++) for (const c of [0.5]) bulge(cx + sd * 15, 280 + r * 58, 20, 26, 0.32); }
    bulge(cx, 130, 60, 26, 0.18);
    groove(4, 0.8, () => { g.moveTo(cx, 160); g.lineTo(cx, 420); });
    for (let r = 0; r < 3; r++) groove(3.2, 0.7, () => { const y = 279 + r * 58; g.moveTo(cx - 32, y); g.quadraticCurveTo(cx, y + 6, cx + 32, y); });
    for (const sd of [-1, 1]) {
      groove(4, 0.75, () => { g.moveTo(cx + sd * 3, 232); g.bezierCurveTo(cx + sd * 30, 240, cx + sd * 56, 232, cx + sd * 66, 205); });
      for (let r = 0; r < 4; r++) groove(2.6, 0.5, () => { const y = 238 + r * 26; g.moveTo(cx + sd * 66, y); g.lineTo(cx + sd * 84, y + 12); });
      groove(3, 0.5, () => { g.moveTo(cx + sd * 36, 168); g.quadraticCurveTo(cx + sd * 60, 150, cx + sd * 74, 150); });
    }
  }));
  tx.colorSpace = T.NoColorSpace; tx.anisotropy = 8; _torsoBump = tx; return tx;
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
// ---------- sculpting helpers ----------
const _gs = (t) => Math.exp(-t * t);
const _sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function _smoothArr(a, passes) { for (let p = 0; p < passes; p++) { const o = a.slice(); for (let i = 1; i < a.length - 1; i++) a[i] = (o[i - 1] + o[i] * 2 + o[i + 1]) / 4; } }
function ringsFrom(keys, N) {
  const out = [], F = ['rx', 'rz', 'cx', 'cz'];
  for (let i = 0; i < N; i++) { const f = i / (N - 1) * (keys.length - 1), k = Math.min(keys.length - 2, Math.floor(f)), u = f - k, a = keys[k], b = keys[k + 1]; const r = { y: lerp(a.y, b.y, u) }; for (const fl of F) r[fl] = lerp(a[fl] || 0, b[fl] || 0, u); out.push(r); }
  for (const fl of F) { const arr = out.map((r) => r[fl]); _smoothArr(arr, 2); out.forEach((r, i) => (r[fl] = arr[i])); }
  return out;
}
function loft(rings, seg, pw = 2.4) {
  const n = rings.length, pos = [], uv = [], idx = [], ex = 2 / pw; let ymin = 1e9, ymax = -1e9; for (const r of rings) { ymin = Math.min(ymin, r.y); ymax = Math.max(ymax, r.y); }
  for (let i = 0; i < n; i++) { const r = rings[i]; for (let j = 0; j <= seg; j++) { const th = j / seg * TAU, s = Math.sin(th), c = Math.cos(th); pos.push((r.cx || 0) + r.rx * Math.sign(s) * Math.pow(Math.abs(s), ex), r.y, (r.cz || 0) + r.rz * Math.sign(c) * Math.pow(Math.abs(c), ex)); uv.push(j / seg, (r.y - ymin) / ((ymax - ymin) || 1)); } }
  const flip = rings[0].y < rings[n - 1].y;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const nr = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * (seg + 1), b = a + seg; const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
// limb: profile pts [[t, r]] along -y, t 0..1
function limbGeo(len, prof, seg, rzK = 0.93, pw = 2.2) {
  const N = prof.length * 3, keys = prof.map(([t, r]) => ({ y: -t * len, rx: r, rz: r * rzK })); return loft(ringsFrom(keys, N), seg, pw);
}
const _HP = [{ jaw: 0.22, cheek: 0.03, chin: 0.06, brow: 0.04, nose: 0.15 }, { jaw: 0.3, cheek: 0.07, chin: 0.08, brow: 0.06, nose: 0.17 }, { jaw: 0.12, cheek: 0.0, chin: 0.03, brow: 0.02, nose: 0.12 }, { jaw: 0.1, cheek: 0.03, chin: 0.1, brow: 0.06, nose: 0.16 }, { jaw: 0.2, cheek: 0.01, chin: 0.04, brow: 0.02, nose: 0.11 }];
function headGeo(face, lod) {
  return geo('head' + face + lod, () => {
    const ws = lod ? 40 : 20, hs = lod ? 30 : 14; const g = new T.SphereGeometry(1, ws, hs), p = g.attributes.position, P = _HP[face % 5];
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const front = _sm(-0.15, 0.55, z), ax = Math.abs(x);
      const low = _sm(0.12, -0.95, y); x *= 1 - P.jaw * low; if (z > 0) z *= 1 - 0.1 * low; else z *= 1 - 0.04 * low;
      if (y < -0.35 && z > 0) z += P.chin * _sm(-0.35, -0.85, y) * 0.5;
      x *= 1 + P.cheek * _gs(y / 0.28) * front;
      z += P.brow * _gs((y - 0.26) / 0.09) * _sm(0.35, 0.85, z) * (1 - 0.45 * ax);
      z -= 0.05 * _gs((ax - 0.36) / 0.13) * _gs((y - 0.12) / 0.11) * front;
      z += P.nose * _gs(x / 0.095) * _gs((y + 0.16) / 0.17) * _sm(0.55, 0.95, z);
      z += 0.045 * _gs((ax - 0.11) / 0.05) * _gs((y + 0.28) / 0.06) * front;
      z += 0.03 * _gs((y + 0.56) / 0.06) * _gs(x / 0.26) * front;
      z -= 0.04 * _gs((y + 0.7) / 0.05) * _gs(x / 0.2) * front;
      z -= 0.05 * _sm(0.4, 0.95, y) * front;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); const nr = g.attributes.normal; for (let iy = 0; iy <= hs; iy++) { const a = iy * (ws + 1), b = a + ws; const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); }
    return g;
  });
}
const _faceCache = {};
function faceTex(app, W) {
  const skin = app.skinHex || SKINS[app.skin % SKINS.length] || '#d9a37c'; const key = [skin, app.eye, app.hairColor, app.facial, app.face, W].join('|'); if (_faceCache[key]) return _faceCache[key];
  const H = W / 2, U = W / TAU, s = W / 512; const hc = new C3(app.hairColor);
  const t = canvasTex(W, H, (g) => {
    const px = (x, y) => { const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)); return [Math.atan2(z, -x) / TAU * W, Math.acos(clamp(y, -1, 1)) / Math.PI * H]; };
    g.fillStyle = skin; g.fillRect(0, 0, W, H);
    const blob = (x, y, rx, ry, col, blur, rot = 0) => { const [cx, cy] = px(x, y); g.save(); g.filter = `blur(${blur * s}px)`; g.fillStyle = col; g.beginPath(); g.ellipse(cx, cy, rx * U, ry * U, rot, 0, TAU); g.fill(); g.restore(); };
    for (const sd of [-1, 1]) {
      blob(sd * 0.52, -0.22, 0.16, 0.1, 'rgba(210,100,90,0.20)', 5); blob(sd * 0.36, 0.12, 0.2, 0.1, 'rgba(70,35,30,0.30)', 4); blob(sd * 0.36, 0.2, 0.2, 0.05, 'rgba(60,30,30,0.25)', 3);
      blob(sd * 0.17, -0.2, 0.035, 0.18, 'rgba(60,30,25,0.22)', 3); blob(sd * 0.09, -0.3, 0.03, 0.02, 'rgba(30,10,10,0.85)', 1);
      // eye
      const [ex, ey] = px(sd * 0.36, 0.12); g.save(); g.fillStyle = '#f1efe9'; g.beginPath(); g.ellipse(ex, ey, 0.085 * U, 0.042 * U, 0, 0, TAU); g.fill(); g.fillStyle = app.eye; g.beginPath(); g.arc(ex, ey, 0.037 * U, 0, TAU); g.fill(); g.fillStyle = '#080606'; g.beginPath(); g.arc(ex, ey, 0.018 * U, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(ex - 0.012 * U, ey - 0.014 * U, 0.008 * U, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(25,12,10,0.85)'; g.lineWidth = 2.2 * s; g.beginPath(); g.ellipse(ex, ey, 0.09 * U, 0.046 * U, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.restore();
      // brow
      const [b0x, b0y] = px(sd * 0.14, 0.33), [b1x, b1y] = px(sd * 0.36, 0.4), [b2x, b2y] = px(sd * 0.58, 0.33); g.save(); g.strokeStyle = '#' + hc.clone().multiplyScalar(0.8).getHexString(); g.globalAlpha = 0.92; g.lineCap = 'round'; g.lineWidth = (0.045 + (app.face === 1 || app.face === 3 ? 0.012 : 0)) * U; g.beginPath(); g.moveTo(b0x, b0y + 3 * s); g.quadraticCurveTo(b1x, b1y - 4 * s, b2x, b2y + 2 * s); g.stroke(); g.restore();
    }
    // lips
    const [mx, my] = px(0, -0.56); g.save(); g.fillStyle = '#' + new C3(skin).lerp(new C3('#a8484e'), 0.5).getHexString(); g.beginPath(); g.ellipse(mx, my - 0.004 * U, 0.12 * U, 0.02 * U, 0, 0, TAU); g.fill(); g.fillStyle = '#' + new C3(skin).lerp(new C3('#b85a5c'), 0.55).getHexString(); g.beginPath(); g.ellipse(mx, my + 0.022 * U, 0.1 * U, 0.024 * U, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(50,15,15,0.8)'; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(mx - 0.12 * U, my); g.quadraticCurveTo(mx, my + 0.012 * U, mx + 0.12 * U, my); g.stroke(); g.restore();
    // facial hair
    const hairCol = '#' + hc.getHexString(); const dots = (x0, x1, y0, y1, n, a) => { g.save(); g.fillStyle = hairCol; for (let i = 0; i < n; i++) { const x = rnd(x0, x1), y = rnd(y0, y1); if (x * x + y * y > 0.96) continue; const [qx, qy] = px(x, y); g.globalAlpha = a * rnd(0.5, 1); g.fillRect(qx, qy, 1.6 * s, 1.6 * s); } g.restore(); };
    const poly = (pts, a, blur) => { g.save(); g.filter = `blur(${blur * s}px)`; g.globalAlpha = a; g.fillStyle = hairCol; g.beginPath(); pts.forEach(([x, y], i) => { const [qx, qy] = px(x, y); i ? g.lineTo(qx, qy) : g.moveTo(qx, qy); }); g.closePath(); g.fill(); g.restore(); };
    const f = app.facial;
    if (f === 1) dots(-0.7, 0.7, -0.95, -0.3, 2600 * s * s, 0.45);
    if (f === 2 || f === 3) poly([[-0.2, -0.45], [0, -0.48], [0.2, -0.45], [0.26, -0.5], [0.14, -0.5], [0, -0.51], [-0.14, -0.5], [-0.26, -0.5]], 0.95, 1);
    if (f === 3) { poly([[-0.1, -0.68], [0.1, -0.68], [0.13, -0.88], [0, -0.98], [-0.13, -0.88]], 0.92, 1.5); }
    if (f === 4) { poly([[-0.75, 0.0], [-0.68, -0.4], [-0.5, -0.78], [-0.2, -1.0], [0.2, -1.0], [0.5, -0.78], [0.68, -0.4], [0.75, 0.0], [0.6, -0.32], [0.3, -0.45], [0.16, -0.52], [0.13, -0.6], [0.2, -0.62], [-0.2, -0.62], [-0.13, -0.6], [-0.16, -0.52], [-0.3, -0.45], [-0.6, -0.32]], 0.94, 1.2); dots(-0.8, 0.8, -1, -0.1, 1500 * s * s, 0.6); const [lx, ly] = px(0, -0.57); g.save(); g.fillStyle = '#' + new C3(skin).lerp(new C3('#a8484e'), 0.45).getHexString(); g.beginPath(); g.ellipse(lx, ly, 0.1 * U, 0.025 * U, 0, 0, TAU); g.fill(); g.restore(); }
  });
  _faceCache[key] = t; return t;
}
let _hairTex = null;
function hairTex() { return _hairTex || (_hairTex = (() => { const t = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const v = rndi(110, 255); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = rnd(0.6, 1.8); const x = rnd(0, w); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + rnd(-3, 3), h); g.stroke(); } }, true); t.repeat.set(3, 1); return t; })()); }
const UG = {};
function ug() { if (UG.sph) return UG; UG.sph = new T.SphereGeometry(1, 16, 11); UG.sphL = new T.SphereGeometry(1, 9, 6); UG.box = new T.BoxGeometry(1, 1, 1); UG.cyl = new T.CylinderGeometry(1, 1, 1, 10, 1); UG.cone = new T.ConeGeometry(1, 1, 8, 1); return UG; }
const _mx = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new V3(), _sc = new V3();
function MX(x, y, z, rx, ry, rz, sx, sy, sz) { _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _sc.set(sx, sy, sz); return _mx.compose(_p, _q, _sc).clone(); }
function Parts() { const m = new Map(); return { mute: false, pre: new Map(), add(j, g, mat, mx) { if (this.mute) return; const pm = this.pre.get(j); if (pm) mx = mx ? pm.clone().multiply(mx) : pm; let jm = m.get(j); if (!jm) m.set(j, jm = new Map()); let l = jm.get(mat); if (!l) jm.set(mat, l = []); const c = g.clone(); c.userData = {}; /* clone() shares userData with the source: keep the 'own' (dispose) flag per figure */ if (mx) c.applyMatrix4(mx); l.push(c); }, flush() { m.forEach((jm, j) => jm.forEach((l, mat) => { let g = l.length === 1 ? l[0] : PP.mergeGeometries(l, false); if (!g) { for (const x of l) { x.userData.own = true; const me = new T.Mesh(x, mat); me.castShadow = true; j.add(me); } return; } g.userData.own = true; const me = new T.Mesh(g, mat); me.castShadow = true; j.add(me); })); } }; }

// ---------- sculpted realistic hero body (skinned mesh from src/bodydata.js, built by tools/make_body.py) ----------
const RB = (() => {
  if (typeof BODY_META === 'undefined' || typeof BODY_B64 === 'undefined') return null;
  try {
    const S = 0.0035, ZC = 46, SOLE = -0.099, m = BODY_META, n = m.n, nt = m.t;
    const bin = atob(BODY_B64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    let off = 0; const take = (b) => { const r = u8.buffer.slice(off, off + b); off += b; return r; };
    const pos16 = new Int16Array(take(n * 6)), idx16 = new Uint16Array(take(nt * 6)), ti = new Uint8Array(take(n * 4)), tw = new Uint8Array(take(n * 4)), zone = new Uint8Array(take(n)), zt = new Uint8Array(take(n));
    const tf = (p) => new V3((p[0] - m.xc) * S, (p[1] - m.ymin) * S + SOLE, (p[2] - ZC) * S);
    const lp = {}; for (const k in m.lm) lp[k] = tf(m.lm[k]);
    const pos = new Float32Array(n * 3), sw = new Float32Array(n * 4), zf = new Float32Array(n), tzf = new Float32Array(n), si = new Uint16Array(n * 4);
    for (let i = 0; i < n; i++) { pos[3 * i] = (pos16[3 * i] / 100 - m.xc) * S; pos[3 * i + 1] = (pos16[3 * i + 1] / 100 - m.ymin) * S + SOLE; pos[3 * i + 2] = (pos16[3 * i + 2] / 100 - ZC) * S; zf[i] = zone[i]; tzf[i] = zt[i] / 255; for (let k = 0; k < 4; k++) { si[4 * i + k] = ti[4 * i + k]; sw[4 * i + k] = tw[4 * i + k] / 255; } }
    const geom = new T.BufferGeometry(); geom.setAttribute('position', new T.BufferAttribute(pos, 3)); geom.setIndex(new T.BufferAttribute(idx16, 1)); geom.computeVertexNormals();
    geom.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); geom.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); geom.setAttribute('aZone', new T.BufferAttribute(zf, 1)); geom.setAttribute('aZt', new T.BufferAttribute(tzf, 1));
    // bind pose (A-pose) world matrices, one per bone; limb bones are rotated so their local -Y runs along the limb
    const down = new V3(0, -1, 0), bm = (pt, to) => { const q = new T.Quaternion(); if (to) q.setFromUnitVectors(down, to.clone().sub(pt).normalize()); return new T.Matrix4().compose(pt, q, new V3(1, 1, 1)); };
    const L = lp, bindW = [bm(L.pelvis), bm(L.spine), bm(L.neck), bm(L.head), bm(L.shL, L.elL), bm(L.elL, L.wrL), bm(L.wrL, L.tipL), bm(L.shR, L.elR), bm(L.elR, L.wrR), bm(L.wrR, L.tipR), bm(L.hpL, L.knL), bm(L.knL, L.anL), bm(L.hpR, L.knR), bm(L.knR, L.anR)];
    const inv = bindW.map((x) => x.clone().invert());
    const len = { u: L.shL.distanceTo(L.elL), f: L.elL.distanceTo(L.wrL), t: L.hpL.distanceTo(L.knL), s: L.knL.distanceTo(L.anL) };
    const eyeL = tf(m.eyeL), eyeR = tf(m.eyeR);
    // skull fit (head-local, for hair / cowl pieces authored around the stylised head ellipsoid)
    const hj = L.head, fit = new T.Matrix4().compose(new V3(0, (L.top.y + 0.2 * (hj.y - L.top.y) - hj.y) * 0 + 0.077, 0.04), new T.Quaternion(), new V3(0.78, 0.89, 0.81));
    const hfit = new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(0, 0.052, 0.03), new T.Matrix4().multiplyMatrices(new T.Matrix4().makeScale(0.9, 0.92, 1.0), new T.Matrix4().makeTranslation(0, -0.11, 0)));
    // LOD copy (NPCs / enemies): position-grid vertex clustering, finer on the head so faces survive; zones never merge, so the mesh stays closed
    const lod = (() => {
      const P = geom.attributes.position, N = geom.attributes.normal, ix = geom.index.array, map = new Int32Array(n), cl = new Map(), acc = [];
      for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i), z = zf[i]; const head = y > 1.5 && Math.abs(x) < 0.13;
        const c = z === 9 ? 0.0045 : head ? 0.0075 : (z === 4 || z === 8) ? 0.013 : 0.024;
        const key = z + '|' + Math.floor(x / c) + '|' + Math.floor(y / c) + '|' + Math.floor(P.getZ(i) / c); let k = cl.get(key);
        if (k === undefined) { k = acc.length; cl.set(key, k); acc.push({ n: 0, p: [0, 0, 0], nm: [0, 0, 0], zt: 0, z, w: new Map() }); }
        const a2 = acc[k]; a2.n++; a2.p[0] += x; a2.p[1] += y; a2.p[2] += P.getZ(i); a2.nm[0] += N.getX(i); a2.nm[1] += N.getY(i); a2.nm[2] += N.getZ(i); a2.zt += tzf[i];
        for (let q = 0; q < 4; q++) { const wv = sw[4 * i + q]; if (wv > 0) a2.w.set(si[4 * i + q], (a2.w.get(si[4 * i + q]) || 0) + wv); }
        map[i] = k;
      }
      const m2 = acc.length, p2 = new Float32Array(m2 * 3), n2 = new Float32Array(m2 * 3), z2 = new Float32Array(m2), t2 = new Float32Array(m2), si2 = new Uint16Array(m2 * 4), sw2 = new Float32Array(m2 * 4);
      for (let k = 0; k < m2; k++) {
        const a2 = acc[k], inv = 1 / a2.n; p2[3 * k] = a2.p[0] * inv; p2[3 * k + 1] = a2.p[1] * inv; p2[3 * k + 2] = a2.p[2] * inv;
        const l = Math.hypot(a2.nm[0], a2.nm[1], a2.nm[2]) || 1; n2[3 * k] = a2.nm[0] / l; n2[3 * k + 1] = a2.nm[1] / l; n2[3 * k + 2] = a2.nm[2] / l; z2[k] = a2.z; t2[k] = a2.zt * inv;
        const ws = [...a2.w.entries()].sort((u, v) => v[1] - u[1]).slice(0, 4); let tot = 0; for (const e of ws) tot += e[1]; ws.forEach((e, q) => { si2[4 * k + q] = e[0]; sw2[4 * k + q] = e[1] / tot; });
      }
      const idx = []; for (let t = 0; t < ix.length; t += 3) { const A = map[ix[t]], Bq = map[ix[t + 1]], C = map[ix[t + 2]]; if (A !== Bq && Bq !== C && A !== C) idx.push(A, Bq, C); }
      const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.BufferAttribute(p2, 3)); g2.setAttribute('normal', new T.BufferAttribute(n2, 3)); g2.setIndex(new T.BufferAttribute(m2 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
      g2.setAttribute('skinIndex', new T.BufferAttribute(si2, 4)); g2.setAttribute('skinWeight', new T.BufferAttribute(sw2, 4)); g2.setAttribute('aZone', new T.BufferAttribute(z2, 1)); g2.setAttribute('aZt', new T.BufferAttribute(t2, 1));
      return g2;
    })();
    return { lp, len, geom, lod, inv, eyeL, eyeR, hfit };
  } catch (e) { console.warn('realistic body unavailable', e); return null; }
})();
const REAL_MATS = [];
// per-character face design: deterministic from the appearance (or explicit app.fa / app.fb overrides for named characters)
function faceParams(app, skinHex) {
  let h = 2166136261; const key = [app.name || '', app.hairColor, app.eye, app.skin, app.face, app.body].join('|');
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  const r = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
  const fs = app.face % 5, sk = new C3(skinHex), lum = sk.r * 0.3 + sk.g * 0.55 + sk.b * 0.15, dark = Math.max(0, 1 - lum * 1.6);
  const fa = app.fa || [(fs === 1 || fs === 3 ? 1.3 : 1) * (0.8 + r() * 0.6), (fs === 1 ? 0.9 : 0.4) + r() * 0.5, (fs === 4 ? 1.25 : fs === 3 ? 0.9 : 1) * (0.85 + r() * 0.5), app.facial || 0];
  const fb = app.fb || [lum > 0.5 && r() < 0.3 ? 0.5 + r() * 0.5 : 0, (app.age != null ? app.age : r() * 0.5), 0.45 + r() * 0.55, 0];
  const fm = [[0, 0, 0], [0.05, 0.004, 0.02], [-0.06, -0.003, 0.05], [0.08, 0.006, 0], [-0.03, -0.002, 0.03]][fs];
  const lip = app.lipHex ? new C3(app.lipHex) : sk.clone().lerp(new C3('#b03f4a').lerp(new C3('#5a2a2e'), dark), 0.68 + 0.1 * r());
  const brow = new C3(app.browHex || app.hairColor).multiplyScalar(0.78); if (brow.r + brow.g + brow.b > 1.9) brow.multiplyScalar(0.8);
  const F = app.gender === 'f' ? 1 : 0; if (F && !app.fa) { fa[0] *= 0.62; fa[2] *= 1.25; fa[1] += 0.25; fa[3] = 0; } if (F) { fm[0] -= 0.05; fb[1] *= 0.6; fb[2] = Math.min(1, fb[2] * 1.2 + 0.15); if (!app.lipHex) lip.lerp(new C3('#b8344a'), 0.25 * (1 - dark)); }
  return { fa: new T.Vector4(...fa), fb: new T.Vector4(...fb), fm: new T.Vector3(...fm), lip, brow, fem: F };
}
function realBodyMat(app, skinHex, hood, civ, hairVol) {
  const FP = faceParams(app, skinHex);
  const U = { uSkin: { value: (() => { const k = new C3(skinHex), w = Math.pow(k.g, 1.5); return k.lerp(new C3('#c98a66'), 0.3 * w).multiplyScalar(0.95 - 0.42 * w); })() }, uC1: { value: new C3(app.c1) }, uC2: { value: new C3(app.c2) }, uGlove: { value: new C3(app.glovesCol) }, uBoot: { value: new C3(app.bootsCol) }, uLight: { value: new C3(app.lightning) }, uEye: { value: new C3(app.eye) },
    uEyeL: { value: RB.eyeL }, uEyeR: { value: RB.eyeR }, uCivil: { value: civ ? 1 : 0 }, uHair: { value: new C3(app.hairColor) }, uHairVol: { value: hairVol || 0 }, uHeadY: { value: RB.eyeL.y }, uHeadZ: { value: RB.lp.head.z }, uShirt: { value: new C3(app.outfitCol) }, uPants: { value: new C3(app.bottomCol) }, uShoe: { value: new C3(civ ? civ.shoe : '#2a2a2a') }, uDesign: { value: app.suit }, uHood: { value: hood ? 1 : 0 }, uNight: UNI.uNight, uFA: { value: FP.fa }, uFB: { value: FP.fb }, uFM: { value: FP.fm }, uLip: { value: FP.lip }, uBrowC: { value: FP.brow }, uGlowE: { value: app.glowEye ? 1 : 0 }, uFem: { value: FP.fem } };
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.1 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute float aZone; attribute float aZt; flat varying float vZone; varying float vZt; varying vec3 vObj; varying vec3 vNObj; varying float vHairM; uniform float uHairVol,uHeadY,uHeadZ; uniform vec3 uFM,uEyeL,uEyeR;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vZone=aZone; vZt=aZt; vObj=position; vNObj=normal; vHairM=0.;
 if(aZone>8.5&&aZone<9.5){ vec3 ec=(position.x<0.)?uEyeL:uEyeR; transformed=ec+(position-ec)*1.07; }
 if((aZone<0.5||aZone>9.5)&&position.y>1.53){ float jw=smoothstep(1.64,1.56,position.y)*smoothstep(1.53,1.57,position.y); float fr=smoothstep(-0.02,0.05,position.z); transformed.x*=1.+uFM.x*jw; transformed.z+=uFM.y*jw*fr*smoothstep(0.0,0.05,abs(position.x)+0.05); transformed.x*=1.+uFM.z*exp(-pow((position.y-1.6)/0.03,2.))*0.5; }
 if(uHairVol>0.&&aZone<0.5){ float fz=smoothstep(uHeadZ-0.015,uHeadZ+0.06,position.z); float hl=mix(uHeadY-0.025,uHeadY+0.085,fz); hl=mix(hl,uHeadY+0.04,smoothstep(0.05,0.075,abs(position.x))*(1.-fz*0.6)); vHairM=smoothstep(hl-0.004,hl+0.012,position.y); transformed+=normal*uHairVol*vHairM*(0.55+0.45*smoothstep(hl,hl+0.05,position.y)); }`);
    sh.fragmentShader = `flat varying float vZone; varying float vZt; varying vec3 vObj; varying vec3 vNObj; varying float vHairM; uniform vec3 uHair; uniform vec3 uSkin,uC1,uC2,uGlove,uBoot,uLight,uEye,uEyeL,uEyeR,uShirt,uPants,uShoe,uLip,uBrowC; uniform float uDesign,uHood,uNight,uCivil,uGlowE,uFem; uniform vec4 uFA,uFB;
    float fcH(vec3 p){ p=fract(p*0.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float fcN(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(fcH(i),fcH(i+vec3(1,0,0)),f.x),mix(fcH(i+vec3(0,1,0)),fcH(i+vec3(1,1,0)),f.x),f.y),mix(mix(fcH(i+vec3(0,0,1)),fcH(i+vec3(1,0,1)),f.x),mix(fcH(i+vec3(0,1,1)),fcH(i+vec3(1,1,1)),f.x),f.y),f.z); }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float gR=0.5, gM=0.1, gGlow=0., gHair=0.; vec3 bcol;
    {
      int z=int(vZone+0.5); float y=vObj.y, x=vObj.x; vec3 suit=uC1;
      if(uDesign>0.5&&uDesign<1.5) suit=mix(uC1,uC2,step(0.,x));
      else if(uDesign>1.5&&uDesign<2.5) suit=mix(uC1,uC1*0.45,step(0.5,fract(y*9.)));
      else if(uDesign>2.5&&uDesign<3.5) suit=mix(uC1,uC2,step(abs(y-1.36),0.07));
      else if(uDesign>3.5&&uDesign<4.5){ suit=uC1*0.3; suit=mix(suit,uC2,step(0.9,fract((x*0.6+y*0.9)*8.))); }
      else if(uDesign>4.5) suit=mix(uC1,uC2,clamp((y-0.2)/1.6,0.,1.));
      float belt=step(abs(y-1.03),0.024)*step(abs(x),0.165);
      if(uDesign<0.5) suit=mix(suit,uC2,belt);
      gR=0.58; gM=0.06; bcol=suit;
      if(z==9){ vec3 ec=(x<0.)?uEyeL:uEyeR; vec3 d=vObj-ec; vec3 dn=normalize(d); float rho=acos(clamp(dn.z,-1.,1.))/0.5; float ang=atan(dn.y,dn.x);
        vec3 sc=vec3(0.94,0.93,0.91); sc=mix(sc,vec3(0.85,0.52,0.5),smoothstep(0.5,0.95,abs(dn.x))*0.4); sc*=1.-0.4*smoothstep(0.15,0.85,dn.y); sc*=1.-0.15*smoothstep(-0.2,-0.8,dn.y); sc=mix(sc,vec3(0.78,0.3,0.3),0.12*smoothstep(0.75,1.2,fcN(vec3(ang*5.,rho*7.,1.))*rho));
        float fib=0.5+0.5*sin(ang*54.+fcN(vec3(ang*4.,rho*5.,2.))*5.); float fib2=fcN(vec3(ang*18.,rho*9.,3.));
        vec3 ir=uEye*(0.45+0.65*fib*0.6+0.5*fib2); if(uGlowE>0.5) ir=uEye*(1.7+1.3*fib+0.8*fib2)*(0.55+0.9*smoothstep(0.25,0.6,rho)); ir=mix(ir,uEye*1.7+vec3(0.08,0.06,0.02),0.55*smoothstep(0.38,0.5,rho)*(1.-smoothstep(0.55,0.75,rho))); ir*=0.55+0.6*smoothstep(0.3,0.7,rho); ir*=1.-0.7*smoothstep(0.82,1.,rho);
        bcol=mix(sc,ir,smoothstep(1.04,0.97,rho)); bcol=mix(bcol,uGlowE>0.5?uEye*3.2:vec3(0.008),smoothstep(0.38,0.33,rho));
        vec2 cl=dn.xy-vec2(-0.2,0.24); bcol=mix(bcol,vec3(2.2),smoothstep(0.085,0.055,length(cl))); bcol=mix(bcol,vec3(1.1),0.5*smoothstep(0.05,0.03,length(dn.xy-vec2(0.17,-0.2))));
        gR=0.06; gM=0.; }
      else if(z==0||z==10){ bcol=uSkin; gR=0.55; gM=0.; }
      else if(z==4){ bcol=uGlove; gR=0.5; gM=0.3; }
      else if(z==3 && vZt>0.62){ bcol=uGlove; gR=0.5; gM=0.3; }
      else if(z==8){ bcol=uBoot; gR=0.45; gM=0.35; }
      else if(z==7 && vZt>0.4){ bcol=mix(uBoot,uC2,step(abs(vZt-0.4),0.025)); gR=0.45; gM=0.35; }
      if(z==1){ float nk=smoothstep(1.49,1.5,y)*(1.-smoothstep(0.07,0.1,abs(x))); bcol=mix(bcol,mix(uSkin,suit,uHood),nk); if(nk>0.5&&uHood<0.5){ gR=0.55; gM=0.; } }
      float lat=(1.-smoothstep(0.006,0.011,abs(vObj.z+0.004)))*smoothstep(0.6,0.85,abs(vNObj.x)); if(uDesign<3.5&&(z==1||z==2||z==3||z==5||z==6||(z==7&&vZt<0.4))) gGlow=lat;
      if(uCivil>0.5&&z!=9){ // pre-powers civilian: painted shirt / trousers / shoes on the same sculpt
        vec3 c=uSkin; float r=0.55;
        float hem=0.985+0.012*sin(x*28.); float top=smoothstep(hem-0.004,hem+0.004,y);
        if(z==1||z==5){ c=mix(uPants,uShirt,top); r=mix(0.84,0.86,top); float nk=(z==1?1.:0.)*smoothstep(1.488,1.497,y)*(1.-smoothstep(0.06,0.1,abs(x))); c=mix(c,uSkin,nk); r=mix(r,0.55,nk); }
        else if(z==2||z==3){ float sl=smoothstep(1.262+0.01*sin(x*40.),1.272+0.01*sin(x*40.),y)*step(abs(x),0.4); c=mix(uSkin,uShirt,sl); r=mix(0.55,0.86,sl); }
        else if(z==6||z==7){ c=uPants; r=0.84; }
        else if(z==8){ c=uShoe; r=0.5; }
        float fold=0.96+0.04*sin(y*70.+x*30.); if(c!=uSkin&&z!=8) c*=fold;
        bcol=c; gR=r; gM=0.; gGlow=0.;
      }
      if((z==0||z==10||z==1)&&y>1.512&&abs(x)<0.11&&z!=9){ // ---- procedural face: brows, lids, lips, nostrils, pores, blush, freckles, stubble/beard
        float ey=uEyeL.y, ex=abs(uEyeL.x), ax=abs(x), fy=y-ey; float fr=smoothstep(0.03,0.11,vObj.z), fw=smoothstep(-0.03,0.05,vObj.z);
        vec3 c=uSkin; float pn=fcN(vObj*700.), pn2=fcN(vObj*190.), pn3=fcN(vObj*55.);
        c*=0.955+0.06*pn+0.03*pn2+0.025*pn3; gR=0.5+0.12*pn2;
        float blush=exp(-pow((ax-0.058)/0.032,2.)-pow((fy+0.038)/0.03,2.)); c=mix(c,c*vec3(1.05,0.88,0.88),blush*uFB.z*fr*0.5);
        float nose=exp(-pow(ax/0.02,2.)-pow((fy+0.03)/0.02,2.)); c=mix(c,c*vec3(1.05,0.9,0.88),nose*0.35*fr);
        vec2 ep=vec2(ax-ex,fy);
        float soc=exp(-dot(ep*vec2(1./0.03,1./0.021),ep*vec2(1./0.03,1./0.021))); c*=1.-0.2*soc*fr; c=mix(c,c*vec3(0.92,0.84,0.92),0.4*exp(-pow(ep.x/0.022,2.)-pow((ep.y+0.016)/0.009,2.))*fr);
        float lidy=0.0105-9.*ep.x*ep.x; float lash=smoothstep(0.0022+0.0013*uFem,0.0007,abs(ep.y-lidy))*step(abs(ep.x),0.021+0.004*uFem); c=mix(c,vec3(0.025,0.015,0.012),lash*(0.85+0.15*uFem)*fr); c=mix(c,c*vec3(0.8,0.7,0.85),uFem*0.35*exp(-pow(ep.x/0.02,2.)-pow((ep.y-0.02)/0.008,2.))*fr);
        float cr=smoothstep(0.0025,0.0008,abs(ep.y-(lidy+0.0075)))*step(abs(ep.x),0.022); c*=1.-0.22*cr*fr;
        float by=ey+0.029+uFA.y*0.011*(1.-pow((ax-0.04)/0.032,2.))-0.2*(ax-0.036); float bt=0.0046*uFA.x*(1.-0.55*smoothstep(0.034,0.06,ax))*(0.6+0.4*smoothstep(0.008,0.03,ax));
        float bm=smoothstep(bt,bt*0.35,abs(y-by))*smoothstep(0.009,0.017,ax)*(1.-smoothstep(0.056,0.064,ax))*fr; float bs=0.7+0.5*fcN(vec3(x*1400.,y*220.,vObj.z*1400.)); c=mix(c,uBrowC*bs,bm*0.93); gR=mix(gR,0.6,bm);
        float lm=ey-0.088; float lx=ax/0.027; float line=lm+0.0032*lx*lx; float lw=sqrt(max(0.,1.-lx*lx)); float uh=0.0066*uFA.z*lw*(1.-0.3*exp(-pow(ax/0.0045,2.))); float lh=0.0094*uFA.z*lw;
        float upper=smoothstep(0.0004,-0.0004,line-y)*smoothstep(0.0004,-0.0004,y-line-uh); float lower=smoothstep(0.0004,-0.0004,y-line)*smoothstep(0.0004,-0.0004,line-lh-y); float lip=max(upper,lower)*fr;
        c=mix(c,uLip*(0.92+0.16*pn),lip*0.92); c=mix(c,vec3(0.09,0.03,0.035),smoothstep(0.0011,0.0002,abs(y-line))*smoothstep(1.08,0.9,lx)*fr*(0.7+0.3*smoothstep(0.3,1.,lx)));
        c=mix(c,c*0.88,smoothstep(0.0035,0.0012,abs(y-(line-lh-0.003)))*smoothstep(1.,0.4,lx)*fr); gR=mix(gR,0.32,lower*fr); gR=mix(gR,0.45,upper*fr);
        float nd=exp(-pow((ax-0.0105)/0.0038,2.)-pow((fy+0.0575)/0.002,2.)); c*=1.-0.6*nd*fr;
        float t=clamp((-fy-0.055)/0.045,0.,1.); float nl=exp(-pow((ax-mix(0.018,0.033,t))/0.0032,2.))*step(0.055,-fy)*step(-fy,0.098); c*=1.-(0.05+0.09*uFB.y)*nl*fr;
        float fr2=exp(-pow(ax/0.05,2.)-pow((fy+0.028)/0.032,2.)); float fk=step(0.8,fcN(vObj*340.)); c=mix(c,c*vec3(0.78,0.58,0.46),fk*fr2*uFB.x*fr);
        float fh=smoothstep(ey+0.038,ey+0.05,y)*(1.-smoothstep(ey+0.085,ey+0.1,y))*fr*(1.-smoothstep(0.06,0.09,ax)); c*=1.-0.07*uFB.y*smoothstep(0.88,1.,sin(y*420.+pn3*3.))*fh;
        float cf=exp(-pow((ax-ex-0.026)/0.008,2.)-pow(fy/0.014,2.)); c*=1.-0.045*uFB.y*smoothstep(0.8,1.,sin(fy*330.+ax*260.))*cf*fw;
        float fa=uFA.w; if(fa>0.5){ float jaw=smoothstep(ey-0.05,ey-0.082,y)*(1.-smoothstep(0.075,0.095,ax))*smoothstep(1.525,1.54,y); float uyy=clamp((y-lm-0.006)/(ey-0.064-lm-0.006),0.,1.); float up=smoothstep(lm+0.003,lm+0.011,y)*smoothstep(ey-0.062,ey-0.07,y)*(1.-smoothstep(mix(0.026,0.011,uyy*uyy),mix(0.034,0.017,uyy*uyy),ax)); float chin=smoothstep(lm-0.008,lm-0.014,y)*(1.-smoothstep(0.014,0.024,ax))*smoothstep(1.525,1.54,y);
          float bm2=0.; float den=0.;
          if(fa<1.5){ bm2=max(jaw,up); den=0.38; } else if(fa<2.5){ bm2=up; den=0.9; } else if(fa<3.5){ bm2=max(up,chin); den=0.9; } else { bm2=max(max(jaw,up),chin); den=0.97; }
          bm2*=fw*(1.-lip); float dots=smoothstep(1.-den,1.-den+0.2,fcN(vObj*1100.)*0.7+fcN(vObj*400.)*0.3+0.22); c=mix(c,uBrowC*(0.7+0.5*pn),bm2*dots*0.9); c=mix(c,c*0.85,bm2*0.4*step(fa,1.5)); gR=mix(gR,0.8,bm2*dots); }
        { float sx=uEyeL.x<0.?-1.:1.; vec2 p0=vec2(sx*0.03,ey+0.036), p1=vec2(sx*0.056,ey-0.04); vec2 pq=vec2(x,y)-p0, dl=p1-p0; float tt=clamp(dot(pq,dl)/dot(dl,dl),0.,1.); float dd=length(pq-dl*tt)+0.0009*sin(tt*40.); float sc=smoothstep(0.0022,0.0006,dd)*step(0.02,uFB.w)*fr*uFB.w; c=mix(c,c*vec3(1.15,0.8,0.82)+vec3(0.05),sc*0.85); c=mix(c,c*0.55,smoothstep(0.0013,0.0006,abs(dd-0.0022))*step(0.02,uFB.w)*fr*0.7); float st=smoothstep(0.88,1.,sin(tt*dot(dl,dl)*2400.))*smoothstep(0.0034,0.002,dd)*step(0.02,uFB.w)*fr; c=mix(c,c*0.6,st*0.7); }
        bcol=c; }
      if(z==0&&vHairM>0.02){ float st=0.82+0.18*sin(vObj.x*340.+vObj.z*210.+vObj.y*90.); float hm=smoothstep(0.35,0.7,vHairM+0.12*sin(vObj.x*500.)*sin(vObj.z*430.)); bcol=mix(bcol,uHair*st,hm); gR=mix(gR,0.72,hm); gM=mix(gM,0.0,hm); gHair=hm; }
      diffuseColor.rgb=bcol;
    }`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n roughnessFactor=gR; metalnessFactor=gM;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += uLight*1.3*gGlow + (vZone<0.5||vZone>8.5?uSkin*0.05:vec3(0.));
      { float rf=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),2.6); totalEmissiveRadiance += vec3(0.30,0.42,0.7)*rf*(0.22+0.55*uNight)*(1.-0.85*gHair); }`);
  };
  m.customProgramCacheKey = () => 'realbody'; m.userData.fb = new C3(civ ? skinHex : app.c1).getHex(); REAL_MATS.push(m); if (REAL_MATS.length > 24) REAL_MATS.shift(); return m;
}
const BODY = [{ w: 0.36, t: 0.2, lr: 0.075, ar: 0.045 }, { w: 0.42, t: 0.22, lr: 0.085, ar: 0.05 }, { w: 0.48, t: 0.24, lr: 0.092, ar: 0.058 }, { w: 0.56, t: 0.3, lr: 0.105, ar: 0.062 }];
const Char = {
  mat(color, rough = 0.7, metal = 0.05, extra) { const m = new T.MeshStandardMaterial(Object.assign({ color: new C3(color), roughness: rough, metalness: metal }, extra)); return this.rim(m); },
  // Fresnel rim light: separates characters from the dark city and gives silhouettes volume (stronger at night)
  rim(m) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = UNI.uNight;
      sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float rf=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),2.6); totalEmissiveRadiance += vec3(0.30,0.42,0.7)*rf*(0.22+0.55*uNight); }`);
    };
    m.customProgramCacheKey = () => 'charrim'; return m;
  },
  limb(len, r0, r1, mat) { const g = geo('limb' + len.toFixed(2) + r0.toFixed(3) + r1.toFixed(3), () => { const x = new T.CylinderGeometry(r0, r1, len, 10, 1); x.translate(0, -len / 2, 0); return x; }); const m = new T.Mesh(g, mat); m.castShadow = true; return m; },
  ball(r, mat, sx = 1, sy = 1, sz = 1) { const m = new T.Mesh(geo('ball', () => new T.SphereGeometry(1, 14, 10)), mat); m.scale.set(r * sx, r * sy, r * sz); m.castShadow = true; return m; },
  boxm(w, h, d, mat) { const m = new T.Mesh(geo('box', () => new T.BoxGeometry(1, 1, 1)), mat); m.scale.set(w, h, d); m.castShadow = true; return m; },
  build(app, o = {}) {
    if (!o.noToy && this.toyOK && this.toyOK()) return this.buildToy(app, o);
    app = Object.assign({}, DEFAULT_APP, app || {}); const hero = !!o.hero, detail = o.detail !== false; const B = BODY[app.body] || BODY[1]; ug();
    const civil = !!(o.real && o.civil && !hero && RB); const real = !!(o.real && RB && (hero || civil)); const root = new T.Group(); const scale = lerp(0.92, 1.08, app.height) * (o.scale || 1); const h = { group: root, app, hero, a: { mode: 'idle', phase: Math.random() * 6, spd: 0, spdN: 0, atkT: 0, atkKind: 0, hit: 0, pitch: 0, aim: 0, fight: false }, cur: {}, mats: {} };
    const SEG = detail ? 18 : 10, skinHex = app.skinHex || SKINS[app.skin % SKINS.length] || '#d9a37c';
    const skin = this.mat(skinHex, 0.58, 0.0, { emissive: new C3(skinHex).multiplyScalar(0.06) }), hairM = this.mat(app.hairColor, 0.45, 0.12, { map: hairTex(), bumpMap: hairTex(), bumpScale: 0.6 });
    const suitMap = hero ? suitTex(app.suit, app.c1, app.c2) : null; const fab = { roughness: 0.62, metalness: 0.12 };
    const topM = hero ? this.mat(0xffffff, 0.42, 0.28, { map: suitMap }) : this.mat(app.outfitCol, 0.88), botM = hero ? this.mat(0xffffff, 0.42, 0.28, { map: suitMap }) : this.mat(app.bottomCol, 0.85);
    const bootM = this.mat(hero ? app.bootsCol : (o.shoe || '#2a2a2a'), 0.45, hero ? 0.45 : 0.1), gloveM = this.mat(hero ? app.glovesCol : skinHex, 0.5, hero ? 0.35 : 0);
    const accM = hero ? this.mat(app.c2, 0.35, 0.55) : null, glowM = hero ? new T.MeshBasicMaterial({ color: new C3(app.lightning).multiplyScalar(2.2), toneMapped: false }) : null;
    const torsoM = hero ? this.mat(0xffffff, 0.42, 0.28, { map: suitMap, bumpMap: torsoBump(), bumpScale: 2.4 }) : topM;
    h.mats = { skin, hair: hairM, top: topM, bot: botM };
    const J = (p, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); p.add(g); return g; };
    const LP = real ? RB.lp : null, dv = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
    const pelvis = real ? J(root, LP.pelvis.x, LP.pelvis.y, LP.pelvis.z) : J(root, 0, 0.93, 0); h.pelvis = pelvis; h.py = pelvis.position.y; const spine = real ? J(pelvis, ...dv(LP.spine, LP.pelvis)) : J(pelvis, 0, 0.04, 0); h.spine = spine;
    const P = Parts(); P.mute = real; const add = (j, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => P.add(j, g, m, MX(x, y, z, rx, ry, rz, sx, sy, sz));
    const sph = (j, m, r, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => add(j, detail ? UG.sph : UG.sphL, m, x, y, z, rx, ry, rz, r * sx, r * sy, r * sz), bx = (j, m, w, hh, d, x, y, z, rx, ry, rz) => add(j, UG.box, m, x, y, z, rx || 0, ry || 0, rz || 0, w, hh, d);
    // --- torso / hips ---
    const tk = [{ y: -0.12, rx: B.w * 0.4, rz: B.t * 0.47 }, { y: 0.04, rx: B.w * 0.385, rz: B.t * 0.44 }, { y: 0.18, rx: B.w * 0.44, rz: B.t * 0.49 }, { y: 0.33, rx: B.w * 0.53, rz: B.t * 0.56 }, { y: 0.44, rx: B.w * 0.56, rz: B.t * 0.5 }, { y: 0.51, rx: B.w * 0.42, rz: B.t * 0.4 }, { y: 0.555, rx: B.w * 0.2, rz: B.t * 0.28 }, { y: 0.585, rx: 0.025, rz: 0.025 }];
    const tr = ringsFrom(tk, 20); P.add(spine, loft(tr.slice().reverse(), SEG, 2.5), torsoM); const rzAt = (y) => { for (let i = 0; i < tr.length - 1; i++) { if (y >= tr[i].y && y <= tr[i + 1].y) return lerp(tr[i].rz, tr[i + 1].rz, (y - tr[i].y) / (tr[i + 1].y - tr[i].y)); } return B.t * 0.5; };
    const rxAt = (y) => { for (let i = 0; i < tr.length - 1; i++) { if (y >= tr[i].y && y <= tr[i + 1].y) return lerp(tr[i].rx, tr[i + 1].rx, (y - tr[i].y) / (tr[i + 1].y - tr[i].y)); } return B.w * 0.5; };
    const hk = [{ y: 0.07, rx: B.w * 0.41, rz: B.t * 0.45 }, { y: 0.0, rx: B.w * 0.45, rz: B.t * 0.5, cz: -0.008 }, { y: -0.09, rx: B.w * 0.46, rz: B.t * 0.52, cz: -0.01 }, { y: -0.16, rx: B.w * 0.4, rz: B.t * 0.45 }, { y: -0.2, rx: B.w * 0.18, rz: B.t * 0.22 }, { y: -0.215, rx: 0.02, rz: 0.02 }];
    P.add(pelvis, loft(ringsFrom(hk, 14), SEG, 2.4), botM);
    // --- neck / head joint ---
    const neck = real ? J(spine, ...dv(LP.neck, LP.spine)) : J(spine, 0, 0.55, 0); const headJ = real ? J(neck, ...dv(LP.head, LP.neck)) : J(neck, 0, 0.06, 0); if (!real) headJ.scale.setScalar(0.88); h.head = headJ; const hood = hero && app.mask >= 2;
    P.add(neck, loft(ringsFrom([{ y: 0.12, rx: 0.045, rz: 0.045 }, { y: 0.04, rx: 0.05, rz: 0.052 }, { y: -0.04, rx: 0.056, rz: 0.06 }], 6), 10, 2.2), hood ? topM : skin);
    // --- arms ---
    const shW = B.w / 2 + B.ar + 0.015, shY = 0.47; const sleeveLong = hero || app.outfit !== 0; const ar = B.ar;
    const uaP = [[0, ar * 1.05], [0.3, ar * 1.16], [0.7, ar * 0.96], [1, ar * 0.86]], faP = [[0, ar * 0.88], [0.22, ar * 0.95], [0.6, ar * 0.76], [1, ar * 0.6]];
    const uaG = limbGeo(0.3, uaP, detail ? 12 : 8), faG = limbGeo(0.27, faP, detail ? 12 : 8), uaS = limbGeo(0.16, [[0, ar * 1.14], [0.5, ar * 1.26], [1, ar * 1.22]], detail ? 12 : 8);
    const mkArm = (s) => {
      const sh = real ? J(spine, ...dv(s < 0 ? LP.shL : LP.shR, LP.spine)) : J(spine, s * shW, shY, 0); sph(sh, topM, ar * 1.12, 0, 0.005, 0, 1, 0.95, 1); P.add(sh, uaG, sleeveLong ? topM : skin);
      if (!sleeveLong) P.add(sh, uaS, topM);
      const el = J(sh, 0, real ? -RB.len.u : -0.3, 0); sph(el, sleeveLong ? (hero ? botM : topM) : skin, ar * 0.9, 0, 0, 0); P.add(el, faG, hero ? botM : (sleeveLong ? topM : skin));
      const hm = hero ? gloveM : skin; const hand = J(el, 0, real ? -RB.len.f : -0.3, 0);
      sph(hand, hm, 0.045, 0, -0.03, 0.0, 0.85, 1.15, 0.55);
      if (detail) { for (let i = 0; i < 4; i++) { add(hand, UG.cyl, hm, (i - 1.5) * 0.0165, -0.088, 0.012, 0.35, 0, 0, 0.0085, 0.056, 0.0085); } add(hand, UG.cyl, hm, s * -0.034, -0.045, 0.02, 0.4, 0, s * -0.7, 0.0095, 0.045, 0.0095); } else sph(hand, hm, 0.04, 0, -0.07, 0.01, 0.9, 1.1, 0.6);
      if (hero && app.gloves === 0) { P.add(el, limbGeo(0.12, [[0, ar * 0.7], [0.6, ar * 0.78], [1, ar * 0.9]], 10), gloveM, MX(0, -0.17, 0, 0, 0, 0, 1, 1, 1)); }
      if (hero && app.suit === 2) { sph(sh, accM, 0.095, s * 0.015, 0.025, 0, 1, 0.65, 1.05); bx(el, accM, 0.1, 0.12, 0.1, 0, -0.08, 0.01); }
      if (hero && glowM && app.suit !== 4) { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new V3(s * (ar * (1.0 + 0.1 * Math.sin(t * 3)) + 0.004), -0.3 * t, 0)); } P.add(sh, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 8, 0.0055, 4, false), glowM); const pts2 = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts2.push(new V3(s * (ar * (0.9 - 0.25 * t) + 0.004), -0.27 * t, 0)); } P.add(el, new T.TubeGeometry(new T.CatmullRomCurve3(pts2), 6, 0.005, 4, false), glowM); }
      return { sh, el, hand };
    };
    h.aL = mkArm(-1); h.aR = mkArm(1);
    // --- legs ---
    const lr = B.lr; const thP = [[0, lr * 1.22], [0.25, lr * 1.18], [0.7, lr * 0.95], [1, lr * 0.8]], shP = [[0, lr * 0.8], [0.2, lr * 0.88], [0.55, lr * 0.68], [1, lr * 0.52]];
    const thG = limbGeo(0.46, thP, detail ? 12 : 8, 0.95), shG = limbGeo(0.44, shP, detail ? 12 : 8, 0.95);
    const mkLeg = (s) => {
      const hp = real ? J(pelvis, ...dv(s < 0 ? LP.hpL : LP.hpR, LP.pelvis)) : J(pelvis, s * B.w * 0.26, -0.06, 0); P.add(hp, thG, botM); sph(hp, botM, lr * 1.1, 0, 0.01, 0);
      const kn = J(hp, 0, real ? -RB.len.t : -0.46, 0); sph(kn, botM, lr * 0.82, 0, 0, 0.005); P.add(kn, shG, botM);
      // foot
      const sole = hero || app.boots !== 3 ? bootM : this.mat('#e8e8e8', 0.6); const bt = hero ? app.boots : 3;
      const fk = [{ y: -0.08, rx: 0.036, rz: 0.04 }, { y: -0.03, rx: 0.046, rz: 0.044 }, { y: 0.07, rx: 0.052, rz: 0.04 }, { y: 0.15, rx: 0.05, rz: 0.028 }, { y: 0.215, rx: 0.036, rz: 0.017 }, { y: 0.235, rx: 0.016, rz: 0.008 }];
      const fg = loft(ringsFrom(fk, 10), 10, 2.6); fg.rotateX(Math.PI / 2); // along +z (toe)
      P.add(kn, fg, bootM, MX(0, -0.455, -0.02, 0, 0, 0, bt === 1 ? 1.12 : 1, bt === 1 ? 1.12 : 1, 1.02));
      if (bt !== 3 || true) bx(kn, sole, 0.1, 0.018, 0.27, 0, -0.5, 0.06);
      if (hero && bt <= 2) { P.add(kn, limbGeo(0.2, [[0, lr * 0.74], [0.45, lr * 0.64], [1, lr * 0.58]].map(([t, r]) => [t, r * (bt === 1 ? 1.14 : 1.05)]), 12, 0.95), bootM, MX(0, -0.255, 0, 0, 0, 0, 1, 1, 1)); bx(kn, accM, lr * 1.42, 0.012, lr * 1.42, 0, -0.258, 0); }
      if (bt === 2 && hero) { bx(kn, accM, 0.014, 0.1, 0.2, s * 0.085, -0.3, -0.05, 0.4); }
      if (hero && app.suit === 2) { bx(kn, accM, 0.13, 0.13, 0.08, 0, 0, lr * 0.85); }
      if (hero && glowM && app.suit !== 4) { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new V3(s * (lr * lerp(1.15, 0.8, t) + 0.004), -0.46 * t, 0)); } P.add(hp, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 8, 0.0055, 4, false), glowM); const p2 = []; for (let i = 0; i <= 6; i++) { const t = i / 6; p2.push(new V3(s * (lr * lerp(0.82, 0.55, t) + 0.004), -0.2 * t - 0.02, 0)); } P.add(kn, new T.TubeGeometry(new T.CatmullRomCurve3(p2), 6, 0.005, 4, false), glowM); }
      return { hp, kn };
    };
    h.lL = mkLeg(-1); h.lR = mkLeg(1);
    // --- civilian outfit extras ---
    if (!hero) {
      const white = this.mat('#f2f4f6', 0.8);
      if (app.outfit === 3) { const ck = [{ y: 0.02, rx: B.w * 0.5, rz: B.t * 0.58 }, { y: -0.25, rx: B.w * 0.56, rz: B.t * 0.62 }, { y: -0.55, rx: B.w * 0.6, rz: B.t * 0.64 }, { y: -0.6, rx: B.w * 0.6, rz: B.t * 0.64 }]; P.add(pelvis, loft(ringsFrom(ck, 8), SEG, 2.4), white); bx(spine, white, 0.07, 0.4, 0.02, -0.07, 0.3, rzAt(0.3) + 0.004, 0, 0, 0.35); bx(spine, white, 0.07, 0.4, 0.02, 0.07, 0.3, rzAt(0.3) + 0.004, 0, 0, -0.35); }
      if (app.outfit === 1) { sph(neck, topM, 0.13, 0, 0.0, -0.07, 1.1, 0.8, 0.9); bx(spine, this.mat('#d8d8d8', 0.9), 0.008, 0.13, 0.006, -0.03, 0.4, rzAt(0.4) + 0.004); bx(spine, this.mat('#d8d8d8', 0.9), 0.008, 0.13, 0.006, 0.03, 0.4, rzAt(0.4) + 0.004); sph(spine, topM, 1, 0, 0.12, rzAt(0.12) + 0.004, 0.14, 0.06, 0.012); }
      if (app.outfit === 2 || app.outfit === 4) { const lap = this.mat(app.outfit === 4 ? '#22262e' : app.outfitCol, 0.8); bx(spine, this.mat('#e8e8e8', 0.8), 0.1, 0.3, 0.012, 0, 0.38, rzAt(0.38) + 0.006); bx(spine, lap, 0.09, 0.34, 0.016, -0.075, 0.37, rzAt(0.37) + 0.012, 0, 0, 0.32); bx(spine, lap, 0.09, 0.34, 0.016, 0.075, 0.37, rzAt(0.37) + 0.012, 0, 0, -0.32); if (app.outfit === 4) bx(spine, this.mat(app.outfitCol, 0.5), 0.028, 0.26, 0.012, 0, 0.32, rzAt(0.32) + 0.016); if (app.outfit === 2) bx(spine, lap, B.w * 1.0, 0.05, B.t * 1.0, 0, -0.02, 0); }
      if (app.outfit === 0) bx(spine, topM, 0.1, 0.012, 0.01, 0, 0.5, rzAt(0.5) + 0.002);
      if (app.outfit === 5) bx(spine, white, 0.012, 0.5, 0.012, 0, 0.28, rzAt(0.28) + 0.004);
      bx(pelvis, this.mat('#2a1c14', 0.6, 0.2), B.w * 0.86, 0.035, B.t * 0.9, 0, 0.0, 0.0);
    }
    // --- hero extras ---
    if (hero) {
      const em = new T.Mesh(geo('plane', () => new T.PlaneGeometry(1, 1)), new T.MeshBasicMaterial({ map: emblemTex(app.emblem, app.emblemCol, app.c2), transparent: true, toneMapped: false })); em.material.color.setScalar(1.4); em.scale.set(real ? 0.17 : 0.2, real ? 0.17 : 0.2, 1); if (real) em.position.set(0, 0.29, 0.126); else em.position.set(0, 0.34, rzAt(0.34) + 0.016); spine.add(em);
      P.add(pelvis, loft(ringsFrom([{ y: 0.075, rx: B.w * 0.43, rz: B.t * 0.455 }, { y: 0.05, rx: B.w * 0.44, rz: B.t * 0.465 }, { y: 0.0, rx: B.w * 0.45, rz: B.t * 0.47 }, { y: -0.01, rx: B.w * 0.44, rz: B.t * 0.46 }], 4), SEG, 2.4), accM); bx(pelvis, glowM, 0.045, 0.035, 0.012, 0, 0.03, B.t * 0.47 + 0.004);
      if (app.suit === 2) { const pl = this.mat(app.c2, 0.4, 0.6); bx(spine, pl, B.w * 0.92, 0.2, 0.02, 0, 0.36, rzAt(0.36) + 0.006); em.position.z += 0.012; for (const sd of [-1, 1]) sph(spine, pl, 1, sd * (shW - 0.01), shY + 0.02, 0, 0.085, 0.045, 0.085); }
      if (glowM && app.suit !== 4) for (const sd of [-1, 1]) { const pts = []; for (let i = 0; i <= 8; i++) { const y = lerp(0.46, 0.05, i / 8), th = 1.05, sn = Math.sin(th), cs = Math.cos(th); pts.push(new V3(sd * (rxAt(y) * Math.pow(sn, 0.83) + 0.004), y, rzAt(y) * Math.pow(cs, 0.83) + 0.004)); } P.add(spine, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 0.006, 4, false), glowM); }
    }
    // --- head ---
    P.mute = false; if (real) P.pre.set(headJ, RB.hfit);
    const fv = [[1, 1, 1], [0.94, 1.06, 0.98], [1.06, 0.97, 1.04], [1.0, 1.0, 1.06], [1.04, 0.98, 1]][app.face % 5]; h.fv = fv;
    const faceMat = hood ? skin : new T.MeshStandardMaterial({ map: faceTex(app, detail ? 1024 : 512), roughness: 0.58, metalness: 0, emissive: new C3(skinHex).multiplyScalar(0.06) });
    const head = new T.Mesh(headGeo(app.face, detail ? 1 : 0), faceMat); head.scale.set(0.118 * fv[0], 0.134 * fv[1], 0.118 * fv[2]); head.position.y = 0.11; head.castShadow = true; if (!real) headJ.add(head); h.headMesh = head;
    const eyeY = 0.125, hide = hood;
    if (!hide && !real) for (const sd of [-1, 1]) { if (detail) sph(headJ, skin, 0.012, sd * 0.113 * fv[0], 0.105, -0.005, 0.5, 1.4, 1, 0, 0, sd * 0.2); }
    if (detail && !hide && !real) {
      const white = this.mat('#f1efe9', 0.3), iris = this.mat(app.eye, 0.25, 0.1), glow = hero && app.mask >= 1 ? new T.MeshBasicMaterial({ color: new C3(app.eyeGlow).multiplyScalar(2.2), toneMapped: false }) : null, pup = new T.MeshBasicMaterial({ color: 0x050303 }), shine = new T.MeshBasicMaterial({ color: 0xffffff });
      if (!(hero && app.mask >= 4)) for (const sd of [-1, 1]) { const ex = sd * 0.04 * fv[0], ez = 0.089 * fv[2]; sph(headJ, white, 0.0205, ex, eyeY, ez, 1, 0.95, 0.9); sph(headJ, glow || iris, 0.0125, ex, eyeY, ez + 0.0125, 1, 1, 0.5); if (!glow) { sph(headJ, pup, 0.006, ex, eyeY, ez + 0.0195, 1, 1, 0.4); sph(headJ, shine, 0.0028, ex - 0.0045, eyeY + 0.005, ez + 0.0205, 1, 1, 0.5); } sph(headJ, skin, 0.0235, ex, eyeY + 0.0045, ez - 0.0012, 1.06, 0.7, 1.02, -0.5); }
    }
    // --- hair ---
    let hairPaint = 0;
    if (!hide) {
      const hs = app.hair; const R = 0.118; const cap = (sc, thMax, tilt = 0.18, sy = 1.0, ox = 0, oy = 0.11, oz = 0) => { if (real) { hairPaint = Math.max(hairPaint, 0.012 + 0.012 * sc * (thMax > 0.45 ? 1 : 0.6)); return; } const g = geo('hcap' + thMax, () => new T.SphereGeometry(1, 22, 12, 0, TAU, 0, Math.PI * thMax)); add(headJ, g, hairM, ox, oy, oz, -tilt, 0, 0, R * sc * fv[0], R * sc * 1.14 * fv[1] * sy, R * sc * fv[2]); };
      const bl = (w, hh, d, x, y, z, rx = 0, ry = 0, rz = 0) => sph(headJ, hairM, 1, x, y, z, w, hh, d, rx, ry, rz);
      if (hs === 1) cap(1.015, 0.46, 0.3); else if (hs === 2) { cap(1.06, 0.48, 0.36); bl(0.085, 0.035, 0.07, 0, 0.215, 0.06, 0.4); }
      else if (hs === 3) { cap(1.06, 0.49, 0.38); bl(0.11, 0.04, 0.09, 0.025, 0.225, 0.06, 0.3, 0, -0.3); bl(0.06, 0.03, 0.05, 0.07, 0.2, 0.095, 0.2, 0, -0.5); }
      else if (hs === 4) { cap(1.08, 0.5, 0.4); P.add(headJ, loft(ringsFrom([{ y: 0.12, rx: 0.13, rz: 0.05, cz: -0.1 }, { y: 0.0, rx: 0.135, rz: 0.06, cz: -0.1 }, { y: -0.14, rx: 0.12, rz: 0.055, cz: -0.095 }, { y: -0.26, rx: 0.085, rz: 0.04, cz: -0.09 }, { y: -0.3, rx: 0.02, rz: 0.015, cz: -0.09 }], 10), 14, 2.2), hairM); for (const sd of [-1, 1]) bl(0.026, 0.12, 0.09, sd * 0.118 * fv[0], 0.07, -0.02, 0, 0, sd * 0.06); }
      else if (hs === 5) { cap(1.0, 0.36, 0.0); for (let i = 0; i < 7; i++) { const t = i / 6, ang = lerp(-0.7, 0.8, t); add(headJ, UG.cone, hairM, 0, 0.11 + Math.cos(ang) * 0.14, Math.sin(ang) * 0.12 - 0.01, ang * 0.9, 0, 0, 0.026, 0.085, 0.026); } }
      else if (hs === 6) { cap(1.04, 0.46, 0.3); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, rr = 0.088 + (i % 3) * 0.008, yy = 0.2 + (i % 2) * 0.02 - Math.abs(Math.sin(a)) * 0.01; bl(0.034, 0.034, 0.034, Math.cos(a) * rr * fv[0], yy, Math.sin(a) * rr * fv[2]); } for (let i = 0; i < 5; i++) bl(0.04, 0.04, 0.04, (i - 2) * 0.035, 0.23, (i % 2) * 0.04 - 0.01); }
      else if (hs === 7) { cap(1.06, 0.48, 0.36); bl(0.04, 0.04, 0.04, 0, 0.17, -0.125); const pts = [new V3(0, 0.15, -0.13), new V3(0, 0.06, -0.19), new V3(0, -0.05, -0.2), new V3(0, -0.15, -0.17)]; P.add(headJ, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 0.027, 8, false), hairM); }
    }
    // --- masks ---
    if (hero && app.mask > 0) {
      const c1 = this.mat(app.c1, 0.35, 0.3, { map: null }), c2 = this.mat(app.c2, 0.35, 0.4), eyeM = new T.MeshBasicMaterial({ color: new C3(app.eyeGlow).multiplyScalar(2.4), toneMapped: false });
      const hb = (sx, sy, sz, ph, y = 0.11) => { const g = geo('hm' + ph, () => new T.SphereGeometry(1, 20, 14, 0, TAU, 0, Math.PI * ph)); add(headJ, g, c1, 0, y, 0, 0, 0, 0, 0.112 * fv[0] * sx, 0.128 * fv[1] * sy, 0.112 * fv[2] * sz); };
      if (app.mask === 1) { bx(headJ, c1, 0.236 * fv[0], 0.052, 0.215 * fv[2], 0, eyeY, 0.012); for (const sd of [-1, 1]) bx(headJ, eyeM, 0.042, 0.02, 0.01, sd * 0.042, eyeY + 0.001, 0.116); }
      else if (app.mask === 2) { hb(1.07, 1.06, 1.1, 0.78); sph(headJ, c1, 1, 0, 0.022, 0.005, 0.105 * fv[0], 0.06, 0.1 * fv[2]); for (const sd of [-1, 1]) { bx(headJ, eyeM, 0.05, 0.018, 0.01, sd * 0.04, eyeY, 0.113, 0, 0, sd * 0.12); } bx(headJ, c2, 0.012, 0.03, 0.08, 0, 0.228, -0.025, 0.3); }
      else if (app.mask === 3 || app.mask === 5) { hb(1.07, 1.08, 1.1, 1.0); sph(headJ, c1, 1, 0, 0.035, 0.0, 0.11 * fv[0], 0.1, 0.105 * fv[2]); bx(headJ, eyeM, 0.19, app.mask === 3 ? 0.065 : 0.034, 0.05, 0, eyeY, 0.088); if (app.mask === 3) { bx(headJ, c2, 0.02, 0.14, 0.15, 0, 0.23, -0.01); } else { for (const sd of [-1, 1]) bx(headJ, c2, 0.012, 0.07, 0.1, sd * 0.118, 0.1, 0.02); } }
      else if (app.mask === 4) { bx(headJ, eyeM, 0.21, 0.045, 0.1, 0, eyeY, 0.078); bx(headJ, c1, 0.235 * fv[0], 0.06, 0.22 * fv[2], 0, eyeY, 0.0); }
    }
    P.flush();
    if (real) {
      const bones = [pelvis, spine, neck, headJ, h.aL.sh, h.aL.el, h.aL.hand, h.aR.sh, h.aR.el, h.aR.hand, h.lL.hp, h.lL.kn, h.lR.hp, h.lR.kn];
      const sk = new T.SkinnedMesh(o.lod ? RB.lod : RB.geom, realBodyMat(app, skinHex, hood, civil ? { shoe: o.shoe || '#2a2a2a' } : null, hairPaint)); sk.frustumCulled = false; sk.castShadow = true; root.add(sk); sk.bind(new T.Skeleton(bones, RB.inv), new T.Matrix4()); h.body = sk; h.bones = bones;
    }
    root.scale.setScalar(scale); if (real && !hero) { const bw = (app.gender === 'f' ? [0.72, 0.78, 0.85, 0.94] : [0.8, 0.86, 0.93, 1.04])[app.body | 0] || 0.85;  const fs2 = app.gender === 'f' ? 0.965 : 1; root.scale.set(scale * bw * fs2, scale * fs2, scale * bw * fs2); } h.scale = scale; h.shoW = shW; h.B = B; h.real = real;
    root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    return h;
  },
  // pose targets
  animate(h, dt) {
    const a = h.a, c = h.cur; a.phase += dt; const T0 = h.poseTarget || (h.poseTarget = {});
    const B = h.B; const mode = a.mode; let bob = 0, rootPitch = 0, rootRoll = 0, rootYaw = 0, rootY = 0, k = 16;
    const spdN = a.spdN, freq = 2.2 + a.spd * 0.55; const ph = a.runPh = (a.runPh || 0) + dt * (mode === 'run' ? clamp(freq, 2.2, 15) * (1 - 0.85 * (a.swoosh || 0)) : mode === 'walk' ? clamp(1.2 + a.spd * 0.7, 1.4, 4.6) : 0) * Math.PI * 2 * 0.5;
    const sw = Math.sin(ph), co = Math.cos(ph);
    // foot strike: one per half stride (the phase crosses a multiple of PI). Owners (Player) attach h.onStep to play a surface-aware footstep in sync with the animation
    { const k2 = Math.floor(ph / Math.PI); if (a._k2 === undefined) a._k2 = k2; if (k2 !== a._k2) { a._k2 = k2; if (h.onStep && (mode === 'run' || mode === 'walk') && !((a.swoosh || 0) > 0.4)) h.onStep(a, k2 & 1); } }
    // landing: remember the downward speed while airborne; on touchdown start a short crouch whose depth scales with that speed
    if (mode === 'air') a.vyL = a.vy || 0; else if (a._pm === 'air' && (a.vyL || 0) < -3.5 && mode !== 'ko') { a.landDur = 0.12 + clamp(-a.vyL / 40, 0.05, 0.22); a.landT = a.landDur; a.landA = clamp(-a.vyL / 16, 0.35, 1); a.vyL = 0; }
    a._pm = mode;
    // turning: smoothed yaw rate of the figure
    { const y = h.group.rotation.y; let dy = a._yaw === undefined ? 0 : y - a._yaw; a._yaw = y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const rate = clamp(dy / Math.max(dt, 1e-3), -9, 9); a.turn = (a.turn || 0) + (rate - (a.turn || 0)) * Math.min(1, dt * 9); }
    // defaults (idle)
    const br = Math.sin(a.phase * 1.8) * 0.02;
    T0.pelvisX = 0; T0.spineX = br; T0.spineY = 0; T0.headX = -br; T0.aLsx = 0.04 + br * 2; T0.aLsz = 0.05; T0.aRsx = 0.02 - br * 2; T0.aRsz = -0.05; T0.aLe = -0.16 - br * 3; T0.aRe = -0.2 + br * 3; T0.spineZ = Math.sin(a.phase * 0.55) * 0.022; T0.headY = Math.sin(a.phase * 0.37) * 0.12; T0.lLh = 0; T0.lRh = 0; T0.lLk = 0; T0.lRk = 0; T0.aLsy = 0; T0.aRsy = 0;
    // The mesh authors use +Z for the face. World movement and NPC yaw use -Z.
    // Turn the rig only, leaving the creator camera, gameplay yaw and contact disc alone.
    let guard = a.fight;
    if (h.toy) {
      h.pelvis.rotation.y = h.group.parent === G.scene ? Math.PI : 0;
      // Only the player samples the existing enemies, without changing combat or their AI.
      if (!guard && h === Player.hum && !Player.locked && mode === 'idle' && G.state === 'play') {
        for (let i = 0; i < G.enemies.length; i++) {
          const e = G.enemies[i];
          if (!e.ko && !e.removed && e.aware && e.pos.distanceToSquared(Player.pos) < 81) { guard = true; break; }
        }
      }
      T0.shift = 0; T0.stance = 0; T0.toes = 0; T0.headZ = 0;
      if (mode === 'idle' && !guard) {
        const weight = Math.sin(a.phase*.86), breath = Math.sin(a.phase*2.1);
        const look = Math.sin(a.phase*.72)*Math.sin(a.phase*.39);
        T0.shift = weight*.025;
        T0.stance = .045; T0.toes = .13;
        T0.spineX = .014 + .021*breath;
        T0.spineZ = weight*.037; T0.spineY = -.061 + weight*.045;
        T0.headX = -.018 - .014*breath + .022*Math.sin(a.phase*1.4);
        T0.headY = .05 + .24*look; T0.headZ = -.043*weight;
        // Shoulder roll splays away from the torso on this rig.
        T0.aLsz = -.128 - br; T0.aRsz = .136 + br;
        T0.aLsx = .11 + weight*.05; T0.aRsx = .025 - weight*.046;
        T0.aLe = -.21 + br*2; T0.aRe = -.29 - br*2;
        T0.aLsy = .095; T0.aRsy = -.11;
      }
    }
    if (h.toy && guard && mode === 'idle') {
      const beat = Math.sin(a.phase*4.1);
      T0.stance = .09; T0.toes = .17; T0.shift = -.016 + .016*beat;
      T0.spineX = .135 + br; T0.spineY = .24; T0.spineZ = -.055;
      T0.headX = -.078; T0.headY = -.23; T0.headZ = .035;
      T0.aLsx = -1.18 + beat*.055; T0.aRsx = -.81 + br;
      T0.aLsz = -.075; T0.aRsz = .06; T0.aLsy = .47; T0.aRsy = -.5;
      T0.aLe = -1.53 - br; T0.aRe = -1.96 - beat*.068;
      T0.lLh = -.39; T0.lRh = -.051; T0.lLk = .46; T0.lRk = .052;
      rootY = .003 + beat*.002;
    } else if (a.fight && mode === 'idle') { T0.aLsx = -1.1; T0.aRsx = -1.0; T0.aLsz = 0.2; T0.aRsz = -0.2; T0.aLe = -1.7; T0.aRe = -1.8; T0.lLh = -0.35; T0.lRh = 0.35; T0.lLk = 0.4; T0.lRk = 0.4; T0.spineX = 0.18; rootY = -0.06; }
    if (mode === 'run' || mode === 'walk') {
      const run = mode === 'run', n = a.spdN, sprint = h.hero && n > 0.55; const amp = run ? 0.55 + n * 0.6 : 0.35;
      if (!h.toy) {
        T0.lLh = sw * amp; T0.lRh = -sw * amp; T0.lLk = Math.max(0, -co * (run ? 1.3 : 0.5) + (run ? 0.3 : 0)) * (0.7 + n * 0.5); T0.lRk = Math.max(0, co * (run ? 1.3 : 0.5) + (run ? 0.3 : 0)) * (0.7 + n * 0.5);
        if (sprint) { const q = clamp((n - 0.55) / 0.45, 0, 1); T0.lLh = sw * (0.9 + q * 0.5) - 0.2; T0.lRh = -sw * (0.9 + q * 0.5) - 0.2; T0.lLk = (0.9 + Math.max(0, -co) * 1.5); T0.lRk = (0.9 + Math.max(0, co) * 1.5); T0.aLsx = 1.15 + q * 0.5; T0.aRsx = 1.15 + q * 0.5; T0.aLsz = 0.15; T0.aRsz = -0.15; T0.aLe = -0.25; T0.aRe = -0.25; T0.spineX = 0.55 + q * 0.6; T0.headX = -0.4 - q * 0.45; rootPitch = 0; bob = 0.03; }
        else { T0.aLsx = -sw * amp * 0.9; T0.aRsx = sw * amp * 0.9; T0.aLe = -0.3 - (run ? 0.9 : 0.1) * (0.5 + n); T0.aRe = -0.3 - (run ? 0.9 : 0.1) * (0.5 + n); T0.spineX = (run ? 0.12 + n * 0.3 : 0.03); T0.spineY = sw * (run ? 0.15 : 0.06); bob = Math.abs(co) * (run ? 0.06 : 0.02); }
      } else {
        // Opposing arms lead the feet fractionally. Fold the recovering elbow and
        // counter-rotate the head so the eyes stay on the line of travel.
        // Lead the damped joint by a fraction of the cycle. At each multiple of pi
        // the corresponding foot is extended and the other knee is recovering.
        k = run ? Math.min(61, 24 + 2.5*freq) : 20;
        const drive = -.935*co + .35*sw, flex = run ? .93 + .26*n : .31;
        const swing = (run ? .93 + .43*n : .41) * drive;
        const stride = run ? .78 + n*.34 : .365, lift = run ? 1.16 + n*.34 : .46;
        const offset = run ? -.29 : -.09, bend = run ? .4 : .14;
        T0.lLh = offset + drive*stride; T0.lRh = offset - drive*stride;
        T0.lLk = bend + lift*Math.max(0,-sw); T0.lRk = bend + lift*Math.max(0,sw);
        T0.aLsx = (run ? .2 : .13) - swing; T0.aRsx = (run ? .2 : .13) + swing;
        T0.aLe = -flex - drive*(run ? .35 : .115); T0.aRe = -flex + drive*(run ? .35 : .115);
        T0.aLsz = -.135; T0.aRsz = .135;
        T0.aLsy = .12 + .09*drive; T0.aRsy = -.12 + .09*drive;
        T0.spineX = run ? .18 + .52*n : .045;
        T0.spineY = drive * (run ? .21 : .1); T0.spineZ = -.038*sw;
        T0.headY = -T0.spineY*.78; T0.headX = -.8*T0.spineX;
        T0.stance = .018; T0.shift = sw*.012;
        bob = Math.abs(sw)*(run ? .061 : .032);
      }
      if (h.hero && (a.swoosh || 0) > 0.05) { const w = clamp(a.swoosh * 1.4, 0, 1), L = (x, y) => lerp(x, y, w); // streak pose: legs trail together, arms swept back, body horizontal
        T0.lLh = L(T0.lLh, 0.35); T0.lRh = L(T0.lRh, -0.25); T0.lLk = L(T0.lLk, 0.15); T0.lRk = L(T0.lRk, 0.55); T0.aLsx = L(T0.aLsx, 1.5); T0.aRsx = L(T0.aRsx, 1.5); T0.aLsz = L(T0.aLsz, 0.1); T0.aRsz = L(T0.aRsz, -0.1); T0.aLe = L(T0.aLe, -0.1); T0.aRe = L(T0.aRe, -0.1); T0.spineX = L(T0.spineX, 1.15); T0.headX = L(T0.headX, -0.9); rootRoll = (a.side || 0) * 0.0; }
    } else if (mode === 'air') {
      const up = a.vy > 0; T0.lLh = up ? -0.9 : -0.4; T0.lRh = up ? 0.4 : 0.5; T0.lLk = up ? 1.1 : 0.4; T0.lRk = up ? 0.3 : 0.6; T0.aLsz = 0.9; T0.aRsz = -0.9; T0.aLsx = up ? -0.3 : 0.2; T0.aRsx = up ? -0.3 : 0.2; T0.spineX = a.spdN > 0.5 ? 0.6 : 0.1;
      if (h.hero && a.spdN > 0.55) { T0.aLsx = 1.2; T0.aRsx = 1.2; T0.aLsz = 0.15; T0.aRsz = -0.15; T0.lLh = 0.2; T0.lRh = -0.5; T0.lLk = 0.8; T0.lRk = 0.5; T0.spineX = 0.9; }
    } else if (mode === 'slide') { rootY = -0.45; T0.spineX = -0.55; T0.lLh = -1.35; T0.lRh = -1.1; T0.lLk = 0.1; T0.lRk = 0.5; T0.aLsx = 0.9; T0.aRsx = 0.9; T0.aLsz = 0.4; T0.aRsz = -0.4; T0.aLe = -0.4; T0.aRe = -0.4; }
    else if (mode === 'wallrun') { T0.lLh = sw * 0.9; T0.lRh = -sw * 0.9; T0.lLk = 0.5 + Math.max(0, -co); T0.lRk = 0.5 + Math.max(0, co); T0.aLsx = 1.6; T0.aRsx = 1.6; T0.aLe = -0.5; T0.aRe = -0.5; T0.spineX = 0.1; }
    else if (mode === 'dodge') { rootY = -0.2; T0.spineZ = (a.side || 0) * 0.7; T0.spineX = 0.35; T0.aLsx = -0.9; T0.aRsx = -0.9; T0.aLe = -1.3; T0.aRe = -1.3; T0.lLh = -0.5; T0.lRh = 0.6; T0.lLk = 0.8; T0.lRk = 0.4; }
    else if (mode === 'crash') { rootPitch = Math.sin(a.phase * 14) * 0.15; T0.spineX = 0.3; T0.aLsz = 1.2; T0.aRsz = -1.2; T0.lLh = -0.8; T0.lRh = 0.6; T0.lLk = 1; T0.lRk = 0.4; rootY = -0.35; }
    else if (mode === 'ko') { rootPitch = -Math.PI / 2 * 0.98; rootY = 0.1; T0.aLsz = 0.5; T0.aRsz = -0.5; T0.lLh = 0.2; T0.lRh = -0.2; k = 10; }
    else if (mode === 'cheer') { const w = Math.sin(a.phase * 8); T0.aLsx = -2.7 + w * 0.2; T0.aRsx = -2.7 - w * 0.2; T0.aLsz = 0.3; T0.aRsz = -0.3; T0.aLe = -0.3; T0.aRe = -0.3; rootY = Math.abs(Math.sin(a.phase * 5)) * 0.05; }
    else if (mode === 'photo') { T0.aLsx = -1.35; T0.aRsx = -1.35; T0.aLe = -1.9; T0.aRe = -1.9; T0.aLsz = 0.15; T0.aRsz = -0.15; T0.headX = 0.1; }
    else if (mode === 'phone') { T0.aRsx = -1.7; T0.aRe = -1.9; T0.aRsz = -0.2; T0.headY = 0.2; }
    else if (mode === 'tied') { T0.aLsx = 0.6; T0.aRsx = 0.6; T0.aLsz = 0.1; T0.aRsz = -0.1; T0.aLe = -0.2; T0.aRe = -0.2; T0.spineX = 0.2; T0.headX = 0.3; rootY = -0.2; T0.lLh = -1.3; T0.lRh = -1.3; T0.lLk = 1.4; T0.lRk = 1.4; }
    else if (mode === 'sit') { const ty = Math.sin(G.time * 11), tz = Math.sin(G.time * 8.3 + 1); T0.aLsx = -0.85 + ty * 0.06; T0.aRsx = -0.85 + tz * 0.06; T0.aLsz = 0.12; T0.aRsz = -0.12; T0.aLe = -1.55 + tz * 0.1; T0.aRe = -1.55 + ty * 0.1; T0.spineX = 0.12; T0.headX = 0.08; T0.headY = Math.sin(G.time * 0.6) * 0.25; rootY = -0.42; T0.lLh = -1.45; T0.lRh = -1.45; T0.lLk = 1.5; T0.lRk = 1.5; }
    else if (mode === 'help') { const w = Math.sin(a.phase * 7); T0.aLsx = -2.6 + w * 0.3; T0.aRsx = -2.6 - w * 0.3; T0.aLsz = 0.4; T0.aRsz = -0.4; T0.aLe = -0.2; T0.aRe = -0.2; }
    else if (mode === 'flee') { T0.lLh = sw * 0.8; T0.lRh = -sw * 0.8; T0.lLk = Math.max(0, -co) * 1.3; T0.lRk = Math.max(0, co) * 1.3; T0.aLsx = -1.2 + sw * 0.5; T0.aRsx = -1.2 - sw * 0.5; T0.aLe = -1.4; T0.aRe = -1.4; T0.spineX = 0.2; bob = Math.abs(co) * 0.05; }
    else if (mode === 'cast') { T0.aRsx = -1.55; T0.aRe = -0.05; T0.aLsx = 0.6; T0.aLsz = 0.5; T0.spineY = -0.4; T0.spineX = 0.15; }
    else if (mode === 'tornado') { T0.aLsz = 1.5; T0.aRsz = -1.5; T0.aLsx = 0; T0.aRsx = 0; rootYaw = a.phase * 18; T0.spineX = 0.1; }
    else if (mode === 'talk') { const g1 = Math.sin(a.phase * 3.1); T0.aRsx = -0.7 + g1 * 0.3; T0.aRe = -1.2 + g1 * 0.4; T0.aLsx = -0.3; T0.aLe = -0.8; T0.headY = Math.sin(a.phase * 1.3) * 0.12; }
    else if (mode === 'sleep') { rootPitch = -Math.PI / 2; rootY = 0.15; T0.aLsz = 0.1; T0.aRsz = -0.1; }
    else if (mode === 'hold') { T0.aLsx = -0.9; T0.aRsx = -0.9; T0.aLe = -1.2; T0.aRe = -1.2; }
    // turning pose: lean into the turn while running; shuffle the feet when turning on the spot (idle only, never during a fight stance or the streak pose)
    { const tr = a.turn || 0, at = Math.abs(tr);
      if ((mode === 'run' || mode === 'walk') && !((a.swoosh || 0) > 0.3)) rootRoll += clamp(-tr * 0.03, -0.2, 0.2) * (mode === 'run' ? 0.5 + a.spdN : 0.4);
      else if (mode === 'idle' && !guard && !(a.atkT > 0) && at > 1.0) { const t = clamp((at - 1.0) / 2.5, 0, 1), st = Math.sin(a.phase * 11); T0.lLh = st * 0.5 * t; T0.lRh = -st * 0.5 * t; T0.lLk = Math.max(0, st) * 0.7 * t; T0.lRk = Math.max(0, -st) * 0.7 * t; T0.spineY = (T0.spineY || 0) + clamp(tr * 0.05, -0.22, 0.22); T0.headY = (T0.headY || 0) + clamp(tr * 0.06, -0.3, 0.3); } }
    // landing crouch (knees bend, torso folds forward, arms drop out), eased out over landDur
    if (a.landT > 0 && mode !== 'air' && mode !== 'ko' && mode !== 'slide' && mode !== 'crash') { a.landT -= dt; const w = clamp(a.landT / (a.landDur || 0.2), 0, 1), e = Math.sin(w * Math.PI * 0.5) * (a.landA || 0.6), L = (x, y) => lerp(x === undefined ? 0 : x, y, e);
      T0.lLh = L(T0.lLh, -0.85); T0.lRh = L(T0.lRh, -0.7); T0.lLk = L(T0.lLk, 1.5); T0.lRk = L(T0.lRk, 1.35); T0.spineX = L(T0.spineX, 0.45); T0.aLsz = L(T0.aLsz, 0.55); T0.aRsz = L(T0.aRsz, -0.55); T0.aLsx = L(T0.aLsx, 0.3); T0.aRsx = L(T0.aRsx, 0.3); rootY -= 0.2 * e; k = 22; }
    // attacks overlay
    if (a.atkT > 0) {
      const dur = a.atkDur || 0.35, f = 1 - a.atkT / dur, s = Math.sin(Math.min(1, f) * Math.PI); a.atkT -= dt; const kind = a.atkKind;
      if (kind === 0 || kind === 1) { const R = kind === 0; T0[R ? 'aRsx' : 'aLsx'] = -1.55 * s - 0.2; T0[R ? 'aRe' : 'aLe'] = -0.1; T0[R ? 'aLsx' : 'aRsx'] = -1.0; T0[R ? 'aLe' : 'aRe'] = -1.7; T0.spineY = (R ? -1 : 1) * 0.9 * s; T0.spineX = 0.25; T0.lLh = -0.4; T0.lRh = 0.4; T0.lLk = 0.3; T0.lRk = 0.3; }
      else if (kind === 2) { T0.lRh = -1.6 * s; T0.lRk = 0.2; T0.spineX = -0.25 * s; T0.aLsx = -0.9; T0.aRsx = -0.9; T0.aLe = -1.5; T0.aRe = -1.5; T0.lLk = 0.5; }
      else if (kind === 3) { const up = f < 0.4 ? f / 0.4 : 1, dn = f < 0.4 ? 0 : (f - 0.4) / 0.6; T0.aLsx = T0.aRsx = -2.6 * (1 - dn) - 0.3 * dn; T0.aLe = T0.aRe = -0.2; T0.spineX = -0.3 * up + 0.9 * dn; T0.lLk = T0.lRk = 0.4 * dn; rootY = -0.15 * dn; }
      else if (kind === 4) { T0.aRsx = -1.6; T0.aRe = 0; T0.aLsx = 1.2; T0.spineY = -0.5; T0.spineX = 0.9; T0.lLh = 0.9; T0.lRh = -0.9; T0.lLk = 0.6; T0.lRk = 0.2; }
    }
    if (a.hit > 0) { a.hit -= dt; T0.spineX = (T0.spineX || 0) - 0.5 * clamp(a.hit * 4, 0, 1); T0.headX = (T0.headX || 0) - 0.4 * clamp(a.hit * 4, 0, 1); }
    // A carried shield has its own arm pose; the other arm is free for gestures.
    if (h.shield && mode !== 'ko') {
      T0.aLsx = -.71; T0.aLsy = .32; T0.aLsz = 0; T0.aLe = -1.04;
      T0.spineY *= .2;
    }
    // apply with damping
    for (const key in T0) c[key] = c[key] === undefined ? T0[key] : damp(c[key], T0[key], k, dt);
    h.pelvis.position.y = (h.py || 0.93) + rootY * 0.9 + bob * 0.5; h.pelvis.rotation.x = c.pelvisX || 0;
    h.spine.rotation.set(c.spineX, c.spineY, c.spineZ); h.head.rotation.set(c.headX, c.headY, 0);
    h.aL.sh.rotation.set(c.aLsx, c.aLsy, c.aLsz); h.aR.sh.rotation.set(c.aRsx, c.aRsy, c.aRsz); h.aL.el.rotation.x = c.aLe; h.aR.el.rotation.x = c.aRe;
    h.lL.hp.rotation.x = c.lLh; h.lR.hp.rotation.x = c.lRh; h.lL.kn.rotation.x = c.lLk; h.lR.kn.rotation.x = c.lRk;
    if (h.toy) {
      // Counter the lateral hip shift at the ankles. Roll sign reverses on the
      // opposite leg. Keep the feet separated in the idle and guard stances.
      h.pelvis.position.x = h.pelvis.rotation.y ? -c.shift : c.shift;
      const width = h.hipWidth + c.stance*.26, slide = c.shift*.68;
      h.lL.hp.position.x = -width - slide; h.lR.hp.position.x = width - slide;
      h.lL.hp.rotation.z = -c.stance*.58 - c.shift*.32/h.py;
      h.lR.hp.rotation.z = c.stance*.58 - c.shift*.32/h.py;
      h.lL.hp.rotation.y = -c.toes; h.lR.hp.rotation.y = c.toes;
      h.head.rotation.z = c.headZ;
    }
    if (h.shield) {
      // Follow the grip in translation only; don't inherit the elbow's swing.
      h.aL.hand.updateWorldMatrix(true, false);
      h.shield.position.setFromMatrixPosition(h.aL.hand.matrixWorld);
      h.pelvis.worldToLocal(h.shield.position);
    }
    if (mode === 'slide' || mode === 'crash') { h.pelvis.position.y = (h.py || 0.93) * 0.59; }
    h.group.rotation.x = damp(h.group.rotation.x, rootPitch + a.pitch, 14, dt); h.group.rotation.z = damp(h.group.rotation.z, rootRoll + (a.roll || 0), 10, dt);
    h.inner = h.inner || 0; h.group.position.y += 0; if (rootYaw) h.spine.rotation.y += rootYaw;
    if (h.blob) BlobShadow.place(h);
  },
  ghostMat: {},
  ghost(h, color = 0x66ccff, opacity = 0.5) {
    const key = color + ':' + opacity; const gm = this.ghostMat[key] || (this.ghostMat[key] = new T.MeshBasicMaterial({ color: new C3(color).multiplyScalar(1.6), transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    const g = h.group.clone(true);
    if (h.body) { // a cloned SkinnedMesh would still follow the original skeleton: rebind it to the cloned joints (static snapshot pose)
      const a = [], b = []; h.group.traverse((o) => a.push(o)); g.traverse((o) => b.push(o)); const map = new Map(a.map((o, i) => [o, b[i]]));
      const sk = map.get(h.body); sk.bind(new T.Skeleton(h.bones.map((j) => map.get(j)), RB.inv), new T.Matrix4()); g.userData.sk = sk.skeleton;
    }
    const bl = []; g.traverse((m) => { if (m.userData && m.userData.isBlob) bl.push(m); }); for (const m of bl) m.parent.remove(m);
    g.traverse((m) => { if (m.isMesh) { m.material = gm; m.castShadow = false; } }); return g;
  },
  // Release the GPU buffers of a figure's own (per-instance, merged) geometry when the figure despawns. Shared geometry (asset clones, ghosts, the toy colour cache) is never flagged `own`, so it is left alone.
  disposeFigure(root) { if (!root) return; root.traverse((o) => { const g = o.isMesh && o.geometry; if (g && g.userData && g.userData.own) { g.userData.own = false; g.dispose(); } }); },
  freeGhost(g) { if (g && g.userData && g.userData.sk) { g.userData.sk.dispose(); g.userData.sk = null; } },
};
// Preset NPC look generator
function randomNPCApp(kind) {
  const outf = kind === 'cop' ? 'cop' : null; const pal = ['#3f6aa0', '#a04040', '#4a8a5a', '#8a6a3a', '#6a4a8a', '#c9c9c9', '#2a2a2a', '#d0a030', '#4a9aaa'];
  const fem = Math.random() < 0.5; return { gender: fem ? 'f' : 'm', skin: rndi(0, 6), body: fem ? rndi(0, 2) : rndi(0, 3), height: fem ? 0.1 + Math.random() * 0.5 : 0.3 + Math.random() * 0.7, hair: fem ? pick([2, 3, 4, 4, 6, 7, 7]) : pick([0, 1, 2, 2, 3, 5, 6]), hairColor: pick(['#1a1008', '#3a2414', '#6a4a2a', '#b08a4a', '#c8c8c8', '#8a2a1a', '#0a0a0a']), eye: pick(['#3a2a1a', '#2a4a7a', '#3a6a3a']), facial: !fem && Math.random() < 0.25 ? rndi(1, 4) : 0, face: rndi(0, 4), outfit: rndi(0, 5), outfitCol: pick(pal), bottomCol: pick(['#2a2f3d', '#3a3a3a', '#4a3a2a', '#1a1a22', '#5a6a8a']), voice: rndi(0, 3) };
}
