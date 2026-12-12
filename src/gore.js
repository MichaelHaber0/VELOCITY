// ---- Gore: blood spray, persistent splatter decals, pooling, gibs. Pooled/instanced; scales down on weak GPUs; toggle: Settings.gore ----
const Gore = {
  inited: false, parts: [], nP: 0, decals: [], dHead: 0, dCap: 160, pCap: 220, bleeders: [], vig: null, vigA: 0,
  init(scene) {
    if (this.inited) return; this.inited = true; this.scene = scene;
    const lo = () => Game.perfLight || Settings.perfLight || Settings.quality === 'low'; this.lo = lo;
    // splat texture: irregular blob + satellite droplets + streak flecks
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.clearRect(0, 0, 256, 256);
    const blob = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(110,0,6,${a})`); gr.addColorStop(0.6, `rgba(80,0,4,${a})`); gr.addColorStop(1, 'rgba(60,0,3,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
    let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = R() * 52; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 16 + R() * 34, 0.95); }
    for (let i = 0; i < 34; i++) { const a = R() * 6.28, d = 60 + R() * 62; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + R() * 7, 0.95); }
    for (let i = 0; i < 9; i++) { const a = R() * 6.28, L = 60 + R() * 60; g.strokeStyle = 'rgba(85,0,5,0.9)'; g.lineCap = 'round'; g.lineWidth = 2 + R() * 5; g.beginPath(); g.moveTo(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30); g.lineTo(128 + Math.cos(a) * (30 + L), 128 + Math.sin(a) * (30 + L)); g.stroke(); }
    g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(170,10,16,0.35)'; g.beginPath(); g.arc(90 + R() * 76, 90 + R() * 76, 2 + R() * 7, 0, 6.28); g.fill(); } // wet highlights
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    this.dCap = lo() ? 70 : 170; const pg = new T.PlaneGeometry(1, 1);
    this.dMat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4, fog: true });
    this.dMesh = new T.InstancedMesh(pg, this.dMat, this.dCap); this.dMesh.count = 0; this.dMesh.frustumCulled = false; this.dMesh.renderOrder = 2; scene.add(this.dMesh);
    // droplets + gibs share one lit instanced mesh
    this.pCap = lo() ? 110 : 240; const sg = new T.IcosahedronGeometry(1, 0);
    this.pMesh = new T.InstancedMesh(sg, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.05 }), this.pCap); this.pMesh.count = 0; this.pMesh.frustumCulled = false; this.pMesh.castShadow = false; scene.add(this.pMesh);
    this.pMesh.setColorAt(0, new T.Color(1, 0, 0)); this.dummy = new T.Object3D(); this.q = new T.Quaternion(); this.qa = new T.Quaternion(); this.zz = new T.Vector3(0, 0, 1); this.m4 = new T.Matrix4(); this.tc = new T.Color();
    // screen blood (player damage)
    const v = document.createElement('div'); v.id = 'bloodvig'; v.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(120,0,6,.35) 85%,rgba(60,0,3,.7) 100%);mix-blend-mode:normal;transition:none'; document.body.appendChild(v); this.vig = v;
  },
  on() { return Settings.gore !== false; },
  k() { return Game.perfLight || Settings.perfLight || Settings.quality === 'low' ? 0.5 : 1; },
  // place a decal. n = surface normal (unit); size in metres
  decal(p, n, size, grow = 0, shade = 1) {
    if (!this.inited || !this.dMesh) return; const i = this.dHead; this.dHead = (this.dHead + 1) % this.dCap; if (this.dMesh.count < this.dCap) this.dMesh.count = Math.max(this.dMesh.count, i + 1);
    const d = this.decals[i] = { p: p.clone().addScaledVector(n, 0.025), n: n.clone(), s: size, g: grow, t: grow > 0 ? 0 : 1, rot: Math.random() * 6.283, sh: shade };
    this.place(i, d, 1); this.tc.setRGB(shade, shade, shade); this.dMesh.setColorAt(i, this.tc); this.dMesh.instanceColor.needsUpdate = true; if (grow > 0) this.growing = true;
  },
  place(i, d, f) {
    this.q.setFromUnitVectors(this.zz, d.n); this.qa.setFromAxisAngle(this.zz, d.rot); this.q.multiply(this.qa);
    const s = d.s * (d.t >= 1 ? 1 : 0.25 + 0.75 * (1 - Math.pow(1 - d.t, 3))); this.dummy.position.copy(d.p); this.dummy.quaternion.copy(this.q); this.dummy.scale.set(s, s, s); this.dummy.updateMatrix(); this.dMesh.setMatrixAt(i, this.dummy.matrix); this.dMesh.instanceMatrix.needsUpdate = true;
  },
  groundDecal(x, y, z, size, grow, shade) { this.decal(new V3(x, y, z), new V3(0, 1, 0), size, grow, shade == null ? 0.6 + Math.random() * 0.4 : shade); },
  // spray: n droplets from p, mostly along dir
  spray(p, dir, n, spd, floorY, gibs) {
    if (!this.inited) return; for (let i = 0; i < n && this.nP < this.pCap; i++) {
      const a = Math.random() * 6.283, sp = spd * (0.3 + Math.random() * 0.9), cone = 0.55 + Math.random() * 0.6;
      const vx = (dir ? dir.x * (1 - cone * 0.5) : 0) * sp + Math.cos(a) * sp * cone * 0.5, vy = (dir ? dir.y : 0.3) * sp + Math.random() * sp * 0.55 + 1, vz = (dir ? dir.z * (1 - cone * 0.5) : 0) * sp + Math.sin(a) * sp * cone * 0.5;
      const big = gibs && Math.random() < 0.55; const r = big ? 0.07 + Math.random() * 0.12 : 0.018 + Math.random() * 0.038;
      const o = { p: p.clone(), v: new V3(vx, vy, vz), r, sx: big ? 0.6 + Math.random() * 0.9 : 1, sz: big ? 0.6 + Math.random() * 0.9 : 1, gib: big, fy: floorY, t: 0, rest: 0, col: big ? (Math.random() < 0.22 ? [0.82, 0.78, 0.68] : Math.random() < 0.5 ? [0.38, 0.015, 0.02] : [0.55, 0.07, 0.08]) : [0.32 + Math.random() * 0.12, 0.0, 0.01], rx: Math.random() * 6, ry: Math.random() * 6, spin: big ? (Math.random() - 0.5) * 14 : 0 };
      this.parts.push(o); this.nP++;
    }
  },
  wallSplat(p, dir, size) { // blood on a wall behind a hit
    if (typeof Col === 'undefined' || !Col.ray) return; const t = Col.ray(p.x, p.y, p.z, dir.x, 0, dir.z, 5); if (t > 0 && t < 5) { const hp = new V3(p.x + dir.x * t, p.y + (Math.random() - 0.5) * 0.8, p.z + dir.z * t); this.decal(hp, new V3(-dir.x, 0, -dir.z).normalize(), size * (0.7 + Math.random() * 0.8), 0.25, 0.65 + Math.random() * 0.35); }
  },
  hit(pos, from, dmg, kind) { // called on every connecting hit
    if (!this.on() || !this.inited) return; const k = this.k(), dir = new V3().subVectors(pos, from || pos).setY(0); if (dir.lengthSq() < 0.001) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5); dir.normalize(); const heavy = dmg > 30 || kind === 'heavy' || kind === 'speedpunch' || kind === 'counter';
    this.spray(pos, dir.clone().setY(0.25), Math.round((heavy ? 26 : 12) * k), heavy ? 8.5 : 5.5, pos.y - 1.3, false);
    FX.burst(pos, 0x7a0008, Math.round(5 * k), 2.2, 0.16, 0.3); // quick mist
    if (Math.random() < (heavy ? 0.9 : 0.5)) this.wallSplat(pos, dir, heavy ? 1.7 : 1.1);
    this.groundDecal(pos.x + dir.x * (0.6 + Math.random()), pos.y - 1.28, pos.z + dir.z * (0.6 + Math.random()), (heavy ? 1.3 : 0.7) * (0.7 + Math.random() * 0.6), 0.2);
    if (heavy) this.bleeders.push({ pos: pos.clone(), fy: pos.y - 1.3, t: 0.7 * k, e: null });
  },
  kill(e, kind, from) { // enemy killed: arterial spray, pool, and gibs on powerful finishers
    if (!this.on() || !this.inited || !e || (e.def && e.def.mech)) return; const k = this.k(), sc = (e.def && e.def.scale) || 1, base = e.pos.clone(), fy = base.y;
    const chest = base.clone().add(new V3(0, 1.2 * sc, 0)), dir = new V3().subVectors(e.pos, from || e.pos).setY(0); if (dir.lengthSq() < 0.01) dir.set(1, 0, 0); dir.normalize();
    const brutal = ['speedpunch', 'counter', 'storm', 'boom', 'lightning', 'heavy', 'dash', 'vortex'].includes(kind) || Math.random() < 0.18;
    this.spray(chest, dir.clone().setY(0.35), Math.round((brutal ? 54 : 28) * k), brutal ? 11 : 7, fy, false);
    if (brutal) { this.spray(chest, dir.clone().setY(0.6), Math.round(16 * k), 9, fy, true); e.gibbed = true; if (e.mesh) e.mesh.scale.setScalar(0.001); FX.burst(chest, 0x8a0008, Math.round(18 * k), 5, 0.3, 0.55, 1); FX.addShake && FX.addShake(0.25, chest); }
    this.wallSplat(chest, dir, 2.2);
    for (let i = 0; i < Math.round(5 * k); i++) this.groundDecal(base.x + (Math.random() - 0.5) * 3.4, fy + 0.01, base.z + (Math.random() - 0.5) * 3.4, 0.8 + Math.random() * 1.1, 0.3);
    this.groundDecal(base.x, fy + 0.012, base.z, (brutal ? 3.6 : 2.7) * sc, 4.5, 0.55); // pool that spreads under the body
    this.bleeders.push({ pos: chest, fy, t: 2.4 * k, e });
  },
  playerHurt(dmg) { if (!this.on() || !this.inited) return; this.vigA = Math.min(1, this.vigA + 0.15 + dmg * 0.008); const P = Player; if (P && P.pos && Cam && !Cam.fp) this.spray(P.pos.clone().add(new V3(0, 1.3, 0)), null, Math.round(10 * this.k()), 5, P.pos.y, false); },
  update(dt) {
    if (!this.inited) return;
    const day = 1 - (UNI.uNight.value || 0) * 0.65; this.dMat.color.setRGB(day, day, day); this.pMesh.material.color.setRGB(1, 1, 1);
    // growth of fresh decals
    if (this.growing) { let any = false; for (let i = 0; i < this.decals.length; i++) { const d = this.decals[i]; if (d && d.t < 1) { d.t = Math.min(1, d.t + dt / Math.max(0.1, d.g)); this.place(i, d, d.t); any = true; } } this.growing = any; }
    // bleeding wounds drip
    for (let i = this.bleeders.length - 1; i >= 0; i--) { const b = this.bleeders[i]; b.t -= dt; if (b.e && b.e.pos) { b.pos.x = b.e.pos.x; b.pos.z = b.e.pos.z; } if (b.t <= 0) { this.bleeders.splice(i, 1); continue; } if (Math.random() < dt * 22 * this.k()) this.spray(b.pos, null, 1, 1.6, b.fy, false); if (b.e && Math.random() < dt * 3) this.groundDecal(b.pos.x + (Math.random() - 0.5) * 1.6, b.fy + 0.012, b.pos.z + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.5, 0.25); }
    // particles
    let w = 0; const dm = this.dummy;
    for (let i = 0; i < this.parts.length; i++) {
      const o = this.parts[i]; o.t += dt;
      if (o.rest <= 0) {
        o.v.y -= 20 * dt; o.p.addScaledVector(o.v, dt);
        if (o.p.y <= o.fy + o.r * 0.6) {
          o.p.y = o.fy + o.r * 0.6; if (!o.gib) { if (Math.random() < 0.8) this.groundDecal(o.p.x, o.fy + 0.012, o.p.z, 0.22 + o.r * 9 * Math.random(), 0, 0.55 + Math.random() * 0.4); o.dead = true; }
          else { if (Math.abs(o.v.y) > 2) this.groundDecal(o.p.x, o.fy + 0.012, o.p.z, 0.5 + Math.random() * 0.5, 0.15, 0.7); o.v.y *= -0.32; o.v.x *= 0.55; o.v.z *= 0.55; o.spin *= 0.5; if (Math.abs(o.v.y) < 0.8) { o.rest = 1; o.v.set(0, 0, 0); o.spin = 0; } }
        }
      } else { o.rest += dt; if (o.rest > 16) o.dead = true; }
      if (o.t > 25) o.dead = true; if (o.dead) { this.nP--; continue; }
      o.rx += o.spin * dt; o.ry += o.spin * 0.6 * dt; const fade = o.rest > 12 ? Math.max(0, (16 - o.rest) / 4) : 1;
      dm.position.copy(o.p); dm.rotation.set(o.rx, o.ry, 0); const s = o.r * fade; dm.scale.set(s * o.sx, s * (o.gib ? 0.7 : 1.5), s * o.sz); dm.updateMatrix(); this.pMesh.setMatrixAt(w, dm.matrix); this.tc.setRGB(o.col[0], o.col[1], o.col[2]); this.pMesh.setColorAt(w, this.tc); this.parts[w++] = o;
    }
    this.parts.length = w; this.nP = w; this.pMesh.count = w; this.pMesh.instanceMatrix.needsUpdate = true; if (this.pMesh.instanceColor) this.pMesh.instanceColor.needsUpdate = true;
    // screen vignette
    if (this.vigA > 0) { this.vigA = Math.max(0, this.vigA - dt * 0.7); this.vig.style.opacity = this.on() ? Math.min(0.7, this.vigA) : 0; }
  },
  clear() { if (!this.inited) return; this.parts.length = 0; this.nP = 0; this.pMesh.count = 0; this.dMesh.count = 0; this.dHead = 0; this.decals = []; this.bleeders.length = 0; },
};
