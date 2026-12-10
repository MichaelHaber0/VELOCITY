'use strict';
// ============================================================================
// FX: particles, bolts, rings, debris, floating text, speed lines
// ============================================================================
const FX = {
  maxP: 6000, n: 0, pos: null, vel: null, col: null, life: null, size: null, grav: null, pts: null, geo: null, tmpC: new C3(),
  rings: [], bolts: [], texts: [], fires: [], ghosts: [], shake: 0, flash: 0, speedLines: null,
  init(scene) {
    const N = this.maxP;
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.col = new Float32Array(N * 4); this.life = new Float32Array(N * 2); this.size = new Float32Array(N); this.grav = new Float32Array(N);
    const g = this.geo = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('color', new T.BufferAttribute(this.col, 4)); g.setAttribute('size', new T.BufferAttribute(this.size, 1));
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*uScale/max(0.5,-mv.z); }',
      fragmentShader: 'varying vec4 vC; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float a=smoothstep(0.5,0.0,r); gl_FragColor=vec4(vC.rgb*a*vC.a*1.6, a*vC.a); }',
    });
    this.mat = m; this.pts = new T.Points(g, m); this.pts.frustumCulled = false; scene.add(this.pts);
    // ring pool
    const rg = new T.RingGeometry(0.85, 1, 48); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) { const mesh = new T.Mesh(rg, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); mesh.visible = false; scene.add(mesh); this.rings.push({ mesh, t: 0, dur: 1, r: 1, active: false }); }
    // bolt pool
    for (let i = 0; i < 40; i++) {
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(24 * 3), 3));
      const line = new T.Line(geo, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); line.visible = false; line.frustumCulled = false; scene.add(line);
      this.bolts.push({ line, t: 0, dur: 0.2, active: false });
    }
    this.scene = scene; this.layer = document.getElementById('fxtext');
    this.slCanvas = document.getElementById('speedlines'); this.slCtx = this.slCanvas.getContext('2d');
  },
  emit(x, y, z, vx, vy, vz, r, g, b, a, size, life, grav = 0) {
    if (this.n >= this.maxP) return; const i = this.n++, i3 = i * 3, i4 = i * 4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i4] = r; this.col[i4 + 1] = g; this.col[i4 + 2] = b; this.col[i4 + 3] = a; this.size[i] = size; this.life[i * 2] = life; this.life[i * 2 + 1] = life; this.grav[i] = grav;
  },
  spark(p, color = 0x66ccff, n = 12, spd = 6, size = 0.18, life = 0.5, grav = 8) {
    const c = this.tmpC.set(color);
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), b = rnd(-0.2, 1), s = rnd(0.3, 1) * spd; this.emit(p.x, p.y, p.z, Math.cos(a) * s, b * s, Math.sin(a) * s, c.r, c.g, c.b, 1, size * rnd(0.6, 1.4), life * rnd(0.6, 1.2), grav); }
  },
  burst(p, color, n, spd, size, life, up = 0) {
    const c = this.tmpC.set(color);
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), el = rnd(-1, 1), r = Math.sqrt(1 - el * el), s = rnd(0.4, 1) * spd; this.emit(p.x, p.y, p.z, Math.cos(a) * r * s, el * s + up, Math.sin(a) * r * s, c.r, c.g, c.b, 1, size, life * rnd(0.7, 1.2), 0); }
  },
  trail(p, vel, color, size = 0.25, life = 0.35) { const c = this.tmpC.set(color); this.emit(p.x + rnd(-0.2, 0.2), p.y + rnd(0, 1.6), p.z + rnd(-0.2, 0.2), vel.x * -0.05 + rnd(-0.4, 0.4), rnd(-0.2, 0.4), vel.z * -0.05 + rnd(-0.4, 0.4), c.r, c.g, c.b, 0.9, size, life, 0); },
  smoke(p, n = 6, size = 1.2, color = 0x555555, life = 1.5) { const c = this.tmpC.set(color); for (let i = 0; i < n; i++) this.emit(p.x + rnd(-1, 1), p.y, p.z + rnd(-1, 1), rnd(-1, 1), rnd(1, 3), rnd(-1, 1), c.r * 0.6, c.g * 0.6, c.b * 0.6, 0.35, size * rnd(0.7, 1.5), life * rnd(0.7, 1.3), -0.5); },
  debris(p, color = 0x888888, n = 14) {
    const c = this.tmpC.set(color);
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), s = rnd(2, 9); this.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * s, rnd(2, 8), Math.sin(a) * s, c.r * 1.5, c.g * 1.5, c.b * 1.5, 0.9, rnd(0.15, 0.4), rnd(0.8, 1.6), 14); }
  },
  explosion(p, big = 1) {
    this.burst(p, 0xffaa33, 50 * big, 14 * big, 0.5 * big, 0.8); this.burst(p, 0xff4411, 30 * big, 9 * big, 0.8 * big, 1.1); this.smoke(p, 12, 2.2 * big, 0x444444, 2.5);
    this.ring(p, 0xffbb55, 10 * big, 0.5); this.addShake(0.6 * big, p); this.flashScreen(0.25 * big); Snd.sfx('explosion');
  },
  ring(p, color, r, dur = 0.5, y = 0.2) {
    const o = this.rings.find((x) => !x.active) || this.rings[0]; o.active = true; o.t = 0; o.dur = dur; o.r = r; o.mesh.visible = true; o.mesh.position.set(p.x, p.y + y, p.z); o.mesh.material.color.set(color);
  },
  bolt(a, b, color = 0x66ccff, dur = 0.18, jag = 0.6) {
    const o = this.bolts.find((x) => !x.active); if (!o) return; o.active = true; o.t = 0; o.dur = dur; o.line.visible = true; o.line.material.color.set(color);
    const arr = o.line.geometry.attributes.position.array, n = 24, dir = new V3().subVectors(b, a), len = dir.length();
    for (let i = 0; i < n; i++) { const f = i / (n - 1), j = (i === 0 || i === n - 1) ? 0 : jag * Math.min(1, len / 30) * (1 + len * 0.02); arr[i * 3] = a.x + dir.x * f + rnd(-j, j); arr[i * 3 + 1] = a.y + dir.y * f + rnd(-j, j); arr[i * 3 + 2] = a.z + dir.z * f + rnd(-j, j); }
    o.line.geometry.attributes.position.needsUpdate = true;
  },
  text(p, str, color = '#fff', size = 22) {
    if (!this.layer) return; const el = document.createElement('div'); el.className = 'ftxt'; el.textContent = str; el.style.color = color; el.style.fontSize = size + 'px'; this.layer.appendChild(el);
    this.texts.push({ el, p: p.clone(), t: 0, vy: 1.4 }); if (this.texts.length > 24) { const o = this.texts.shift(); o.el.remove(); }
  },
  addShake(v, p) { let s = v * Settings.shake; if (p && G.player) { const d = p.distanceTo(G.player.pos); s *= clamp(1 - d / 80, 0, 1); } this.shake = Math.max(this.shake, s); },
  flashScreen(a) { if (Settings.flashing) this.flash = Math.max(this.flash, a); },
  fireAt(p, size = 1) { const f = { p: p.clone(), size, t: 0, on: true }; this.fires.push(f); return f; },
  extinguishNear(p, r) { let c = 0; for (const f of this.fires) if (f.on && f.p.distanceTo(p) < r) { f.on = false; c++; } return c; },
  ghost(src, color = 0x66ccff, life = 0.5) { /* afterimage handled by Player */ },
  update(dt) {
    // particles
    for (let i = 0; i < this.n;) {
      const i3 = i * 3, l = this.life; l[i * 2] -= dt;
      if (l[i * 2] <= 0) { // swap remove
        const last = --this.n; if (i !== last) { const L3 = last * 3, L4 = last * 4; for (let k = 0; k < 3; k++) { this.pos[i3 + k] = this.pos[L3 + k]; this.vel[i3 + k] = this.vel[L3 + k]; } for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[L4 + k]; this.size[i] = this.size[last]; this.life[i * 2] = this.life[last * 2]; this.life[i * 2 + 1] = this.life[last * 2 + 1]; this.grav[i] = this.grav[last]; }
        continue;
      }
      this.vel[i3 + 1] -= this.grav[i] * dt; this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.pos[i3 + 1] < 0.02 && this.grav[i] > 0) { this.pos[i3 + 1] = 0.02; this.vel[i3 + 1] *= -0.3; this.vel[i3] *= 0.7; this.vel[i3 + 2] *= 0.7; }
      this.col[i * 4 + 3] = Math.min(1, (this.life[i * 2] / this.life[i * 2 + 1]) * 1.4) * (this.col[i * 4 + 3] > 0.3 && this.size[i] > 0.9 ? 1 : 1);
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'color', 'size']) this.geo.attributes[k].needsUpdate = true;
    // rings
    for (const r of this.rings) if (r.active) { r.t += dt; const f = r.t / r.dur; if (f >= 1) { r.active = false; r.mesh.visible = false; continue; } const s = r.r * (0.15 + f * 0.85); r.mesh.scale.set(s, 1, s); r.mesh.material.opacity = (1 - f) * 0.9; }
    for (const b of this.bolts) if (b.active) { b.t += dt; if (b.t >= b.dur) { b.active = false; b.line.visible = false; } else b.line.material.opacity = 1 - b.t / b.dur; }
    // fires
    for (const f of this.fires) { if (!f.on) continue; f.t += dt; if (Math.random() < dt * 40 * f.size) this.emit(f.p.x + rnd(-0.6, 0.6) * f.size, f.p.y, f.p.z + rnd(-0.6, 0.6) * f.size, rnd(-0.3, 0.3), rnd(2, 4.5), rnd(-0.3, 0.3), 1, rnd(0.35, 0.65), 0.1, 0.9, 0.7 * f.size, rnd(0.5, 0.9), -0.5); if (Math.random() < dt * 8 * f.size) this.smoke(f.p.clone().add(new V3(0, 2, 0)), 1, 1.8 * f.size, 0x222222, 2.4); }
    if (this.fires.length > 60) this.fires = this.fires.filter((f) => f.on);
    this.shake = Math.max(0, this.shake - dt * 2.5); this.flash = Math.max(0, this.flash - dt * 1.8);
    // floating text
    for (let i = this.texts.length - 1; i >= 0; i--) { const o = this.texts[i]; o.t += dt; o.p.y += o.vy * dt; if (o.t > 1.1) { o.el.remove(); this.texts.splice(i, 1); continue; } const v = o.p.clone().project(G.camera); if (v.z > 1) { o.el.style.display = 'none'; continue; } o.el.style.display = 'block'; o.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px,${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`; o.el.style.opacity = String(1 - o.t / 1.1); }
  },
  drawSpeedLines(speedN, time) {
    const c = this.slCanvas, g = this.slCtx; const w = c.width = innerWidth, h = c.height = innerHeight; g.clearRect(0, 0, w, h);
    const k = (speedN - 0.35) / 0.65 * Settings.motion; if (k <= 0) return;
    const cx = w / 2, cy = h / 2, n = Math.floor(30 + k * 70); g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = (i * 2.399963 + time * 0.3 * (i % 3)) % TAU, r0 = (0.35 + ((i * 0.618 + time * (1 + (i % 5) * 0.4)) % 1) * 0.7), r1 = r0 + 0.05 + k * 0.22;
      const d = Math.max(w, h) * 0.55; g.strokeStyle = `rgba(190,235,255,${0.05 + k * 0.16 * (i % 4) / 3})`; g.lineWidth = 1 + (i % 3);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * d * r0, cy + Math.sin(a) * d * r0); g.lineTo(cx + Math.cos(a) * d * r1, cy + Math.sin(a) * d * r1); g.stroke();
    }
  },
};
