'use strict';
// ============================================================================
// PROGRESSION: XP, levels, skill trees, abilities, save/load
// ============================================================================
const ABILITIES = [
  { id: 'wallrun', name: 'Wall Run', key: 'sprint', desc: 'Sprint into walls to run up them.' },
  { id: 'waterrun', name: 'Water Running', key: 'sprint', desc: 'Run across water at speed.' },
  { id: 'vision', name: 'Speed Vision', key: 'vision', desc: 'Slow time and see attacks coming. Catch bullets.' },
  { id: 'lightning', name: 'Lightning Throw', key: 'lightning', desc: 'Hurl chain lightning at enemies.' },
  { id: 'healing', name: 'Rapid Healing', key: 'heal', desc: 'Hold still to regenerate.' },
  { id: 'speedpunch', name: 'Speed Punch', key: 'rmb', desc: 'Right-click at speed for a devastating dash strike.' },
  { id: 'phase', name: 'Phasing', key: 'phase', desc: 'Become intangible; pass through walls and attacks.' },
  { id: 'storm', name: 'Lightning Storm', key: 'storm', desc: 'Call down lightning on everything nearby.' },
  { id: 'clones', name: 'Speed Clones', key: 'clones', desc: 'Leave afterimage clones that fight for you.' },
  { id: 'disarm', name: 'Instant Disarm', key: 'disarm', desc: 'Strip weapons from every armed enemy in range.' },
  { id: 'tornado', name: 'Tornado', key: 'tornado', desc: 'Run in circles to spawn a tornado.' },
  { id: 'mirage', name: 'Speed Mirage', key: 'mirage', desc: 'Strike many targets in one blur.' },
  { id: 'rewind', name: 'Time Reversal', key: 'time', desc: 'Rewind yourself a few seconds.' },
  { id: 'boom', name: 'Sonic Boom', key: 'boom', desc: 'Burst the sound barrier: a shockwave that scales with your speed. (Unlocks at level 4)' },
  { id: 'flash', name: 'Flash Step', key: 'flash', desc: 'Blink forward in an afterimage streak, striking everything on the way. (Level 7)' },
  { id: 'vortex', name: 'Vortex Pull', key: 'vortex', desc: 'Whip up a vacuum that drags enemies to you and stuns them. (Level 10)' },
  { id: 'trail', name: 'Friction Fire', key: 'trail', desc: 'Run hot: leave a trail of flame that burns enemies. (Level 13)' },
  { id: 'temporal', name: 'Temporal Travel', key: 'temporal', desc: 'Cross into other times and dimensions.' },
];
const SKILLS = {
  velocity: { name: 'VELOCITY', color: '#ffd23a', nodes: [
    ['v1', 'Quick Start', '+6% top speed', 1], ['v2', 'Burst Acceleration', '+30% acceleration', 1], ['v3', 'Hard Brake', '+35% braking power', 1], ['v4', 'Efficient Stride', '-20% energy cost of powers', 2],
    ['v5', 'Sure Footing', 'Much tighter grip when turning at speed', 2], ['v6', 'Overdrive', '+8% top speed', 3], ['v7', 'Terminal Velocity', '+10% top speed', 4] ] },
  combat: { name: 'COMBAT', color: '#ff5a4a', nodes: [
    ['c1', 'Heavy Hands', '+15% melee damage', 1], ['c2', 'Chain Strikes', 'Combos extend to five hits', 1], ['c3', 'Quick Roll', 'Dodge recovers faster', 1], ['c4', 'Counter Master', 'Counters hit harder and daze', 2],
    ['c5', 'Finisher Vigor', 'Takedowns heal more', 2], ['c6', 'Iron Will', '+25 max health, -10% damage taken', 3], ['c7', 'Momentum Breaker', 'Speed punch damage scales higher', 4] ] },
  lightning: { name: 'LIGHTNING', color: '#5ad0ff', nodes: [
    ['l1', 'Charged Fists', '+20% lightning damage', 1], ['l2', 'Chain Lightning', 'Lightning arcs to four targets', 1], ['l3', 'Voltaic Reach', 'Lightning storm covers more ground', 1], ['l4', 'Tornado Surge', 'Tornadoes hit harder', 2],
    ['l5', 'Conductive', '-25% energy cost', 2], ['l6', 'Static Field', 'Sparks surround you at speed', 3], ['l7', 'Thunder God', '+30% lightning, faster energy regen', 4] ] },
  temporal: { name: 'TEMPORAL', color: '#c78aff', nodes: [
    ['t1', 'Bullet Time', 'Speed Vision slows time further', 1], ['t2', 'Clone Army', '5 clones that last longer', 1], ['t3', 'Phase Mastery', 'Phasing lasts longer', 1], ['t4', 'Deep Rewind', 'Rewind 8 seconds', 2],
    ['t5', 'Mirage Swarm', 'Mirage strikes 10 targets', 2], ['t6', 'Perfect Counter', 'Perfect dodge window and counter last longer', 3], ['t7', 'Time Dilation', 'Cooldowns reduced 35%', 4] ] },
};
const Prog = {
  blank() { return { v: 1, app: Object.assign({}, DEFAULT_APP), level: 1, xp: 0, sp: 0, tier: 0, skills: {}, abilities: {}, mission: 0, step: 0, done: [], rep: 0, trust: 10, stats: {}, collected: {}, newsLog: [], flags: {}, choices: {}, ending: null, postSpeed: 0, playtime: 0, hour: 19.5, ng: 0, crimesDone: 0, costumes: [], kills: 0, created: false, seen: {}, bossesDown: {}, activities: {}, bestTimes: {} }; },
  need(l) { return Math.round(90 + l * 70 + l * l * 6); },
  addXP(n, pos) {
    const p = G.prog; if (!p || !n || (typeof Cinema !== 'undefined' && Cinema.active)) return; n = Math.round(n * (1 + p.ng * 0.25)); p.xp += n; if (pos) FX.text(pos, '+' + n + ' XP', '#ffd23a', 15);
    while (p.xp >= this.need(p.level) && p.level < 60) { p.xp -= this.need(p.level); p.level++; p.sp += 1 + (p.level % 5 === 0 ? 1 : 0); Player.maxHp = 100 + (Player.sk('c6') ? 25 : 0) + p.level * 3; Player.maxEn = 100 + p.level * 2; Player.hp = Player.maxHp; Player.en = Player.maxEn; Snd.sfx('levelup'); UI.toast('LEVEL ' + p.level, 'Skill point earned — press Tab', 'good'); FX.ring(Player.pos, 0xffd23a, 10, 0.8, 0); this.autoGrant(); }
    UI.xpBar && UI.xpBar();
  },
  autoGrant() { const L = G.prog.level, t = [['boom', 4], ['flash', 7], ['vortex', 10], ['trail', 13]]; if (!G.prog.flags || !G.prog.flags.suit) return; for (const [id, lv] of t) if (L >= lv && !G.prog.abilities[id]) this.grant(id); },
  grant(id, silent) { const p = G.prog; if (p.abilities[id]) return; p.abilities[id] = true; const a = ABILITIES.find((x) => x.id === id); if (!silent && a) { UI.toast('NEW POWER: ' + a.name.toUpperCase(), a.desc, 'good'); Snd.sfx('levelup'); } },
  setTier(t, silent) { const p = G.prog; if (t <= p.tier && !silent) return; p.tier = t; if (!silent) { UI.toast('SPEED TIER: ' + TIERS[t].name.toUpperCase(), 'Your top speed has increased dramatically.', 'good'); Snd.sfx('levelup'); } },
  nodeOf(id) { for (const k in SKILLS) for (let i = 0; i < SKILLS[k].nodes.length; i++) if (SKILLS[k].nodes[i][0] === id) return { tree: k, idx: i, n: SKILLS[k].nodes[i] }; return null; },
  canBuy(id) { const p = G.prog, o = this.nodeOf(id); if (!o || p.skills[id]) return false; if (p.sp < o.n[3]) return false; if (o.idx > 0 && !p.skills[SKILLS[o.tree].nodes[o.idx - 1][0]]) return false; return true; },
  buy(id) { if (!this.canBuy(id)) return false; const o = this.nodeOf(id); G.prog.sp -= o.n[3]; G.prog.skills[id] = true; Snd.sfx('levelup'); if (id === 'c6') { Player.maxHp += 25; Player.hp += 25; } return true; },
  reset() { const p = G.prog; let refund = 0; for (const id in p.skills) refund += this.nodeOf(id).n[3]; p.skills = {}; p.sp += refund; Player.maxHp = 100 + p.level * 3; Player.hp = Math.min(Player.hp, Player.maxHp); },
  // ---- saving ----
  slotKey(i) { return 'vats_save_' + i; },
  snapshot() {
    const p = G.prog; return { v: 1, ts: Date.now(), prog: p, pos: [Player.pos.x, Player.pos.y, Player.pos.z], yaw: Player.yaw, interior: G.interior, dimension: G.dimension, hour: World.hour, weather: World.targetWeather, hero: Player.hero, hp: Player.hp, en: Player.en, checkpoint: G.checkpoint ? { pos: G.checkpoint.pos.toArray(), interior: G.checkpoint.interior || null, yaw: G.checkpoint.yaw || 0 } : null, meta: { name: p.app.name, alias: p.app.alias, level: p.level, mission: Missions.title(p.mission), tier: TIERS[p.tier].name, playtime: p.playtime, ng: p.ng } };
  },
  // saves are written as: validate new JSON -> keep the previous valid save as <key>_bak -> write -> read back (restore the backup if the write did not stick)
  validSave(d) { return !!(d && typeof d === 'object' && d.v === 1 && d.prog && typeof d.prog === 'object' && Array.isArray(d.pos) && d.pos.length === 3 && d.pos.every((n) => typeof n === 'number' && isFinite(n))); },
  parseSave(str) { try { const d = JSON.parse(str); return this.validSave(d) ? d : null; } catch (e) { return null; } },
  save(slot = 0, silent) {
    try {
      const key = this.slotKey(slot), str = JSON.stringify(this.snapshot());
      if (!this.parseSave(str)) throw new Error('snapshot failed validation');
      const prev = Store.get(key); if (prev && this.parseSave(prev)) Store.set(key + '_bak', prev);
      Store.set(key, str); if (Store.get(key) !== str) { if (prev) Store.set(key, prev); throw new Error('write did not persist'); }
      if (!silent) UI.toast('GAME SAVED', slot === 0 ? 'Autosave' : 'Slot ' + slot, 'good'); return true;
    } catch (e) { UI.toast('SAVE FAILED', String(e), 'bad'); return false; }
  },
  read(slot) {
    const key = this.slotKey(slot); const d = this.parseSave(Store.get(key)); if (d) return d;
    const bk = this.parseSave(Store.get(key + '_bak')); if (bk) { Store.set(key, JSON.stringify(bk)); this.recovered = (this.recovered || 0) + 1; return bk; } // corrupt/missing main save: fall back to the previous valid one
    return null;
  },
  meta(slot) { const d = this.read(slot); return d ? Object.assign({ ts: d.ts }, d.meta) : null; },
  latestSlot() { let best = -1, bt = 0; for (let i = 0; i <= 3; i++) { const d = this.read(i); if (d && d.ts > bt) { bt = d.ts; best = i; } } return best; },
  erase(slot) { Store.del(this.slotKey(slot)); Store.del(this.slotKey(slot) + '_bak'); },
};
