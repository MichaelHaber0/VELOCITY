'use strict';
// ============================================================================
// UI: menus, HUD, creator, map, skills, journal, settings, dialogue
// ============================================================================
const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const keyName = (c) => (c || '').replace('Key', '').replace('Digit', '').replace('Arrow', '↑↓←→'.charAt(0) ? '' : '').replace('Left', 'L ').replace('Right', 'R ').replace('Control', 'Ctrl').replace('Space', 'Space').trim();
// Small original line icons. Paths are static and decorative, with the normal button
// text remaining the accessible name, hit target and controller navigation anchor.
const UI_GLYPHS = {
  play: 'M6 3L20 12 6 21Z', new: 'M12 4V20M4 12H20', cont: 'M5 5L12 12 5 19M13 5L20 12 13 19',
  load: 'M3 6V20H20V8H11L9 5H3ZM4 12H19', custom: 'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21V18Q4 14 12 14T20 18V21Z',
  cine: 'M3 5H21V19H3ZM3 10H21M9 5L6 10M15 5L12 10M21 5L18 10',
  settings: 'M3 6H7M11 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 4H10V8H8ZM15 10H17V14H15ZM7 16H9V20H7Z',
  controls: 'M7 6H17Q20 6 21 13L22 17Q22 21 18 18L15 15H9L6 18Q2 21 2 17L3 13Q4 6 7 6ZM6 11H10M8 9V13M15 12H15.2M18 10H18.2',
  credits: 'M12 3L15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z',
  update: 'M12 3V15M7 10L12 15 17 10M4 16V20H20V16',
  quit: 'M12 2V11M7 5A9 9 0 1 0 17 5',
  skills: 'M9 3H15V9H9ZM12 9V12M5 15V12H19V15M2 15H8V21H2ZM16 15H22V21H16Z',
  journal: 'M5 3H20V21H5ZM3 7H7M3 12H7M3 17H7M11 8H16M11 12H16',
  map: 'M3 6L9 3 15 6 21 3V18L15 21 9 18 3 21ZM9 4V18M15 6V20',
  save: 'M3 3H17L21 7V21H3ZM8 3V9H16V3M8 21V14H16V21',
  suit: 'M3 5L9 3Q12 9 15 3L21 5V12L18 11V21H6V11L3 12Z',
};
function uiAction(id, title, disabled = false) {
  const path = UI_GLYPHS[id === 'resume' ? 'play' : id];
  return `<button data-a="${id}" ${disabled ? 'disabled' : ''}><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${title}</button>`;
}
const UI = {
  root: null, hud: null, el: {}, toasts: [], mapImg: null, mapView: { x: 0, z: 0, zoom: 1, drag: false }, panel: null, fadeEl: null, dlg: null, newsQ: [], hudOn: false, menuOn: false, zoneT: 0, lastPrompt: null, wpDist: 0, timerEl: null,
  init() {
    this.root = $('#ui'); const R = this.root;
    this.fadeEl = el('div', 'fade', '', R); this.bars = el('div', 'cbars', '<div></div><div></div>', R);
    this.hud = el('div', 'hud hidden', `
      <div class="hp-box"><div class="nameline"><b id="h-name">VELOCITY</b><span id="h-lvl">LV 1</span></div>
        <div class="bar hp"><i id="h-hp"></i><em class="bl">HEALTH</em><em id="h-hpt"></em></div><div class="bar en"><i id="h-en"></i><em class="bl">ENERGY</em></div><div class="bar xp"><i id="h-xp"></i><em class="bl">XP</em></div>
        <div class="tierline" id="h-tier"></div></div>
      <div class="mm-box"><canvas id="mm" width="440" height="440"></canvas><div class="mm-info"><div class="zone" id="h-zone"></div><div class="clock" id="h-clock"></div></div></div>
      <div class="obj" id="h-obj"><div class="ot" id="h-ot"></div><div class="od" id="h-od"></div></div>
      <div class="spd"><div class="sv" id="h-sv">0</div><div class="su" id="h-su">MPH</div><div class="sth"><i id="h-th"></i></div></div>
      <div class="abil" id="h-abil"></div><div class="prompt hidden" id="h-prompt"></div><div class="feed" id="h-feed"></div>
      <div class="boss hidden" id="h-boss"><div class="bn" id="h-bn"></div><div class="bbar"><i id="h-bhp"></i></div><div class="bph" id="h-bph"></div></div>
      <div class="timer hidden" id="h-timer"></div><div class="rep" id="h-rep"></div><div class="xhair hidden" id="h-xh"></div>`, R);
    this.toastBox = el('div', 'toasts', '', R); this.newsBox = el('div', 'news hidden', '', R); this.dlgBox = el('div', 'dlg hidden', '', R); this.banner = el('div', 'banner hidden', '', R);
    this.click = el('div', 'clickplay hidden', '<div>CLICK TO CONTROL</div><small>ESC to pause · Hold the mouse inside the window for look control</small>', R); this.click.onclick = () => { Input.lock(); this.click.classList.add('hidden'); };
    this.ov = el('div', 'overlay hidden', '', R); this.menuEl = el('div', 'menu hidden', '', R);
    for (const id of ['h-name', 'h-lvl', 'h-hp', 'h-hpt', 'h-en', 'h-xp', 'h-tier', 'h-zone', 'h-clock', 'h-ot', 'h-od', 'h-sv', 'h-su', 'h-th', 'h-abil', 'h-prompt', 'h-feed', 'h-boss', 'h-bn', 'h-bhp', 'h-bph', 'h-timer', 'h-rep', 'h-xh']) this.el[id] = $('#' + id);
    this.setupCues();
    this.mm = $('#mm').getContext('2d'); this.buildMapImage(); this.buildAbilBar();
    document.addEventListener('contextmenu', (e) => e.preventDefault()); window.addEventListener('keydown', (e) => { if (G.state === 'cutscene' || this.dlgOn) { if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') && this.dlgOn) { e.preventDefault(); this.dlgNext(); } } });
    window.addEventListener('mousedown', () => { if (this.dlgOn && G.state === 'cutscene') this.dlgNext(); });
  },
  fatal(e) { document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;left:0;right:0;bottom:0;max-height:40%;overflow:auto;background:#300d;color:#fcc;padding:10px;z-index:99999;font-size:12px">' + (e.stack || e) + '</pre>'); },
  // ---------------- small helpers ----------------
  toast(title, sub, kind = 'info') { const t = el('div', 'toast ' + kind, `<b>${title}</b>${sub ? '<span>' + sub + '</span>' : ''}`, this.toastBox); setTimeout(() => t.classList.add('out'), 3400); setTimeout(() => t.remove(), 3900); while (this.toastBox.children.length > 4) this.toastBox.firstChild.remove(); },
  feed(txt) { const f = this.el['h-feed']; if (!f) return; const d = el('div', '', txt, f); setTimeout(() => d.remove(), 4200); while (f.children.length > 5) f.firstChild.remove(); },
  news(head, body) { this.newsQ.push({ head, body }); if (!this.newsOn) this.nextNews(); },
  nextNews() { const n = this.newsQ.shift(); if (!n) { this.newsOn = false; this.newsBox.classList.add('hidden'); return; } this.newsOn = true; this.newsBox.classList.remove('hidden'); this.newsBox.innerHTML = `<span class="nl">MERIDIAN NEWS</span><b>${n.head}</b> ${n.body || ''}`; setTimeout(() => this.nextNews(), 7000); },
  prompt(label, key) { const p = this.el['h-prompt']; if (!p) return; if (!label) { if (this.lastPrompt) { p.classList.add('hidden'); this.lastPrompt = null; } return; } if (label !== this.lastPrompt) { this.lastPrompt = label; const k = (Settings.bind[key || 'interact'] || ['E'])[0].replace('Key', '').replace('Digit', ''); p.innerHTML = `<kbd>${k}</kbd> ${label}`; p.classList.remove('hidden'); } },
  zone(name) { this.zoneName = name; },
  fade(toBlack, dur = 0.6) { const f = this.fadeEl; f.style.transitionDuration = dur + 's'; f.style.opacity = toBlack ? 1 : 0; return new Promise((r) => setTimeout(r, dur * 1000)); },
  cinema(on) { this.bars.classList.toggle('on', !!on); this.hud.classList.toggle('dim', !!on); },
  showBanner(title, sub, dur = 3200, cls = '') { this.banner.className = 'banner ' + cls; this.banner.innerHTML = `<h1>${title}</h1>${sub ? '<p>' + sub + '</p>' : ''}`; clearTimeout(this.bnT); this.bnT = setTimeout(() => this.banner.classList.add('hidden'), dur); },
  objective(title, desc) { this.el['h-ot'].textContent = title || ''; this.el['h-od'].textContent = desc || ''; this.el['h-ot'].parentElement.classList.toggle('hidden', !title); },
  timer(txt) { const t = this.el['h-timer']; if (txt == null) { t.classList.add('hidden'); return; } t.classList.remove('hidden'); t.textContent = txt; },
  bossBar(e) { const b = this.el['h-boss']; if (!b) return; if (!e) { b.classList.add('hidden'); return; } b.classList.remove('hidden'); this.el['h-bn'].innerHTML = e.name + ' <small>' + (e.boss.def.title || '') + '</small>'; this.el['h-bhp'].style.width = clamp(e.hp / e.maxHp * 100, 0, 100) + '%'; this.el['h-bph'].textContent = e.boss.def.phases.map((x, i) => (i <= e.boss.phase ? '◆' : '◇')).join(' '); },
  xpBar() { const p = G.prog; this.el['h-xp'].style.width = clamp(p.xp / Prog.need(p.level) * 100, 0, 100) + '%'; this.el['h-lvl'].textContent = 'LV ' + p.level + (p.sp > 0 ? ' · ' + p.sp + ' SP' : ''); },
  showHud(on) { this.hudOn = on; this.hud.classList.toggle('hidden', !on); if (on) { this.xpBar(); this.buildAbilBar(); } },
  clickToPlay(on) { this.click.classList.toggle('hidden', !on || /^(menu|creator)$/.test(G.state)); },
  // Project an existing melee target. This cue never acquires a gameplay lock,
  // changes aim, spends an attack or exposes foes through walls.
  setupCues() {
    this.projected = new V3(); this.cueRay = new V3(); this.cueTimer = 0;
    this.target = el('div','lock-cue hidden','<i></i><b></b>',this.hud);
    this.alerts = Array.from({length:8}, () => el('div','wind-cue hidden','<b>!</b>',this.hud));
    this.hpPlate = this.hud.querySelector('.hp-box');
  },
  projectCue(e, height, node) {
    const p = this.projected.copy(e.pos); p.y += height*(e.def.scale || 1);
    const c = G.camera.position, ray = this.cueRay.subVectors(p,c), len = ray.length();
    if (len < .2 || len > 43) return false;
    p.project(G.camera);
    if (p.z > 1 || p.z < -1 || Math.abs(p.x) > .94 || Math.abs(p.y) > .9) return false;
    ray.multiplyScalar(1/len);
    if (Col.ray(c.x,c.y,c.z,ray.x,ray.y,ray.z,len-.3) >= 0) return false;
    node.style.left = (50+50*p.x)+'%'; node.style.top = (50-50*p.y)+'%';
    node.classList.remove('hidden'); return true;
  },
  updateCues(dt) {
    const active = G.state === 'play' && !Cam.override && !Cam.lookOverride;
    const combat = active && G.enemies.length;
    let target = false, count = 0;
    this.hpPlate.classList.toggle('hurt',!!(active && Settings.flashing && !Settings.reduceFx && G.hurtFlash > .6));
    if (combat) {
      G.camera.updateMatrixWorld();
      this.cueTimer -= dt;
      if (this.cueTimer <= 0) {
        this.focusFoe = Player.hero ? Player.nearestFoe(14,.2) : null;
        this.cueTimer = .06;
      }
      const f = this.focusFoe;
      if (f && f.aware && !f.ko && !f.removed && f.mesh.visible && this.projectCue(f,1.18,this.target)) {
        target = true;
        this.target.style.setProperty('--health',clamp(f.hp/f.maxHp,0,1));
        this.target.classList.toggle('hit',!!(Settings.flashing && !Settings.reduceFx && f.flash > 0));
      }
      for (let i=0;i<G.enemies.length && count<this.alerts.length;i++) {
        const e = G.enemies[i];
        if (e.ko || e.removed || !e.mesh.visible || e.state !== 'windup' || e.stun > 0) continue;
        const a = this.alerts[count];
        if (!this.projectCue(e,2.22,a)) continue;
        const phase = Settings.reduceFx ? 1 : clamp(e.t/(e.windT || .5),0,1);
        a.style.setProperty('--wind',Math.round(phase*360)+'deg'); count++;
      }
    } else { this.focusFoe = null; this.cueTimer = 0; }
    for (let i = count; i < (this.shownAlerts || 0); i++) this.alerts[i].classList.add('hidden');
    this.shownAlerts = count;
    this.target.classList.toggle('hidden',!target);
    this.el['h-xh'].classList.toggle('hidden',!active || target);
  },
  // ---------------- HUD update ----------------
  update(dt) {
    if (this.zoneT > 0) this.zoneT -= dt; const E = this.el; if (!this.hudOn) { if (this.menuOn) this.menuTick(dt); if (G.state === 'creator') this.creatorTick(dt); return; }
    const P = Player, p = G.prog; E['h-name'].textContent = P.hero ? (p.app.alias || 'VELOCITY').toUpperCase() : (p.app.name || '').toUpperCase(); E['h-hp'].style.width = clamp(P.hp / P.maxHp * 100, 0, 100) + '%'; E['h-hpt'].textContent = Math.ceil(P.hp); E['h-en'].style.width = clamp(P.en / P.maxEn * 100, 0, 100) + '%';
    const sl = P.speedLabel(); E['h-sv'].textContent = sl.v; E['h-su'].textContent = sl.u; E['h-th'].style.width = (P.throttle * 100) + '%'; E['h-tier'].textContent = TIERS[p.tier].name.toUpperCase() + ' · ' + Rep.tierName().toUpperCase(); E['h-sv'].style.color = P.speedN > 0.9 ? '#fff6a0' : '#fff';
    const hr = World.hour, hh = Math.floor(hr), mm = Math.floor((hr % 1) * 60); E['h-clock'].textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ' · ' + (World.weather > 0.6 ? 'STORM' : World.weather > 0.25 ? 'RAIN' : 'CLEAR'); E['h-zone'].textContent = this.zoneName || this.currentZone();
    this.updateCues(dt);
    this.abilTick(); this.minimap(); if (G.state === 'play' && this.lastPrompt && G.state !== 'play') this.prompt(null);
    const wp = Missions.waypoint && Missions.waypoint(); if (wp) { this.wpDist = Math.hypot(wp.x - P.pos.x, wp.z - P.pos.z); E['h-od'].dataset.d = Math.round(this.wpDist) + ' m'; }
    E['h-rep'].textContent = ''; if (G.boss) this.bossBar(G.boss);
  },
  currentZone() { if (G.interior) return Interiors.specs[G.interior].label; const d = DISTRICTS[districtOf(bidx(Player.pos.x), bidx(Player.pos.z))]; return d ? d.name : 'Meridian City'; },
  buildAbilBar() { const b = this.el['h-abil'] || $('#h-abil'); if (!b) return; b.innerHTML = ''; this.abilEls = {}; for (const a of ABILITIES) { if (!G.prog.abilities[a.id] || /^(wallrun|waterrun|speedpunch)$/.test(a.id)) continue; const k = (Settings.bind[a.key] || [''])[0].replace('Key', '').replace('Digit', ''); const d = el('div', 'ab', `<i></i><b>${k}</b><span>${a.name}</span>`, b); this.abilEls[a.id] = d; } },
  abilTick() { const n = Object.keys(G.prog.abilities).filter((k) => !/^(wallrun|waterrun|speedpunch)$/.test(k)).length; if (!this.abilEls || Object.keys(this.abilEls).length !== n) this.buildAbilBar(); const CD = { lightning: 0.6, storm: 8, phase: 5, tornado: 12, clones: 8, mirage: 14, disarm: 6, rewind: 22, boom: 9, flash: 3, vortex: 12, trail: 15 }; for (const id in this.abilEls) { const d = this.abilEls[id]; const c = Player.cd[id] || 0; const on = id === 'vision' ? Player.vision : false; d.firstChild.style.height = (CD[id] ? clamp(c / CD[id], 0, 1) * 100 : 0) + '%'; d.classList.toggle('on', on); } },
  // ---------------- minimap / map ----------------
  buildMapImage() {
    // Render in world coordinates once. Use the actual occupied lots, not a
    // second procedural layout. Big map and rotating scope share this image.
    const S = 1024, W = 2900, k = S / W;
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    g.translate(S / 2, S / 2); g.scale(k, k);
    g.fillStyle = '#137d9d'; g.fillRect(-W/2, -W/2, W, W);
    const tones = { downtown: '#20334e', old: '#3e4057', harbor: '#2c4560', heights: '#2c5450', horizon: '#2b425e', industrial: '#514558' };
    for (let i = 0; i < NB; i++) for (let j = 0; j < NB; j++) {
      const x = bc(i), z = bc(j), zone = districtOf(i, j);
      if (zone === 'water') continue;
      g.fillStyle = '#8daac2'; g.fillRect(x-60, z-60, BS+0.5, BS+0.5);
      g.fillStyle = '#455f79'; g.fillRect(x-51, z-51, 102, 102);
      g.fillStyle = tones[zone] || '#216553'; g.fillRect(x-48, z-48, 96, 96);
    }
    // Waterways, quays and the four working river crossings.
    g.fillStyle = '#137d9d'; g.fillRect(RIVER.x0, -HALFW, RIVER.x1-RIVER.x0, HALFW*2);
    g.strokeStyle = '#55c7db'; g.lineWidth = 3;
    for (const x of [RIVER.x0,RIVER.x1]) { g.beginPath(); g.moveTo(x,-HALFW); g.lineTo(x,x===RIVER.x0?1200:360); g.stroke(); }
    for (const z of BRIDGE_Z) {
      g.fillStyle = '#21364a'; g.fillRect(840,z-16,120,32);
      g.fillStyle = '#ffe3a4'; g.fillRect(840,z-10,120,20);
    }
    const r = PARK_RECT;
    g.fillStyle = '#23795e'; g.fillRect(r.x0,r.z0,r.x1-r.x0,r.z1-r.z0);
    // Reuse the tree placements already baked into the city's instance fields.
    for (const field of City.tf || []) for (const trees of field.cells.values()) {
      for (let i=0;i<trees.length;i+=6) {
        const x=trees[i], z=trees[i+2];
        if (x<=r.x0 || x>=r.x1 || z<=r.z0 || z>=r.z1) continue;
        g.fillStyle = trees[i+3] > 1 ? '#175944' : '#358c63';
        g.beginPath(); g.arc(x,z,6+trees[i+3]*2,0,TAU); g.fill();
      }
    }
    g.lineWidth = 5; g.strokeStyle = '#68b88c';
    g.strokeRect(r.x0+21,r.z0+21,r.x1-r.x0-42,r.z1-r.z0-42);
    g.beginPath(); g.moveTo(r.x0,r.z1); g.lineTo(r.x1,r.z0); g.moveTo(r.x0,r.z0); g.lineTo(r.x1,r.z1); g.stroke();
    g.beginPath(); g.ellipse(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz, 0, 0, TAU);
    g.fillStyle = '#137d9d'; g.fill(); g.strokeStyle = '#6cdfce'; g.stroke();
    for (const b of City.blds) {
      if (b.y > 14 || b.w < 5 || b.d < 5) continue;
      const x = b.x - b.w / 2, z = b.z - b.d / 2;
      g.fillStyle = '#101f36'; g.fillRect(x+2, z+3, b.w, b.d);
      g.fillStyle = b.h > 125 ? '#637fa0' : b.h > 58 ? '#526680' : '#455a73'; g.fillRect(x,z,b.w,b.d);
      g.fillStyle = '#88a4bb'; g.fillRect(x,z,b.w,2);
    }
    const pl = World.pois.plaza;
    if (pl) {
      const x = bc(bidx(pl.pos.x)), z = bc(bidx(pl.pos.z));
      g.fillStyle = '#445577'; g.fillRect(x-46,z-46,92,92);
      g.strokeStyle = '#94b7ce'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x-44,z-44); g.lineTo(x+44,z+44); g.moveTo(x-44,z+44); g.lineTo(x+44,z-44); g.stroke();
      g.fillStyle = '#34b6cf'; g.beginPath(); g.arc(x,z,13,0,TAU); g.fill(); g.stroke();
    }
    if (City.railPath) {
      g.strokeStyle = '#f8be5f'; g.lineWidth = 4; g.setLineDash([12,6]); g.beginPath();
      for (const p of City.railPath) g.lineTo(p.x,p.z);
      g.closePath(); g.stroke();
    }
    this.mapImg = c; this.mapK = k; this.mapW = W;
    this.scopeCone = this.mm.createLinearGradient(0,0,0,-54);
    this.scopeCone.addColorStop(0,'#ffe181cc'); this.scopeCone.addColorStop(1,'#ffe18100');
  },
  playerMark(g, k) {
    g.save(); g.scale(k,k);
    g.fillStyle = this.scopeCone; g.beginPath(); g.moveTo(0,0); g.lineTo(-27,-54); g.lineTo(27,-54); g.closePath(); g.fill();
    g.lineJoin = 'round'; g.strokeStyle = '#06101c'; g.lineWidth = 3; g.fillStyle = '#ffdb37';
    g.beginPath(); g.moveTo(0,-12); g.lineTo(9,9); g.lineTo(0,5); g.lineTo(-9,9); g.closePath(); g.stroke(); g.fill();
    g.restore();
  },
  mapMark(x, z, color, r, shape, icon) {
    const g = this.mm;
    let dx = (x - Player.pos.x) * this.scopeScale, dz = (z - Player.pos.z) * this.scopeScale;
    const dist = Math.hypot(dx,dz);
    if (dist > 95) {
      if (shape === 'o') return; // Keep the rim free for tracked goals and threats.
      dx *= 95/dist; dz *= 95/dist;
    }
    g.fillStyle = g.strokeStyle = color; g.beginPath();
    if (shape === 'd') {
      g.moveTo(dx,dz-r); g.lineTo(dx+r,dz); g.lineTo(dx,dz+r); g.lineTo(dx-r,dz); g.closePath(); g.fill();
    } else if (shape === 's') {
      g.rect(dx-r,dz-r,2*r,2*r); g.fill(); g.strokeStyle = '#04131e'; g.lineWidth = 1.6; g.stroke();
    } else if (shape === 'o') {
      g.lineWidth = 2; g.arc(dx,dz,r,0,TAU); g.stroke();
      if (icon) {
        g.save(); g.translate(dx,dz); g.rotate(-Cam.yaw);
        g.font = '900 10px Arial'; g.textAlign = 'center'; g.fillText(icon,0,3.4); g.restore();
      }
    } else {
      g.arc(dx,dz,r,0,TAU); g.fill(); g.fillStyle = '#071225'; g.beginPath(); g.arc(dx,dz,r*.42,0,TAU); g.fill();
    }
  },
  landmarkSymbols: { apartment: 'A', nexus: 'V', bank: '$', hospital: '+', clock: '◷', horizon: 'H', plaza: '★', docks: '⚓', bridge: '≈' },
  minimap() {
    const g = this.mm, P = Player, yaw = Cam.yaw;
    g.setTransform(2,0,0,2,0,0); g.clearRect(0,0,220,220); g.save(); g.translate(110,110);
    g.beginPath(); g.arc(0,0,108,0,TAU); g.clip(); g.fillStyle = '#0c2036'; g.fillRect(-110,-110,220,220);
    g.rotate(yaw);
    if (!G.interior) {
      const sc = this.scopeScale = .38;
      g.save(); g.scale(sc,sc);
      g.drawImage(this.mapImg,-this.mapW/2-P.pos.x,-this.mapW/2-P.pos.z,this.mapW,this.mapW);
      g.restore();
      g.shadowColor = '#030b14'; g.shadowBlur = 5;
      for (const key in World.pois) {
        if (key.startsWith('sub_')) continue;
        const o = World.pois[key], icon = this.landmarkSymbols[key];
        this.mapMark(o.pos.x,o.pos.z,'#a9fbff',icon ? 8 : 4,'o',icon);
      }
    } else {
      const room = Interiors.specs[G.interior];
      if (room) {
        const w = room.size[0], d = room.size[1], sc = this.scopeScale = 146 / Math.max(w,d);
        if (this.mapRoom !== G.interior) { this.mapRoom = G.interior; this.mapOrigin = Interiors.origin(G.interior); }
        g.save(); g.scale(sc,sc); g.translate(this.mapOrigin.x-P.pos.x,this.mapOrigin.z-P.pos.z);
        g.fillStyle = '#304767'; g.fillRect(-w/2,-d/2,w,d); g.strokeStyle = '#94b5ce'; g.lineWidth = 2/sc;
        g.strokeRect(-w/2,-d/2,w,d); g.fillStyle = '#ffd74a'; g.fillRect(room.entry[0]-1,room.entry[1]-.4,2,.8); g.restore();
      }
    }
    g.shadowColor = '#050b17'; g.shadowBlur = 4;
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i]; if (!e.ko && e.aware) this.mapMark(e.pos.x,e.pos.z,'#ff564c',5,'d');
    }
    if (G.waypoints) for (const w of G.waypoints) this.mapMark(w.pos.x,w.pos.z,w.color || '#ffd23a',6.5,'m');
    if (G.userWP) this.mapMark(G.userWP.x,G.userWP.z,'#78ff9e',5.5,'s');
    g.save(); g.rotate(Cam.fp ? -yaw : -P.yaw); this.playerMark(g,1); g.restore();
    g.shadowBlur = 0; g.strokeStyle = '#d9f6ffc2'; g.lineWidth = 1.5;
    g.beginPath();
    for (let i=0;i<32;i++) {
      const a = i*TAU/32, x = Math.sin(a), y = -Math.cos(a), r = i%8 ? 102 : 98;
      g.moveTo(r*x,r*y); g.lineTo(106*x,106*y);
    }
    g.stroke(); g.translate(0,-94); g.rotate(-yaw);
    g.fillStyle = '#08172e'; g.beginPath(); g.arc(0,0,10,0,TAU); g.fill();
    g.fillStyle = '#fff'; g.font = '900 12px Arial'; g.textAlign = 'center'; g.fillText('N',0,4);
    g.restore();
  },
  // ---------------- hotkeys ----------------
  hotkeys() {
    const st = G.state; if (st === 'play') {
      if (Input.pressed('map')) this.openMap(); else if (Input.pressed('skills')) this.openSkills(); else if (Input.pressed('journal')) this.openJournal(); else if (Input.pressed('pause')) Game.pause();
      if (Input.pressed('view')) { Settings.view = Settings.view === 'first' ? 'third' : 'first'; Settings.save(); this.toast('Camera', Settings.view === 'first' ? 'First person' : 'Third person', 'info'); }
      if (Input.pressed('outfit') && !G.noOutfit) { if (Player.hero && Missions.canChange && !Missions.canChange()) { this.toast('Not now', 'You cannot change outfit here.', 'bad'); } else Player.setHero(!Player.hero); }
    } else if (st === 'map' && (Input.pressed('map') || Input.pressed('pause'))) this.closePanels(true); else if (st === 'skills' && (Input.pressed('skills') || Input.pressed('pause'))) this.closePanels(true); else if (st === 'journal' && (Input.pressed('journal') || Input.pressed('pause'))) this.closePanels(true);
    else if (st === 'paused' && Input.pressed('pause')) { if (this.sub) { this.showPause(true); } else Game.resume(); }
  },
  closePanels(resume) { this.ov.classList.add('hidden'); this.ov.innerHTML = ''; this.panel = null; this.sub = null; if (resume) { G.state = 'play'; this.clickToPlay(!Input.locked && !Input.freelook); } },
  panelOpen(kind, html, cls = '') { Input.unlock(); G.state = kind; this.panel = kind; this.ov.className = 'overlay ' + cls; this.ov.innerHTML = html; this.click.classList.add('hidden'); return this.ov; },
  // ---------------- pause ----------------
  showPause(on) {
    if (!on) return this.closePanels(); Input.unlock(); G.state = 'paused'; this.sub = null;
    const o = this.panelOpen('paused', `<div class="pbox pause"><h2>PAUSED</h2><div class="pbtns">
      ${uiAction('resume','Resume')}${uiAction('skills','Skill Tree')}${uiAction('journal','Journal')}${uiAction('map','City Map')}
      ${uiAction('save','Save Game')}${uiAction('load','Load Game')}${uiAction('suit','Costumes')}${uiAction('cine','Cinematics')}
      ${uiAction('settings','Settings')}${uiAction('controls','Controls')}${uiAction('quit','Quit to Menu')}
    </div></div>`, 'dark');
    o.onclick = (e) => { const a = e.target.dataset.a; if (!a) return; Snd.sfx('ui'); if (a === 'resume') Game.resume(); else if (a === 'skills') this.openSkills(); else if (a === 'journal') this.openJournal(); else if (a === 'map') this.openMap(); else if (a === 'save') this.saveMenu(); else if (a === 'load') this.loadMenu(true); else if (a === 'suit') this.openCostumes(); else if (a === 'cine') Cinema.gallery(true); else if (a === 'settings') this.settingsMenu(() => this.showPause(true)); else if (a === 'controls') this.controlsMenu(() => this.showPause(true)); else if (a === 'quit') Game.quitToMenu(); };
  },
  saveMenu() { this.sub = 1; const rows = [1, 2, 3].map((i) => { const m = Prog.meta(i); return `<div class="slot" data-i="${i}"><b>SLOT ${i}</b>${m ? `<span>${m.name} — Lv ${m.level} — ${m.mission}</span><small>${new Date(m.ts).toLocaleString()} · ${Math.floor(m.playtime / 60)} min</small>` : '<span>Empty</span>'}</div>`; }).join(''); const o = this.panelOpen('paused', `<div class="pbox"><h2>SAVE GAME</h2>${rows}<button data-a="back">Back</button></div>`, 'dark'); o.onclick = (e) => { const s = e.target.closest('.slot'); if (s) { Prog.save(+s.dataset.i); this.saveMenu(); } else if (e.target.dataset.a === 'back') this.showPause(true); }; },
  loadMenu(fromPause) { this.sub = 1; const rows = [0, 1, 2, 3].map((i) => { const m = Prog.meta(i); return `<div class="slot ${m ? '' : 'empty'}" data-i="${i}"><b>${i ? 'SLOT ' + i : 'AUTOSAVE'}</b>${m ? `<span>${m.name} — Lv ${m.level} — ${m.mission}</span><small>${new Date(m.ts).toLocaleString()} · ${m.tier}</small>` : '<span>Empty</span>'}</div>`; }).join(''); const o = this.panelOpen(fromPause ? 'paused' : 'menu', `<div class="pbox"><h2>LOAD GAME</h2>${rows}<button data-a="back">Back</button></div>`, 'dark'); o.onclick = (e) => { const s = e.target.closest('.slot'); if (s && !s.classList.contains('empty')) { this.closePanels(); Game.loadGame(+s.dataset.i); } else if (e.target.dataset.a === 'back') { if (fromPause) this.showPause(true); else { this.closePanels(); G.state = 'menu'; } } }; if (!fromPause) G.state = 'menu'; },
  // ---------------- settings / controls ----------------
  settingsMenu(back) {
    this.sub = 1; const S = Settings; const sel = (k, opts) => `<select data-k="${k}">${opts.map((o) => `<option ${S[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`; const rng = (k, mn, mx, st) => `<input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${S[k]}"><span>${(+S[k]).toFixed(2)}</span>`; const chk = (k) => `<input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}>`;
    const o = this.panelOpen(G.state === 'menu' || G.state === 'creator' ? 'menu' : 'paused', `<div class="pbox wide settings"><h2>SETTINGS</h2><div class="srows">
      <label>Graphics quality ${sel('quality', ['low', 'medium', 'high', 'ultra'])}</label><label>Render scale ${rng('scale', 0.5, 1.5, 0.05)}</label><label>Render height cap (px) ${sel('resCap', ['auto', '1440', '1080', '900', '720', '576', '480'])}</label><label>Camera view ${sel('view', ['third', 'first'])}</label><label>Frame-rate limit (fps) ${sel('fpsCap', ['off', '30', '60', '120'])}</label><label>Antialiasing (restart to raise) ${sel('aa', ['auto', 'off', '2x', '4x'])}</label><label>Shadow resolution ${sel('shadowQ', ['auto', 'low', 'medium', 'high'])}</label><label>Texture quality ${sel('texQ', ['auto', 'low', 'medium', 'high'])}</label><label>Reflection quality ${sel('reflQ', ['auto', 'low', 'medium', 'high'])}</label><label>Field of view ${rng('fov', 60, 100, 1)}</label><label>Performance lighting (no shadows/bloom/AO, cheap lights) ${chk('perfLight')}</label><label>Gore (blood, gibs) ${chk('gore')}</label><label>Bloom ${chk('bloom')}</label><label>Ambient occlusion ${chk('ao')}</label><label>Shadows ${chk('shadows')}</label><label>Motion effects ${chk('motion')}</label><label>Motion blur ${rng('mblur', 0, 1, 0.05)}</label><label>Screen flashes ${chk('flashing')}</label><label>Camera shake ${rng('shake', 0, 1.5, 0.05)}</label>
      <label>Mouse sensitivity ${rng('sens', 0.3, 3, 0.05)}</label><label>Controller look sensitivity ${rng('padSens', 0.3, 3, 0.05)}</label><label>Controller dead zone ${rng('padDead', 0, 0.4, 0.01)}</label><label>Invert Y ${chk('invertY')}</label><label>Master volume ${rng('master', 0, 1, 0.05)}</label><label>Music volume ${rng('music', 0, 1, 0.05)}</label><label>Effects volume ${rng('sfx', 0, 1, 0.05)}</label><label>Ambience volume ${rng('amb', 0, 1, 0.05)}</label><label>Voice volume ${rng('voice', 0, 1, 0.05)}</label><label>Interface volume ${rng('ui', 0, 1, 0.05)}</label><label>Reduced dynamic range (night mode) ${chk('dynRange')}</label><label>Difficulty ${sel('difficulty', ['easy', 'normal', 'hard'])}</label><label>Toy-brick style (restart world to apply to props) ${chk('toy')}</label><label>Reduce effects (no brick debris, fewer particles) ${chk('reduceFx')}</label><label>Show FPS and frame times (F3) ${chk('showFps')}</label></div><label class="apeRow" style="display:block;margin:8px 0">Adaptive Performance Engine (experimental, restart to apply) ${chk('ape')}</label>${G.state === 'paused' ? '<button data-a="bench">Run 60-second benchmark</button> ' : ''}<button data-a="back">Back</button></div>`, 'dark');
    const apply = (e) => { const k = e.target.dataset.k; if (!k) return; let v = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value; S[k] = v; if (e.target.type === 'range') e.target.nextElementSibling.textContent = (+v).toFixed(2); S.save(); if (k === 'perfLight') S.perfAuto = false; if (/quality|scale|resCap|bloom|shadows|shadowQ|perfLight|texQ|reflQ|^aa$/.test(k)) Game.applyQuality(); Snd.applyVolume && Snd.applyVolume(); }; o.oninput = apply; o.onchange = apply; o.onclick = (e) => { if (e.target.dataset.a === 'back') back(); else if (e.target.dataset.a === 'bench') Perf.start(60); };
  },
  controlsMenu(back) {
    this.sub = 1; const draw = () => { const rows = Object.keys(DEFAULT_BIND).map((a) => `<div class="krow"><span>${BIND_LABELS[a]}</span><button data-act="${a}">${Settings.bind[a].map((c) => c.replace('Key', '').replace('Digit', '')).join(' / ')}</button></div>`).join(''); const o = this.panelOpen(G.state === 'menu' || G.state === 'creator' ? 'menu' : 'paused', `<div class="pbox wide controls"><h2>CONTROLS</h2><p class="hint">Click a binding, then press a key. Mouse: LMB light attack · RMB heavy / speed punch · Wheel: throttle. Gamepad: left stick move, right stick look, RT sprint, A jump, X attack, Y interact.</p><div class="kgrid">${rows}</div><button data-a="reset">Reset to defaults</button> <button data-a="back">Back</button></div>`, 'dark'); o.onclick = (e) => { const a = e.target.dataset.act; if (a) { e.target.textContent = 'press a key…'; Input.rebinding = (code) => { if (code !== 'Escape') { for (const k in Settings.bind) Settings.bind[k] = Settings.bind[k].filter((c) => c !== code || k === a); Settings.bind[a] = [code]; Settings.save(); } draw(); }; } else if (e.target.dataset.a === 'reset') { Settings.bind = JSON.parse(JSON.stringify(DEFAULT_BIND)); Settings.save(); draw(); } else if (e.target.dataset.a === 'back') back(); }; }; draw();
  },
  // ---------------- map ----------------
  openMap() {
    const o = this.panelOpen('map', `<div class="mapwrap"><canvas id="bigmap"></canvas><div class="maplegend"><b>CITY MAP</b><span>Drag to pan · wheel to zoom · click to set a waypoint · M / Esc to close</span></div></div>`, 'dark'); const cv = $('#bigmap'); cv.width = innerWidth; cv.height = innerHeight; const g = cv.getContext('2d'); const V = this.mapView; V.x = Player.pos.x; V.z = Player.pos.z; V.zoom = 1; const baseScale = 1216 / this.mapW;
    const toS = (x, z) => [cv.width / 2 + (x - V.x) * baseScale * V.zoom, cv.height / 2 + (z - V.z) * baseScale * V.zoom];
    const draw = () => { if (G.state !== 'map') return; g.fillStyle = '#04080e'; g.fillRect(0, 0, cv.width, cv.height); const s = baseScale * V.zoom; const [ox, oz] = toS(-this.mapW / 2, -this.mapW / 2); g.imageSmoothingEnabled = true; g.drawImage(this.mapImg, ox, oz, this.mapW * s, this.mapW * s);
      g.font = '12px sans-serif'; g.textAlign = 'center'; if (!G.interior) { for (const k in World.pois) { const p = World.pois[k]; if (k.startsWith('sub_') && V.zoom < 1.3) continue; const [x, y] = toS(p.pos.x, p.pos.z); g.fillStyle = '#9df'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillText(p.label, x, y - 9); } }
      g.font = 'bold 15px sans-serif'; g.fillStyle = 'rgba(255,255,255,.55)'; for (const k in DISTRICTS) { const d = DISTRICTS[k]; if (!d.c) continue; const [x, y] = toS(d.c[0], d.c[1]); g.fillText(d.name.toUpperCase(), x, y); }
      for (const w of (G.waypoints || [])) { const [x, y] = toS(w.pos.x, w.pos.z); g.fillStyle = w.color || '#ffd23a'; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); g.fillStyle = '#000'; g.fillText('!', x, y + 4); }
      if (G.userWP) { const [x, y] = toS(G.userWP.x, G.userWP.z); g.fillStyle = '#5f5'; g.fillRect(x - 7, y - 7, 14, 14); g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); g.stroke(); }
      const [px, py] = toS(Player.pos.x, Player.pos.z); g.save(); g.translate(px, py); g.rotate(Cam.fp ? -Cam.yaw : -Player.yaw); this.playerMark(g, 1.25); g.restore(); requestAnimationFrame(draw); };
    draw(); cv.onmousedown = (e) => { V.drag = true; V.moved = 0; V.lx = e.clientX; V.ly = e.clientY; }; cv.onmousemove = (e) => { if (V.drag) { V.x -= (e.clientX - V.lx) / (baseScale * V.zoom); V.z -= (e.clientY - V.ly) / (baseScale * V.zoom); V.moved += Math.abs(e.clientX - V.lx) + Math.abs(e.clientY - V.ly); V.lx = e.clientX; V.ly = e.clientY; } }; cv.onmouseup = (e) => { V.drag = false; if (V.moved < 5) { const s = baseScale * V.zoom; G.userWP = { x: V.x + (e.clientX - cv.width / 2) / s, z: V.z + (e.clientY - cv.height / 2) / s }; UI.toast('WAYPOINT SET', '', 'info'); } }; cv.onwheel = (e) => { e.preventDefault(); V.zoom = clamp(V.zoom * (e.deltaY < 0 ? 1.15 : 0.87), 0.5, 4); };
  },
  // ---------------- skills ----------------
  openSkills() { this.renderSkills(); },
  renderSkills() {
    const p = G.prog; const cols = Object.keys(SKILLS).map((k) => { const t = SKILLS[k]; return `<div class="tree" style="--c:${t.color}"><h3>${t.name}</h3>${t.nodes.map((n, i) => { const own = p.skills[n[0]], can = Prog.canBuy(n[0]); return `<div class="node ${own ? 'own' : can ? 'can' : ''}" data-id="${n[0]}"><b>${n[1]}</b><span>${n[2]}</span><em>${own ? 'UNLOCKED' : n[3] + ' SP'}</em></div>`; }).join('')}</div>`; }).join('');
    const abil = ABILITIES.map((a) => `<span class="ability ${p.abilities[a.id] ? 'got' : ''}" title="${a.desc}">${a.name}</span>`).join('');
    const o = this.panelOpen('skills', `<div class="skillwrap"><div class="sk-head"><h2>SKILL TREES</h2><div>Level <b>${p.level}</b> · XP ${p.xp}/${Prog.need(p.level)} · Skill points <b class="sp">${p.sp}</b> <button data-a="reset">Respec</button> <button data-a="close">Close</button></div></div><div class="trees">${cols}</div><div class="abils"><b>POWERS</b> ${abil}</div></div>`, 'dark');
    o.onclick = (e) => { const n = e.target.closest('.node'); if (n) { if (Prog.buy(n.dataset.id)) { this.renderSkills(); this.xpBar(); } else Snd.sfx('ui', 0.3); } else if (e.target.dataset.a === 'close') this.closePanels(true); else if (e.target.dataset.a === 'reset') { Prog.reset(); this.renderSkills(); } };
  },
  // ---------------- journal ----------------
  openJournal(tab = 'missions') {
    const p = G.prog, S = G.stats; const tabs = ['missions', 'activities', 'collectibles', 'news', 'stats']; let body = '';
    if (tab === 'missions') body = Missions.journalHTML(); else if (tab === 'activities') body = Missions.activitiesHTML(); else if (tab === 'collectibles') body = Missions.collectHTML(); else if (tab === 'news') body = News.log.length ? News.log.map((n) => `<div class="nrow"><b>${n.head}</b><span>${n.body || ''}</span></div>`).join('') : '<p>No news yet.</p>';
    else body = `<div class="stats">${[['Play time', Math.floor(p.playtime / 60) + ' min'], ['Level', p.level], ['Speed tier', TIERS[p.tier].name], ['Reputation', Rep.tierName() + ' (' + Math.round(p.rep) + ')'], ['City trust', Math.round(p.trust) + '%'], ['Enemies defeated', S.kos || 0], ['Takedowns', S.takedowns || 0], ['Perfect dodges', S.perfect || 0], ['Crimes stopped', p.crimesDone], ['Civilians saved', S.saved || 0], ['Cars wrecked', S.cars || 0], ['Props destroyed', S.props || 0], ['Distance run', Math.round(S.dist || 0) + ' m'], ['Top speed', Math.round(S.top || 0) + ' m/s'], ['Bosses defeated', Object.keys(p.bossesDown).length + ' / 8']].map((r) => `<div><span>${r[0]}</span><b>${r[1]}</b></div>`).join('')}</div>`;
    const o = this.panelOpen('journal', `<div class="skillwrap"><div class="sk-head"><h2>JOURNAL</h2><div>${tabs.map((t) => `<button class="${t === tab ? 'sel' : ''}" data-t="${t}">${t.toUpperCase()}</button>`).join('')} <button data-a="close">Close</button></div></div><div class="jbody">${body}</div></div>`, 'dark'); o.onclick = (e) => { if (e.target.dataset.t) this.openJournal(e.target.dataset.t); else if (e.target.dataset.a === 'close') this.closePanels(true); else if (e.target.dataset.w) { Missions.trackActivity && Missions.trackActivity(e.target.dataset.w); this.closePanels(true); } };
  },
  openCostumes() {
    const p = G.prog;
    const o = this.panelOpen(G.state === 'menu' ? 'menu' : 'paused',
      '<div class="pbox wardrobe"><h2>COSTUMES</h2><div class="suits"></div><button data-a="back">Back</button></div>', 'dark');
    const list = o.querySelector('.suits'), saved = p.costumes || [];
    const preview = (app, name, index) => {
      const slot = el('div',index < 0 ? 'worn' : 'slot',`
        <svg viewBox="0 0 72 78" aria-hidden="true">
          <rect x="24" y="2" width="24" height="13" rx="3" fill="var(--trim)"/>
          <path fill="var(--cloth)" stroke="#071428" stroke-width="2" d="M16 11H56L70 20V57H57L55 65H17L15 57H2V20Z"/>
          <path fill="#091834" opacity=".46" d="M16 11L17 65H9ZM56 11L55 65H63Z"/>
          <path fill="var(--trim)" d="M3 43H14V52H3ZM58 43H69V52H58ZM17 55H55V65H17ZM16 12L29 12 36 19 43 12H56L36 29Z"/>
          <path fill="var(--badge)" d="M39 21L26 39H34L31 52 46 32H38Z"/>
          <path fill="#fff" opacity=".3" d="M3 22L17 12H55L69 22 55 17H17Z"/>
        </svg><div><b></b><small></small></div>`,list);
      if (index >= 0) slot.dataset.i = index;
      slot.style.setProperty('--cloth',app.c1); slot.style.setProperty('--trim',app.c2); slot.style.setProperty('--badge',app.emblemCol || '#fff');
      slot.querySelector('b').textContent = name;
      slot.querySelector('small').textContent = SUIT_NAMES[app.suit] || SUIT_NAMES[0];
    };
    preview(p.app,'Current design',-1);
    for (let i=0;i<saved.length;i++) preview(saved[i].app,saved[i].name,i);
    if (!saved.length) el('p','', 'Save a design in the Warehouse Suit Lab to add it here.',list);
    o.onclick = e => {
      const s = e.target.closest('.slot');
      if (s) { Object.assign(p.app,saved[+s.dataset.i].app); Player.rebuild(); this.openCostumes(); this.toast('COSTUME APPLIED','','good'); }
      else if (e.target.dataset.a === 'back') this.showPause(true);
    };
  },
  // ---------------- dialogue ----------------
  dialogue(lines, cb, opt = {}) { this.dlgLines = lines.slice(); this.dlgCb = cb; this.dlgOn = true; this.dlgAuto = !!opt.auto; this.dlgBox.classList.remove('hidden'); this.dlgNext(true); },
  dlgNext(first) { if (this.dlgTyping && !first) { this.dlgTyping.skip(); return; } const l = this.dlgLines.shift(); clearTimeout(this.dlgAT); if (!l) { this.dlgOn = false; this.dlgBox.classList.add('hidden'); const cb = this.dlgCb; this.dlgCb = null; cb && cb(); return; } if (l.fn) l.fn(); const who = l.who ? `<b style="color:${l.c || '#7df'}">${l.who}</b>` : ''; this.dlgBox.innerHTML = `${who}<p></p><small>[E / click] continue</small>`; const p = this.dlgBox.querySelector('p'); const txt = l.text; let i = 0; const total = txt.length; const spd = 28; const tick = () => { i = Math.min(total, i + 1); p.textContent = txt.slice(0, i); if (i < total) { this.dlgTyping.t = setTimeout(tick, 1000 / spd); } else { this.dlgTyping = null; if (this.dlgAuto || l.auto) this.dlgAT = setTimeout(() => this.dlgNext(), l.dur || 1600 + total * 28); } }; this.dlgTyping = { t: 0, skip: () => { clearTimeout(this.dlgTyping.t); i = total; p.textContent = txt; this.dlgTyping = null; if (this.dlgAuto || l.auto) this.dlgAT = setTimeout(() => this.dlgNext(), l.dur || 1200); } }; tick(); if (l.voice !== false) Snd.blip && Snd.blip(l.voice || 0); },
  say(who, text, c) { return { who, text, c }; },
  choice(title, opts, cb) { const o = this.panelOpen('menu', `<div class="pbox"><h2>${title}</h2>${opts.map((x, i) => `<button class="big" data-i="${i}"><b>${x.label}</b><small>${x.desc || ''}</small></button>`).join('')}</div>`, 'dark'); G.state = 'cutscene'; o.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; this.closePanels(); G.state = 'cutscene'; cb(+b.dataset.i); }; },
  // ---------------- main menu ----------------
  showMenu() {
    this.menuOn = true; this.hudOn = false; this.hud.classList.add('hidden'); this.closePanels(); G.state = 'menu'; const has = Prog.latestSlot() >= 0;
    const boot = $('#boot'); if (boot) boot.remove();
    this.menuEl.classList.remove('hidden');
    this.menuEl.innerHTML = `<div class="title-stack">
      <h1><svg class="wordmark" role="img" aria-label="Velocity After the Strike"><use href="#velocity-logo"/></svg></h1>
      <div class="mbtns">
        ${uiAction('play', 'Play Game')}
        ${uiAction('new', 'New Game')}${uiAction('cont', 'Continue', !has)}
        ${uiAction('load', 'Load Game')}${uiAction('custom', 'Customize')}
        ${uiAction('cine', 'Cinematics')}${uiAction('settings', 'Settings')}
        ${uiAction('controls', 'Controls')}${uiAction('credits', 'Credits')}
        ${uiAction('update', 'Check for Updates')}${uiAction('quit', 'Quit')}
      </div>
    </div>`;
    this.menuEl.onclick = (e) => { const a = e.target.dataset.a; if (!a || e.target.disabled) return; Snd.resume && Snd.resume(); Snd.sfx('ui'); if (a === 'play') { if (has) { this.hideMenu(); Game.loadGame(Prog.latestSlot()); } else { this.hideMenu(); Game.newGame(); } } else if (a === 'new') { this.hideMenu(); Game.newGame(); } else if (a === 'cont') { this.hideMenu(); Game.loadGame(Prog.latestSlot()); } else if (a === 'load') this.loadMenu(false); else if (a === 'custom') { this.hideMenu(); Game.startCreator('custom', () => { Game.menu(); }); } else if (a === 'settings') this.settingsMenu(() => { this.closePanels(); G.state = 'menu'; }); else if (a === 'controls') this.controlsMenu(() => { this.closePanels(); G.state = 'menu'; }); else if (a === 'credits') this.credits(false); else if (a === 'update') this.updatesMenu(); else if (a === 'cine') Cinema.gallery(false); else if (a === 'quit') { window.close(); } };
  },
  hideMenu() { this.menuOn = false; this.menuEl.classList.add('hidden'); },
  menuTick() { if (Math.random() < 0.02 && World.strike && G.state === 'menu') { } },
  updatesMenu() { // manual updater (desktop app only): check, download changed files, restart
    const U = window.velocityUpdater; const o = this.panelOpen('menu', `<div class="pbox"><h2>UPDATES</h2><p id="upd-ver" style="opacity:.8">${U ? 'Reading version…' : 'Updates are only available in the desktop app.'}</p><p id="upd-msg" style="min-height:3.2em;margin:14px 0"></p><div class="pbtns"><button data-a="check" ${U ? '' : 'disabled'}>Check for updates</button><button data-a="install" class="hidden">Download &amp; install</button><button data-a="restart" class="hidden">Restart game now</button><button data-a="reset" ${U ? '' : 'disabled'}>Reset to built-in version</button><button data-a="back">Back</button></div></div>`, 'dark');
    const $ = (id) => o.querySelector(id), msg = (t, bad) => { $('#upd-msg').textContent = t; $('#upd-msg').style.color = bad ? '#ff8a8a' : ''; }, show = (a, on) => o.querySelector(`[data-a=${a}]`).classList.toggle('hidden', !on), mb = (n) => (n / 1048576).toFixed(1) + ' MB';
    const ver = async () => { if (!U) return; const i = await U.info(); $('#upd-ver').textContent = `Installed: ${i.version} (${i.source === 'update' ? 'downloaded update' : 'built-in'})`; };
    ver(); if (U) U.onProgress((p) => msg(`Downloading ${p.name}… ${mb(p.got)} / ${mb(p.total)}`));
    let busy = false; o.onclick = async (e) => { const a = e.target.dataset.a; if (!a || e.target.disabled || (busy && a !== 'back')) return; Snd.sfx('ui');
      if (a === 'back') { this.closePanels(); G.state = 'menu'; return; }
      if (a === 'check') { busy = true; msg('Checking…'); show('install', false); const r = await U.check(); busy = false; if (r.error) msg(r.error, true); else if (r.needsInstall) msg(r.message, true); else if (r.available) { msg(`Update available: ${r.latest} (${mb(r.bytes)} to download: ${r.files.map((f) => f.name).join(', ')}).`); show('install', true); } else msg('You are up to date.'); }
      else if (a === 'install') { busy = true; msg('Downloading…'); const r = await U.apply(); busy = false; if (!r.ok) msg('Update failed: ' + r.error + '. Nothing was changed.', true); else { msg(r.message); show('install', false); if (!r.nothing) show('restart', true); ver(); } }
      else if (a === 'restart') { U.restart(); }
      else if (a === 'reset') { busy = true; await U.reset(); busy = false; msg('Downloaded update removed. Restart the game to use the built-in version.'); show('restart', true); ver(); }
    };
  },
  credits(ending) { Snd.music.set('credits', 0.8); const o = this.panelOpen('menu', `<div class="credits"><div class="roll"><h1>VELOCITY</h1><h2>AFTER THE STRIKE</h2><p>A game built end-to-end by an AI studio of one.</p><h3>DESIGN & PROGRAMMING</h3><p>Claude</p><h3>ENGINE</h3><p>Three.js · Electron · Web Audio</p><h3>MUSIC & SOUND</h3><p>Original synthesised music, voices and sound effects (procedural, CC0)</p><h3>CITY OF MERIDIAN</h3><p>Every building, street and storm generated procedurally</p><h3>THANK YOU FOR PLAYING</h3><button data-a="back">${ending ? 'Return to the city' : 'Back'}</button></div></div>`, 'dark'); G.state = ending ? 'cutscene' : 'menu'; o.onclick = (e) => { if (e.target.dataset.a === 'back') { this.closePanels(); Snd.music(ending ? 'city' : 'menu'); if (ending) { G.state = 'play'; Missions.afterCredits && Missions.afterCredits(); } else G.state = 'menu'; } }; },
  // ---------------- creator ----------------
  openCreator(kind, done) {
    this.hideMenu(); this.hudOn = false; this.hud.classList.add('hidden'); const isSuit = kind === 'suit'; const app = kind === 'custom' ? G.prog.app : G.prog.app; if (kind === 'suit') this.suitBackup = Object.assign({}, app); this.cKind = kind; this.cDone = done; this.cApp = app; this.cTab = 0;
    const COLS = ['#2b1a10', '#4a3020', '#7a5a30', '#c8a060', '#111111', '#8a3a1a', '#c8c8c8', '#b03a8a', '#3a6ab0', '#3aa070'], EYE = ['#5a3a1a', '#2a4a7a', '#3a6a3a', '#6a6a70', '#8a5a1a', '#2a2a2a'];
    const SW = ['#c8102e', '#ff5a1a', '#ffc61a', '#3aa070', '#1a6ab0', '#6a3ab0', '#e8e8e8', '#1a1a22', '#ff3a9a', '#3affd0', '#66ddff', '#ffaa22', '#8a0a1a', '#0a2a5a', '#ffffff', '#555566'];
    const T1 = [
      { name: 'IDENTITY', f: [['text', 'Name', 'name'], ['choice', 'Voice', 'voice', VOICE_NAMES]] }, { name: 'FACE', f: [['choice', 'Face shape', 'face', FACE_NAMES], ['swatch', 'Eye colour', 'eye', EYE], ['choice', 'Facial hair', 'facial', FACIAL_NAMES]] },
      { name: 'HAIR', f: [['choice', 'Hairstyle', 'hair', HAIR_STYLES], ['swatch', 'Hair colour', 'hairColor', COLS]] }, { name: 'BODY', f: [['skin', 'Skin tone', 'skin'], ['choice', 'Build', 'body', BODY_NAMES], ['range', 'Height', 'height']] },
      { name: 'CLOTHES', f: [['choice', 'Outfit', 'outfit', OUTFIT_NAMES], ['swatch', 'Top colour', 'outfitCol', ['#3f6aa0', '#a04040', '#4a8a5a', '#8a6a3a', '#6a4a8a', '#c9c9c9', '#2a2a2a', '#d0a030', '#4a9aaa']], ['swatch', 'Trousers', 'bottomCol', ['#2a2f3d', '#3a3a3a', '#4a3a2a', '#1a1a22', '#5a6a8a']]] } ];
    const T2 = [{ name: 'SUIT', f: [['text', 'Hero alias', 'alias'], ['choice', 'Suit design', 'suit', SUIT_NAMES], ['swatch', 'Primary colour', 'c1', SW], ['swatch', 'Secondary colour', 'c2', SW]] }, { name: 'EMBLEM', f: [['choice', 'Emblem', 'emblem', EMBLEM_NAMES], ['swatch', 'Emblem colour', 'emblemCol', SW]] }, { name: 'HEAD', f: [['choice', 'Mask', 'mask', MASK_NAMES], ['swatch', 'Eye glow', 'eyeGlow', SW]] }, { name: 'GEAR', f: [['choice', 'Boots', 'boots', BOOT_NAMES], ['swatch', 'Boot colour', 'bootsCol', SW], ['choice', 'Gloves', 'gloves', GLOVE_NAMES], ['swatch', 'Glove colour', 'glovesCol', SW]] }, { name: 'POWER FX', f: [['swatch', 'Lightning colour', 'lightning', SW], ['choice', 'Speed trail', 'trail', TRAIL_NAMES], ['choice', 'Run effect', 'runfx', RUNFX_NAMES]] }, { name: 'COSTUMES', f: [['costumes']] }];
    this.cTabs = isSuit ? T2 : T1; if (kind === 'custom') this.cTabs = T1.concat(T2); this.cSuit = isSuit || kind === 'custom'; this.rebuildPreview(); this.renderCreator(); Snd.music('calm');
  },
  rebuildPreview() { const pv = Game.preview; if (pv.h) { pv.scene.remove(pv.h.group); Char.disposeFigure(pv.h.group); } const h = pv.h = Char.build(this.cApp, { hero: this.cSuit && this.cKind !== 'custom' ? true : this.cKind === 'custom' ? this.cTab >= 5 : false, detail: true, real: true, civil: true }); pv.scene.add(h.group); h.group.rotation.y = pv.yaw; },
  renderCreator() {
    const tabs = this.cTabs, t = tabs[this.cTab], a = this.cApp; const hdr = `<div class="chead"><h2>${this.cSuit && this.cKind !== 'custom' ? 'SUIT DESIGN' : 'CHARACTER CREATOR'}</h2><div class="ctabs">${tabs.map((x, i) => `<button class="${i === this.cTab ? 'sel' : ''}" data-tab="${i}">${x.name}</button>`).join('')}</div></div>`;
    const fields = t.f.map((f, i) => { if (f[0] === 'text') return `<div class="fld"><label>${f[1]}</label><input data-i="${i}" data-k="${f[2]}" maxlength="18" value="${a[f[2]] || ''}"></div>`; if (f[0] === 'choice') return `<div class="fld"><label>${f[1]}</label><div class="chs"><button data-i="${i}" data-d="-1">◀</button><span>${f[3][a[f[2]] % f[3].length]}</span><button data-i="${i}" data-d="1">▶</button></div></div>`; if (f[0] === 'swatch') return `<div class="fld"><label>${f[1]}</label><div class="sws">${f[3].map((c) => `<i class="${a[f[2]] === c ? 'on' : ''}" style="background:${c}" data-i="${i}" data-c="${c}"></i>`).join('')}<input type="color" data-i="${i}" data-k="${f[2]}" value="${a[f[2]]}"></div></div>`; if (f[0] === 'skin') return `<div class="fld"><label>${f[1]}</label><div class="sws">${SKINS.map((c, j) => `<i class="${a.skin === j ? 'on' : ''}" style="background:${c}" data-i="${i}" data-s="${j}"></i>`).join('')}</div></div>`; if (f[0] === 'range') return `<div class="fld"><label>${f[1]}</label><input type="range" min="0" max="1" step="0.01" data-i="${i}" data-k="${f[2]}" value="${a[f[2]]}"></div>`; if (f[0] === 'costumes') return `<div class="fld"><label>Alternate costumes (${(G.prog.costumes || []).length}/6)</label><div class="chs"><button data-a="savecos">Save current as costume</button></div>${(G.prog.costumes || []).map((c, j) => `<div class="slot" data-cos="${j}"><b>${c.name}</b></div>`).join('')}</div>`; return ''; }).join('');
    this.ov.className = 'overlay creator'; this.ov.classList.remove('hidden'); this.ov.innerHTML = `<div class="cpanel">${hdr}<div class="cfields">${fields}</div><div class="cfoot"><button data-a="rand">Randomise</button><button class="play" data-a="done">${this.cKind === 'suit' ? 'CONFIRM SUIT' : this.cKind === 'custom' ? 'SAVE & BACK' : 'BEGIN'}</button>${this.cKind === 'suit' ? '<button data-a="cancel">Cancel</button>' : ''}</div></div><div class="chint">Drag to rotate the preview</div>`;
    G.state = 'creator'; const pv = Game.preview; const cp = this.ov;
    cp.onclick = (e) => { const g = e.target; if (g.dataset.tab !== undefined) { this.cTab = +g.dataset.tab; if (this.cKind === 'custom') this.rebuildPreview(); this.renderCreator(); return; } if (g.dataset.d) { const f = t.f[+g.dataset.i]; const n = f[3].length; a[f[2]] = ((a[f[2]] || 0) + +g.dataset.d + n) % n; Snd.sfx('ui', 0.4); this.rebuildPreview(); this.renderCreator(); return; } if (g.dataset.c) { const f = t.f[+g.dataset.i]; a[f[2]] = g.dataset.c; this.rebuildPreview(); this.renderCreator(); return; } if (g.dataset.s) { a.skin = +g.dataset.s; this.rebuildPreview(); this.renderCreator(); return; }
      if (g.dataset.cos !== undefined) { Object.assign(a, G.prog.costumes[+g.dataset.cos].app); this.rebuildPreview(); this.renderCreator(); return; } const act = g.dataset.a; if (act === 'savecos') { if ((G.prog.costumes || []).length < 6) { (G.prog.costumes = G.prog.costumes || []).push({ name: 'Costume ' + (G.prog.costumes.length + 1), app: { suit: a.suit, c1: a.c1, c2: a.c2, emblem: a.emblem, emblemCol: a.emblemCol, mask: a.mask, boots: a.boots, bootsCol: a.bootsCol, gloves: a.gloves, glovesCol: a.glovesCol, lightning: a.lightning, trail: a.trail, eyeGlow: a.eyeGlow, runfx: a.runfx } }); } this.renderCreator(); } else if (act === 'rand') { const R = randomNPCApp(); if (this.cSuit && this.cKind !== 'custom') { a.c1 = pick(SW); a.c2 = pick(SW); a.suit = rndi(0, 5); a.emblem = rndi(0, 9); a.mask = rndi(0, 5); a.lightning = pick(SW); a.eyeGlow = a.lightning; } else Object.assign(a, { skin: R.skin, body: R.body, height: R.height, hair: R.hair, hairColor: R.hairColor, eye: R.eye, facial: R.facial, face: R.face, outfit: R.outfit, outfitCol: R.outfitCol }); this.rebuildPreview(); this.renderCreator(); } else if (act === 'done') { this.finishCreator(true); } else if (act === 'cancel') { Object.assign(a, this.suitBackup); this.finishCreator(false); } };
    cp.oninput = (e) => { const g = e.target; if (!g.dataset.k) return; a[g.dataset.k] = g.type === 'range' ? +g.value : g.value; if (g.dataset.k !== 'name' && g.dataset.k !== 'alias') this.rebuildPreview(); };
    cp.onmousedown = (e) => { if (e.target === cp) { pv.drag = true; pv.lx = e.clientX; } }; cp.onmousemove = (e) => { if (pv.drag) { pv.yaw += (e.clientX - pv.lx) * 0.012; pv.lx = e.clientX; } }; window.onmouseup = () => { pv.drag = false; };
  },
  creatorTick() { },
  finishCreator(ok) { if (!this.cApp.name || !this.cApp.name.trim()) this.cApp.name = 'Alex Mercer'; if (!this.cApp.alias || !this.cApp.alias.trim()) this.cApp.alias = 'Velocity'; Settings.lastApp = this.cApp; this.ov.classList.add('hidden'); this.ov.innerHTML = ''; const pv = Game.preview; if (pv.h) { pv.scene.remove(pv.h.group); Char.disposeFigure(pv.h.group); pv.h = null; } const d = this.cDone; this.cDone = null; G.state = 'menu'; Player.rebuild && Player.rebuild(); d && d(ok); },
};
