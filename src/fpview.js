'use strict';
// ============================================================================
// FIRST-PERSON VIEWMODEL: sleeved arms + hands attached to the camera, a blob shadow under the (hidden) body.
// The game is first person in play; cutscenes, cinematics and scripted camera overrides use the full third-person body.
// ============================================================================
const FPV = {
  g: null, sig: '', punch: [0, 0], punchHand: 0, prevAtk: 0, shadow: null, t: 0,
  mat(c, r, m = 0, e) { const x = new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); if (e) { x.emissive = new C3(e); x.emissiveIntensity = 1.2; } x.depthTest = false; x.depthWrite = false; return x; },
  part(name, mats) { const d = Assets.defs[name]; const g = new T.Group(); if (!d) return g; for (const p of d.parts) { const m = new T.Mesh(p.geo, mats[p.mat.name] || mats.sleeve); m.frustumCulled = false; g.add(m); } return g; },
  build() {
    if (this.g) G.camera.remove(this.g); if (this.legs) G.scene.remove(this.legs);
    const app = G.prog.app, hero = Player.hero && !!G.prog.flags.suit; const skin = app.skinHex || SKINS[app.skin % SKINS.length] || '#d9a37c';
    const mk = (c, r, m, arm) => { const x = new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); if (arm) { x.depthTest = true; x.depthFunc = T.AlwaysDepth; x.depthWrite = true; } return x; };
    const set = (arm) => ({ sleeve: mk(hero ? app.c1 : '#3b4a66', 0.62, hero ? 0.12 : 0, arm), cuff: mk(hero ? app.c2 : '#222a3a', 0.5, hero ? 0.2 : 0, arm), skin: mk(app.gloves && hero ? (app.glovesCol || app.c2) : skin, app.gloves && hero ? 0.45 : 0.68, app.gloves && hero ? 0.2 : 0, arm),
      pant: mk(hero ? app.c1 : '#272e40', 0.66, hero ? 0.1 : 0, arm), pad: mk(hero ? app.c2 : '#272e40', 0.5, hero ? 0.2 : 0, arm), boot: mk(hero ? (app.bootsCol || app.c2) : '#17171c', 0.5, 0.15, arm), sole: mk('#0a0a0c', 0.9, 0, arm) });
    const am = set(true), lm = set(false);
    // toy-brick limbs (Blender parts from toy_figure, vertex-coloured); old sculpted GLB arms/legs remain as the fallback
    const toy = Char.toyOK && Char.toyOK() && toyGeo('toy_arm_u_L') && toyGeo('toy_thigh_L'); let tmA, tmL, tp;
    if (toy) {
      const mkv = (arm) => { const x = mk('#ffffff', 0.3, 0, arm); x.vertexColors = true; x.envMapIntensity = 1.2; return x; }; tmA = mkv(true); tmL = mkv(false);
      const so = app.outfit | 0, topHex = hero ? app.c1 : (app.outfitCol || '#3b4a66'), botHex = hero ? app.c1 : (app.bottomCol || '#272e40'), longS = hero || so !== 0;
      tp = { sleeve: topHex, fore: longS ? topHex : skin, hand: hero ? (app.gloves === 2 ? skin : (app.glovesCol || app.c2)) : skin, bot: botHex, boot: hero ? app.bootsCol : '#2a2a2a', sole: (!hero && app.sneakers) ? '#e8e8e8' : '#17171c' };
    }
    const tmesh = (n, hex, m, k) => { const q = new T.Mesh(toyColored(n, hex), m); q.frustumCulled = false; q.scale.setScalar(k); return q; };
    const g = this.g = new T.Group(); this.arms = [];
    for (const s of [-1, 1]) {
      const root = new T.Group(); root.scale.x = s; const sh = new T.Group(); sh.position.set(0.22, -0.22, -0.05); root.add(sh); g.add(root);
      const el = new T.Group(); el.position.y = -0.33; sh.add(el);
      if (toy) { sh.add(tmesh('toy_arm_u_L', tp.sleeve, tmA, 1.45)); el.add(tmesh('toy_arm_f_L', tp.fore, tmA, 1.45)); el.add(tmesh('toy_hand_L', tp.hand, tmA, 1.45)); }
      else { sh.add(this.part('fp_upper', am)); el.add(this.part('fp_fore', am)); }
      const glow = new T.Mesh(new T.SphereGeometry(0.055, 12, 10), new T.MeshBasicMaterial({ color: new C3(0.5, 0.85, 1).multiplyScalar(1.3), transparent: true, opacity: 0.0, depthTest: false, toneMapped: false })); glow.position.set(-0.03, -0.43, 0); el.add(glow);
      sh.traverse((o) => { o.renderOrder = 1000; o.frustumCulled = false; }); this.arms.push({ s, sh, el, glow });
    }
    g.renderOrder = 1000; G.camera.add(g); g.visible = false;
    const lg = this.legs = new T.Group(); this.lg = [];
    for (const s of [-1, 1]) {
      const root = new T.Group(); root.scale.x = s; const hip = new T.Group(); hip.position.set(0.1, 1.0, 0); root.add(hip); lg.add(root);
      const kn = new T.Group(); kn.position.y = -0.46; hip.add(kn);
      if (toy) { hip.add(tmesh('toy_thigh_L', tp.bot, tmL, 1.45)); kn.add(tmesh('toy_shin_L', tp.bot, tmL, 1.45)); kn.add(tmesh('toy_boot_L', tp.boot, tmL, 1.45)); kn.add(tmesh('toy_sole_L', tp.sole, tmL, 1.45)); }
      else { hip.add(this.part('fp_thigh', lm)); kn.add(this.part('fp_shin', lm)); } this.lg.push({ s, hip, kn });
    }
    lg.traverse((o) => { o.castShadow = false; o.frustumCulled = false; }); lg.visible = false; G.scene.add(lg); this.phase = 0;
    if (!this.shadow) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const tx = new T.CanvasTexture(c); this.shadow = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.visible = false; G.scene.add(this.shadow); }
  },
  update(dt) {
    const P = Player, on = Cam.fp && !P.downed && P.mode !== 'ko'; const app = G.prog.app, sig = [app.skin, app.skinHex, app.c1, app.c2, app.gloves, app.glovesCol, app.outfit, app.outfitCol, app.bottomCol, app.bootsCol, P.hero, !!G.prog.flags.suit, Settings.toy].join('|');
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
    { // fixed viewmodel FOV (the arms look the same at any speed-FOV) plus mouse-look sway
      const k = Math.tan(G.camera.fov * Math.PI / 360) / Math.tan(31 * Math.PI / 180); this.g.scale.set(k, k, 1);
      const dy = Cam.yaw - (this._py0 === undefined ? Cam.yaw : this._py0), dp = Cam.pitch - (this._pp0 === undefined ? Cam.pitch : this._pp0); this._py0 = Cam.yaw; this._pp0 = Cam.pitch;
      this.swY = damp(this.swY || 0, clamp(dy * 0.9 / Math.max(dt, 0.004) * 0.02, -0.12, 0.12), 10, dt); this.swP = damp(this.swP || 0, clamp(-dp / Math.max(dt, 0.004) * 0.012, -0.1, 0.1), 10, dt);
      this.g.rotation.set(this.swP + Math.sin(t * 1.4) * 0.004, this.swY, 0); }
    if (P.atkCd > this.prevAtk + 0.02) { this.punchHand ^= 1; this.punch[this.punchHand] = 1; } this.prevAtk = P.atkCd;
    const sprint = P.hero && sp > 6.5, walk = sp > 0.8;
    const rate = sprint ? 9 + n * 16 : 6.5, amp = sprint ? 0.32 + n * 0.5 : walk ? 0.1 : 0.015;
    const cast = P.castT > 0, air = !P.grounded && !P.swim, slide = P.sliding;
    for (const A of this.arms) {
      const ph = A.s > 0 ? 0 : Math.PI; const sw = Math.sin(t * rate + ph) * amp; const pk = this.punch[A.s > 0 ? 1 : 0]; this.punch[A.s > 0 ? 1 : 0] = Math.max(0, pk - dt * 4.5);
      let up = 1.1 + sw * (sprint ? 1.0 : 0.6) + (air ? 0.25 : 0) - (slide ? 0.35 : 0), el = 0.5 + (sprint ? 0.65 : 0) + Math.abs(sw) * 0.4, sz = A.s * (0.1 + (slide ? 0.15 : 0)), bob = Math.sin(t * rate * 2) * (walk ? 0.006 + n * 0.012 : 0.002);
      if (pk > 0) { const k = Math.sin((1 - pk) * Math.PI); up = 1.1 + k * 0.5; el = 0.5 - k * 0.45; sz *= 1 - k * 0.8; }
      let glow = 0; if (cast && A.s > 0) { up = 1.5; el = 0.1; sz = 0.04; glow = 0.45 + Math.sin(t * 30) * 0.15; }
      A.sh.rotation.set(up, 0, sz * A.s); A.el.rotation.set(el, 0, 0); A.sh.position.y = -0.22 + bob; A.glow.material.opacity = damp(A.glow.material.opacity, glow, 20, dt);
    }
    const gy = P.grounded ? P.pos.y : groundHeight(P.pos.x, P.pos.z); this.shadow.position.set(P.pos.x, gy + 0.04, P.pos.z); const k = clamp(1 - (P.pos.y - gy) / 12, 0.3, 1); this.shadow.scale.setScalar(k);
  },
};
