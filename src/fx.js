'use strict';
// ============================================================================
// FX: particles, bolts, rings, debris, floating text, speed lines
// ============================================================================
const FX = {
  maxP: 6000, n: 0, pos: null, vel: null, col: null, life: null, size: null, grav: null, a0: null, pts: null, geo: null, tmpC: new C3(),
  rings: [], bolts: [], texts: [], fires: [], ghosts: [], shake: 0, flash: 0, speedLines: null,
  // Fixed pool of water beads, drawn as a single set of camera-facing quads. Phase, flight
  // time and landing radius live on the GPU, so no simulation slots or per-frame uploads.
  fountainSpray(group, x, z) {
    const geo = new T.InstancedBufferGeometry(), plane = new T.PlaneGeometry(2, 2);
    geo.setAttribute('position', plane.attributes.position); geo.setIndex(plane.index);
    const params = [], path = [], rand = mulberry32(616);
    // Each arc obeys g=9.81. Specify its apex above the nozzle and solve for flight time.
    const arc = (angle, r0, r1, y0, y1, rise, count, width) => {
      const duration = Math.sqrt(2 * rise / 9.81) + Math.sqrt(2 * (rise + y0 - y1) / 9.81);
      for (let i = 0; i < count; i++) {
        params.push(angle + (rand() - .5) * .024, i / count, duration, width * (.58 + .64 * rand()));
        path.push(r0, r1 + (rand() - .5) * .21, y0, y1);
      }
    };
    for (let i = 0; i < 8; i++) {
      const a = (i + .5) * TAU / 8;
      arc(a, .12, 6.1, 5.85, 1.24, 1.02, 76, .056);
      arc(a + .38, 1.65, 2.73, 4.36, 1.75, .032, 32, .063);
      arc(a, 2.95, 3.98, 1.73, 1.24, .06, 19, .055);
      for (let j = 0; j < 7; j++) arc(a + (rand() - .5) * .084, 6.1, 5.65 + rand(), 1.25, 1.24, .08 + .34 * rand(), 3, .036);
    }
    geo.setAttribute('jet', new T.InstancedBufferAttribute(new Float32Array(params), 4));
    geo.setAttribute('path', new T.InstancedBufferAttribute(new Float32Array(path), 4));
    geo.instanceCount = path.length / 4;
    geo.boundingSphere = new T.Sphere(new V3(0, 3.5, 0), 8.5);
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: UNI.uTime, uNight: UNI.uNight },
      vertexShader: `
        attribute vec4 jet,path; uniform float uTime; varying vec2 vUv; varying float vShine;
        void main(){
          float t=fract(jet.y+uTime/jet.z);
          float rise=4.905*jet.z*jet.z;
          vec2 dir=vec2(cos(jet.x),sin(jet.x));
          vec3 p=vec3(dir.x,0.,dir.y)*mix(path.x,path.y,t);
          p.y=mix(path.z,path.w,t)+rise*t*(1.-t);
          vec4 mv=modelViewMatrix*vec4(p,1.);
          vec3 dv=vec3(dir.x,0.,dir.y)*(path.y-path.x);
          dv.y=path.w-path.z+rise*(1.-2.*t);
          vec2 axis=normalize((mat3(modelViewMatrix)*dv).xy+vec2(.0001));
          vec2 side=vec2(axis.y,-axis.x);
          vec2 uv=position.xy;
          mv.xy+=jet.w*(side*uv.x+axis*uv.y*(1.45+1.2*t));
          gl_Position=projectionMatrix*mv; vUv=uv;
          vShine=.5+.5*sin(jet.y*132.+t*17.+jet.x*9.);
        }`,
      fragmentShader: `
        uniform float uNight; varying vec2 vUv; varying float vShine;
        void main(){
          float a=1.-smoothstep(.36,1.,dot(vUv,vUv));
          vec3 col=mix(vec3(.07,.45,.62),vec3(.82,1.23,1.44),vShine);
          col+=1.3*smoothstep(.66,1.,vShine)*(1.-smoothstep(.0,.48,abs(vUv.x+.3)));
          gl_FragColor=vec4(col*(1.-.53*uNight),a*.78);
        }`,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, 0, z); mesh.renderOrder = 3; mesh.visible = false; group.add(mesh);
    return mesh;
  },
  rainSplashes(group, uniforms) {
    const geo = new T.InstancedBufferGeometry(), plane = new T.PlaneGeometry(2, 2);
    geo.setAttribute('position', plane.attributes.position); geo.setIndex(plane.index);
    const rand = mulberry32(898), seeds = new Float32Array(340 * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
    geo.instanceCount = seeds.length / 4;
    geo.setAttribute('drop', new T.InstancedBufferAttribute(seeds, 4));
    const mat = new T.ShaderMaterial({
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, uniforms,
      vertexShader: `
        attribute vec4 drop; uniform float uTime,uRain;
        varying vec2 vUv; varying float vAlpha,vAge;
        void main(){
          float t=drop.z+uTime*(1.15+drop.w*.73);
          vec2 p=mod(22.*drop.xy+floor(t)*vec2(11.1,7.97)-cameraPosition.xz+11.,22.)-11.;
          float age=fract(t);
          vAlpha=(1.-smoothstep(.055,.56,age))*uRain*(1.-smoothstep(8.,11.,length(p)));
          p+=cameraPosition.xz;
          vec2 cell=abs(mod(p+60.,120.)-60.);
          float curb=min(cell.x,cell.y);
          float y=curb<12. ? .056 : curb<15.6 ? .105 : .013;
          // Rotate the break in each ripple independently, keeping the quad facing up.
          float a=6.283*drop.x;
          vAge=age; vUv=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
          p+=vec2(position.x,-position.y)*(.036+age*(.27+.12*drop.w));
          y+=.016*max(0.,sin(age*6.283));
          gl_Position=projectionMatrix*viewMatrix*vec4(p.x,y,p.y,1.);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vAlpha,vAge;
        void main(){
          float r=length(vUv);
          float aa=min(.22,.65*fwidth(r));
          float line=1.-smoothstep(.012,.055+aa,abs(r-.72));
          float arc=.19+.68*smoothstep(.05,.7,abs(vUv.x+.24*vUv.y));
          float crown=1.-smoothstep(.02,.13+aa,min(length(vUv-vec2(.25,.13)),length(vUv+vec2(.18,.32))));
          gl_FragColor=vec4(vec3(.105,.19,.26),vAlpha*(line*arc+crown*(1.-smoothstep(.06,.3,vAge))));
        }`,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.renderOrder = 4; mesh.visible = false; mesh.frustumCulled = false; group.add(mesh);
    return mesh;
  },
  init(scene) {
    const N = this.maxP;
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.col = new Float32Array(N * 4); this.life = new Float32Array(N * 2); this.size = new Float32Array(N); this.grav = new Float32Array(N); this.a0 = new Float32Array(N);
    const g = this.geo = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('color', new T.BufferAttribute(this.col, 4)); g.setAttribute('size', new T.BufferAttribute(this.size, 1));
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*(0.3+0.7*smoothstep(0.0,0.55,vC.a))*uScale/max(0.5,-mv.z); }',
      fragmentShader: 'varying vec4 vC; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float a=smoothstep(0.5,0.0,r); gl_FragColor=vec4(vC.rgb*a*vC.a*1.6, a*vC.a); }',
    });
    this.mat = m; this.pts = new T.Points(g, m); this.pts.frustumCulled = false; scene.add(this.pts);
    // ring pool
    const rg = new T.PlaneGeometry(2, 2); rg.rotateX(-Math.PI / 2);
    const rc = document.createElement('canvas'); rc.width = rc.height = 256; { const g = rc.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.05)'); gr.addColorStop(0.78, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(0.945, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
    const rtex = new T.CanvasTexture(rc); rtex.colorSpace = T.SRGBColorSpace;
    for (let i = 0; i < 24; i++) { const mesh = new T.Mesh(rg, new T.MeshBasicMaterial({ map: rtex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); mesh.visible = false; scene.add(mesh); this.rings.push({ mesh, t: 0, dur: 1, r: 1, active: false }); }
    // bolt pool: camera-facing glow ribbons (soft glow layer + white core), re-jittered at ~30 Hz for a live crackle
    const BN = 28; this.BN = BN; const bmat = (w) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uCol: { value: new C3(1, 1, 1) }, uOp: { value: 1 }, uBright: { value: w } },
      vertexShader: 'attribute float aE; varying float vE; void main(){ vE=aE; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vE; uniform vec3 uCol; uniform float uOp, uBright; void main(){ float a=1.-abs(vE); a=pow(max(a,0.),uBright); gl_FragColor=vec4(uCol*a*uOp*1.5,a*uOp); }' });
    const ribbon = (mat) => { const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(BN * 2 * 3), 3)); const e = new Float32Array(BN * 2); for (let k = 0; k < BN; k++) { e[k * 2] = -1; e[k * 2 + 1] = 1; } geo.setAttribute('aE', new T.BufferAttribute(e, 1)); const idx = []; for (let k = 0; k < BN - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx); const m = new T.Mesh(geo, mat); m.visible = false; m.frustumCulled = false; scene.add(m); return m; };
    for (let i = 0; i < 40; i++) this.bolts.push({ glow: ribbon(bmat(1.6)), core: ribbon(bmat(3.2)), t: 0, dur: 0.2, active: false, a: new V3(), b: new V3(), base: new Float32Array(BN * 3), jag: 0.5, w: 0.1, jt: 0 });
    this.scene = scene; this.layer = document.getElementById('fxtext');
    this.slCanvas = document.getElementById('speedlines'); this.slCtx = this.slCanvas.getContext('2d');
  },
  emit(x, y, z, vx, vy, vz, r, g, b, a, size, life, grav = 0) {
    if (this.n >= this.maxP) return; if (Settings.reduceFx && ((this._rf = (this._rf || 0) + 1) % 3)) return; /* Reduce effects: keep one particle in three */ const i = this.n++, i3 = i * 3, i4 = i * 4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i4] = r; this.col[i4 + 1] = g; this.col[i4 + 2] = b; this.col[i4 + 3] = a; this.size[i] = size; this.life[i * 2] = life; this.life[i * 2 + 1] = life; this.grav[i] = grav; this.a0[i] = a;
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
    const nb = typeof Bricks !== 'undefined' && Bricks.on() ? Math.ceil(n * 0.5) : 0; for (let i = 0; i < n - nb; i++) { const a = rnd(0, TAU), s = rnd(2, 9); this.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * s, rnd(2, 8), Math.sin(a) * s, c.r * 1.5, c.g * 1.5, c.b * 1.5, 0.9, rnd(0.15, 0.4), rnd(0.8, 1.6), 14); }
    if (nb) Bricks.burst(p, color, nb);
  },
  explosion(p, big = 1) {
    this.burst(p, 0xffaa33, 50 * big, 14 * big, 0.5 * big, 0.8); this.burst(p, 0xff4411, 30 * big, 9 * big, 0.8 * big, 1.1); this.smoke(p, 12, 2.2 * big, 0x444444, 2.5);
    this.ring(p, 0xffbb55, 10 * big, 0.5); if (Bricks.on()) Bricks.burst(p, 0xf07a14, 22 * big, { spd: 1.5 * big, up: 1.5, size: 1.2 }); this.addShake(0.6 * big, p); this.flashScreen(0.25 * big); Snd.sfx('explosion');
  },
  ring(p, color, r, dur = 0.5, y = 0.2) {
    const o = this.rings.find((x) => !x.active) || this.rings[0]; o.active = true; o.t = 0; o.dur = dur; o.r = r; o.mesh.visible = true; o.mesh.position.set(p.x, p.y + y, p.z); o.mesh.material.color.set(color);
  },
  boltLayout(o) { // smooth fractal jag between o.a and o.b into o.base
    const N = this.BN, dir = new V3().subVectors(o.b, o.a), len = dir.length() || 1, d = dir.clone().divideScalar(len), up = Math.abs(d.y) > 0.95 ? new V3(1, 0, 0) : new V3(0, 1, 0), u = new V3().crossVectors(d, up).normalize(), v = new V3().crossVectors(d, u);
    const off = new Float32Array(N * 2); const sub = (l, r, amp) => { if (r - l < 2) return; const m = (l + r) >> 1; off[m * 2] = (off[l * 2] + off[r * 2]) / 2 + rnd(-amp, amp); off[m * 2 + 1] = (off[l * 2 + 1] + off[r * 2 + 1]) / 2 + rnd(-amp, amp); sub(l, m, amp * 0.55); sub(m, r, amp * 0.55); };
    const A = o.jag * Math.min(1, len / 18) * (0.6 + Math.min(len, 40) * 0.02); sub(0, N - 1, A);
    for (let i = 0; i < N; i++) { const f = i / (N - 1), env = Math.sin(Math.PI * f) ** 0.6; o.base[i * 3] = o.a.x + dir.x * f + (u.x * off[i * 2] + v.x * off[i * 2 + 1]) * env; o.base[i * 3 + 1] = o.a.y + dir.y * f + (u.y * off[i * 2] + v.y * off[i * 2 + 1]) * env; o.base[i * 3 + 2] = o.a.z + dir.z * f + (u.z * off[i * 2] + v.z * off[i * 2 + 1]) * env; }
  },
  boltMesh(o) { // camera-facing ribbon from o.base with tapered width
    const N = this.BN, cam = G.camera ? G.camera.position : new V3(), B = o.base, w = o.w;
    for (const [m, k] of [[o.glow, 3.2], [o.core, 1]]) {
      const P = m.geometry.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const i3 = i * 3, ia = Math.max(0, i - 1) * 3, ib = Math.min(N - 1, i + 1) * 3; const tx = B[ib] - B[ia], ty = B[ib + 1] - B[ia + 1], tz = B[ib + 2] - B[ia + 2], vx = cam.x - B[i3], vy = cam.y - B[i3 + 1], vz = cam.z - B[i3 + 2];
        let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; const sl = Math.hypot(sx, sy, sz) || 1; const f = i / (N - 1), taper = 0.25 + 0.75 * Math.sin(Math.PI * f) ** 0.5, hw = w * k * taper * 0.5 / sl;
        P[i * 6] = B[i3] - sx * hw; P[i * 6 + 1] = B[i3 + 1] - sy * hw; P[i * 6 + 2] = B[i3 + 2] - sz * hw; P[i * 6 + 3] = B[i3] + sx * hw; P[i * 6 + 4] = B[i3 + 1] + sy * hw; P[i * 6 + 5] = B[i3 + 2] + sz * hw;
      }
      m.geometry.attributes.position.needsUpdate = true;
    }
  },
  bolt(a, b, color = 0x66ccff, dur = 0.18, jag = 0.6) {
    const o = this.bolts.find((x) => !x.active); if (!o) return; o.active = true; o.t = 0; o.dur = Math.max(dur, 0.12); o.jt = 0; o.a.copy(a); o.b.copy(b); o.jag = jag * 0.55; const len = a.distanceTo(b); o.w = 0.16 + Math.min(len, 60) * 0.006;
    const c = this.tmpC.set(color); o.glow.material.uniforms.uCol.value.copy(c); o.core.material.uniforms.uCol.value.set(1, 1, 1).lerp(c, 0.25); o.glow.visible = o.core.visible = true; this.boltLayout(o); this.boltMesh(o);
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
        const last = --this.n; if (i !== last) { const L3 = last * 3, L4 = last * 4; for (let k = 0; k < 3; k++) { this.pos[i3 + k] = this.pos[L3 + k]; this.vel[i3 + k] = this.vel[L3 + k]; } for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[L4 + k]; this.size[i] = this.size[last]; this.life[i * 2] = this.life[last * 2]; this.life[i * 2 + 1] = this.life[last * 2 + 1]; this.grav[i] = this.grav[last]; this.a0[i] = this.a0[last]; }
        continue;
      }
      this.vel[i3 + 1] -= this.grav[i] * dt; this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.pos[i3 + 1] < 0.02 && this.grav[i] > 0) { this.pos[i3 + 1] = 0.02; this.vel[i3 + 1] *= -0.3; this.vel[i3] *= 0.7; this.vel[i3 + 2] *= 0.7; }
      { const k = Math.min(1, (this.life[i * 2] / this.life[i * 2 + 1]) * 1.6), e = k * k * (3 - 2 * k), born = Math.min(1, (this.life[i * 2 + 1] - this.life[i * 2]) * 40); this.col[i * 4 + 3] = this.a0[i] * e * born; }
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'color', 'size']) this.geo.attributes[k].needsUpdate = true;
    // rings
    for (const r of this.rings) if (r.active) { r.t += dt; const f = r.t / r.dur; if (f >= 1) { r.active = false; r.mesh.visible = false; continue; } const ef = 1 - Math.pow(1 - f, 3), s = r.r * (0.08 + ef * 0.92); r.mesh.scale.set(s, 1, s); const fa = f < 0.08 ? f / 0.08 : Math.pow(1 - f, 1.4); r.mesh.material.opacity = fa * 0.95; }
    for (const b of this.bolts) if (b.active) { b.t += dt; if (b.t >= b.dur) { b.active = false; b.glow.visible = b.core.visible = false; continue; } b.jt += dt; if (b.jt > 0.033) { b.jt = 0; this.boltLayout(b); } this.boltMesh(b); const f = b.t / b.dur, op = (f < 0.1 ? f / 0.1 : Math.pow(1 - f, 0.8)) * (0.82 + Math.random() * 0.18); b.glow.material.uniforms.uOp.value = op * 0.7; b.core.material.uniforms.uOp.value = op; }
    // fires
    for (const f of this.fires) { if (!f.on) continue; f.t += dt; if (Math.random() < dt * 40 * f.size) this.emit(f.p.x + rnd(-0.6, 0.6) * f.size, f.p.y, f.p.z + rnd(-0.6, 0.6) * f.size, rnd(-0.3, 0.3), rnd(2, 4.5), rnd(-0.3, 0.3), 1, rnd(0.35, 0.65), 0.1, 0.9, 0.7 * f.size, rnd(0.5, 0.9), -0.5); if (Math.random() < dt * 8 * f.size) this.smoke(f.p.clone().add(new V3(0, 2, 0)), 1, 1.8 * f.size, 0x222222, 2.4); }
    if (this.fires.length > 60) this.fires = this.fires.filter((f) => f.on);
    this.swooshLines(Player.swoosh || 0, Player.swooshSide || 1, G.time || 0);
    this.shake = Math.max(0, this.shake - dt * 2.5); this.flash = Math.max(0, this.flash - dt * 1.8);
    // floating text
    for (let i = this.texts.length - 1; i >= 0; i--) { const o = this.texts[i]; o.t += dt; o.p.y += o.vy * dt; if (o.t > 1.1) { o.el.remove(); this.texts.splice(i, 1); continue; } const v = o.p.clone().project(G.camera); if (v.z > 1) { o.el.style.display = 'none'; continue; } o.el.style.display = 'block'; o.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px,${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`; o.el.style.opacity = String(1 - o.t / 1.1); }
  },
  swooshLines(k, side, time) { // horizontal light streaks sweeping opposite to a sideways super-speed whip
    const c = this.slCanvas, g = this.slCtx; if (!c) return; if (k <= 0.03) { if (this._slOn) { g.clearRect(0, 0, c.width, c.height); this._slOn = false; } return; }
    this._slOn = true; const w = c.width = innerWidth, h = c.height = innerHeight; g.clearRect(0, 0, w, h); g.lineCap = 'round'; const n = Math.floor((Game.perfLight ? 10 : 18) + k * (Game.perfLight ? 8 : 26)) * Settings.motion;
    for (let i = 0; i < n; i++) { const y = ((i * 0.6180339 + 0.113 * i * i) % 1) * h, len = w * (0.18 + ((i * 0.37) % 1) * 0.5) * (0.4 + k), sp = 2.4 + (i % 5) * 0.55, x = (((time * sp * -side + i * 0.173) % 1) + 1) % 1 * w * 1.5 - w * 0.25; const al = (0.16 + 0.42 * ((i % 4) / 3)) * Math.min(1, k * 1.3), gr = g.createLinearGradient(x, 0, x - side * len, 0); gr.addColorStop(0, `rgba(225,245,255,${al})`); gr.addColorStop(1, 'rgba(225,245,255,0)'); g.strokeStyle = gr; g.lineWidth = 1.2 + (i % 4) * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x - side * len, y); g.stroke(); }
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
