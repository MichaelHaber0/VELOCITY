'use strict';
// ============================================================================
// STORY EXPANSION: 11 additional story missions woven between the original 15,
// new lieutenant bosses, and the post-game Velocity Trials boss gauntlet.
// ============================================================================
(function () {
  Object.assign(COL, { nina: '#ffb0e0', dray: '#e8a060', kid: '#9ff' });
  // ---- lieutenant bosses (reuse the eight boss move-sets with new stats / looks) ----
  const LT = (base, id, o) => { const b = BOSS_DEFS[base]; BOSS_DEFS[id] = Object.assign({}, b, o, { app: Object.assign({}, b.app, o.app || {}) }); };
  LT('overload', 'volt', { name: 'VOLT', title: 'Core Courier', hp: 520, scale: 1.15, col: '#ffd23a', speed: 5.8, app: { c1: '#3a3010', c2: '#ffd23a', mask: 3, lightning: '#ffe06a', eyeGlow: '#ffe06a', emblem: 0 } });
  LT('overload', 'pulse', { name: 'PULSE', title: 'Grid Breaker', hp: 640, scale: 1.2, col: '#7affc8', speed: 6, app: { c1: '#0a3a30', c2: '#7affc8', mask: 5, lightning: '#7affc8', eyeGlow: '#7affc8', emblem: 4 }, immune: ['lightning', 'storm'] });
  LT('frostbite', 'icicle', { name: 'ICICLE', title: 'Cold Chain Enforcer', hp: 560, scale: 1.05, col: '#cfeeff', app: { c1: '#223a50', c2: '#dff6ff', mask: 4, emblem: 4 } });
  LT('rupture', 'wrecker', { name: 'WRECKER', title: 'Dockyard Demolisher', hp: 700, scale: 1.45, col: '#ff8a3a', app: { c1: '#3a2010', c2: '#ff8a3a', mask: 4, emblem: 6 } });
  LT('mirage', 'echo', { name: 'ECHO', title: 'Voice of the Syndicate', hp: 520, col: '#ff9ae8', app: { c1: '#3a1a3a', c2: '#ff9ae8', mask: 1, emblem: 5 } });
  LT('deadlock', 'slipstream', { name: 'SLIPSTREAM', title: 'Rogue Racer', hp: 620, scale: 1.05, col: '#5aaaff', speed: 9, app: { c1: '#10243a', c2: '#5aaaff', mask: 3, lightning: '#8acaff', eyeGlow: '#8acaff', emblem: 3 } });
  LT('gravitas', 'hex', { name: 'HEX', title: 'Gravity Witch', hp: 760, scale: 1.3, col: '#ff6ae0', app: { c1: '#2a0a2a', c2: '#ff6ae0', mask: 2, lightning: '#ff8ae8', eyeGlow: '#ff8ae8', emblem: 7 } });
  Object.assign(NPC_APPS, { nina: { name: 'Nina Okafor', skin: 5, body: 0, height: 0.35, hair: 6, hairColor: '#120a06', outfit: 2, outfitCol: '#8a2a4a', bottomCol: '#1c1c24', facial: 0, face: 2 } });
  // ---- helpers ----
  const _dp = {};
  const DPt = (dist, n = 0) => { if (!_dp[dist]) { const l = []; for (let i = 1; i < NB - 1; i++) for (let j = 1; j < NB - 1; j++) if (districtOf(i, j) === dist) l.push([i, j]); _dp[dist] = l; } const l = _dp[dist]; const c = l[(n * 7 + 3) % l.length]; return GP(bc(c[0]) - 60, bc(c[1]) - 60); };
  const city = (time, wx, storm) => function () { if (G.interior) World.exitInterior(); G.noOutfit = false; Player.setHero(true, true); Missions.noChange = false; Missions.lockDoors = false; World.freezeTime = false; World.stormLock = !!storm; World.setTime(time); World.setWeather(wx, true); if (G.dimension !== 'city') World.setDimension('city'); };
  const cs = (list) => S.cut(typeof list === 'function' ? list : () => list);
  const ob = (() => { let last = ''; return (t, d) => { const k = t + d; if (k !== last) { last = k; UI.objective(t, d); } }; })();
  const site = (title, at, squad, useLabel, o = {}) => ({ text: title, desc: o.desc || 'Clear the guards, then secure the objective', enter() { this.p = at(); this.g = 's' + Math.random(); this.done = false; this.fin = false; this.item = null; G.waypoints = [{ pos: this.p, color: '#ffd23a' }]; this.spawned = false; }, update() { const d = Math.hypot(Player.pos.x - this.p.x, Player.pos.z - this.p.z); if (!this.spawned && d < 70) { this.spawned = true; for (const s of squad) for (let k = 0; k < (s[3] || 1); k++) { const q = this.p.clone().add(v3(s[1] + rnd(-4, 4), 0, s[2] + rnd(-4, 4))); q.y = groundHeight(q.x, q.z); Foes.spawn(s[0], q, { group: this.g, aware: true }); } UI.feed('Hostiles at the objective'); } if (this.spawned && !this.item && Foes.countAlive(this.g) === 0) { const self = this; this.item = addI({ pos: this.p.clone().add(v3(0, 1, 0)), label: useLabel, radius: 4, my: 2, onUse: (it) => { Interact.remove(it); FX.ring(self.p, 0x66ddff, 10, 0.6); if (o.onUse) o.onUse(self); self.fin = true; } }); G.waypoints = [{ pos: this.p, color: '#7fff7f' }]; ob(title, 'Interact with the objective'); } return this.fin; }, exit() { G.waypoints = []; Foes.clear(this.g); } });
  const rescue = (title, at, n, o = {}) => ({ text: title, desc: o.desc || 'Reach each civilian and pull them to safety', enter() { const b = this.base = at(); this.saved = 0; this.t = o.time || 0; this.fx = []; for (let i = 0; i < n; i++) { const p = freeSpot(b.clone().add(v3(rnd(-12, 12), 0, rnd(-12, 12))), 2.2); p.y = groundHeight(p.x, p.z); const c = NPCs.civilian(p, 'help', { tag: 'm' }); addI({ pos: p.clone().add(v3(0, 1, 0)), label: o.label || 'Rescue civilian', radius: 3, my: 2, onUse: (it) => { Interact.remove(it); c.mode = 'flee'; c.fleeFrom = b.clone(); c.flee = 8; c.locked = false; this.saved++; G.stats.saved = (G.stats.saved || 0) + 1; Prog.addXP(25, p.clone().add(v3(0, 2, 0))); UI.objective(title, this.saved + '/' + n + ' rescued'); } }); } if (o.fire) for (let i = 0; i < 4; i++) this.fx.push(FX.fireAt(b.clone().add(v3(rnd(-12, 12), 0, rnd(-12, 12))), 1.6)); G.waypoints = [{ pos: b, color: '#4ad8ff' }]; if (this.t) Missions.timerFn = () => Math.max(0, Math.ceil(this.t)) + 's'; }, update(dt) { if (this.t) { this.t -= dt; if (this.t <= 0) { Rep.add(-1, 'Civilians lost'); UI.toast('TOO SLOW', 'Not everyone made it out', 'bad'); return true; } } return this.saved >= n; }, exit() { Missions.timerFn = null; UI.timer(null); G.waypoints = []; this.fx.forEach((f) => (f.on = false)); NPCs.clearTag('m'); } });
  const hold = (title, at, secs, squads, o = {}) => ({ text: title, desc: o.desc || 'Stay inside the marked zone and hold out', enter() { this.p = at(); this.t = secs; this.g = 'h' + Math.random(); this.sp = 3; this.pulse = 0; G.waypoints = [{ pos: this.p, color: '#ffd23a' }]; }, update(dt) { const inz = Math.hypot(Player.pos.x - this.p.x, Player.pos.z - this.p.z) < (o.r || 30); if (inz) this.t -= dt; this.pulse -= dt; if (this.pulse <= 0) { this.pulse = 1.6; FX.ring(this.p, inz ? 0x66ff99 : 0xff5a4a, o.r || 30, 0.7); } this.sp -= dt; if (this.sp <= 0 && Foes.countAlive(this.g) < (o.max || 9)) { this.sp = o.every || 10; for (const s of pick(squads)) for (let k = 0; k < (s[1] || 1); k++) { const a = rnd(0, TAU), r = rnd(30, 42); const q = this.p.clone().add(v3(Math.cos(a) * r, 0, Math.sin(a) * r)); q.y = groundHeight(q.x, q.z); Foes.spawn(s[0], q, { group: this.g, aware: true }); } } ob(title, inz ? 'Hold the zone: ' + Math.ceil(this.t) + 's' : 'Return to the zone!'); return this.t <= 0; }, exit() { Foes.clear(this.g); G.waypoints = []; } });
  const clues = (title, pts, texts) => ({ text: title, desc: 'Scan each marked location (0/' + pts.length + ')', enter() { this.n = 0; const P = pts(); P.forEach((p, i) => { addI({ pos: p.clone().add(v3(0, 1, 0)), label: 'Scan evidence', radius: 3.5, my: 2, onUse: (it) => { Interact.remove(it); this.n++; G.waypoints = G.waypoints.filter((w) => w.pos !== p); FX.ring(p, 0x66ddff, 8, 0.6); UI.objective(title, 'Scan each marked location (' + this.n + '/' + P.length + ')'); UI.toast('CLUE FOUND', texts[i % texts.length], 'info'); Prog.addXP(30, p.clone().add(v3(0, 2, 0))); } }); }); G.waypoints = P.map((p) => ({ pos: p, color: '#ffd23a' })); }, update() { return this.n >= pts().length; }, exit() { G.waypoints = []; } });
  const raceStep = (name, kind, pts, limit) => ({ text: name, desc: 'Pass every ring before time runs out', enter() { this.fin = false; const self = this; this.r = { id: 'x' + Math.random().toString(36).slice(2), name, kind, pts: pts.map((p) => p.clone()), limit, onFinish() { self.fin = true; }, onFail() { UI.toast('RETRY', 'Restarting the run…', 'info'); Timers.after(1.5, () => { if (Missions.step === self && !self.fin) Races.start(self.r); }); } }; Races.start(this.r); }, update() { return this.fin; }, exit() { Races.stop(); } });
  const convoy = (title, at, n, speed, limit) => ({ text: title, desc: 'Ram, throw or wreck every target vehicle', enter() { const p = at(); this.cars = []; for (let i = 0; i < n; i++) this.cars.push(chaseCar(p.clone().add(v3((i - n / 2) * 24, 0, (i % 2) * 40 - 20)), speed + i * 2)); this.t = 0; }, update(dt) { this.t += dt; G.waypoints = this.cars.filter((c) => !c.thrown && c.wreck <= 0).map((c) => ({ pos: c.pos, color: '#ff5a4a' })); if (this.t > (limit || 150)) { this.cars.forEach((c) => (c.removed = true)); return true; } return this.cars.every((c) => c.thrown || c.wreck > 0 || c.hp <= 0); }, exit() { this.cars.forEach((c) => { c.persistent = false; c.mode = 'normal'; }); G.waypoints = []; } });
  const loopPts = (cx, cz, r, k) => { const a = []; for (let i = 0; i <= k; i++) { const t = (i % k) / k * TAU; a.push(GP(Math.round((cx + Math.cos(t) * r) / 120) * 120, Math.round((cz + Math.sin(t) * r) / 120) * 120)); } return a; };
  const stmt = (flagKey, title, opts) => ({ text: title, quiet: true, enter() { this.fin = false; UI.choice(title, opts.map((o) => ({ label: o[0], desc: o[1] })), (i) => { G.prog.choices[flagKey] = i; const o = opts[i]; if (o[2]) o[2](); this.fin = true; G.state = 'play'; }); }, update() { return this.fin; } });
  const def = (afterTitle, d) => { const i = Missions.defs.findIndex((x) => x.title === afterTitle); if (i < 0) { Missions.defs.push(d); return; } Missions.defs.splice(i + 1, 0, d); };
  const lt = (id, at, o = {}) => S.boss(id, at, Object.assign({ desc: 'A lieutenant of the syndicate — study the telegraphs.' }, o));

  // ===== A1 — after "A Hero Is Born" =====
  def('A Hero Is Born', { title: 'Rookie Season', desc: 'Three districts, three crises. Meridian is watching the new hero.', xp: 480, rep: 6, news: ['THE BLUR KEEPS SHOWING UP', 'Citizens in three districts report the same red streak stopping crimes within minutes of each other.'], setup: city(16, 0),
    steps() { return [
      cs(() => [say('Det. Maya Torres', '(radio) "Okay, hero. Three calls, three districts, all at once. Think of it as an audition."', COL.maya), say('Marcus Reed', '(radio) "Cross says your stamina will keep up — barely. Stay hydrated. I mean it."', COL.marcus)]),
      waves('Old Meridian: break up the protection racket', [[['thug', 0, 0, 4]], [['thug', 0, 0, 3], ['gangster', 8, 6, 2]]], { at: () => DPt('old', 1) }),
      rescue('Foundry Row: warehouse fire', () => DPt('industrial', 2), 5, { fire: true, time: 100, desc: 'Get everyone out before the roof comes down' }),
      waves('Harbor: stop the dock ambush', [[['gangster', 0, 0, 4]], [['merc', 0, 0, 2], ['gangster', 8, 6, 2]]], { at: () => DPt('harbor', 1) }),
      cs(() => [say('Nina Okafor', '"Excuse me! Nina Okafor, Meridian Ledger — is that really you? Who are you? Why are you doing this?"', COL.nina)]),
      stmt('a1', 'HOW DO YOU ANSWER?', [['"Someone who can help."', 'Humble and warm. Citizens warm to you.', () => Rep.add(2, 'Good press')], ['"Ask the police."', 'Mysterious. The press digs deeper.', () => { }], ['"I\'m the one who got hit by the lightning."', 'Honest, and a little reckless.', () => { Rep.add(1); G.prog.trust = clamp(G.prog.trust - 2, 0, 100); }]]),
      waves('Downtown: the crew regroups', [[['thug', 0, 0, 5]], [['enhanced', 0, 0, 1], ['thug', 6, 6, 2]]], { at: () => DPt('downtown', 2) }),
      cs(() => [say('Det. Maya Torres', '(radio) "That\'s three out of three. The mayor wants to meet the Blur. Don\'t worry — I told her you\'re shy."', COL.maya), say(ALIAS(), '"Tell her I\'m busy."', COL.player)])
    ]; } });

  // ===== A2 — The Courier War =====
  def('Rookie Season', { title: 'The Courier War', desc: 'Stolen Horizon cores are moving by drone and van. Cut the supply line.', xp: 560, rep: 4, news: ['SUPPLY LINE SEVERED', 'A drone-courier network moving stolen power cores was dismantled overnight.'], setup: city(11, 0),
    steps() { return [
      cs(() => [say('Marcus Reed', '(radio) "I\'ve tracked the stolen cores. They\'re being moved by drone relay and delivery vans. If you\'re fast enough to catch the relay — we can trace it home."', COL.marcus), say(ALIAS(), '"Fast enough is kind of my thing."', COL.player)]),
      raceStep('Catch the drone relay', 'Pursuit', loopPts(0, 0, 360, 6), 56),
      waves('Shoot down the courier drones', [[['drone', 0, 0, 5]], [['drone', 0, 0, 4], ['gangster', 10, 8, 3]]], { at: () => DPt('downtown', 4) }),
      convoy('Stop the courier vans', () => PO('plaza', 0, 30), 3, 28, 150),
      S.goto(() => DPt('harbor', 3), 'Follow the trail to the depot', { r: 30, desc: 'Harbor District depot' }),
      cs(() => [say('Volt', '"Courier. Collector. Customer service. I handle it all — and I do not take returns."', '#ffd23a'), say(ALIAS(), '"Then I\'ll leave a complaint."', COL.player)]),
      lt('volt', () => DPt('harbor', 3), { desc: 'Volt is conductive — avoid pooled water and use melee when he\'s charged.' }),
      cs(() => [say('Marcus Reed', '(radio) "The depot ledger names a buyer: Dray. Runs a crew called the Halcyons. I\'ll start digging."', COL.marcus)])
    ]; } });

  // ===== A3 — Blackout (after City Under Siege) =====
  def('City Under Siege', { title: 'Blackout', desc: 'Overload\'s cores power a crew that\'s about to black out the city. Shut them down.', xp: 700, rep: 5, news: ['POWER RESTORED TO FOUNDRY ROW', 'The Halcyon crew\'s stolen generators were seized by a masked hero.'], setup: city(22, 1),
    steps() { return [
      cs(() => [say('Dr. Elena Cross', '"Those cores aren\'t stable. If they\'re wired into the grid, one bad surge and half the city goes dark."', COL.cross), say('Det. Maya Torres', '(radio) "A man named Dray is bragging about it on the crew\'s radio. Four generators, four crews. I can\'t send my people in there."', COL.maya)]),
      site('Foundry generator (1/4)', () => DPt('industrial', 0), [['thug', 0, 0, 3], ['gangster', 8, 4, 2]], 'Overload the generator'),
      site('Foundry generator (2/4)', () => DPt('industrial', 3), [['gangster', 0, 0, 3], ['merc', 8, 4, 1]], 'Overload the generator'),
      site('Foundry generator (3/4)', () => DPt('industrial', 5), [['merc', 0, 0, 2], ['shield', 8, 4, 1], ['gangster', -6, 3, 2]], 'Overload the generator'),
      site('Foundry generator (4/4)', () => DPt('industrial', 7), [['shield', 0, 0, 2], ['merc', 8, 4, 2], ['enhanced', -8, 3, 1]], 'Overload the generator'),
      hold('Defend the substation while Marcus reroutes power', () => PO('substation', 0, 6), 50, [[['drone', 4]], [['gangster', 4]], [['merc', 2], ['thug', 2]]], { r: 32, every: 8 }),
      cs(() => [say('Pulse', '"You flipped my switches. Do you know how long I\'ve waited for the lights to go out?"', '#7affc8'), say(ALIAS(), '"Dark is overrated."', COL.player)]),
      lt('pulse', () => PO('substation', 0, 6), { desc: 'Pulse emits arcing waves — time your dodges between discharges.' }),
      cs(() => [say('Marcus Reed', '(radio) "Grid\'s stable. Meridian says thanks — and I say don\'t do that to me again."', COL.marcus)])
    ]; } });

  // ===== A4 — Press Conference (after The Man in Violet) =====
  def('The Man in Violet', { title: 'Press Conference', desc: 'A rally at Founders Plaza becomes a hostage crisis. The Halcyons want a spotlight.', xp: 820, rep: 5, news: ['HOSTAGES FREED AT FOUNDERS PLAZA', 'Echo, the Halcyons\' spokesperson, was apprehended after a plaza standoff.'], setup: city(13, 0),
    steps() { return [
      cs(() => [say('Nina Okafor', '(phone) "It\'s Nina. I got your number from a pigeon. Founders Plaza — masked gunmen took the mayor\'s rally. They\'re streaming it."', COL.nina), say('Det. Maya Torres', '(radio) "Confirmed. Nobody gets in or out. ' + ALIAS() + ' — hostages first."', COL.maya)]),
      S.goto(() => PO('plaza', 0, 50), 'Reach Founders Plaza', { r: 40 }),
      waves('Neutralise the hostage-takers', [[['thug', 0, 0, 4], ['gangster', 10, 4, 3]], [['merc', 0, 0, 3], ['shield', 8, 4, 2]]], { at: () => PO('plaza', 0, 0) }),
      rescue('Free the hostages', () => PO('plaza', 0, 0), 6, { desc: 'Pull each hostage out of the crossfire' }),
      cs(() => [say('Echo', '(from the stage) "Meridian! Your hero is late — but let\'s give them a round of applause. Tell them how fast the truth is, hero."', '#ff9ae8'), say(ALIAS(), '"Fast enough."', COL.player)]),
      lt('echo', () => PO('plaza', 0, 0), { desc: 'Echo creates decoys. Hit the real one — it casts the shadow.' }),
      stmt('a4', 'THE CAMERAS ARE ROLLING', [['"The city is safe. Go home."', 'Calm and steady.', () => Rep.add(3, 'Spoke to the city')], ['"Horizon built this. Ask Vale."', 'Confrontational — it will stir things up.', () => { G.prog.trust = clamp(G.prog.trust - 3, 0, 100); Rep.add(1); }], ['Say nothing and vanish.', 'The mystery grows.', () => { }]]),
      cs(() => [say('Nina Okafor', '"Off the record? That was the best thing I\'ve ever filmed. On the record — I\'m going to need a better name than ‘the Blur’."', COL.nina)])
    ]; } });

  // ===== A5 — Smuggler's Tide (after Breaking Point) =====
  def('Breaking Point', { title: 'Smuggler\'s Tide', desc: 'The Halcyons are shipping stolen tech out of the docks tonight.', xp: 940, rep: 4, news: ['DOCKSIDE RAID', 'Stolen Horizon equipment recovered after a night-time clash at the Meridian docks.'], setup: city(23, 1),
    steps() { return [
      cs(() => [say('Marcus Reed', '(radio) "Manifest says a freighter leaves at midnight. The crates aren\'t machinery — they\'re cores. Thousands of them."', COL.marcus), say('Det. Maya Torres', '(radio) "Dray is on that ship. He\'s been a ghost for years. Don\'t let him sail."', COL.maya)]),
      S.goto(() => PO('docks', 0, 40), 'Reach the dock gates', { r: 40 }),
      waves('Clear the container yard', [[['gangster', 0, 0, 4], ['thug', 8, 4, 3]], [['merc', 0, 0, 3], ['scientist', 10, 4, 2]], [['shield', 0, 0, 2], ['merc', 8, 4, 2], ['enhanced', -8, 4, 1]]], { at: () => PO('docks', 0, 0) }),
      clues('Find the shipping manifest', () => [PO('docks', 30, 10), PO('docks', -30, -10), PO('docks', 0, -35)], ['Crate labelled in Horizon\'s typeface.', 'A chain of custody ending in a foundation account.', 'Dray\'s signature on the bill of lading.']),
      convoy('Stop the loader trucks', () => PO('docks', 0, 60), 3, 26, 140),
      cs(() => [say('Wrecker', '"Dray pays me to break things. Right now, that\'s you."', '#ff8a3a')]),
      lt('wrecker', () => PO('docks', 0, 0), { desc: 'Wrecker slams the ground — jump the shockwaves and punish the recovery.' }),
      rescue('Free the trapped dockworkers', () => PO('docks', 30, 0), 4, { fire: true, time: 80 }),
      cs(() => [say('Dray', '(radio) "Clever. You\'re not the first hero I\'ve buried, you know. You\'re just the fastest."', COL.dray), say(ALIAS(), '"Then I\'ll see you before you finish that sentence."', COL.player)])
    ]; } });

  // ===== A6 — Cold Case (after Fractured Time) =====
  def('Fractured Time', { title: 'Cold Case', desc: 'Maya has a case file she never closed. Time to open it.', xp: 1000, rep: 4, news: ['FIFTEEN-YEAR-OLD CASE REOPENED', 'Evidence from a cold case implicates the Halcyon syndicate\'s founder.'], setup: city(18, 0),
    steps() { return [
      cs(() => [say('Det. Maya Torres', '"Fifteen years ago my brother vanished near the old foundry. Dray\'s crew did it — I know it. Now I have a hero who can run a lead down in an afternoon."', COL.maya), say(ALIAS(), '"Where do we start?"', COL.player), say('Det. Maya Torres', '"Four places. He kept ledgers. Be careful — people still protect them."', COL.maya)]),
      clues('Gather evidence across the city', () => [DPt('old', 2), DPt('heights', 1), DPt('park', 3), DPt('downtown', 5)], ['A ledger page, ink faded but legible.', 'A photograph from the foundry — five people, one circled.', 'A key to a locker that no longer exists.', 'A note in Dray\'s handwriting: "Keep the girl quiet."']),
      waves('Ambush: someone tipped them off', [[['thug', 0, 0, 5], ['gangster', 8, 4, 3]], [['merc', 0, 0, 3], ['enhanced', 8, 4, 1]]], { at: () => DPt('old', 2) }),
      cs(() => [say('Icicle', '"Maya Torres. You came all this way for answers? I\'m the answer."', '#cfeeff'), say('Det. Maya Torres', '(radio) "He\'s one of Dray\'s old crew. He knows. Take him alive."', COL.maya)]),
      lt('icicle', () => DPt('old', 2), { desc: 'Icicle freezes the ground — keep moving and strike between dashes.' }),
      cs(() => [say('Icicle', '"Your brother was an accident, detective. Dray wasn\'t even there. You\'re chasing the wrong man."', '#cfeeff'), say('Det. Maya Torres', '"…Then who?"', COL.maya)])
    ]; } });

  // ===== A7 — Safehouses (after The Betrayal) =====
  def('The Betrayal', { title: 'Safehouses', desc: 'Strike teams are hunting the rest of the Warehouse crew. Reach them first.', xp: 1100, rep: 4, news: ['NEXUS CREW SAFE', 'Three secret safehouses were attacked simultaneously. All residents were evacuated.'], setup: city(2, 1),
    steps() { return [
      cs(() => [say('Marcus Reed', '(radio, panting) "They\'re at the safehouses — Cross\'s old team. Three locations. I can reach one. You have to get the other two."', COL.marcus), say('Det. Maya Torres', '(radio) "I\'ll take Marcus. Run, ' + ALIAS() + '."', COL.maya)]),
      site('Safehouse Alpha', () => DPt('old', 5), [['merc', 0, 0, 3], ['gangster', 8, 4, 2]], 'Open the safehouse door'),
      rescue('Evacuate Alpha\'s residents', () => DPt('old', 5), 3, { time: 70, desc: 'Strike team inbound — move fast' }),
      site('Safehouse Bravo', () => DPt('heights', 4), [['shield', 0, 0, 2], ['merc', 8, 4, 2]], 'Open the safehouse door'),
      rescue('Evacuate Bravo\'s residents', () => DPt('heights', 4), 3, { time: 70 }),
      cs(() => [say('Hex', '"The gravity of a situation, hero. It pulls everything down."', '#ff6ae0'), say(ALIAS(), '"Not everything."', COL.player)]),
      lt('hex', () => DPt('heights', 4), { desc: 'Hex creates gravity wells. Keep your distance from the dark spheres.' }),
      cs(() => [say('Marcus Reed', '(radio) "Everyone\'s out. All of them. Cross\'s team is safe. Come home."', COL.marcus)])
    ]; } });

  // ===== A8 — Grand Prix (after The Speedster War) =====
  def('The Speedster War', { title: 'Grand Prix', desc: 'An underground race decides who runs the Velocity Field. Win it.', xp: 1200, rep: 5, news: ['UNDERGROUND SPEEDSTER RACE', 'A high-speed street race tore across Meridian before dawn. The winner was a masked hero.'], setup: city(4.5, 0),
    steps() { return [
      cs(() => [say('Slipstream', '(broadcast) "Meridian. I\'m calling it. The Grand Prix. Three legs, one winner. The loser stays out of the Field for good. Hero — you in?"', '#5aaaff'), say(ALIAS(), '"I\'m in."', COL.player)]),
      raceStep('Leg 1: Downtown Dash', 'Street Race', loopPts(0, 0, 480, 6), 60),
      raceStep('Leg 2: Harbor Sprint', 'Street Race', [GP(1080, 1200), GP(840, 1320), GP(600, 1200), GP(360, 1320), GP(120, 1200)], 52),
      waves('Rivals attack between legs', [[['speedster', 0, 0, 2]], [['speedster', 0, 0, 2], ['enhanced', 8, 4, 1]]], { at: () => DPt('downtown', 6) }),
      raceStep('Leg 3: The Old Meridian Circuit', 'Time Trial', [GP(-840, 480), GP(-840, 840), GP(-480, 840), GP(-480, 480), GP(-840, 480)], 44),
      cs(() => [say('Slipstream', '"Not bad. Not good enough, though. Let\'s settle it properly."', '#5aaaff')]),
      lt('slipstream', () => DPt('old', 6), { desc: 'Slipstream blinks and dashes. Stay close and counter his dashes.' }),
      cs(() => [say('Slipstream', '"…Fast. Really fast. The Field is yours, for now."', '#5aaaff')])
    ]; } });

  // ===== A9 — Echoes of Tomorrow (after The Last Tomorrow) =====
  def('The Last Tomorrow', { title: 'Echoes of Tomorrow', desc: 'Fragments of the dead future leak into the present. Seal them.', xp: 1300, rep: 4, news: ['TIME-LIKE ANOMALIES REPORTED', 'Residents describe sudden bursts of ruined streets and silent skies before the city snaps back to normal.'], setup: city(19, 2, true),
    steps() { return [
      cs(() => [say('Dr. Elena Cross', '"The Null\'s future is bleeding into our timeline. Small tears — echoes. Each one will spawn the same kind of horrors you saw there."', COL.cross), say(ALIAS(), '"How many?"', COL.player), say('Dr. Elena Cross', '"Three. Maybe four. I\'ll mark them."', COL.cross)]),
      site('Seal the first tear', () => DPt('downtown', 7), [['speedster', 0, 0, 2], ['enhanced', 8, 4, 1]], 'Seal the tear', { desc: 'Break the hostile echo to reach the tear' }),
      site('Seal the second tear', () => DPt('harbor', 5), [['enhanced', 0, 0, 2], ['merc', 8, 4, 2], ['speedster', -8, 4, 1]], 'Seal the tear'),
      site('Seal the third tear', () => DPt('heights', 6), [['speedster', 0, 0, 2], ['enhanced', 8, 4, 2], ['shield', -8, 4, 2]], 'Seal the tear'),
      hold('Hold the line against the Echo surge', () => PO('overlook', 0, 0), 55, [[['speedster', 2], ['drone', 2]], [['enhanced', 2], ['merc', 2]]], { r: 34, every: 9 }),
      cs(() => [say('Pulse', '"The future wants the lights off, hero. It always has."', '#7affc8')]),
      lt('pulse', () => PO('overlook', 0, 0), { hpMul: 1.15, desc: 'He\'s stronger than when you last met — and so are you.' }),
      cs(() => [say('Dr. Elena Cross', '"The tears are sealed. For now. The Architect is rewriting something bigger."', COL.cross)])
    ]; } });

  // ===== A10 — Pressure Points (after Into the Velocity Field) =====
  def('Into the Velocity Field', { title: 'Pressure Points', desc: 'The Architect\'s influence is breaking the city\'s infrastructure. Reinforce the pressure points.', xp: 1450, rep: 4, news: ['INFRASTRUCTURE CRISIS AVERTED', 'Four city-wide systems were stabilised during a storm by Meridian\'s fastest responder.'], setup: city(21, 1, true),
    steps() { return [
      cs(() => [say('Marcus Reed', '(radio) "The Architect\'s pushing on the weakest points of the city: water, power, bridges, the monorail. Four sites. Stabilise each or the whole thing cascades."', COL.marcus)]),
      site('Water main', () => DPt('old', 8), [['merc', 0, 0, 3], ['scientist', 8, 4, 2]], 'Stabilise the pressure valve'),
      site('Power relay', () => DPt('industrial', 9), [['shield', 0, 0, 2], ['merc', 8, 4, 2], ['drone', -8, 4, 3]], 'Stabilise the relay'),
      site('Bridge anchor', () => PO('bridge', 0, 30), [['enhanced', 0, 0, 2], ['merc', 8, 4, 2], ['speedster', -8, 4, 1]], 'Reinforce the anchor'),
      site('Monorail junction', () => DPt('downtown', 9), [['enhanced', 0, 0, 2], ['shield', 8, 4, 2], ['scientist', -8, 4, 2]], 'Stabilise the junction'),
      hold('Hold the cascade while Marcus rebalances the grid', () => PO('plaza', 0, 0), 60, [[['speedster', 2], ['enhanced', 1]], [['merc', 3], ['drone', 3]]], { r: 34, every: 9, max: 10 }),
      cs(() => [say('Wrecker', '"Dray pays double for a hero\'s head now. Hold still."', '#ff8a3a')]),
      lt('wrecker', () => PO('plaza', 0, 0), { hpMul: 1.3, desc: 'Wrecker is back and angrier. Same pattern — more of it.' }),
      cs(() => [say('Dr. Elena Cross', '"All four systems are stable. You\'ve bought us time. Use it."', COL.cross)])
    ]; } });

  // ===== A11 — Eve of the Storm (before The Architect) =====
  def('Pressure Points', { title: 'Eve of the Storm', desc: 'The last night before the Architect makes his move. Evacuate, defend, and rematch the syndicate\'s best.', xp: 1600, rep: 5, news: ['CITY EVACUATION', 'Meridian\'s districts were evacuated overnight as an unprecedented storm formed above Horizon Dynamics.'], setup: city(0.5, 1, true),
    steps() { return [
      cs(() => [say('Det. Maya Torres', '(radio) "Evacuation order is in. Sixty thousand people. Half of them don\'t believe me."', COL.maya), say('Marcus Reed', '(radio) "The storm is stacking over Horizon. Whatever the Architect wants, it happens tonight."', COL.marcus), say('Dr. Elena Cross', '"We\'ll get as many out as we can. ' + ALIAS() + ' — we need you everywhere."', COL.cross)]),
      rescue('Evacuate Old Meridian', () => DPt('old', 10), 5, { time: 90, fire: true }),
      rescue('Evacuate the Harbor', () => DPt('harbor', 9), 5, { time: 90 }),
      waves('Clear the Halcyons from the evacuation route', [[['merc', 0, 0, 3], ['gangster', 8, 4, 3]], [['shield', 0, 0, 2], ['enhanced', 8, 4, 2]], [['speedster', 0, 0, 2], ['enhanced', 8, 4, 1], ['merc', -8, 4, 2]]], { at: () => PO('plaza', 0, 40) }),
      hold('Defend the Warehouse while the last convoy leaves', () => PO('nexus', 0, 30), 70, [[['merc', 3], ['gangster', 3]], [['enhanced', 2], ['shield', 2]], [['speedster', 2], ['drone', 3]]], { r: 34, every: 8, max: 11 }),
      cs(() => [say('Dray', '(radio) "I told you. Everyone gets buried eventually. Tonight it\'s you."', COL.dray), say(ALIAS(), '"Show yourself."', COL.player)]),
      lt('volt', () => PO('nexus', 0, 30), { hpMul: 1.3, desc: 'Volt returns with a stolen reactor core in his chest.' }),
      lt('icicle', () => PO('nexus', 0, 30), { hpMul: 1.3, desc: 'Icicle is back — freeze the field, then strike.' }),
      cs(() => [say('Dray', '(radio, static) "…Fine. Run, then. The Architect won\'t care about me or you."', COL.dray), say('Dr. Elena Cross', '"It\'s time. The Engine is awake. Go."', COL.cross)])
    ]; } });

  // ================================================================
  // Post-game: THE VELOCITY TRIALS — all eight bosses back-to-back
  // ================================================================
  const Trials = window.Trials = {
    active: false, i: 0, ids: ['overload', 'frostbite', 'gravitas', 'mirage', 'rupture', 'deadlock', 'null', 'architect'], off: null, wait: 0, item: null, best: 0,
    start() { if (this.active) return; this.active = true; this.i = -1; this.wait = 4; Missions.noChange = true; Missions.trialsOn = true; Crimes.clear(); UI.showBanner('VELOCITY TRIALS', 'EIGHT FIGHTS. NO MERCY.', 3200); if (!this.off) this.off = Bus.on('bossDown', () => { if (this.active) { this.wait = 4; Prog.addXP(300 + this.i * 100, Player.pos.clone().add(v3(0, 2, 0))); Player.hp = Math.min(Player.maxHp, Player.hp + Player.maxHp * 0.5); UI.toast('TRIAL CLEARED', (this.i + 1) + ' / ' + this.ids.length, 'good'); } }); },
    stop() { this.active = false; Missions.noChange = false; Missions.trialsOn = false; Bosses.clear(); G.waypoints = []; if (Missions.postgame) Missions.enterOpen(); },
    update(dt) {
      if (!this.active) return; if (G.state !== 'play') return; if (Player.downed || G.interior) return;
      if (this.wait <= 0 && this.i >= 0 && (!Bosses.cur || Bosses.cur.removed)) { this.i--; this.wait = 3; }
      if (this.wait > 0) { this.wait -= dt; ob('VELOCITY TRIALS', 'Next trial in ' + Math.ceil(this.wait) + 's'); if (this.wait <= 0) { this.i++; if (this.i >= this.ids.length) { this.finish(); return; } const id = this.ids[this.i]; const p = PO('plaza', 0, 30); Player.teleport(p.clone().add(v3(0, 1, 40)), Math.PI); Bosses.spawn(id, p, { hpMul: 1.15 + this.i * 0.04 }); ob('TRIAL ' + (this.i + 1) + ': ' + BOSS_DEFS[id].name, BOSS_DEFS[id].title); G.waypoints = [{ pos: p, color: '#ff3a3a' }]; } }
    },
    finish() { this.active = false; Missions.noChange = false; Missions.trialsOn = false; G.prog.trialsDone = (G.prog.trialsDone || 0) + 1; G.prog.sp += 3; Prog.addXP(2500); UI.toast('TRIALS COMPLETE', 'The Velocity Trials are yours. +3 skill points', 'good'); News.push('VELOCITY TRIALS CONQUERED', 'The city\'s fastest hero has defeated every enhanced criminal in a row.'); UI.showBanner('VELOCITY MASTER', 'ALL TRIALS CLEARED', 4500); Missions.enterOpen(); },
  };
  const _upd = Missions.update.bind(Missions); Missions.update = function (dt, raw) { _upd(dt, raw); Trials.update(dt); };
  // the entrance: a console on the Warehouse roof overlook, available after the campaign
  let trialItem = null;
  const _enterOpen = Missions.enterOpen.bind(Missions); Missions.enterOpen = function () { _enterOpen(); if (!trialItem && World.pois && World.pois.overlook) { const p = World.pois.overlook.pos.clone().add(v3(6, 1, 0)); trialItem = Interact.add({ pos: p, label: 'Begin the Velocity Trials', radius: 5, tag: 'trial', my: 2, enabled: () => Missions.postgame && !Trials.active && !G.interior && G.dimension === 'city' && !Cut.active, onUse: () => Trials.start() }); trialItem.marker = Interact.beacon(p, 0xff7a3a); G.scene.add(trialItem.marker); } };
  const _reset = Missions.reset.bind(Missions); Missions.reset = function () { if (Trials.active) { Trials.active = false; Missions.noChange = false; Missions.trialsOn = false; } _reset(); };
})();
