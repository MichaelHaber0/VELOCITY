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
function toyGeo(n) {
  if (!_toyG.toy_head) {
    for (const name of ['toy_figure', 'figure_gear']) {
      if (Assets.has(name)) for (const p of Assets.defs[name].parts) _toyG[p.name] = p.geo;
    }
  }
  return _toyG[n] || null;
}
// geometry clone with a colour attribute (uv-dependent for the printed parts: print region keeps white so the atlas shows exactly)
function toyColored(n, hex, mode) {
  const key = n + '|' + hex + '|' + (mode || ''); let g = _toyCol.get(key); if (g) return g; const src = toyGeo(n); if (!src) return null;
  g = src.clone(); g.userData = {}; const c = new C3(hex), pos = g.getAttribute('position'), uv = g.getAttribute('uv'), col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let r = c.r, gg = c.g, b = c.b;
    if (mode && uv) {
      const u = uv.getX(i), v = uv.getY(i);
      const print = mode === 'torso' ? u >= .5 : mode === 'leg' ? u > .05 && v > .5 : u < .5 && v < .5;
      if (print) r = gg = b = 1;
    }
    col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3)); _toyCol.set(key, g); return g;
}
// ---- printed art ------------------------------------------------------------------------------------------------
// Print in a common 256-unit square. Canvas scales the same strokes to the smaller crowd atlas.
// The border is a bleed area: bevels and mipmaps must not sample a neighbouring quadrant.
function toyInk(g, ox, oy, S) {
  g.translate(ox, oy); g.scale(S / 256, S / 256);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const path = (pts) => {
    g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  };
  return {
    fill(col, ...pts) { path(pts); g.closePath(); g.fillStyle = col; g.fill(); },
    line(col, w, ...pts) { path(pts); g.strokeStyle = col; g.lineWidth = w; g.stroke(); },
    rect(col, x, y, w, h, r = 0) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = col; g.fill(); },
    oval(col, x, y, w, h, a = 0) { g.beginPath(); g.ellipse(x, y, w, h, a, 0, TAU); g.fillStyle = col; g.fill(); },
    curve(col, w, x, y, a, b, u, v) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(a, b, u, v); g.stroke();
    },
  };
}
function toyFaceArt(g, S, app, skin, hero, mask) {
  const { fill, oval, line, rect, curve } = toyInk(g, 0, 0, S);
  const fc = app.face | 0, fh = app.facial | 0, masked = hero && (mask === 1 || mask === 2);
  const ink = '#170f17', hair = app.hairColor || '#38241b';
  rect(skin, 0, 0, 256, 256);
  // The same skin colour is used on the whole moulding. Keep the ink legible with a
  // warm reflected edge on the printed area, smoothly feathered before the UV seam.
  if (new C3(skin).getHSL({}).l < .13) {
    const lift = g.createRadialGradient(128,140,50,128,140,130);
    lift.addColorStop(0,'rgba(202,124,82,.29)'); lift.addColorStop(1,'rgba(202,124,82,0)');
    rect(lift,0,0,256,256);
  }
  if (masked) {
    if (mask >= 2) rect(app.c1, 0, 0, 256, 84);
    fill(app.c1, 0, 49, 80, 62, 128, 78, 176, 62, 256, 49, 256, 137, 198, 161,
      158, 157, 128, 147, 98, 157, 58, 161, 0, 137);
    for (const s of [-1, 1]) {
      g.save(); g.translate(128, 0); g.scale(s, 1);
      fill('#0b1528', 4, 103, 71, 79, 116, 74, 85, 134, 54, 146, 20, 139);
      fill(app.c2, 7, 95, 59, 72, 117, 64, 102, 75, 64, 82);
      fill(app.eyeGlow, 17, 111, 81, 92, 66, 125, 48, 132, 27, 126);
      fill('#f1ffff', 17, 111, 81, 92, 63, 113, 36, 124, 24, 121);
      line(app.c2, 4, 88, 137, 113, 126); g.restore();
    }
  } else {
    // Shared pupil-to-iris ratio and small catchlights for all complexions.
    for (const s of [-1, 1]) {
      const x = 128 + s * 51, y = 111 + (fc === 2 ? 4 : 0);
      const tilt = [0, 9, -5, 11, -6][fc] || 0;
      oval(ink, x, y, 17, 21, s * .07);
      oval(app.eye, x, y + 3, 13, 15);
      oval('#0b0a10', x - 1, y - 2, 12, 14);
      oval('#fffaf3', x - 5, y - 8, 5.8, 5.8);
      oval('#d8edf7', x + 6, y + 7, 2.5, 2.5);
      if (app.gender === 'f') {
        curve(ink, 5, x + s*6, y - 15, x + s*18, y - 12, x + s*22, y - 21);
        line(ink, 4, x + s*14, y - 7, x + s*24, y - 12);
      }
      const by = 69 + (s > 0 && fc === 1 ? -7 : 0);
      curve(ink, 10, x - s*23, by+tilt, x + s*3, by-13, x + s*26, by+1-tilt*.4);
      curve('rgba(255,232,195,.18)', 2.4, x-s*21, by+tilt-2, x+s*3, by-14, x+s*23, by-2-tilt*.4);
      if (fc === 4) for (const [i,j] of [[-5,0],[4,8],[10,-3]]) oval('rgba(58,28,14,.38)', x+s*(12+i), 150+j, 2.5, 2.5);
    }
  }
  if (fh === 1 || fh === 4) {
    fill(fh === 4 ? hair : 'rgba(48,26,23,.19)', 7, 151, 50, 186, 74, 215, 128, 227, 182, 215,
      206, 186, 249, 151, 249, 256, 7, 256);
    if (fh === 1) for (let i = 0; i < 26; i++) {
      const x = 32 + i*7.6;
      oval('rgba(49,27,26,.33)', x, 236 - .004*(x-128)**2 + (i%3)*5, 1.5, 1.8);
    }
  }
  if (fh >= 2) {
    for (const s of [-1, 1]) {
      curve(hair, 13, 128+s*6, 164, 128+s*29, 160, 128+s*43, 172);
      line(hair, 6, 128+s*39, 172, 128+s*51, 168);
    }
    if (fh === 3) fill(hair, 110, 219, 146, 219, 140, 249, 116, 249);
  }
  if (fc === 2) {
    g.beginPath(); g.moveTo(88, 180); g.quadraticCurveTo(126, 190, 168, 180);
    g.quadraticCurveTo(133, 239, 88, 180); g.fillStyle = ink; g.fill();
    curve('#fff5df', 7, 102, 188, 128, 196, 152, 188);
  } else if (fc === 3) curve(ink, 7, 101, 191, 133, 189, 157, 193);
  else if (fc === 1 || masked) {
    curve(ink, 7, 100, 195, 138, 202, 163, 179); line(ink, 5, 158, 178, 167, 182);
  } else {
    curve(ink, 7.5, 91, 181, 127, 218, 165, 180);
    curve(ink, 5, 86, 185, 88, 179, 96, 177);
    curve(ink, 5, 160, 176, 167, 177, 170, 184);
  }
}
function toyTorsoArt(g, ox, oy, S, app, hero, back, top) {
  const { fill, line, rect, oval, curve } = toyInk(g, ox, oy, S);
  const base = hero ? app.c1 : top, job = app.job || (app.cop ? 'cop' : '');
  const trim = hero ? app.c2 : (app.trim || '#ffc459');
  const dark = '#142039', white = '#fff4da', seam = 'rgba(8,16,35,.62)';
  const hi = 'rgba(255,255,255,.38)', shade = 'rgba(5,15,30,.28)';
  const pair = (fn) => { for (const s of [-1,1]) { g.save(); g.translate(128,0); g.scale(s,1); fn(s); g.restore(); } };
  const piping = (col, w, ...pts) => { line(seam, w+4, ...pts); line(col, w, ...pts); };
  const pocket = (x, y, w, h) => {
    rect(seam, x, y, w, h, 6); rect(base, x+3, y+3, w-6, h-6, 4);
    fill(shade, x, y, x+w, y, x+w, y+14, x+w*.5, y+22, x, y+14);
    line(hi, 2, x+4, y+4, x+w-4, y+4); oval(trim, x+w*.5, y+13, 3.3, 3.3);
  };
  const zip = (y) => {
    rect(seam, 121,y,14,242-y); rect(hi,126,y,4,242-y);
    for(let v=y+6; v<235; v+=8) rect('#b8ccce',124,v,8,3);
    rect(dark,119,y,18,28,4); rect(trim,122,y+2,12,21,3); rect(seam,125,y+12,6,7,1);
  };
  const collar = (col, w=10) => {
    curve(dark, w+7, 72, -1, 128, 77, 184, -1);
    curve(col, w, 72, -1, 128, 77, 184, -1);
    curve(hi, 2, 73, 5, 128, 83, 183, 5);
  };
  // Meridian's two ridge lines are echoed on the suit, work uniforms and jacket tags.
  const mark = (x,y,k,col) => {
    g.save(); g.translate(x,y); g.scale(k,k);
    fill(col,-29,16,-12,-17,-2,-3,-8,7,-12,1,-19,16);
    fill(col,-6,16,11,-17,29,16,18,16,11,2,4,16); g.restore();
  };
  rect(base,0,0,256,256);
  if (hero) {
    const suit = app.suit | 0, glow = app.lightning || '#6cffff', accent = suit === 4 ? glow : trim;
    if (suit === 1) fill(trim,145,0,256,0,256,256,61,256);
    if (suit === 3) rect(trim,0,62,256,52);
    pair(() => {
      fill(shade, 127,27, 73,138, 55,186, 102,248, 128,247);
      fill(dark, 128,74, 91,137, 74,187, 128,225);
      piping(accent, suit===4 ? 4 : 10, 124,44, 93,96, 47,131, 28,158);
      line(hi, 2, 107,60, 87,91, 42,125, 20,153);
      fill(accent, 123,3, 67,6, 36,42, 62,36, 81,22, 121,22);
      fill(shade, 9,150, 31,172, 86,145, 74,174, 31,186, 9,176);
      for (let i=0; i<3; i++) line(i===0 ? accent : seam, 5, 87+i*5,170+i*11,108+i*5,155+i*11);
      line(seam, 5, 5,202, 32,212, 79,196);
      line(hi, 2, 5,206, 32,216, 79,200);
      if (suit === 2) {
        fill(dark, 54,42, 113,30, 90,92, 51,112, 29,70);
        fill(trim, 58,48, 103,39, 85,85, 52,103, 36,70); line(hi,3,58,50,96,43);
      }
      if (suit === 5) fill(accent,115,2,49,74,83,70,22,142,109,57,79,60);
    });
    collar(dark,14);
    if (back) {
      line(seam,7,128,32,128,205); line(hi,2,130,39,130,203);
      for (let i=0;i<3;i++) piping(i===0 ? glow : trim, 8-i, 88+i*5,72+i*18,128,96+i*18,168-i*5,72+i*18);
      rect(dark,118,149,20,33,5); rect(glow,124,154,8,22,3);
    } else {
      fill(seam, 57,60, 102,59, 128,69, 154,59, 199,60, 155,127, 128,153, 101,127);
      if ((app.emblem|0) === 2) {
        // Original split V, with a cutout at the trailing edge and a second inset arrow.
        fill(app.emblemCol,63,66,93,66,126,116,159,66,194,66,128,143);
        fill(glow,102,66,128,78,153,66,126,102);
        fill(trim,153,91,198,72,185,92,148,104);
      } else {
        const emblem = emblemTex(app.emblem|0,app.emblemCol || white,trim);
        g.drawImage(emblem.image,80,48,96,101);
      }
    }
    rect(dark,0,225,256,31);
    pair(() => { line(accent,8,5,241,41,241,82,222,121,222); rect(hi,61,237,22,5); });
  } else {
    const o = app.outfit | 0;
    const hiVis = job === 'medic' || job === 'builder' || job === 'courier';
    const formal = o===3 || o===4 || job==='cop' || job==='chef';
    pair(() => {
      fill(shade,128,38,96,107,102,159,85,220,128,235);
      line(seam,3,112,53,93,126,101,161,87,227);
      line(hi,2,107,59,89,126,96,161,82,222);
      line(shade,4,88,207,47,216,64,219);
      line(seam,4,81,4,46,24,22,55);
      line(hi,2,82,9,48,29,26,58);
    });
    if (back) {
      curve(seam,5,21,44,128,83,235,44); curve(hi,2,22,48,128,87,234,48);
      if (o===0 || o===5) {
        // Club jersey numerals, drawn paths to keep the design font-independent.
        mark(128,49,.48,trim);
        piping(white,12,81,91,81,158,112,158,112,91,81,91);
        piping(white,12,138,91,178,91,152,158);
        line(trim,5,90,183,166,183); line(hi,2,100,192,156,192);
      } else if (o===1) {
        fill(shade,35,0,221,0,198,74,128,115,58,74);
        line(hi,4,56,62,128,101,200,62); line(seam,4,128,4,128,98);
      } else { line(shade,4,128,64,128,230); line(hi,2,132,69,132,224); }
    } else if (formal) {
      fill(job==='chef' ? '#ebe0d4' : '#ecf6fc',70,0,186,0,128,146);
      if (o===4 || job==='cop') {
        fill(app.tie || '#d43b39',113,12,143,12,134,40,143,112,128,145,113,112,122,40);
        line(shade,4,116,30,138,30);
      }
      if (o===3 && job!=='chef') fill('#4488ac',97,4,159,4,128,108);
      pair(() => {
        fill(seam,38,0,87,20,64,44,77,49,0,151,0,126);
        fill(base,46,5,80,20,55,44,68,51,4,138);
        line(hi,2,80,19,56,43,70,52,6,134);
        line(seam,5,47,175,92,165); line(hi,3,47,180,92,170);
      });
      for (let i=0;i<3;i++) { oval(seam,134,151+i*29,6,6); oval(white,133,150+i*29,3,3); }
      if (job==='cop') {
        pocket(36,98,51,46); pocket(168,98,51,46);
        fill(trim,174,61,193,54,212,61,209,82,193,94,177,82); mark(193,72,.39,dark);
      } else if (job==='chef') {
        fill('#db4438',72,0,128,39,184,0,152,59,170,96,128,69,87,96,104,59);
        for (const x of [81,175]) for(let i=0;i<4;i++) oval(dark,x,111+i*28,5,5);
      } else if (o===3) {
        pocket(165,94,53,53); line('#23679c',5,185,80,185,104); line('#cd5039',5,194,82,194,104);
      } else { fill(white,164,92,176,79,189,87,200,77,210,90); line(dark,6,166,94,209,94); }
    } else if (o === 0 && !hiVis) {
      // Short-sleeved Henley, front yoke, enamel snaps and a double-stitched pocket.
      pair(() => {
        fill(shade,42,2,116,1,91,46,65,58,42,46);
        piping(trim,5,112,23,85,48,37,55); line(hi,3,112,32,86,56,43,61);
      });
      rect(seam,115,22,26,88,5); rect(base,118,31,19,74,4);
      line(hi,2,120,47,120,96); collar(dark,14); collar(trim,4);
      for (const y of [56,76,96]) { oval(dark,128,y,5,5); oval(white,127,y-1,3.3,3.3); }
      pocket(158,84,54,53); mark(185,118,.48,white);
      line(seam,6,45,93,92,93); line(trim,5,45,91,79,91); line(white,4,86,91,92,91);
      pair(() => { line(shade,4,103,158,65,185,94,176); line(hi,2,96,166,72,182); });
      rect(dark,44,210,35,19,3); mark(62,219,.4,trim);
    } else {
      if (o === 2 || hiVis) {
        fill(white,80,0,176,0,151,103,105,103);
        pair(() => {
          fill(seam,77,0,53,36,70,48,19,107,0,101,32,5);
          fill(base,71,0,47,34,61,46,11,100,43,0);
          line(hi,3,64,8,42,34,56,45,12,94);
          pocket(42,91,48,49);
        });
      } else {
        collar(dark,16); line(trim,5,75,9,128,43,181,9);
        pair(() => {
          const u = o===1 ? 24 : 80;
          oval(dark,u,44,7,7); line(white,5,u,44,u+6,100);
          rect(dark,u+2,96,9,14,3); if (o===5) line(trim,6,75,73,19,96);
        });
      }
      pair(() => {
        fill(shade,10,151,53,151,94,189,91,217,10,217);
        piping(hi,4,56,151,94,188); line(seam,3,11,216,87,216);
      });
      zip(o===2 || hiVis ? 91 : 39);
      if (o===1) mark(192,91,.78,trim);
    }
    if (hiVis) {
      const stripe = job==='builder' ? '#f5ff72' : '#d0fff5';
      pair(() => { piping(stripe,13,73,1,63,61,66,155); });
      rect(dark,0,155,256,35); rect(stripe,0,161,256,20);
      if (job==='medic') {
        const x = back ? 128 : 191, y=back?99:115;
        oval('#f3fff8',x,y,25,25); line('#008c83',10,x-15,y,x+15,y); line('#008c83',10,x,y-15,x,y+15);
      }
    }
    if (job==='cop' && back) { rect(dark,49,78,158,47,5); pair(() => { for(let i=0;i<3;i++) rect((i%2) ? trim : white,8+i*22,92,16,17); }); }
    if (job==='courier' || app.pack) pair(() => { piping(dark,12,74,0,56,103,89,238); rect(trim,51,80,13,14); });
    rect(shade,0,231,256,25); line(hi,2,12,235,244,235);
    line(seam,4,13,243,243,243);
  }
  const gr = g.createLinearGradient(0,0,256,0);
  for (const [v,alpha] of [[0,.22],[.15,0],[.85,0],[1,.22]]) gr.addColorStop(v,'rgba(4,9,27,'+alpha+')');
  rect(gr,0,0,256,256);
}
function toyLegArt(g, S, app, hero) {
  const { fill, rect, line } = toyInk(g, S*.12, S*1.08, S*.76);
  const base = hero ? app.c1 : app.bottomCol;
  const shade = 'rgba(2,12,34,.4)', hi = 'rgba(228,247,255,.3)';
  rect(base,-6,-6,268,278);
  fill(shade,-5,-5,261,-5,261,29,33,37,-5,62);
  if (hero) {
    fill('#10243d',261,15,261,256,208,256,197,182,90,76,131,76,183,114,183,15);
    fill(app.c2,261,39,261,164,226,167,144,88,209,120,209,47);
    line(hi,5,202,179,113,92); line(app.lightning,6,239,184,239,234);
    line(shade,9,20,140,62,132,138,191);
    line(hi,3,20,148,58,141,120,187);
  } else {
    line(shade,9,118,31,161,82,231,101,231,260);
    line(hi,4,113,40,155,90,221,108,221,260);
    line(shade,7,45,33,29,165,53,207); line(hi,3,53,45,37,163);
    line(shade,7,74,168,135,184,87,188);
    if ((app.outfit|0) === 5 || app.job === 'medic') rect(app.trim || '#efefed',205,32,21,220);
    else { rect('#192641',173,110,48,24,4); rect(app.trim || '#efaa42',181,117,25,8); }
  }
}
Object.assign(Char, {
  toyOK() { return Settings.toy !== false && Assets.has('toy_figure'); },
  toyAtlas(app, hero, o, skinHex, top) {
    const size = (hero || o.big || (o.detail && !o.lod && !o.gear)) ? 512 : 256, S = size / 2; const key = [size, skinHex, hero ? [app.c1, app.c2, app.suit, app.emblem, app.emblemCol, app.mask, app.eyeGlow, app.lightning].join() : '', app.face, app.gender, app.hairColor, app.eye, app.facial, app.outfit, top, app.cop ? 1 : 0, app.tact ? 1 : 0, app.tie || '', app.job, app.trim, app.pack, app.bottomCol].join('|');
    let tx = _toyAtlas.get(key); if (tx) return tx;
    const cv = makeCanvas(size, size, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, size, size);
      g.save(); g.beginPath(); g.rect(0, 0, S, S); g.clip(); toyFaceArt(g, S, app, skinHex, hero, app.mask | 0); g.restore();
      g.save(); g.beginPath(); g.rect(S, 0, S, S); g.clip(); toyTorsoArt(g, S, 0, S, app, hero, false, top); g.restore();
      g.save(); g.beginPath(); g.rect(S, S, S, S); g.clip(); toyTorsoArt(g, S, S, S, app, hero, true, top); g.restore();
      // Leave (0.03, 0.97) and a generous gutter white for every unprinted part.
      g.save(); toyLegArt(g, S, app, hero); g.restore();
    });
    tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.flipY = false; tx.anisotropy = 8; tx.generateMipmaps = true; _toyAtlas.set(key, tx); if (_toyAtlas.size > 90) { const k0 = _toyAtlas.keys().next().value; const t0 = _toyAtlas.get(k0); t0.dispose(); _toyAtlas.delete(k0); } return tx;
  },
  toyMat(tx, hero) {
    const m = this.rim(new T.MeshStandardMaterial({
      map: tx, vertexColors: true, roughness: hero ? .265 : .295, metalness: 0, envMapIntensity: 1.35,
    }));
    // Two broad studio reflections on convex ABS. Use the existing view normal and night
    // uniform, with no extra textures, lights, shader passes or material splits.
    const rim = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      rim(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 rToy = reflect(-normalize(vViewPosition), normal);
        float boxToy = smoothstep(.81,.985,dot(rToy,vec3(-.525,.817,.235)));
        float edgeToy = smoothstep(.92,.992,dot(rToy,vec3(.842,.254,-.475)));
        // A soft fill keeps the unlit side and dark printed features readable.
        outgoingLight += diffuseColor.rgb * (.17 + .10*uNight);
        float glossToy = (boxToy*.17 + edgeToy*.21) * (1.0-.62*uNight);
        outgoingLight += vec3(.88,.94,1.) * glossToy;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'toyABS';
    return m;
  },
  buildToy(app, o = {}) {
    app = Object.assign({}, DEFAULT_APP, app || {}, o.gear && o.gear.colors);
    const hero = !!o.hero, mask = hero ? app.mask | 0 : 0, job = app.job || (app.cop ? 'cop' : '');
    const bw = ([.92,1,1.06,1.17][app.body|0] || 1) * (app.gender === 'f' ? .97 : 1);
    const scale = lerp(.93,1.07,app.height) * (o.scale || 1) * TOY_S;
    const root = new T.Group(), h = {
      group: root, app, hero, toy: true, real: false,
      a: { mode: 'idle', phase: Math.random()*6, spd: 0, spdN: 0, atkT: 0, atkKind: 0, hit: 0, pitch: 0, aim: 0, fight: false },
      cur: {}, mats: {},
    };
    const skin = app.skinHex || SKINS[app.skin % SKINS.length] || '#d9a37c', so = app.outfit | 0;
    const top = hero ? app.c1 : app.outfitCol, pants = hero ? app.c1 : app.bottomCol;
    const trim = hero ? app.c2 : (app.trim || '#ffc459'), sneaker = hero ? app.boots === 3 : (app.sneakers ?? (so < 2 || so === 5));
    const shoe = hero ? app.bootsCol : (o.shoe || app.shoe || '#25354c'), sole = sneaker ? '#f8f2dc' : '#141c2c';
    const handColor = hero && app.gloves !== 2 ? (app.glovesCol || trim) : skin;
    const tx = this.toyAtlas(app, hero, o, skin, top), mat = this.toyMat(tx, hero);
    h.mats.toy = mat;
    const J = (parent,x,y,z) => { const j = new T.Group(); j.position.set(x,y,z); parent.add(j); return j; };
    const P = Parts();
    const add = (j, n, hex, mode, mx) => {
      const g = toyColored('toy_' + n, hex, mode);
      if (g) P.add(j, g, mat, mx);
    };
    // Keep the original proportions when the last pack is still installed during an update.
    const v2 = !!toyGeo('toy_buckle_inlay'), py = v2 ? .575 : .66;
    h.hipWidth = v2 ? .127 : .085;
    const pelvis = h.pelvis = J(root,0,py,0), spine = h.spine = J(pelvis,0,.07,0);
    const neck = J(spine,0,.46,0), head = h.head = J(neck,0,.04,0);
    h.py = py; h.shoW = v2 ? .301 : .215;
    if (v2) head.scale.set(1.55,1.39,1.55);
    add(pelvis,'hips',pants); add(pelvis,'belt',hero ? '#111d32' : '#36283a');
    add(pelvis,'buckle',hero ? trim : '#d4c3a0'); add(pelvis,'buckle_inlay',hero ? app.eyeGlow : '#38405a');
    add(spine,'torso',top,'torso');
    if (hero || job==='cop' || job==='builder' || job==='medic' || so===2) {
      add(pelvis,'pouch',hero ? '#283554' : '#433447'); add(pelvis,'snap',trim);
    }
    if (!hero && so===3 && job!=='chef') add(pelvis,'coat',top);
    if (!hero && so===1 && app.hair !== 4 && app.hair !== 7) add(v2 ? spine : head,'hood',top);
    if (app.pack || job==='courier') {
      add(spine,'pack',app.packCol || '#dc6533'); add(spine,'straps',trim);
    } else if (hero && (app.cape ?? app.suit===3)) add(spine,'cape',app.capeCol || app.c2);
    const arm = (s,n) => {
      const sh = J(spine,s*h.shoW,v2 ? .372 : .4,0), el = J(sh,0,-.205,0), hand = J(el,0,-.253,.009);
      const sleeve = app.sleeve || top;
      add(sh,'arm_u_'+n,sleeve);
      add(el,'arm_f_'+n,hero || so !== 0 ? sleeve : skin);
      if (hero || so===0 || so===5 || job) {
        add(sh,'sleeve',hero || job ? trim : '#182643');
        add(sh,'pipe',hero ? app.eyeGlow : trim);
      }
      if (hero && app.suit===2) add(v2 ? sh : spine,'shield_pad',trim);
      if (hero && app.gloves !== 2) {
        add(el,app.gloves===0 ? 'gauntlet' : 'cuff',handColor);
        if (app.gloves===0) add(el,'gauntlet_band','#18263c');
      } else if (s<0 && (so<3 || so===5)) {
        add(el,'watch','#15243b'); add(el,'dial',hero ? trim : '#56ddd1');
      } else if (so!==0) add(el,'cuff',job ? trim : '#253149');
      // Turn the grip towards the hip. Bake the swivel into this joint's merged mesh.
      const swivel = v2 && !o.gear ? MX(0,0,0,0,-s*.52,0,1,1,1) : null;
      add(el,'hand_'+n,handColor,null,swivel);
      return { sh, el, hand };
    };
    h.aL = arm(-1,'L'); h.aR = arm(1,'R');
    const leg = (s,n) => {
      const ratio = py/.66, hp = J(pelvis,s*h.hipWidth,0,0), kn = J(hp,0,-.32*ratio,0);
      // Bake the leg length at assembly, so the knee rotates without stretching its boot.
      const shape = new T.Matrix4().makeScale(1,ratio,1);
      P.pre.set(hp,shape); P.pre.set(kn,shape);
      add(hp,'thigh_'+n,pants,'leg'); add(kn,'shin_'+n,pants);
      add(kn,'knee',hero && app.boots===1 ? shoe : pants); add(kn,'knee_bar',hero ? trim : '#526681');
      add(kn,'boot_'+n,shoe); add(kn,'sole_'+n,sole);
      add(kn,'boot_trim',sneaker ? sole : hero ? trim : '#70768c');
      if (hero && app.boots===2) add(kn,'wing_'+n,trim);
      return { hp, kn };
    };
    h.lL = leg(-1,'L'); h.lR = leg(1,'R');
    const kit = o.gear, hat = kit && kit.hat || (job && toyGeo('toy_hat_'+job) && job);
    const hair = TOY_HAIR[(app.hair|0)%8];
    if (mask !== 5 || !v2) add(head,'head',skin,'head');
    if (hat) {
      add(head,'hat_'+hat,kit && kit.shell || app.hatCol || top);
      add(head,'band_'+hat,kit && kit.accent || trim);
    } else if (mask < 2 || mask === 4) {
      if (hair && (mask !== 4 || v2)) add(head,hair.slice(4),app.hairColor);
      else add(head,'stud',skin);
    }
    if (mask===2) {
      add(head,'cowl',top); add(head,'ridge',trim);
      add(head,'nape','#10243d'); add(head,'nape_trim',trim);
    }
    if (mask===3) add(head,'helmet',top);
    if (mask===5) add(head,'fullmask',top);
    if (mask===2 || mask===3 || mask===5) {
      add(head,'relay',trim); add(head,'relay_core',app.eyeGlow);
    }
    if (mask>=3) {
      if (mask===4) add(head,'visor',top);
      add(head,'lens','#142539');
      const glow = toyColored('toy_visor_glow','#ffffff');
      if (glow) P.add(head,glow,new T.MeshBasicMaterial({ color: new C3(app.eyeGlow).multiplyScalar(1.65), toneMapped: false }));
    }
    h.hasGear = !!kit;
    if (kit) for (const [joint,name,color] of kit.parts) add(h[joint],name,color);
    P.flush();
    h.B = { w: v2 ? .496 : .385, t: v2 ? .312 : .215, lr: .08, ar: .05 }; h.fv = [1,1,1];
    // Player.updateModel writes the root scale for speed streaks. Keep body customization
    // on the rig so it also survives that reset, and leave the blob in world units.
    pelvis.scale.set(bw,1,bw); root.scale.setScalar(scale); h.scale = scale;
    root.add(BlobShadow.make(h,scale));
    return h;
  },
});
