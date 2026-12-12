'use strict';
// ============================================================================
// TOY FIGURES: original articulated brick-toy characters. Parts come from tools/blender_toy.py (asset "toy_figure": beveled
// rigid pieces with weighted normals). They hang on the SAME joint hierarchy as the old sculpted bodies, so Char.animate,
// Foes, NPCs, cinematics and the creator keep working. One vertex-coloured glossy plastic material per figure (+ a small
// per-figure canvas atlas for the printed face and the printed torso front/back) keeps a figure at ~1 draw call per joint.
// Falls back to the old sculpted body when the asset is missing (Char.toyOK()).
// ============================================================================
const TOY_S = 1.1;
const TOY_HAIR = [null, 'toy_hair_buzz', 'toy_hair_short', 'toy_hair_swept', 'toy_hair_long', 'toy_hair_mohawk', 'toy_hair_curly', 'toy_hair_pony'];
const _toyG = {}, _toyCol = new Map(), _toyAtlas = new Map();
// Contact shadow for toy figures. Real shadow maps are the first thing the Low preset / performance lighting turn off, and
// without them figures float. One shared soft disc (one shared material, so a single flag shows/hides every blob; no list to
// maintain) hangs under each figure. It is only visible while shadow maps are off.
const BlobShadow = {
  geo: null, mat: null, drop: 6,
  init() {
    if (this.mat) return; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.8)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    this.mat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }); this.mat.visible = false;
    this.geo = new T.PlaneGeometry(1, 1); this.geo.rotateX(-Math.PI / 2);
  },
  make(h, scale) { this.init(); const m = new T.Mesh(this.geo, this.mat); m.userData.isBlob = true; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 1; m.frustumCulled = true; m.scale.setScalar(1.25 / scale); m.position.y = 0.07 / scale; h.blob = m; h.blobS = scale; return m; },
  // shadow maps off -> full-strength blob stands in for the shadow. Shadow maps on -> a faint blob stays as contact shading (ambient occlusion under the feet: the sun shadow alone leaves figures floating at noon)
  sync(renderer, sun) { this.init(); const real = !!(renderer && renderer.shadowMap.enabled && sun && sun.castShadow); this.mat.visible = true; this.mat.opacity = real ? 0.5 : 1; },
  // keep the disc flat on the ground while a figure pitches/rolls (flying, wall-run) or is airborne: h.blobDrop = metres to the ground
  _q: null, _v: null,
  place(h) {
    const b = h.blob; if (!b || !this.mat || !this.mat.visible) return; const g = h.group, drop = h.blobDrop || 0, tilt = Math.abs(g.rotation.x) + Math.abs(g.rotation.z);
    if (!drop && tilt < 0.01) { if (b.userData.moved) { b.quaternion.identity(); b.position.set(0, 0.07 / h.blobS, 0); b.scale.setScalar(1.25 / h.blobS); b.userData.moved = false; } b.visible = true; return; }
    b.userData.moved = true; if (drop > this.drop) { b.visible = false; return; } b.visible = true;
    const q = this._q || (this._q = new T.Quaternion()), v = this._v || (this._v = new T.Vector3());
    const gs = g.scale; q.copy(g.quaternion).invert(); b.quaternion.copy(q); v.set(0, 0.07 - drop, 0).applyQuaternion(q); b.position.copy(v).divide(gs);
    b.scale.setScalar((1.25 / Math.max(0.2, (gs.x + gs.z) * 0.5)) * Math.max(0.35, 1 - drop * 0.12));
  },
};
function toyGeo(n) { if (!Object.keys(_toyG).length) { const d = Assets.defs.toy_figure; if (d) for (const p of d.parts) _toyG[p.name] = p.geo; } return _toyG[n] || null; }
// geometry clone with a colour attribute (uv-dependent for the printed parts: print region keeps white so the atlas shows exactly)
function toyColored(n, hex, mode) {
  const key = n + '|' + hex + '|' + (mode || ''); let g = _toyCol.get(key); if (g) return g; const src = toyGeo(n); if (!src) return null;
  g = src.clone(); g.userData = {}; const c = new C3(hex), pos = g.getAttribute('position'), uv = g.getAttribute('uv'), col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let r = c.r, gg = c.g, b = c.b;
    if (mode && uv) { const u = uv.getX(i), v = uv.getY(i); if (mode === 'torso' ? u >= 0.5 : (u <= 0.5 && v <= 0.5)) { r = gg = b = 1; } }
    col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3)); _toyCol.set(key, g); return g;
}
// ---- printed art ------------------------------------------------------------------------------------------------
function toyFaceArt(g, S, app, skin, hero, mask) {
  const X = (m) => (m + 0.125) / 0.25 * S, Y = (y) => (0.285 - y) / 0.265 * S, W = (m) => m / 0.25 * S, H = (m) => m / 0.265 * S;
  const fc = (app.face | 0) % 5, fem = app.gender === 'f', hairC = app.hairColor || '#2b1a10';
  g.fillStyle = skin; g.fillRect(0, 0, S, S);
  const masked = hero && mask >= 1 && mask <= 3;
  if (masked) { // domino / cowl / helmet surround: coloured band with pointed outer corners, eyes glow
    g.fillStyle = app.c1; g.beginPath(); g.moveTo(X(-0.125), Y(0.2)); g.lineTo(X(-0.07), Y(0.232)); g.lineTo(X(0), Y(0.215)); g.lineTo(X(0.07), Y(0.232)); g.lineTo(X(0.125), Y(0.2)); g.lineTo(X(0.125), Y(0.125)); g.lineTo(X(0.06), Y(0.11)); g.lineTo(X(0), Y(0.13)); g.lineTo(X(-0.06), Y(0.11)); g.lineTo(X(-0.125), Y(0.125)); g.closePath(); g.fill();
    if (mask >= 2) { g.fillRect(0, 0, S, Y(0.225)); }
  }
  // eyes
  const ex = 0.047, ey = 0.168;
  for (const s of [-1, 1]) {
    const cx = X(s * ex), cy = Y(ey);
    if (masked) { g.fillStyle = '#ffffff'; g.save(); g.translate(cx, cy); g.rotate(-s * 0.32); g.beginPath(); g.ellipse(0, 0, W(0.026), H(0.014), 0, 0, 6.3); g.fill(); g.restore(); g.fillStyle = app.eyeGlow || '#66ddff'; g.beginPath(); g.ellipse(cx, cy, W(0.012), H(0.009), 0, 0, 6.3); g.fill(); continue; }
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(cx, cy, W(0.027), H(0.028), 0, 0, 6.3); g.fill(); g.lineWidth = Math.max(1, S / 128); g.strokeStyle = 'rgba(30,20,20,0.55)'; g.stroke();
    g.fillStyle = app.eye || '#4a3220'; g.beginPath(); g.arc(cx + W(0.004) * -s * 0.4, cy + H(0.002), W(0.016), 0, 6.3); g.fill(); g.fillStyle = '#080808'; g.beginPath(); g.arc(cx + W(0.004) * -s * 0.4, cy + H(0.002), W(0.009), 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(cx + W(0.008), cy - H(0.008), W(0.0045), 0, 6.3); g.fill();
    if (fem) { g.strokeStyle = '#1a1010'; g.lineWidth = Math.max(1.5, S / 70); g.beginPath(); g.moveTo(cx - s * W(0.027), cy - H(0.004)); g.lineTo(cx - s * W(0.036), cy - H(0.016)); g.moveTo(cx + s * W(0.027), cy - H(0.004)); g.lineTo(cx + s * W(0.037), cy - H(0.012)); g.stroke(); }
  }
  // brows
  if (!masked) {
    g.strokeStyle = hairC; g.lineCap = 'round'; g.lineWidth = Math.max(2, S / (fem ? 46 : 30)); const by = 0.212, tilt = [0, -0.014, 0.003, -0.01, 0.006][fc];
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * 0.02), Y(by + (tilt > 0 ? -0.004 : 0.004))); g.quadraticCurveTo(X(s * 0.05), Y(by + 0.012 + tilt * 0.3), X(s * 0.078), Y(by + tilt)); g.stroke(); }
  }
  // nose + cheeks
  g.fillStyle = 'rgba(120,60,40,0.22)'; g.beginPath(); g.ellipse(X(0), Y(0.128), W(0.011), H(0.008), 0, 0, 6.3); g.fill();
  if (fc === 4 || fem) { g.fillStyle = 'rgba(230,90,90,0.18)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X(s * 0.07), Y(0.115), W(0.022), H(0.012), 0, 0, 6.3); g.fill(); } }
  // mouth
  const my = 0.082; g.lineCap = 'round'; g.lineJoin = 'round';
  if (fc === 2) { g.fillStyle = '#3a0c10'; g.beginPath(); g.moveTo(X(-0.036), Y(my + 0.006)); g.quadraticCurveTo(X(0), Y(my - 0.05), X(0.036), Y(my + 0.006)); g.quadraticCurveTo(X(0), Y(my + 0.01), X(-0.036), Y(my + 0.006)); g.fill(); g.fillStyle = '#fff'; g.fillRect(X(-0.026), Y(my + 0.006), W(0.052), H(0.007)); }
  else {
    g.strokeStyle = fem ? '#b0222e' : '#3a1414'; g.lineWidth = Math.max(2, S / (fem ? 30 : 38)); g.beginPath();
    if (fc === 3) { g.moveTo(X(-0.03), Y(my - 0.002)); g.lineTo(X(0.03), Y(my + 0.002)); }
    else if (fc === 1) { g.moveTo(X(-0.03), Y(my - 0.003)); g.quadraticCurveTo(X(0.01), Y(my - 0.012), X(0.038), Y(my + 0.01)); }
    else { g.moveTo(X(-0.036), Y(my + 0.006)); g.quadraticCurveTo(X(0), Y(my - 0.028), X(0.036), Y(my + 0.006)); }
    g.stroke();
  }
  // facial hair
  const fh = app.facial | 0;
  if (fh === 1) { g.fillStyle = 'rgba(30,20,15,0.28)'; for (let i = 0; i < 90; i++) { const a = (i * 2.399) % 6.283, r = 0.03 + (i % 7) * 0.007; g.fillRect(X(Math.cos(a) * r * 2), Y(0.07 - Math.abs(Math.sin(a)) * 0.05), 1.4, 1.4); } }
  if (fh >= 2) { g.fillStyle = hairC; g.beginPath(); g.moveTo(X(-0.05), Y(my + 0.018)); g.quadraticCurveTo(X(0), Y(my + 0.002), X(0.05), Y(my + 0.018)); g.quadraticCurveTo(X(0), Y(my + 0.034), X(-0.05), Y(my + 0.018)); g.fill(); }
  if (fh === 3) { g.beginPath(); g.ellipse(X(0), Y(0.03), W(0.022), H(0.02), 0, 0, 6.3); g.fill(); }
  if (fh === 4) { g.beginPath(); g.moveTo(X(-0.12), Y(0.13)); g.quadraticCurveTo(X(-0.1), Y(-0.02), X(0), Y(0.0)); g.quadraticCurveTo(X(0.1), Y(-0.02), X(0.12), Y(0.13)); g.lineTo(X(0.07), Y(0.1)); g.quadraticCurveTo(X(0), Y(my + 0.012), X(-0.07), Y(0.1)); g.closePath(); g.fill(); g.fillStyle = skin; g.beginPath(); g.ellipse(X(0), Y(my), W(0.04), H(0.014), 0, 0, 6.3); g.fill(); g.strokeStyle = '#3a1414'; g.lineWidth = Math.max(2, S / 40); g.beginPath(); g.moveTo(X(-0.028), Y(my + 0.004)); g.quadraticCurveTo(X(0), Y(my - 0.014), X(0.028), Y(my + 0.004)); g.stroke(); }
}
function toyTorsoArt(g, ox, oy, S, app, hero, back, top) {
  const X = (m) => ox + (m + 0.2) / 0.4 * S, Y = (d) => oy + d / 0.46 * S, W = (m) => m / 0.4 * S, H = (m) => m / 0.46 * S; const c1 = hero ? app.c1 : top, c2 = hero ? app.c2 : '#ffffff';
  g.fillStyle = c1; g.fillRect(ox, oy, S, S); g.lineCap = 'round'; g.lineJoin = 'round';
  const line = (col, w, pts) => { g.strokeStyle = col; g.lineWidth = Math.max(1, w); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); };
  const rect = (col, x, y, w, h, r) => { g.fillStyle = col; g.beginPath(); if (g.roundRect) g.roundRect(X(x), Y(y), W(w), H(h), r || 0); else g.rect(X(x), Y(y), W(w), H(h)); g.fill(); };
  const shade = (a) => `rgba(0,0,0,${a})`;
  if (hero) {
    const su = app.suit | 0;
    if (su === 1) { g.fillStyle = c2; g.beginPath(); g.moveTo(X(0.06), Y(0)); g.lineTo(X(0.2), Y(0)); g.lineTo(X(0.2), Y(0.46)); g.lineTo(X(-0.05), Y(0.46)); g.closePath(); g.fill(); }
    if (su === 2) { rect(c2, -0.17, 0.04, 0.15, 0.16, 6); rect(c2, 0.02, 0.04, 0.15, 0.16, 6); rect(shade(0.18), -0.17, 0.04, 0.15, 0.02); rect(shade(0.18), 0.02, 0.04, 0.15, 0.02); rect(c2, -0.14, 0.26, 0.28, 0.08, 4); }
    if (su === 3) rect(c2, -0.2, 0.1, 0.4, 0.11);
    if (su === 5) { g.fillStyle = c2; g.beginPath(); g.moveTo(X(0.1), Y(0.02)); g.lineTo(X(-0.08), Y(0.24)); g.lineTo(X(0.02), Y(0.24)); g.lineTo(X(-0.07), Y(0.44)); g.lineTo(X(0.12), Y(0.19)); g.lineTo(X(0.02), Y(0.19)); g.closePath(); g.fill(); }
    if (su === 4) { const gl = app.lightning || '#66ddff'; line(gl, S / 40, [[-0.19, 0.04], [-0.1, 0.2], [-0.1, 0.44]]); line(gl, S / 40, [[0.19, 0.04], [0.1, 0.2], [0.1, 0.44]]); line(gl, S / 40, [[-0.06, 0.02], [0, 0.12], [0.06, 0.02]]); }
    if (!back) { if (su !== 5) { const et = emblemTex(app.emblem | 0, app.emblemCol || '#ffffff', app.c2); const sz = W(su === 2 ? 0.13 : 0.2); g.drawImage(et.image, X(0) - sz / 2, Y(su === 3 ? 0.155 : 0.15) - sz / 2, sz, sz); } rect(c2, -0.2, 0.4, 0.4, 0.06); }
    else { rect(c2, -0.2, 0.4, 0.4, 0.06); line(shade(0.25), S / 60, [[0, 0.02], [0, 0.4]]); }
    line(shade(0.2), S / 80, [[-0.2, 0.005], [0.2, 0.005]]);
  } else if (app.cop && !back) {
    rect('#f4f6f8', -0.055, 0.0, 0.11, 0.17); line('#101820', S / 28, [[0, 0.03], [0, 0.2]]); g.fillStyle = '#e8c040'; g.beginPath(); g.moveTo(X(0.09), Y(0.1)); g.lineTo(X(0.145), Y(0.1)); g.lineTo(X(0.145), Y(0.15)); g.lineTo(X(0.117), Y(0.18)); g.lineTo(X(0.09), Y(0.15)); g.closePath(); g.fill(); rect('#2a3550', -0.14, 0.16, 0.07, 0.09, 3); rect('#2a3550', 0.07, 0.19, 0.07, 0.09, 3); rect('#1a1a1a', -0.2, 0.39, 0.4, 0.07);
  } else if (!back) {
    const o = app.outfit | 0, tact = app.tact;
    if (tact) { rect(shade(0.35), -0.19, 0.0, 0.38, 0.44, 8); for (const px of [-0.15, -0.045, 0.06]) rect('#1b241b', px, 0.26, 0.09, 0.11, 3); rect('#2a2f2a', -0.17, 0.06, 0.15, 0.13, 3); rect('#2a2f2a', 0.02, 0.06, 0.15, 0.13, 3); line('#111', S / 26, [[-0.14, 0], [-0.1, 0.44]]); line('#111', S / 26, [[0.14, 0], [0.1, 0.44]]); }
    else if (o === 0) { g.fillStyle = shade(0.28); g.beginPath(); g.ellipse(X(0), Y(0.0), W(0.07), H(0.04), 0, 0, 3.1416); g.fill(); rect(shade(0.1), 0.05, 0.12, 0.08, 0.08, 2); rect(shade(0.08), -0.2, 0.43, 0.4, 0.03); }
    else if (o === 1) { rect(shade(0.14), -0.12, 0.25, 0.24, 0.15, 8); line('#e8e8e8', S / 50, [[-0.035, 0.02], [-0.04, 0.14]]); line('#e8e8e8', S / 50, [[0.035, 0.02], [0.04, 0.14]]); g.fillStyle = shade(0.35); g.beginPath(); g.moveTo(X(-0.07), Y(0)); g.lineTo(X(0.07), Y(0)); g.lineTo(X(0), Y(0.1)); g.closePath(); g.fill(); }
    else if (o === 2) { rect('#dfe3e6', -0.055, 0.0, 0.11, 0.44); line('#c8c8c8', S / 60, [[0, 0.02], [0, 0.43]]); line(shade(0.28), S / 36, [[-0.055, 0], [-0.055, 0.43]]); line(shade(0.28), S / 36, [[0.055, 0], [0.055, 0.43]]); rect(shade(0.12), -0.16, 0.28, 0.08, 0.07, 2); rect(shade(0.12), 0.08, 0.28, 0.08, 0.07, 2); }
    else if (o === 3) { rect('#3a5a8a', -0.04, 0.0, 0.08, 0.2); line('#c8ccd0', S / 40, [[-0.04, 0], [0, 0.16], [0.04, 0]]); for (const y of [0.22, 0.3, 0.38]) { g.fillStyle = '#b8bcc0'; g.beginPath(); g.arc(X(0.02), Y(y), W(0.008), 0, 6.3); g.fill(); } rect(shade(0.08), 0.07, 0.15, 0.1, 0.1, 2); line('#2a5ad0', S / 60, [[0.1, 0.14], [0.1, 0.17]]); }
    else if (o === 4) { rect('#f4f4f2', -0.06, 0.0, 0.12, 0.3); g.fillStyle = shade(0.35); g.beginPath(); g.moveTo(X(-0.2), Y(0)); g.lineTo(X(-0.06), Y(0)); g.lineTo(X(0), Y(0.2)); g.lineTo(X(-0.02), Y(0.46)); g.lineTo(X(-0.2), Y(0.46)); g.closePath(); g.fill(); g.beginPath(); g.moveTo(X(0.2), Y(0)); g.lineTo(X(0.06), Y(0)); g.lineTo(X(0), Y(0.2)); g.lineTo(X(0.02), Y(0.46)); g.lineTo(X(0.2), Y(0.46)); g.closePath(); g.fill(); g.fillStyle = app.tie || '#a02030'; g.beginPath(); g.moveTo(X(-0.012), Y(0.02)); g.lineTo(X(0.012), Y(0.02)); g.lineTo(X(0.02), Y(0.28)); g.lineTo(X(0), Y(0.32)); g.lineTo(X(-0.02), Y(0.28)); g.closePath(); g.fill(); }
    else if (o === 5) { line('#e8e8e8', S / 40, [[0, 0.0], [0, 0.46]]); line('#e8e8e8', S / 34, [[-0.19, 0.04], [-0.19, 0.46]]); line('#e8e8e8', S / 34, [[0.19, 0.04], [0.19, 0.46]]); rect(shade(0.3), -0.07, 0, 0.14, 0.03); }
  } else if (app.cop || app.tact) { line(shade(0.35), S / 60, [[0, 0.0], [0, 0.44]]); if (app.cop) rect('#1a1a1a', -0.2, 0.39, 0.4, 0.07); if (app.tact) rect(shade(0.3), -0.19, 0.0, 0.38, 0.44, 8); }
  else { line(shade(0.22), S / 70, [[0, 0.0], [0, 0.44]]); if ((app.outfit | 0) === 5) { line('#e8e8e8', S / 34, [[-0.19, 0.04], [-0.19, 0.46]]); line('#e8e8e8', S / 34, [[0.19, 0.04], [0.19, 0.46]]); } if ((app.outfit | 0) === 1) { rect(shade(0.12), -0.15, 0.0, 0.3, 0.1, 6); } }
  // moulded-plastic shading: soft edge darkening so the print reads as part of the piece
  const gr = g.createLinearGradient(ox, 0, ox + S, 0); gr.addColorStop(0, 'rgba(0,0,0,0.12)'); gr.addColorStop(0.12, 'rgba(0,0,0,0)'); gr.addColorStop(0.88, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)'); g.fillStyle = gr; g.fillRect(ox, oy, S, S);
}
Object.assign(Char, {
  toyOK() { return Settings.toy !== false && Assets.has('toy_figure'); },
  toyAtlas(app, hero, o, skinHex, top) {
    const size = (hero || o.big) ? 512 : 256, S = size / 2; const key = [size, skinHex, hero ? [app.c1, app.c2, app.suit, app.emblem, app.emblemCol, app.mask, app.eyeGlow, app.lightning].join() : '', app.face, app.gender, app.hairColor, app.eye, app.facial, app.outfit, top, app.cop ? 1 : 0, app.tact ? 1 : 0, app.tie || ''].join('|');
    let tx = _toyAtlas.get(key); if (tx) return tx;
    const cv = makeCanvas(size, size, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, size, size);
      g.save(); g.beginPath(); g.rect(0, 0, S, S); g.clip(); toyFaceArt(g, S, app, skinHex, hero, app.mask | 0); g.restore();
      g.save(); g.beginPath(); g.rect(S, 0, S, S); g.clip(); toyTorsoArt(g, S, 0, S, app, hero, false, top); g.restore();
      g.save(); g.beginPath(); g.rect(S, S, S, S); g.clip(); toyTorsoArt(g, S, S, S, app, hero, true, top); g.restore();
      g.fillStyle = '#ffffff'; g.fillRect(0, S, S, S);
    });
    tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.flipY = false; tx.anisotropy = 8; tx.generateMipmaps = true; _toyAtlas.set(key, tx); if (_toyAtlas.size > 90) { const k0 = _toyAtlas.keys().next().value; const t0 = _toyAtlas.get(k0); t0.dispose(); _toyAtlas.delete(k0); } return tx;
  },
  toyMat(tx, hero) {
    const m = new T.MeshStandardMaterial({ map: tx, vertexColors: true, roughness: hero ? 0.26 : 0.3, metalness: 0.0, envMapIntensity: 1.25 }); return this.rim(m);
  },
  buildToy(app, o = {}) {
    app = Object.assign({}, DEFAULT_APP, app || {}); const hero = !!o.hero; ug(); const root = new T.Group();
    const bw = ([0.92, 1.0, 1.08, 1.2][app.body | 0] || 1) * (app.gender === 'f' ? 0.95 : 1); const scale = lerp(0.93, 1.07, app.height) * (o.scale || 1) * TOY_S;
    const h = { group: root, app, hero, toy: true, real: false, a: { mode: 'idle', phase: Math.random() * 6, spd: 0, spdN: 0, atkT: 0, atkKind: 0, hit: 0, pitch: 0, aim: 0, fight: false }, cur: {}, mats: {} };
    const skinHex = app.skinHex || SKINS[app.skin % SKINS.length] || '#d9a37c'; const so = app.outfit | 0;
    const topHex = hero ? app.c1 : app.outfitCol, botHex = hero ? app.c1 : app.bottomCol; const longSleeve = hero || so !== 0;
    const sleeveHex = topHex, foreHex = longSleeve ? topHex : skinHex, handHex = hero ? (app.gloves === 2 ? skinHex : (app.glovesCol || app.c2)) : skinHex;
    const bootHex = hero ? app.bootsCol : (o.shoe || '#2a2a2a'), soleHex = (!hero && app.sneakers) ? '#e8e8e8' : '#17171c';
    const tx = this.toyAtlas(app, hero, o, skinHex, topHex), mat = this.toyMat(tx, hero), glowM = new T.MeshBasicMaterial({ color: new C3(hero ? app.eyeGlow : (app.glowEye || '#ff4422')).multiplyScalar(2.4), toneMapped: false }); h.mats = { toy: mat };
    const J = (p, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); p.add(g); return g; }; const P = Parts();
    const add = (j, n, hex, mode, m) => { const g = toyColored(n, hex, mode); if (g) P.add(j, g, m || mat); };
    const pelvis = J(root, 0, 0.66, 0); h.pelvis = pelvis; h.py = 0.66; const spine = J(pelvis, 0, 0.07, 0); h.spine = spine; const neck = J(spine, 0, 0.46, 0); const headJ = J(neck, 0, 0.04, 0); h.head = headJ;
    add(pelvis, 'toy_hips', botHex); add(pelvis, 'toy_belt', hero ? app.c2 : '#3a2a1c'); add(pelvis, 'toy_buckle', '#d8b84c'); add(spine, 'toy_torso', topHex, 'torso');
    if (!hero && so === 3) add(pelvis, 'toy_coat', topHex);
    if (!hero && so === 1) add(headJ, 'toy_hood', topHex);
    if (hero && app.suit === 2) add(spine, 'toy_shield_pad', app.c2);
    const mkArm = (s, n) => {
      const sh = J(spine, s * 0.215, 0.4, 0), el = J(sh, 0, -0.205, 0), hand = J(el, 0, -0.245, 0);
      add(sh, 'toy_arm_u_' + n, sleeveHex); add(el, 'toy_arm_f_' + n, foreHex); add(el, 'toy_hand_' + n, handHex); return { sh, el, hand };
    };
    h.aL = mkArm(-1, 'L'); h.aR = mkArm(1, 'R');
    const mkLeg = (s, n) => {
      const hp = J(pelvis, s * 0.085, 0, 0), kn = J(hp, 0, -0.32, 0);
      add(hp, 'toy_thigh_' + n, botHex); add(kn, 'toy_shin_' + n, botHex); add(kn, 'toy_boot_' + n, bootHex); add(kn, 'toy_sole_' + n, soleHex); return { hp, kn };
    };
    h.lL = mkLeg(-1, 'L'); h.lR = mkLeg(1, 'R');
    // head: moulded head with printed face (+ hair / headgear)
    add(headJ, 'toy_head', skinHex, 'head'); const mask = hero ? (app.mask | 0) : 0; let hairPart = TOY_HAIR[(app.hair | 0) % 8];
    if (hero && mask >= 2) hairPart = null;
    if (hairPart) add(headJ, hairPart, app.hairColor || '#2b1a10'); else if (!(hero && (mask === 2 || mask === 3 || mask === 5))) add(headJ, 'toy_stud', skinHex);
    if (hero && mask === 2) add(headJ, 'toy_cowl', app.c1); else if (hero && mask === 3) { add(headJ, 'toy_helmet', app.c1); add(headJ, 'toy_visor_glow', '#ffffff', null, glowM); }
    else if (hero && mask === 4) { add(headJ, 'toy_visor', app.c1); add(headJ, 'toy_visor_glow', '#ffffff', null, glowM); } else if (hero && mask === 5) { add(headJ, 'toy_fullmask', app.c1); add(headJ, 'toy_visor_glow', '#ffffff', null, glowM); }
    P.flush(); h.B = { w: 0.385, t: 0.215, lr: 0.08, ar: 0.05 }; h.fv = [1, 1, 1];
    root.scale.set(scale * bw, scale, scale * bw); h.scale = scale; h.shoW = 0.215; root.traverse((m) => { if (m.isMesh) m.castShadow = true; }); root.add(BlobShadow.make(h, scale));
    return h;
  },
});
