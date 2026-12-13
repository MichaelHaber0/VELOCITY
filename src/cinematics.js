'use strict';
// ============================================================================
// CINEMATICS — a small director for scripted action sequences.
// The hero in these scenes is driven through a *virtual input layer*
// (Input.virt), so every move on screen — sprint, jump, wall-run, water-run,
// combos, dodges, speed punches — is the real game mechanic, not an animation.
// Powers (lightning, tornado, clones, rewind, vision, phase…) call the same
// Player functions the keys call. Scenes are skippable and replayable from the
// main menu ("Cinematics") and the pause menu.
// ============================================================================
const Cinema = {
  defs: [], reelQ: [], active: false, cur: null, c: null, T: 0, len: 0, snap: null, mode: 'menu', done: null, el: null, seen: {},
  define(d) { this.defs.push(d); return d; },
  get(id) { return this.defs.find((d) => d.id === id); },
  // ---------------------------------------------------------------- gallery / reel
  gallery(fromPause) {
    this.dom(); try { Object.assign(this.seen, JSON.parse(localStorage.getItem('velocity.cine') || '{}')); } catch (e) { }
    const mins = (l) => Math.floor(l / 60) + ':' + String(Math.round(l % 60)).padStart(2, '0'); const tot = this.defs.reduce((a, d) => a + d.len, 0);
    const rows = this.defs.map((d, i) => `<div class="slot" data-id="${d.id}"><b>${String(i + 1).padStart(2, '0')}</b><span>${d.title}${this.seen[d.id] ? ' ✓' : ''}</span><small>${d.desc} · ${mins(d.len)}</small></div>`).join('');
    UI.sub = 1; const o = UI.panelOpen(fromPause ? 'paused' : 'menu', `<div class="pbox wide gallery"><h2>CINEMATICS</h2><p style="color:#9bd;margin:-6px 0 12px;font-size:13px">Choose a scene or play the full reel. Press Enter to skip and Esc to exit.</p><button data-a="all" class="big"><b>▶ PLAY ALL</b><small>${this.defs.length} scenes · ${mins(tot)} total</small></button>${rows}<button data-a="back">Back</button></div>`, 'dark');
    if (!fromPause) G.state = 'menu';
    o.onclick = (e) => { const r = e.target.closest('.slot'); const a = e.target.closest('button') && e.target.closest('button').dataset.a; const back = () => this.gallery(fromPause);
      if (r) { UI.closePanels(); G.state = fromPause ? 'paused' : 'menu'; this.reelQ = []; if (!this.play(r.dataset.id, { done: back })) back(); }
      else if (a === 'all') { UI.closePanels(); G.state = fromPause ? 'paused' : 'menu'; this.reelQ = this.defs.map((d) => d.id); const next = () => { const id = this.reelQ.shift(); if (!id) { back(); return; } if (!this.play(id, { done: next })) back(); }; next(); }
      else if (a === 'back') { if (fromPause) UI.showPause(true); else { UI.closePanels(); G.state = 'menu'; } } };
  },
  // ---------------------------------------------------------------- DOM
  dom() {
    if (this.el) return;
    const d = document.createElement('div'); d.id = 'cine';
    d.innerHTML = '<div class="cn-end"></div><div class="cn-title"></div><div class="cn-cap"></div><div class="cn-hint">ENTER  /  SKIP　 ESC  /  EXIT</div><div class="cn-bar"><i></i></div>';
    document.body.appendChild(d); this.el = d;
    this.eTitle = d.querySelector('.cn-title'); this.eCap = d.querySelector('.cn-cap'); this.eBar = d.querySelector('.cn-bar i'); this.eEnd = d.querySelector('.cn-end');
    window.addEventListener('keydown', (e) => { if (!this.active) return; if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (e.code === 'Escape') this.reelQ = []; this.stop(true); } });
  },
  // ---------------------------------------------------------------- start
  play(id, o = {}) {
    const d = this.get(id); if (!d || this.active) return false; this.dom();
    if (G.interior || G.dimension !== 'city') { UI.toast('CINEMATIC UNAVAILABLE', 'Step outside into the city first.', 'bad'); return false; }
    const P = Player, p = G.prog;
    this.mode = o.mode || (G.state === 'menu' ? 'menu' : 'game'); this.done = o.done || null;
    if (this.mode === 'menu' && Prog.latestSlot() >= 0) { const sv = Prog.read(Prog.latestSlot()); if (sv && sv.prog && sv.prog.app) p.app = Object.assign({}, DEFAULT_APP, sv.prog.app); }
    this.lastShot = null;
    this.snap = {
      lightPos: World.playerLight.position.clone(), lightCol: World.playerLight.color.clone(), lightPower: World.playerLight.intensity,
      state: G.state, pos: P.pos.clone(), yaw: P.yaw, hero: P.hero, hp: P.hp, en: P.en, tier: p.tier, skills: p.skills, abilities: p.abilities, suit: p.flags.suit,
      hour: World.hour, rate: World.timeRate, weather: World.weather, tw: World.targetWeather, fp: Cam.fp, vis: P.hum.group.visible, foes: G.enemies.slice(), stats: JSON.stringify(G.stats),
      xp: p.xp, level: p.level, sp: p.sp, boss: G.boss, music: Snd.curTheme, hudHidden: UI.hud.classList.contains('hidden'), thr: P.throttle, lock: P.locked, storm: World.stormLock, cars: G.cars.length,
    };
    // showcase progression (restored afterwards)
    const all = {}; for (const k of ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'l1', 'l2', 'l3', 'l4', 'l5', 'l7', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'c1', 'c2', 'c3', 'c6', 'c7']) all[k] = true;
    const ab = {}; for (const a of ABILITIES) ab[a.id] = true;
    p.tier = d.tier ?? 4; p.skills = Object.assign({}, p.skills, all); p.abilities = ab; p.flags.suit = true;
    this.active = true; this.cur = d; this.T = 0; Input.virt = { down: {}, pressed: {} };
    if (this.mode === 'menu') UI.hideMenu();
    UI.closePanels && UI.closePanels(); UI.hud.classList.add('hidden'); UI.cinema(true); UI.prompt && UI.prompt(null);
    World.stormLock = false; World.timeRate = 0; World.setTime(d.hour ?? 19); World.setWeather(d.weather ?? 0, true); Snd.music(d.music || 'action');
    P.setHero(true, true); P.rebuild(); P.maxHp = P.hp = 200; P.maxEn = P.en = 200; P.locked = false; P.downed = false; P.mode = 'normal'; P.throttle = 1; P.vision = false; P.rewinding = 0; P.phaseT = 0;
    Cam.fp = false; P.hum.group.visible = true; G.state = 'cutscene'; G.timeScale = 1; G.playerScale = 1;
    const c = this.c = this.makeCtx(d); const s = d.stage(c); const y = s.y !== undefined ? s.y : groundHeight(s.x, s.z) + 0.05;
    P.teleport(new V3(s.x, y, s.z), s.yaw); P.hist.length = 0; Cam.yaw = s.yaw; Cam.override = null; P.hum.group.position.copy(P.pos);
    if (d.clearTraffic) this.clearCars(); for (const n of G.npcs.slice()) if (n.pos.distanceTo(P.pos) < 30) n.pos.y -= 0; // pedestrians near the stage stay
    d.script(c); c.events.sort((a, b) => a.t - b.t); this.len = c.len;
    this.eEnd.style.transition = 'none'; this.eEnd.style.opacity = 1; this.el.style.display = 'block'; void this.eEnd.offsetWidth; this.eEnd.style.transition = 'opacity .44s'; this.eEnd.style.opacity = 0;
    this.eTitle.innerHTML = `<small>CINEMATIC ${String(this.defs.indexOf(d) + 1).padStart(2, '0')}</small><b>${d.title.toUpperCase()}</b><i>${d.desc}</i>`; this.eTitle.style.opacity = 1;
    this.seen[id] = 1; try { localStorage.setItem('velocity.cine', JSON.stringify(this.seen)); } catch (e) { }
    return true;
  },
  clearCars(center, r = 130) { const P = center || Player.pos; for (let i = G.cars.length - 1; i >= 0; i--) { const k = G.cars[i]; if (k.persistent) continue; if (k.pos.distanceTo(P) < r) { G.scene.remove(k.g); G.cars.splice(i, 1); } } },
  // ---------------------------------------------------------------- context handed to each script
  makeCtx(d) {
    const self = this;
    const c = {
      events: [], evi: 0, spans: [], shots: [], caps: [], len: d.len || 30, keys: {}, taps: [], mouse: { l: false, r: false }, foes: [], P: Player, d,
      at(t, fn) { c.events.push({ t, fn }); return c; },
      span(t0, t1, fn) { c.spans.push({ t0, t1, fn }); return c; },
      shot(t0, t1, fn) { c.shots.push({ t0, t1, fn, st: {} }); return c; },
      cap(t, text, dur = 3, who, col) { c.caps.push({ t, text, dur, who, col }); return c; },
      key(k) { c.keys[k] = true; }, tap(k) { c.taps.push(k); }, click(b) { c.mouse[b] = true; },
      // steer toward a world point with the real movement system
      runTo(p, o = {}) { const dx = p.x - Player.pos.x, dz = p.z - Player.pos.z; if (Math.hypot(dx, dz) < (o.stop || 0.8)) return true; Cam.yaw = Math.atan2(-dx, -dz); c.keys.forward = true; if (o.sprint !== false) c.keys.sprint = true; return false; },
      path(pts, o = {}) { let i = 0; const stop = o.stop || 5; return () => { while (i < pts.length && Math.hypot(pts[i].x - Player.pos.x, pts[i].z - Player.pos.z) < stop) i++; if (i >= pts.length) { c.key('forward'); if (o.sprint !== false) c.key('sprint'); return true; } c.runTo(pts[i], { stop: 0.1, sprint: o.sprint }); return false; }; },
      face(p) { Cam.yaw = Math.atan2(-(p.x - Player.pos.x), -(p.z - Player.pos.z)); },
      speed(f) { Player.throttle = clamp(f, 0.12, 1); },
      foe(type, x, z, o = {}) { const e = Foes.spawn(type, new V3(x, o.y ?? groundHeight(x, z), z), o); e.noXp = true; e.aware = !!o.aware; if (o.aware) e.state = 'approach'; if (o.still) { e.still = true; } c.foes.push(e); return e; },
      alive() { return G.enemies.filter((e) => !e.ko && !e.removed); },
      nearest(from) { let b = null, bd = 1e9; for (const e of c.alive()) { const dd = e.pos.distanceTo(from || Player.pos); if (dd < bd) { bd = dd; b = e; } } return b; },
      // basic street-fighter brain: close in, chain light hits, heavy finisher, dodge on a timer
      brawl(dt, o = {}) {
        const P = Player, t = c.nearest(); if (!t) return; const b = c.bb = c.bb || { atk: 0.2, n: 0, dodge: 1.6, side: 1 }; const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, dd = Math.hypot(dx, dz);
        Cam.yaw = Math.atan2(-dx, -dz); if (dd > (o.close || 2.4)) { c.keys.forward = true; if (dd > 8) c.keys.sprint = true; } c.speed(o.rush && dd > 15 && dd < 45 ? 0.45 : 0.13);
        b.atk -= dt; b.dodge -= dt; const rng = o.range || 3.6;
        if (dd < rng && b.atk <= 0) { b.n++; if (b.n % 5 === 0) { c.mouse.r = true; b.atk = 0.85; } else { c.mouse.l = true; b.atk = 0.3; } }
        if (o.rush && dd > 14 && dd < 40 && b.atk <= 0) { c.keys.sprint = true; c.mouse.l = true; b.atk = 0.9; }
        if (b.dodge <= 0 && dd < 7) { c.tap('dodge'); c.keys[b.side > 0 ? 'right' : 'left'] = true; b.side *= -1; b.dodge = 2.4 + rnd(0, 1.2); }
      },
      // aim the hero's camera-vector at a world point (lightning reads Cam.dir, which is built a frame late, so aim a frame early)
      aim(p) { const P = Player, dx = p.x - P.pos.x, dz = p.z - P.pos.z, dy = (p.y || 0) + 1.2 - (P.pos.y + 1.4), L = Math.hypot(dx, dy, dz) || 1; Cam.yaw = Math.atan2(-dx, -dz); Cam.pitch = -Math.asin(clamp(dy / L, -1, 1)); P.yaw = Cam.yaw; P.fightFace = Cam.yaw; P.fightT = 0.9; Cam.dir.set(-Math.sin(Cam.yaw) * Math.cos(Cam.pitch), -Math.sin(Cam.pitch), -Math.cos(Cam.yaw) * Math.cos(Cam.pitch)); },
      bolt(t, who) { c.at(t - 0.05, () => { const e = typeof who === 'function' ? who() : who; if (e && !e.ko && !e.removed) c.aim(e.pos); }); c.at(t, () => { const e = typeof who === 'function' ? who() : who; if (e && !e.ko && !e.removed) { c.aim(e.pos); Player.lightning(Player.stats()); } }); return c; },
      cast(fn, t) { Player.castT = t || 0.35; fn(); },
      st() { return Player.stats(); },
    };
    return c;
  },
  // ---------------------------------------------------------------- per-frame
  lift: 0, ray: new V3(), eye: new V3(), key: new V3(),
  // Col.ray calls this to *exclude* a box. Keep walls and tall props in the
  // test, while letting the lens pass low street furniture without a jump.
  ignoreLens(box) {
    return box.kind !== 'bld' && box.kind !== 'rail' && !(box.kind === 'prop' && box.y1-box.y0 > 2);
  },
  frame(sp,shot,time) {
    const pos = sp.pos, look = sp.look, cam = Cam, dt = this.c.rdt;
    if (this.lift) { pos.y += this.lift; look.y += this.lift; }
    const cut = this.lastShot !== shot;
    if (cut) { this.lastShot = shot; Game._pvOK = false; }
    if (!sp.free) {
      pos.y = Math.max(groundHeight(pos.x,pos.z)+.37,pos.y);
      const dir = this.ray;
      if (sp.follow) {
        // A fast runner can overtake a lagged dolly within one frame.
        const eye = this.eye.copy(Player.pos);
        eye.y += 1.17 + this.lift;
        const distance = eye.distanceTo(pos);
        if (distance < 2.7) {
          dir.subVectors(pos,eye);
          if (distance < .1) dir.set(.35,.1,1);
          dir.normalize(); pos.copy(eye).addScaledVector(dir,2.7);
          pos.y = Math.max(pos.y,eye.y-.82);
        }
        const miss = look.distanceTo(eye), max = .31*Math.max(2.7,distance);
        if (miss > max) look.lerp(eye,1-max/miss);
      }
      // Resolve walls last so a minimum following distance cannot put the
      // camera back through one. The phase scene crosses the wall by design.
      const anchor = sp.follow ? this.eye : look;
      const len = dir.subVectors(pos,anchor).length();
      if (len > .1 && Player.phaseT <= 0) {
        dir.divideScalar(len);
        const hit = Col.ray(anchor.x,anchor.y,anchor.z,dir.x,dir.y,dir.z,len+.24,this.ignoreLens);
        const safe = hit > .42 ? Math.min(len,hit-.24) : len;
        const st = shot.st;
        st.arm = cut || st.arm == null || safe < st.arm ? safe : damp(st.arm,safe,10,dt);
        if (st.arm < len) {
          pos.copy(anchor).addScaledVector(dir,st.arm);
          if (sp.follow) look.lerp(anchor,1-st.arm/len);
        }
      }
      pos.y = Math.max(groundHeight(pos.x,pos.z)+.37,pos.y);
    }
    if (sp.shake && Settings.shake && !Settings.reduceFx) {
      const k = sp.shake * Settings.shake * .58;
      pos.x += Math.sin(time*41.3)*k; pos.y += Math.sin(time*37.1+1)*k; pos.z += Math.sin(time*29.7+2)*k;
    }
    cam.fovT = sp.fov || 60;
    if (cut) cam.fov = cam.fovT;
    cam.override = sp;
    const close = !Game.perfLight && Settings.quality !== 'low' && !Settings.reduceFx && cam.fovT < 55 && pos.distanceToSquared(look) < 110;
    if (this.focus !== close) { this.el.classList.toggle('focus',close); this.focus = close; }
  },
  // Re-aim the existing suit light after World.update has placed it inside
  // the character. No extra lights, scene-wide exposure edits or shadow maps.
  stageActors() {
    if (this.lift) Player.hum.group.position.y += this.lift;
    // The tower's raised mullions extend past the flat collision box.
    // Compensate only on the rendered stand-in during a gallery wall run.
    // Player.updateModel resets this transform from physics every tick.
    if (Player.mode === 'wallrun' && Player.wallN && City.kitMeshes) {
      Player.hum.group.position.addScaledVector(Player.wallN,.78);
    }
    const light = World.playerLight, shot = Cam.override;
    if (!light || !shot || Game.perfLight || Settings.quality === 'low') return;
    const bossPortrait = G.boss && this.T < 6.5 && this.cur.id.startsWith('boss_');
    const target = bossPortrait ? G.boss.pos : Player.hum.group.position;
    const k = this.key.subVectors(shot.pos,target);
    k.y = 0; k.normalize();
    light.position.set(target.x+2*k.x+1.75*k.z,target.y+2.65,target.z+2*k.z-1.75*k.x);
    light.color.set(0xd7eaff);
    light.intensity = (this.cur.hour >= 19 || this.cur.hour < 6.5 ? 13 : 6) + Math.min(6,Player.speedN*6);
  },
  update(dt, raw) {
    if (!this.active) return; const c = this.c, P = Player, d = this.cur; this.T += raw; const T = this.T;
    const roof = c.roof, p = P.pos;
    this.lift = roof && P.mode !== 'wallrun' && p.x > roof.x0 && p.x < roof.x1 &&
      p.z > roof.z0 && p.z < roof.z1 && p.y >= roof.y1-.1 ?
      Math.max(0,roof.y1+c.capHeight-p.y) : 0;
    P.hp = P.maxHp; P.en = P.maxEn; P.downed = false; P.invuln = 0; if (P.mode === 'crash') { P.mode = 'normal'; P.crashT = 0; }
    Input.mouse.lp = Input.mouse.rp = Input.mouse.l = Input.mouse.r = false; Input.mouse.dx = Input.mouse.dy = 0; Input.wheel = 0;
    c.keys = {}; c.taps = []; c.mouse = { l: false, r: false }; c.rdt = raw;
    while (c.evi < c.events.length && c.events[c.evi].t <= T) { const e = c.events[c.evi++]; try { e.fn(c); } catch (er) { console.error('cinema event', er); } }
    for (const s of c.spans) if (T >= s.t0 && T < s.t1) { try { s.fn(raw, (T - s.t0) / Math.max(0.001, s.t1 - s.t0), c); } catch (er) { console.error('cinema span', er); } }
    Input.virt.down = c.keys; for (const k of c.taps) Input.virt.pressed[k] = true; if (c.mouse.l) { Input.mouse.lp = true; Input.mouse.l = true; } if (c.mouse.r) { Input.mouse.rp = true; Input.mouse.r = true; }
    if (d.clearTraffic) this.clearCars(P.pos, d.clearTraffic === true ? 120 : d.clearTraffic);
    // camera
    let sh = null; for (const s of c.shots) if (T >= s.t0 && T < s.t1) sh = s; if (!sh && c.shots.length) { sh = c.shots[c.shots.length - 1]; if (T < sh.t0) sh = c.shots[0]; }
    if (sh) {
      const u = clamp((T - sh.t0) / Math.max(0.001, sh.t1 - sh.t0), 0, 1); let sp = null; try { sp = sh.fn(u, sh.st, c, raw, T - sh.t0); } catch (er) { console.error('cinema shot', er); }
      if (sp) this.frame(sp,sh,T);
    }
    // captions
    let cur = null; for (const k of c.caps) if (T >= k.t && T < k.t + k.dur) cur = k;
    if (cur) { if (this.capCur !== cur) { this.capCur = cur; this.eCap.innerHTML = (cur.who ? `<b style="color:${cur.col || '#9fe'}">${cur.who}:</b>` : '') + cur.text; this.eCap.style.opacity = 1; } } else if (this.capCur) { this.capCur = null; this.eCap.style.opacity = 0; }
    if (T > 3.8) this.eTitle.style.opacity = 0; this.eBar.style.width = (100 * T / this.len).toFixed(1) + '%';
    if (T > this.len - 0.7) this.eEnd.style.opacity = clamp((T - (this.len - 0.7)) / 0.7, 0, 1);
    if (T >= this.len) this.stop(false);
  },
  // ---------------------------------------------------------------- end / restore
  stop(skipped) {
    if (!this.active) return; this.active = false; const P = Player, p = G.prog, s = this.snap; Input.virt = null; this.capCur = null; this.eCap.style.opacity = 0; this.eTitle.style.opacity = 0;
    for (const e of G.enemies.slice()) if (!s.foes.includes(e)) Foes.remove(e);
    NPCs.clearTag('cine'); for (let i = G.cars.length - 1; i >= 0; i--) if (G.cars[i].cine) { G.scene.remove(G.cars[i].g); G.cars.splice(i, 1); }
    if (G.boss && G.boss !== s.boss) Bosses.clear();
    Proj.clear(); Tele.clear(); for (const o of Tornadoes.list) G.scene.remove(o.g); Tornadoes.list.length = 0; for (const o of Pickups.list) G.scene.remove(o.m); Pickups.list.length = 0;
    for (const k of P.clones) { G.scene.remove(k.g); Char.freeGhost && Char.freeGhost(k.g); } P.clones.length = 0; for (const k of P.ghosts) { G.scene.remove(k.g); Char.freeGhost && Char.freeGhost(k.g); } P.ghosts.length = 0;
    if (P.vision) { P.vision = false; } G.timeScale = 1; G.playerScale = 1; P.rewinding = 0; P.phaseT = 0; P.mode = 'normal'; G.rewindFx = 0; G.phaseTint = 0; G.frozenFx = 0; G.stasisFx = 0; Game.slowS = 1; Game.slowT = 0;
    p.xp = s.xp; p.level = s.level; p.sp = s.sp; p.tier = s.tier; p.skills = s.skills; p.abilities = s.abilities; p.flags.suit = s.suit; try { const st = JSON.parse(s.stats); for (const k of Object.keys(G.stats)) delete G.stats[k]; Object.assign(G.stats, st); } catch (e) { }
    Cam.override = null; Cam.lookOverride = null; Cam.fovT = null; Cam.fp = s.fp; World.timeRate = s.rate; World.setTime(s.hour); World.setWeather(s.weather, true); World.targetWeather = s.tw; World.stormLock = s.storm;
    this.lastShot = null; this.lift = 0; Game._pvOK = false; SpeedWake.clear();
    World.playerLight.position.copy(s.lightPos); World.playerLight.color.copy(s.lightCol); World.playerLight.intensity = s.lightPower;
    UI.cinema(false); this.el.style.display = 'none'; this.eEnd.style.opacity = 0; P.throttle = s.thr; P.locked = s.lock;
    if (this.mode === 'menu') { const dn = this.done; this.done = null; Game.menu(); dn && dn(); return; }
    P.setHero(s.hero, true); P.rebuild(); P.maxHp = 100 + (P.sk('c6') ? 25 : 0) + p.level * 3; P.maxEn = 100 + p.level * 2; P.hp = Math.min(s.hp, P.maxHp); P.en = Math.min(s.en, P.maxEn);
    P.teleport(s.pos, s.yaw); P.hum.group.visible = s.vis; Snd.music(s.music); if (!s.hudHidden) UI.hud.classList.remove('hidden');
    G.state = s.state; if (s.state === 'paused') { UI.showPause(true); } const dn = this.done; this.done = null; dn && dn();
  },
};
// ============================================================================
// Camera shot library — each returns fn(u, st, c, dt) -> { pos, look, fov, roll, shake }
// ============================================================================
const Cn = {
  hp(h = 1.2) { return new V3(Player.pos.x, Player.pos.y + h, Player.pos.z); },
  heading() { const v = Player.vel, l = Math.hypot(v.x, v.z); return l > 2 ? new V3(v.x / l, 0, v.z / l) : new V3(-Math.sin(Player.yaw), 0, -Math.cos(Player.yaw)); },
  ease: (u) => u * u * (3 - 2 * u),
  tgt(t) { return typeof t === 'function' ? t() : t; },
  fixed(pos, look, o = {}) { return (u, st, c) => ({ pos: Cn.tgt(pos).clone(), look: look ? Cn.tgt(look).clone() : Cn.hp(1.2), fov: lerp(o.fov0 ?? o.fov ?? 55, o.fov1 ?? o.fov ?? 55, Cn.ease(u)), roll: o.roll || 0, shake: o.shake || 0 }); },
  // linear move between two points (or functions) while tracking a look target
  dolly(p0, p1, look, o = {}) { return (u) => { const k = o.ease === false ? u : Cn.ease(u); const a = Cn.tgt(p0), b = Cn.tgt(p1); return { pos: a.clone().lerp(b, k), look: look ? Cn.tgt(look).clone() : Cn.hp(1.2), fov: lerp(o.fov0 ?? o.fov ?? 55, o.fov1 ?? o.fov ?? 55, k), roll: lerp(o.roll0 || 0, o.roll1 || 0, k), shake: o.shake || 0 }; }; },
  orbit(target, r0, r1, h0, h1, a0, a1, o = {}) { return (u) => { const t = target ? Cn.tgt(target) : Cn.hp(0); const k = o.ease === false ? u : Cn.ease(u); const r = lerp(r0, r1, k), a = lerp(a0, a1, k), h = lerp(h0, h1, k); return { pos: new V3(t.x + Math.cos(a) * r, t.y + h, t.z + Math.sin(a) * r), look: o.look ? Cn.tgt(o.look).clone() : new V3(t.x, t.y + (o.lh ?? 1.3), t.z), fov: lerp(o.fov0 ?? o.fov ?? 55, o.fov1 ?? o.fov ?? 55, k), roll: o.roll || 0, shake: o.shake || 0 }; }; },
  // behind / beside / ahead of the hero, relative to where they are heading (smoothed so it never whips)
  rel(back, side, h, o = {}) { return (u, st, c, dt) => { const hd = Cn.heading(); st.hd = st.hd ? st.hd.lerp(hd, 1 - Math.exp(-(o.turn ?? 3) * dt)).normalize() : hd.clone(); const d = st.hd; const right = new V3(-d.z, 0, d.x); const hp = Cn.hp(0); const want = hp.clone().addScaledVector(d, -back).addScaledVector(right, side); want.y = hp.y + h; if (!st.p) st.p = want.clone(); else st.p.lerp(want, 1 - Math.exp(-(o.lag ?? 9) * dt)); const look = hp.clone().addScaledVector(d, o.ahead ?? 4); look.y = hp.y + (o.lh ?? 1.2); const k = Cn.ease(u); return { pos: st.p.clone(), look, follow:true, fov: lerp(o.fov0 ?? o.fov ?? 62, o.fov1 ?? o.fov ?? 62, k), roll: (o.roll || 0), shake: o.shake || 0 }; }; },
  // fixed spot that just pans to follow the hero (a locked-off camera)
  pan(pos, o = {}) { return (u, st, c, dt) => { const l = Cn.hp(o.lh ?? 1.3); st.l = st.l ? st.l.lerp(l, 1 - Math.exp(-(o.rate ?? 12) * dt)) : l.clone(); const k = Cn.ease(u); return { pos: Cn.tgt(pos).clone(), look: st.l.clone(), follow:true, fov: lerp(o.fov0 ?? o.fov ?? 50, o.fov1 ?? o.fov ?? 50, k), roll: o.roll || 0, shake: o.shake || 0 }; }; },
  // midpoint framing of hero and a second subject
  two(fn2, off, h, o = {}) { return (u, st, c, dt) => { const a = Cn.hp(1.1), b = Cn.tgt(fn2); if (!b) return Cn.rel(5, 1, 1.5)(u, st, c, dt); const mid = a.clone().add(b).multiplyScalar(0.5); const d = b.clone().sub(a).setY(0); const dl = Math.max(1, d.length()); d.divideScalar(dl); const n = new V3(-d.z, 0, d.x).multiplyScalar(o.flip ? -1 : 1); const want = mid.clone().addScaledVector(n, off * 0.76 + dl * 0.6); want.y = mid.y + h; if (!st.p) st.p = want.clone(); else st.p.lerp(want, 1 - Math.exp(-4 * dt)); st.m = st.m ? st.m.lerp(mid, 1 - Math.exp(-8 * dt)) : mid.clone(); return { pos: st.p.clone(), look: st.m.clone(), fov: o.fov ?? 55, roll: 0, shake: o.shake || 0 }; }; },
};
// stage-space helper: build positions from an origin, a forward direction and a right vector
const stageFrame = (x, z, yaw) => { const f = new V3(-Math.sin(yaw), 0, -Math.cos(yaw)), r = new V3(-f.z, 0, f.x); return { o: new V3(x, groundHeight(x, z), z), f, r, at(F, R, H = 0) { const p = this.o.clone().addScaledVector(f, F).addScaledVector(r, R); p.y = groundHeight(p.x, p.z) + H; return p; } }; };
