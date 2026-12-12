'use strict';
// ============================================================================
// BRICKS: pooled toy-brick debris. One InstancedMesh (2x2 brick + studs), cheap Euler physics with ground/roof
// bounce, dust puffs, shrink-out. Spawn with Bricks.burst / shatter / reassemble. FX.debris, FX.explosion, crashes,
// thrown cars and the hero transformation all feed it. Everything is gated by Settings.toy and Settings.reduceFx.
// ============================================================================
const BRICK_PAL = [0xd01012, 0x0d5fc4, 0xf5c518, 0x1f9a43, 0xf2f2f0, 0xf07a14, 0x1a1a1c, 0x7a3fc0];
const Bricks = {
  N: 420, total: 0, head: 0, mesh: null, ready: false, sndT: 0, stats: { spawned: 0, active: 0, peak: 0 },
  init(scene) {
    if (this.ready) return; const N = this.N;
    // A bevel needs just one extra band per face. Keep the centre planar and
    // share the edge normals across seams, including the crown of each stud.
    const body = new T.BoxGeometry(1, 0.62, 1, 3, 3, 3);
    const { position, normal } = body.attributes, core = new V3(), dir = new V3();
    for (let i = 0; i < position.count; i++) {
      dir.fromBufferAttribute(position, i);
      core.set(Math.sign(dir.x)*.45, Math.sign(dir.y)*.26, Math.sign(dir.z)*.45);
      dir.set(Math.abs(dir.x) > .45 ? Math.sign(dir.x) : 0,
        Math.abs(dir.y) > .26 ? Math.sign(dir.y) : 0, Math.abs(dir.z) > .45 ? Math.sign(dir.z) : 0).normalize();
      normal.setXYZ(i, dir.x, dir.y, dir.z);
      core.addScaledVector(dir,.05); position.setXYZ(i,core.x,core.y,core.z);
    }
    const parts = [body], profile = [[.151,.304],[.151,.408],[.135,.428],[.109,.431],[0,.431]].map(p => new T.Vector2(...p));
    for (const x of [-.25,.25]) for (const z of [-.25,.25]) {
      const stud = new T.LatheGeometry(profile, 10); stud.translate(x,0,z); parts.push(stud);
    }
    const geo = PP.mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const mat = new T.MeshStandardMaterial({ roughness: .225, metalness: 0, envMapIntensity: 1.5 });
    // A dithered tail avoids sorting transparent, intersecting instances.
    this.fade = new T.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('pieceFade', this.fade);
    mat.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float pieceFade; varying float vPiece;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPiece = pieceFade;');
      shader.fragmentShader = 'varying float vPiece;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n if (vPiece < 1. && vPiece < fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;');
    };
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d'), grad = ctx.createRadialGradient(16,16,1,16,16,16);
    grad.addColorStop(0,'#030817cf'); grad.addColorStop(.54,'#03081778'); grad.addColorStop(1,'#03081700');
    ctx.fillStyle = grad; ctx.fillRect(0,0,32,32);
    const floor = new T.PlaneGeometry(1,1); floor.rotateX(-Math.PI/2);
    const shade = new T.MeshBasicMaterial({ map:new T.CanvasTexture(canvas), transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1 });
    this.contacts = new T.InstancedMesh(floor,shade,N);
    this.contacts.instanceMatrix.setUsage(T.DynamicDrawUsage); this.contacts.frustumCulled = false; this.contacts.count = 0;
    scene.add(this.contacts); this.hitAt = new V3();
    const m = this.mesh = new T.InstancedMesh(geo, mat, N); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.count = 0;
    m.setColorAt(0, new C3(1, 1, 1)); m.instanceColor.setUsage(T.DynamicDrawUsage); scene.add(m);
    this.px = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.rot = new Float32Array(N * 3); this.ang = new Float32Array(N * 3); this.scl = new Float32Array(N * 3);
    this._rest = new Uint8Array(N); this.tgt = new Float32Array(N * 3); this.life = new Float32Array(N * 2); this.st = new Uint8Array(N);
    this.dummy = new T.Object3D(); this.zero = new T.Matrix4().makeScale(0, 0, 0); this.tmpC = new C3(); this.ready = true;
  },
  clear() {
    if (!this.ready) return;
    this.st.fill(0); this.total = this.head = this.mesh.count = this.contacts.count = this.stats.active = 0;
  },
  on() { return this.ready && Settings.toy !== false && !Settings.reduceFx; },
  cheap() { return Game.perfLight || Settings.quality === 'low'; },
  q() { return this.cheap() ? .38 : Settings.quality === 'medium' ? .75 : 1; },
  slot() {
    const limit = this.cheap() ? 112 : this.N, i = this.head % limit;
    this.head = (i+1) % limit; this.total = Math.max(i+1,this.total); this.mesh.count = this.total;
    this.fade.setX(i,1); this.fade.needsUpdate = true;
    return i;
  },
  colorFor(i, base, k) {
    const c = this.tmpC;
    if (base == null) c.set(BRICK_PAL[k % BRICK_PAL.length]);
    else if (k % 7 === 0) c.set(0xe9e6da);
    else if (k % 5 === 0) c.set(0x293852);
    else c.set(base).multiplyScalar(rnd(.78,1.38));
    this.mesh.setColorAt(i,c); this.mesh.instanceColor.needsUpdate = true;
  },
  spawn(x, y, z, vx, vy, vz, base, k, size, life) {
    const i = this.slot(), i3 = i * 3, s = size * rnd(0.55, 1.15), kind = Math.random();
    this.px[i3] = x; this.px[i3 + 1] = y; this.px[i3 + 2] = z; this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.rot[i3] = rnd(0, TAU); this.rot[i3 + 1] = rnd(0, TAU); this.rot[i3 + 2] = rnd(0, TAU); this.ang[i3] = rnd(-9, 9); this.ang[i3 + 1] = rnd(-9, 9); this.ang[i3 + 2] = rnd(-9, 9);
    this.scl[i3] = s * (kind < 0.28 ? 1.45 : 1); this.scl[i3 + 1] = s * (kind > 0.85 ? 0.55 : 1); this.scl[i3 + 2] = s; this.life[i * 2] = this.life[i * 2 + 1] = life; this.st[i] = 1; this._rest[i] = 0;
    this.colorFor(i, base, k); this.stats.spawned++; return i;
  },
  // Short arcs hold the silhouette of the break for a few frames. Collision
  // size sets both the piece scale and number, with a cap for large props.
  burst(p, color, n = 10, o = {}) {
    if (!this.on()) return;
    n = Math.min(48,Math.round(n*this.q()*(o.amount || 1))); if (n < 1) return;
    const sp = o.spd || 1, up = o.up || 1, size = clamp((o.size || 1)*.142,.075,.19);
    for (let k = 0; k < n; k++) {
      const a = rnd(0,TAU), s = rnd(.35,3.85)*sp;
      const vx = Math.cos(a)*s + (o.dir ? o.dir.x*4 : 0), vz = Math.sin(a)*s + (o.dir ? o.dir.z*4 : 0);
      this.spawn(p.x+rnd(-.2,.2),p.y+rnd(-.08,.2),p.z+rnd(-.2,.2),vx,rnd(1,5.8)*up,vz,color,k,size,rnd(4,7));
    }
    if (n >= 4) { FX.fracture(p,1); this.sound(p,Math.min(1,n/22)); }
  },
  shatter(p, w, h, d, color, n = 16) {
    if (!this.on()) return;
    const extent = Math.cbrt(w*h*d), size = clamp(extent*.182,.09,.185);
    n = Math.min(54,Math.round(n*this.q()));
    for (let k = 0; k < n; k++) {
      const a = TAU*k/n + rnd(-.18,.18), v = rnd(.38,3.8);
      this.spawn(p.x+rnd(-.46,.46)*w,p.y+rnd(.08,.86)*h,p.z+rnd(-.46,.46)*d,
        Math.cos(a)*v,rnd(.6,5.35),Math.sin(a)*v,color,k,size,rnd(4.4,7.5));
    }
    this.hitAt.set(p.x,p.y+Math.min(h*.5,1),p.z);
    FX.fracture(this.hitAt,clamp(extent,.6,1.6)); this.sound(p,Math.min(1,n/22));
  },
  // bricks fly in from around p and snap together at p (suit change, respawn, repairs)
  reassemble(p, color, n = 20, dur = 0.8, h = 1.1) {
    if (!this.on()) return; n = Math.min(40, Math.round(n * this.q())); const size = 0.13;
    for (let k = 0; k < n; k++) { const a = rnd(0, TAU), r = rnd(1.4, 3.2), i = this.spawn(p.x + Math.cos(a) * r, p.y + rnd(0.2, 2.6), p.z + Math.sin(a) * r, 0, 0, 0, color, k, size, dur + 0.2); const i3 = i * 3; this.st[i] = 3; this.tgt[i3] = p.x + rnd(-0.25, 0.25); this.tgt[i3 + 1] = p.y + h + rnd(-0.5, 0.5); this.tgt[i3 + 2] = p.z + rnd(-0.25, 0.25); this.v[i3] = this.px[i3]; this.v[i3 + 1] = this.px[i3 + 1]; this.v[i3 + 2] = this.px[i3 + 2]; this.life[i * 2 + 1] = dur + 0.2; }
    this.sound(p, 0.35);
  },
  sound(p, v) { if (this.sndT > 0) return; this.sndT = 0.08; if (typeof Snd.debris === 'function') Snd.debris(Math.max(1, Math.round(v * 30)), p, 0.25 + 0.5 * v); else Snd.sfx('land', 0.25 + v * 0.4); },
  update(dt) {
    if (!this.ready) return;
    this.sndT -= dt;
    if (!this.total) return;
    if (!this.on()) { this.clear(); return; }
    const shadows = !this.cheap(); let near = 0;
    if (!shadows && this.total > 112) { this.total = this.mesh.count = 112; this.st.fill(0,112); }
    const m = this.mesh, d = this.dummy; let dirty = false, act = 0, clicks = 0;
    for (let i = 0; i < this.total; i++) {
      const st = this.st[i]; if (st === 0) continue; const i3 = i * 3, i2 = i * 2; this.life[i2] -= dt;
      if (this.life[i2] <= 0) { this.st[i] = 0; m.setMatrixAt(i, this.zero); dirty = true; continue; }
      act++; const left = this.life[i2], tot = this.life[i2 + 1];
      if (st === 1) {
        const v = this.v, P = this.px; v[i3 + 1] -= 24 * dt; P[i3] += v[i3] * dt; P[i3 + 1] += v[i3 + 1] * dt; P[i3 + 2] += v[i3 + 2] * dt;
        this.rot[i3] += this.ang[i3] * dt; this.rot[i3 + 1] += this.ang[i3 + 1] * dt; this.rot[i3 + 2] += this.ang[i3 + 2] * dt;
        const half = this.scl[i3 + 1] * .31, gy = StrikeFX.surface(P[i3],P[i3+2],P[i3+1]-Math.min(0,v[i3+1]*dt));
        if (P[i3 + 1] - half < gy) {
          P[i3 + 1] = gy + half;
          if (v[i3 + 1] < -2.8) { v[i3 + 1] = -v[i3 + 1] * 0.36; v[i3] *= 0.65; v[i3 + 2] *= 0.65; for (let k = 0; k < 3; k++) this.ang[i3 + k] *= 0.55; if (clicks < 2 && this.sndT <= 0 && Math.random() < 0.3 && typeof Snd.brick === 'function') { Snd.brick(this.hitAt.fromArray(P,i3), clamp(v[i3 + 1] / 3, 0.2, 1)); clicks++; } }
          else { this.st[i] = 2; this.rot[i3] = this.rot[i3 + 2] = 0; }
        }
      } else if (st === 3) {
        const t = clamp(1 - left / (tot - 0.2), 0, 1), e = 1 - (1 - t) * (1 - t) * (1 - t), P = this.px, V = this.v, T3 = this.tgt;
        P[i3] = V[i3] + (T3[i3] - V[i3]) * e; P[i3 + 1] = V[i3 + 1] + (T3[i3 + 1] - V[i3 + 1]) * e; P[i3 + 2] = V[i3 + 2] + (T3[i3 + 2] - V[i3 + 2]) * e;
        const k = 1 - e; this.rot[i3] += this.ang[i3] * dt * k; this.rot[i3 + 1] += this.ang[i3 + 1] * dt * k; this.rot[i3 + 2] += this.ang[i3 + 2] * dt * k;
      }
      const fading = left < .75 && st !== 3;
      const sc = st === 3 ? Math.min(1,left/.2) : fading ? Math.sqrt(left/.75) : 1;
      if (fading) { this.fade.setX(i,left/.75); this.fade.needsUpdate = true; }
      if (st !== 2 || fading || !this._rest[i]) {
        if (st === 2) this._rest[i] = 1;
        d.position.set(this.px[i3],this.px[i3+1]-(1-sc)*.31*this.scl[i3+1],this.px[i3+2]);
        d.rotation.set(this.rot[i3],this.rot[i3+1],this.rot[i3+2],'YXZ');
        d.scale.set(this.scl[i3]*sc,this.scl[i3+1]*sc,this.scl[i3+2]*sc);
        d.updateMatrix(); m.setMatrixAt(i,d.matrix); dirty = true;
      }
      if (shadows && this.st[i] === 2) {
        d.position.set(this.px[i3],this.px[i3+1]-.31*this.scl[i3+1]+.014,this.px[i3+2]);
        d.rotation.set(0,this.rot[i3+1],0); d.scale.set(2*this.scl[i3]*sc,1,2*this.scl[i3+2]*sc);
        d.updateMatrix(); this.contacts.setMatrixAt(near++,d.matrix);
      }
    }
    this.contacts.count = near;
    if (near) this.contacts.instanceMatrix.needsUpdate = true;
    if (dirty) m.instanceMatrix.needsUpdate = true;
    if (!act) this.total = this.head = m.count = 0;
    this.stats.active = act; if (act > this.stats.peak) this.stats.peak = act;
  },
};
