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
    const body = new T.BoxGeometry(1, 0.62, 1); body.translate(0, 0.31, 0); const parts = [body];
    for (const sx of [-0.25, 0.25]) for (const sz of [-0.25, 0.25]) { const s = new T.CylinderGeometry(0.16, 0.16, 0.13, 10); s.translate(sx, 0.685, sz); parts.push(s); }
    const geo = PP.mergeGeometries(parts); geo.translate(0, -0.34, 0);
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, envMapIntensity: 1.25 });
    const m = this.mesh = new T.InstancedMesh(geo, mat, N); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.count = 0;
    m.setColorAt(0, new C3(1, 1, 1)); m.instanceColor.setUsage(T.DynamicDrawUsage); scene.add(m);
    this.px = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.rot = new Float32Array(N * 3); this.ang = new Float32Array(N * 3); this.scl = new Float32Array(N * 3);
    this._rest = new Uint8Array(N); this.tgt = new Float32Array(N * 3); this.life = new Float32Array(N * 2); this.st = new Uint8Array(N);
    this.dummy = new T.Object3D(); this.zero = new T.Matrix4().makeScale(0, 0, 0); this.tmpC = new C3(); this.ready = true;
  },
  clear() { if (!this.ready) return; this.st.fill(0); this.total = 0; this.head = 0; this.mesh.count = 0; this.stats.active = 0; },
  on() { return this.ready && Settings.toy !== false && !Settings.reduceFx; },
  q() { return Settings.quality === 'low' ? 0.5 : Settings.quality === 'medium' ? 0.75 : 1; },
  slot() { const i = this.head; this.head = (this.head + 1) % this.N; if (this.total < this.N) this.total++; this.mesh.count = this.total; return i; },
  colorFor(i, base, k) {
    const c = this.tmpC; if (base !== undefined && base !== null && k % 3 !== 0) { c.set(base); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(1, hsl.s * 1.2 + 0.1), clamp(hsl.l * rnd(0.9, 1.15), 0.1, 0.8)); } else c.set(BRICK_PAL[(Math.random() * BRICK_PAL.length) | 0]);
    this.mesh.setColorAt(i, c);
  },
  spawn(x, y, z, vx, vy, vz, base, k, size, life) {
    const i = this.slot(), i3 = i * 3, s = size * rnd(0.55, 1.15), kind = Math.random();
    this.px[i3] = x; this.px[i3 + 1] = y; this.px[i3 + 2] = z; this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.rot[i3] = rnd(0, TAU); this.rot[i3 + 1] = rnd(0, TAU); this.rot[i3 + 2] = rnd(0, TAU); this.ang[i3] = rnd(-9, 9); this.ang[i3 + 1] = rnd(-9, 9); this.ang[i3 + 2] = rnd(-9, 9);
    this.scl[i3] = s * (kind < 0.35 ? 2 : 1); this.scl[i3 + 1] = s * (kind > 0.85 ? 0.55 : 1); this.scl[i3 + 2] = s; this.life[i * 2] = this.life[i * 2 + 1] = life; this.st[i] = 1; this._rest[i] = 0;
    this.colorFor(i, base, k); this.stats.spawned++; return i;
  },
  // radial burst (impacts, crashes, explosions)
  burst(p, color, n = 10, o = {}) {
    if (!this.on()) return; n = Math.min(48, Math.round(n * this.q() * (o.amount || 1))); if (n < 1) return; const sp = o.spd || 1, up = o.up || 1, size = (o.size || 1) * 0.3;
    for (let k = 0; k < n; k++) { const a = rnd(0, TAU), s = rnd(2, 8) * sp; let vx = Math.cos(a) * s, vz = Math.sin(a) * s; if (o.dir) { vx += o.dir.x * 5; vz += o.dir.z * 5; } this.spawn(p.x + rnd(-0.3, 0.3), p.y + rnd(0, 0.5), p.z + rnd(-0.3, 0.3), vx, rnd(3, 9) * up, vz, color, k, size, rnd(7, 12)); }
    if (n >= 5) { FX.smoke(p, 1 + (n > 14 ? 1 : 0), 0.9 + n * 0.03, 0x9a9a98, 0.9); this.sound(p, Math.min(1, n / 24)); }
  },
  // fill a volume with falling bricks (a wall, prop or car coming apart)
  shatter(p, w, h, d, color, n = 16) {
    if (!this.on()) return; n = Math.min(48, Math.round(n * this.q())); const size = Math.max(0.18, Math.min(0.5, Math.cbrt(w * h * d) * 0.18));
    for (let k = 0; k < n; k++) this.spawn(p.x + rnd(-w, w) * 0.5, p.y + rnd(0, h), p.z + rnd(-d, d) * 0.5, rnd(-4, 4), rnd(1, 6), rnd(-4, 4), color, k, size, rnd(8, 13));
    FX.smoke(new V3(p.x, p.y + h * 0.3, p.z), 2, Math.max(1, w * 0.5), 0x9a9a98, 1.1); this.sound(p, Math.min(1, n / 20));
  },
  // bricks fly in from around p and snap together at p (suit change, respawn, repairs)
  reassemble(p, color, n = 20, dur = 0.8, h = 1.1) {
    if (!this.on()) return; n = Math.min(40, Math.round(n * this.q())); const size = 0.2;
    for (let k = 0; k < n; k++) { const a = rnd(0, TAU), r = rnd(1.4, 3.2), i = this.spawn(p.x + Math.cos(a) * r, p.y + rnd(0.2, 2.6), p.z + Math.sin(a) * r, 0, 0, 0, color, k, size, dur + 0.2); const i3 = i * 3; this.st[i] = 3; this.tgt[i3] = p.x + rnd(-0.25, 0.25); this.tgt[i3 + 1] = p.y + h + rnd(-0.5, 0.5); this.tgt[i3 + 2] = p.z + rnd(-0.25, 0.25); this.v[i3] = this.px[i3]; this.v[i3 + 1] = this.px[i3 + 1]; this.v[i3 + 2] = this.px[i3 + 2]; this.life[i * 2 + 1] = dur + 0.2; }
    this.sound(p, 0.35);
  },
  sound(p, v) { if (this.sndT > 0) return; this.sndT = 0.08; if (typeof Snd.debris === 'function') Snd.debris(Math.max(1, Math.round(v * 30)), p, 0.25 + 0.5 * v); else Snd.sfx('land', 0.25 + v * 0.4); },
  update(dt) {
    if (!this.ready) return; this.sndT -= dt; const m = this.mesh, d = this.dummy; let dirty = false, act = 0, clicks = 0;
    for (let i = 0; i < this.total; i++) {
      const st = this.st[i]; if (st === 0) continue; const i3 = i * 3, i2 = i * 2; this.life[i2] -= dt;
      if (this.life[i2] <= 0) { this.st[i] = 0; m.setMatrixAt(i, this.zero); dirty = true; continue; }
      act++; const left = this.life[i2], tot = this.life[i2 + 1];
      if (st === 1) {
        const v = this.v, P = this.px; v[i3 + 1] -= 24 * dt; P[i3] += v[i3] * dt; P[i3 + 1] += v[i3 + 1] * dt; P[i3 + 2] += v[i3 + 2] * dt;
        this.rot[i3] += this.ang[i3] * dt; this.rot[i3 + 1] += this.ang[i3 + 1] * dt; this.rot[i3 + 2] += this.ang[i3 + 2] * dt;
        const half = this.scl[i3 + 1] * 0.3, gy = Col.groundAt(P[i3], P[i3 + 2], P[i3 + 1] + 0.7, 0.15, 1.4);
        if (P[i3 + 1] - half < gy) {
          P[i3 + 1] = gy + half;
          if (v[i3 + 1] < -2.8) { v[i3 + 1] = -v[i3 + 1] * 0.36; v[i3] *= 0.65; v[i3 + 2] *= 0.65; for (let k = 0; k < 3; k++) this.ang[i3 + k] *= 0.55; if (clicks < 2 && this.sndT <= 0 && Math.random() < 0.3 && typeof Snd.brick === 'function') { Snd.brick(new V3(P[i3], P[i3 + 1], P[i3 + 2]), clamp(-v[i3 + 1] / 8, 0.2, 1)); clicks++; } }
          else { this.st[i] = 2; const q = Math.PI / 2; this.rot[i3] = Math.round(this.rot[i3] / q) * q; this.rot[i3 + 2] = Math.round(this.rot[i3 + 2] / q) * q; }
        }
      } else if (st === 3) {
        const t = clamp(1 - left / (tot - 0.2), 0, 1), e = 1 - (1 - t) * (1 - t) * (1 - t), P = this.px, V = this.v, T3 = this.tgt;
        P[i3] = V[i3] + (T3[i3] - V[i3]) * e; P[i3 + 1] = V[i3 + 1] + (T3[i3 + 1] - V[i3 + 1]) * e; P[i3 + 2] = V[i3 + 2] + (T3[i3 + 2] - V[i3 + 2]) * e;
        const k = 1 - e; this.rot[i3] += this.ang[i3] * dt * k; this.rot[i3 + 1] += this.ang[i3 + 1] * dt * k; this.rot[i3 + 2] += this.ang[i3 + 2] * dt * k;
      }
      const sc = Math.min(1, left / 0.9); d.position.set(this.px[i3], this.px[i3 + 1], this.px[i3 + 2]); d.rotation.set(this.rot[i3], this.rot[i3 + 1], this.rot[i3 + 2]); d.scale.set(this.scl[i3] * sc, this.scl[i3 + 1] * sc, this.scl[i3 + 2] * sc);
      if (st !== 2 || sc < 1) { d.updateMatrix(); m.setMatrixAt(i, d.matrix); dirty = true; } else if (!this._rest[i]) { this._rest[i] = 1; d.updateMatrix(); m.setMatrixAt(i, d.matrix); dirty = true; }
    }
    if (dirty) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.stats.active = act; if (act > this.stats.peak) this.stats.peak = act;
  },
};
