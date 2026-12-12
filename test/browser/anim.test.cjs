// Procedural animation checks on a real toy figure: landing crouch, turn-in-place shuffle, run lean, rigid-part limits (no NaN, bounded joint angles).
// usage: node test/browser/anim.test.cjs
const { open, startPlay } = require('./harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { b, p, errors } = await open(640, 360); await startPlay(p);
  const r = await p.evaluate(() => { const g = GAME, Ch = g.Char; const out = {}; const mk = () => { const h = Ch.build(g.randomNPCApp(), { hero: false, detail: false, real: true, civil: true }); g.G.scene.add(h.group); return h; };
    const step = (h, n, f) => { for (let i = 0; i < n; i++) { if (f) f(i); Ch.animate(h, 1 / 60); } };
    const knee = (h) => h.lL.kn.rotation.x;
    // landing: fall fast, then touch down
    let h = mk(); h.a.mode = 'idle'; step(h, 30); out.kneeIdle = knee(h);
    h.a.mode = 'air'; h.a.vy = -14; step(h, 20, () => { h.a.vy = -14; }); out.kneeAir = knee(h);
    h.a.mode = 'idle'; step(h, 6); out.kneeLanded = knee(h); step(h, 90); out.kneeRecovered = knee(h);
    // soft landing (vy -2) must not crouch
    let h2 = mk(); h2.a.mode = 'idle'; step(h2, 30); h2.a.mode = 'air'; step(h2, 10, () => { h2.a.vy = -2; }); h2.a.mode = 'idle'; step(h2, 6); out.kneeSoft = knee(h2);
    // turn in place: yaw sweeps at 3 rad/s while idle -> feet move; no turn -> feet still
    let h3 = mk(); h3.a.mode = 'idle'; let maxHipTurn = 0; step(h3, 20); for (let i = 0; i < 40; i++) { h3.group.rotation.y += 3 / 60; Ch.animate(h3, 1 / 60); maxHipTurn = Math.max(maxHipTurn, Math.abs(h3.lL.hp.rotation.x), Math.abs(h3.lR.hp.rotation.x)); } /* peak over the whole turn: the shuffle is a ~1.75 Hz cycle from a random start phase, so a single end-of-turn sample can land on a zero crossing */ step(h3, 90); out.hipAfterTurn = Math.abs(h3.lL.hp.rotation.x); out.hipTurn = maxHipTurn;
    let h4 = mk(); h4.a.mode = 'idle'; step(h4, 90); out.hipNoTurn = Math.max(Math.abs(h4.lL.hp.rotation.x), Math.abs(h4.lR.hp.rotation.x));
    // run lean: running while turning right vs left rolls the root in opposite directions
    const lean = (dir) => { const hh = mk(); hh.a.mode = 'run'; hh.a.spd = 6; hh.a.spdN = 0.5; step(hh, 60, () => { hh.group.rotation.y += dir * 2 / 60; }); return hh.group.rotation.z; };
    out.leanL = lean(1); out.leanR = lean(-1);
    // joint sanity under a random mode sweep
    const modes = ['idle', 'run', 'walk', 'air', 'slide', 'wallrun', 'dodge', 'crash', 'cheer', 'flee', 'cast', 'talk', 'sit', 'hold']; let bad = 0, worst = 0; const h5 = mk(); h5.a.spd = 8; h5.a.spdN = 0.6;
    for (let i = 0; i < 1400; i++) { h5.a.mode = modes[(i / 20 | 0) % modes.length]; h5.a.vy = Math.sin(i * 0.1) * 8 - 2; h5.group.rotation.y += Math.sin(i * 0.05) * 0.1; Ch.animate(h5, 1 / 60);
      for (const j of [h5.lL.hp, h5.lR.hp, h5.lL.kn, h5.lR.kn, h5.aL.sh, h5.aR.sh, h5.aL.el, h5.aR.el, h5.spine, h5.head, h5.pelvis]) { const v = [j.rotation.x, j.rotation.y, j.rotation.z]; for (const x of v) { if (!Number.isFinite(x)) bad++; worst = Math.max(worst, Math.abs(x)); } } if (!Number.isFinite(h5.group.rotation.z) || !Number.isFinite(h5.pelvis.position.y)) bad++; }
    // foot strikes: walking and running both fire h.onStep in step with the stride, idle / airborne / swooshing do not
    { const h6 = mk(); const cnt = (mode, spd, spdN, sw, secs) => { let n = 0, sides = [0, 0]; h6.onStep = (a, side) => { n++; sides[side]++; }; const a = h6.a; a.mode = mode; a.spd = spd; a.spdN = spdN; a.swoosh = sw; a.runPh = 0; a._k2 = undefined; for (let i = 0; i < secs * 60; i++) Ch.animate(h6, 1 / 60); h6.onStep = null; return { n, sides }; };
      out.stepWalk = cnt('walk', 2, 0.1, 0, 4); out.stepRun = cnt('run', 9, 0.4, 0, 4); out.stepSwoosh = cnt('run', 30, 1, 0.9, 4); out.stepIdle = cnt('idle', 0, 0, 0, 4); out.stepAir = cnt('air', 5, 0.3, 0, 4);
      const ph0 = h6.a.runPh; h6.a.mode = 'walk'; h6.a.spd = 2; for (let i = 0; i < 60; i++) Ch.animate(h6, 1 / 60); out.walkMoves = h6.a.runPh - ph0; }
    out.bad = bad; out.worst = worst; return out; });
  ok(r.kneeLanded > r.kneeIdle + 0.5 && r.kneeLanded > 0.8, `hard landing bends the knees (idle ${r.kneeIdle.toFixed(2)} -> landed ${r.kneeLanded.toFixed(2)} rad)`);
  ok(r.kneeRecovered < r.kneeIdle + 0.15, `crouch recovers to the idle pose (${r.kneeRecovered.toFixed(2)} rad after 1.5 s)`);
  ok(r.kneeSoft < r.kneeIdle + 0.35, `soft landing does not crouch (${r.kneeSoft.toFixed(2)} rad)`);
  ok(r.hipTurn > 0.15 && r.hipNoTurn < 0.05, `turning on the spot shuffles the feet (hip swing ${r.hipTurn.toFixed(2)} rad vs ${r.hipNoTurn.toFixed(3)} without turning)`);
  ok(r.hipAfterTurn < 0.1, `feet settle after the turn stops (${r.hipAfterTurn.toFixed(3)} rad)`);
  ok(r.leanL * r.leanR < 0 && Math.abs(r.leanL) > 0.01, `running figure leans into turns, opposite sides for opposite turns (${r.leanL.toFixed(3)} / ${r.leanR.toFixed(3)} rad)`);
  ok(r.walkMoves > 3, `walking advances the stride phase (legs no longer freeze at walk speed: ${r.walkMoves.toFixed(1)} rad per second)`);
  ok(r.stepWalk.n >= 8 && r.stepWalk.n <= 14 && Math.abs(r.stepWalk.sides[0] - r.stepWalk.sides[1]) <= 1, `walking fires alternating foot strikes (${r.stepWalk.n} in 4 s, left/right ${r.stepWalk.sides.join('/')})`);
  ok(r.stepRun.n >= 20 && r.stepRun.n <= 36 && Math.abs(r.stepRun.sides[0] - r.stepRun.sides[1]) <= 1, `running fires faster alternating foot strikes (${r.stepRun.n} in 4 s)`);
  ok(r.stepSwoosh.n === 0 && r.stepIdle.n === 0 && r.stepAir.n === 0, `no foot strikes while swooshing, idle or airborne (${r.stepSwoosh.n}/${r.stepIdle.n}/${r.stepAir.n})`);
  ok(r.bad === 0 && r.worst < 4, `all joints finite and bounded across 14 modes x 1400 frames (worst ${r.worst.toFixed(2)} rad, ${r.bad} non-finite)`);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : '')); await b.close(); process.exit(fails ? 1 : 0);
})();
