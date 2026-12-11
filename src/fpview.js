'use strict';
// ============================================================================
// FIRST-PERSON VIEWMODEL: sleeved arms + hands attached to the camera, a blob shadow under the (hidden) body.
// The game is first person in play; cutscenes, cinematics and scripted camera overrides use the full third-person body.
// ============================================================================
const FPV = {
  g: null, sig: '', punch: [0, 0], punchHand: 0, prevAtk: 0, shadow: null, t: 0,
  mat(c, r, m = 0, e) { const x = new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); if (e) { x.emissive = new C3(e); x.emissiveIntensity = 1.2; } x.depthTest = false; x.depthWrite = false; return x; },
  build() {
    if (this.g) { G.camera.remove(this.g); this.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    const app = G.prog.app, hero = Player.hero && !!G.prog.flags.suit; const skin = app.skinHex || SKINS[app.skin % SKINS.length] || '#d9a37c';
    const sleeve = this.mat(hero ? app.c1 : '#35445f', 0.6, hero ? 0.12 : 0), cuff = this.mat(hero ? app.c2 : '#222a3a', 0.5, hero ? 0.2 : 0), skinM = this.mat(skin, 0.7), glove = hero && app.gloves ? this.mat(app.glovesCol || app.c2, 0.45, 0.2) : skinM;
    const g = this.g = new T.Group(); g.renderOrder = 1000; this.arms = [];
    for (const s of [-1, 1]) {
      const sh = new T.Group(); sh.position.set(s * 0.22, -0.22, -0.05); g.add(sh);
      const up = new T.Mesh(new T.CapsuleGeometry(0.052, 0.27, 6, 12), sleeve); up.position.y = -0.16; sh.add(up);
      const el = new T.Group(); el.position.y = -0.33; sh.add(el);
      const fa = new T.Mesh(new T.CapsuleGeometry(0.044, 0.25, 6, 12), sleeve); fa.position.y = -0.15; el.add(fa);
      const cf = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.05, 12), cuff); cf.position.y = -0.3; el.add(cf);
      const hd = new T.Mesh(new T.SphereGeometry(0.052, 12, 10), glove); hd.scale.set(1, 1.25, 0.85); hd.position.y = -0.37; el.add(hd);
      const glow = new T.Mesh(new T.SphereGeometry(0.06, 12, 10), new T.MeshBasicMaterial({ color: new C3(0.5, 0.85, 1).multiplyScalar(1.3), transparent: true, opacity: 0.0, depthTest: false, toneMapped: false })); glow.position.y = -0.46; el.add(glow);
      for (const o of g.children[g.children.length - 1].children) o.renderOrder = 1000; sh.traverse((o) => { o.renderOrder = 1000; o.frustumCulled = false; });
      this.arms.push({ s, sh, el, glow });
    }
    G.camera.add(g); g.visible = false;
    // legs: visible when you look down; world-space so they depth-test against the scene
    if (this.legs) { G.scene.remove(this.legs); this.legs.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    const pant = this.mat(hero ? app.c1 : '#262d3e', 0.65, hero ? 0.1 : 0), boot = this.mat(hero ? (app.bootsCol || app.c2) : '#15151a', 0.5, 0.15), knee = hero ? this.mat(app.c2, 0.5, 0.2) : pant;
    for (const m of [pant, boot, knee]) { m.depthTest = true; m.depthWrite = true; }
    const lg = this.legs = new T.Group(); this.lg = [];
    for (const s of [-1, 1]) {
      const hip = new T.Group(); hip.position.set(s * 0.1, 0.93, 0); lg.add(hip);
      const th = new T.Mesh(new T.CapsuleGeometry(0.078, 0.34, 6, 12), pant); th.position.y = -0.24; hip.add(th);
      const kn = new T.Group(); kn.position.y = -0.46; hip.add(kn);
      const kp = new T.Mesh(new T.SphereGeometry(0.07, 10, 8), knee); kn.add(kp);
      const sh = new T.Mesh(new T.CapsuleGeometry(0.062, 0.33, 6, 12), pant); sh.position.y = -0.24; kn.add(sh);
      const ft = new T.Mesh(new T.BoxGeometry(0.115, 0.1, 0.3), boot); ft.position.set(0, -0.5, -0.07); kn.add(ft);
      const ank = new T.Mesh(new T.CylinderGeometry(0.068, 0.075, 0.14, 10), boot); ank.position.y = -0.44; kn.add(ank);
      this.lg.push({ s, hip, kn });
    }
    lg.traverse((o) => { o.castShadow = false; o.frustumCulled = false; }); lg.visible = false; G.scene.add(lg); this.phase = 0;
    if (!this.shadow) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const tx = new T.CanvasTexture(c); this.shadow = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.visible = false; G.scene.add(this.shadow); }
  },
  update(dt) {
    const P = Player, on = Cam.fp && !P.downed && P.mode !== 'ko'; const app = G.prog.app, sig = [app.skin, app.skinHex, app.c1, app.c2, app.gloves, app.glovesCol, P.hero, !!G.prog.flags.suit].join('|');
    if (!this.g || sig !== this.sig) { this.sig = sig; this.build(); }
    this.g.visible = on; this.shadow.visible = on && !G.interior; this.legs.visible = on && Cam.pitch > 0.5 && !P.swim;
    if (!on) return;
    if (this.legs.visible) { // run cycle driven by speed; tuck in the air, stretch out when sliding
      const sp = P.speed, fv = new V3(-Math.sin(Cam.yaw), 0, -Math.cos(Cam.yaw)), fsp = P.vel.x * fv.x + P.vel.z * fv.z; this.phase += dt * (sp > 0.6 ? 5 + Math.min(sp, 30) * 0.55 : 0); const A = sp < 0.6 ? 0 : Math.min(1.05, 0.28 + sp * 0.045) * Math.sign(fsp || 1), air = !P.grounded, sl = P.sliding;
      this.legs.position.set(P.pos.x - fv.x * 0.12, P.pos.y, P.pos.z - fv.z * 0.12); this.legs.rotation.y = Cam.yaw;
      for (const L of this.lg) { const ph = this.phase + (L.s > 0 ? 0 : Math.PI); let th = Math.sin(ph) * A, kn = -Math.max(0, Math.sin(ph + 1.2)) * (0.3 + A * 1.3);
        if (air) { th = L.s > 0 ? 0.55 : -0.15; kn = L.s > 0 ? -0.9 : -0.5; } if (sl) { th = L.s > 0 ? 1.25 : 1.0; kn = -0.15; }
        L.hip.rotation.x = damp(L.hip.rotation.x, th, 30, dt); L.kn.rotation.x = damp(L.kn.rotation.x, kn, 30, dt); }
      this.legs.position.y = P.pos.y + (sl ? -0.35 : 0);
    }
    this.t += dt; const t = this.t, n = P.speedN, sp = P.speed;
    if (P.atkCd > this.prevAtk + 0.02) { this.punchHand ^= 1; this.punch[this.punchHand] = 1; } this.prevAtk = P.atkCd;
    const sprint = P.hero && sp > 6.5, walk = sp > 0.8;
    const rate = sprint ? 9 + n * 16 : 6.5, amp = sprint ? 0.32 + n * 0.5 : walk ? 0.1 : 0.015;
    const cast = P.castT > 0, air = !P.grounded && !P.swim, slide = P.sliding;
    for (const A of this.arms) {
      const ph = A.s > 0 ? 0 : Math.PI; const sw = Math.sin(t * rate + ph) * amp; const pk = this.punch[A.s > 0 ? 1 : 0]; this.punch[A.s > 0 ? 1 : 0] = Math.max(0, pk - dt * 4.5);
      let up = 1.1 + sw * (sprint ? 1.0 : 0.6) + (air ? 0.25 : 0) - (slide ? 0.35 : 0), el = 0.5 + (sprint ? 0.65 : 0) + Math.abs(sw) * 0.4, sz = A.s * (0.1 + (slide ? 0.15 : 0)), bob = Math.sin(t * rate * 2) * (walk ? 0.006 + n * 0.012 : 0.002);
      if (pk > 0) { const k = Math.sin((1 - pk) * Math.PI); up = 1.1 + k * 0.5; el = 0.5 - k * 0.45; sz *= 1 - k * 0.8; }
      let glow = 0; if (cast && A.s > 0) { up = 1.5; el = 0.1; sz = 0.04; glow = 0.45 + Math.sin(t * 30) * 0.15; }
      A.sh.rotation.set(up, 0, sz); A.el.rotation.set(el, 0, 0); A.sh.position.y = -0.22 + bob; A.glow.material.opacity = damp(A.glow.material.opacity, glow, 20, dt);
    }
    const gy = P.grounded ? P.pos.y : groundHeight(P.pos.x, P.pos.z); this.shadow.position.set(P.pos.x, gy + 0.04, P.pos.z); const k = clamp(1 - (P.pos.y - gy) / 12, 0.3, 1); this.shadow.scale.setScalar(k);
  },
};
