#!/usr/bin/env node
'use strict';
/*
 * Gameplay audio test (headless Chromium via Playwright).
 *
 *   node tools/audio/gameplay_audio_test.js [--out DIR] [--json FILE] [--only PREFIX] [--no-gameplay] [--no-sweep] [--keep-going]
 *
 * Needs a fresh `node tools/build.mjs` (game/index.html + vendor.js carrying the audio packs) and `npm ci` (playwright).
 * What it does, all against the REAL engine (src/audio.js) and the REAL packs:
 *   1. load: time to menu, time until every pack sample is decoded, failed decodes, decoded length == manifest length,
 *      main-thread cost of the decode pump (Snd.stats.pumpMs / pumpMaxMs).
 *   2. event sweep: every one-shot event in AUDIO_MANIFEST.json is triggered with Snd.play() while the final output
 *      (after bus -> master -> compressor -> make-up) is captured (Snd.capture). Checks: non-silent, trigger->first
 *      audible sample latency bound, no clipped samples.
 *   3. voice limits / stress: hundreds of simultaneous triggers; per-event voiceLimit, global voice cap, call cost,
 *      100-piece debris aggregation, output clipping while stressed, spatial roll-off, volume settings.
 *   4. real gameplay actions (new game, footsteps by holding the forward key, melee/hit/ko through Foes.hurt,
 *      Player.hurt, jump/land, dodge, stingers, UI hover/click/toggle) and expected events actually being played
 *      (Snd.stats.played) without falling back to the legacy synth.
 *   5. music / ambience / vehicle / voice sections when the manifest contains them.
 *   6. console errors / page errors (any => failure).
 * Captures are written as float32 stereo WAV to OUT (default: <os tmpdir>/velocity_audio_test, never inside the repo) and
 * measured by tools/audio/analyze.py --dir (peak, true peak, LUFS-M). Results go to OUT/results.json (or --json).
 * The latency figure is call -> graph output on the capture clock, calibrated with a pulse scheduled at a known time (so the
 * ScriptProcessor block offset cancels): it contains the 3 ms scheduling lead, render-quantum rounding and the compressor look-ahead,
 * and it is NOT the device output latency (AudioContext.baseLatency/outputLatency are reported separately; real hardware cannot be measured headless).
 */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const OUT = path.resolve(String(arg('--out', path.join(os.tmpdir(), 'velocity_audio_test'))));
const JSON_OUT = String(arg('--json', path.join(OUT, 'results.json')));
const ONLY = arg('--only', null);
const GAMEROOT = String(arg('--root', ROOT));
if (OUT.startsWith(ROOT + path.sep)) { console.error('refusing to write captures inside the repository: ' + OUT); process.exit(2); }

// ------------------------------------------------------------------ thresholds (hard failures)
const T = {
  minPeakDb: -55,        // a triggered event must reach at least this peak (dBFS) at the output
  maxLatencyMs: 50,      // Snd.play() call -> first sample > -40 dB re peak at the graph output (calibrated capture clock; excludes device latency)
  clipLevel: 0.9999,     // samples at/above this magnitude count as clipped
  maxClipped: 0,
  idleFloorDb: -60,      // output with nothing playing (legacy city bed / menu music fade out with ~1 s time constants)
  loadSeconds: 60,       // all samples decoded within this after menu
  pumpMaxMs: 25,         // single decode-pump step on the main thread (frame budget)
  stressCallMs: 1.0,     // mean Snd.play() cost under stress (ms/call)
};

let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.error('playwright not installed (npm ci): ' + e.message); process.exit(2); }

const R = { schema: 1, root: GAMEROOT, out: OUT, startedAt: new Date().toISOString(), failures: [], warnings: [], notes: [] };
const fail = (m) => { R.failures.push(m); console.log('  FAIL ' + m); };
const warn = (m) => { R.warnings.push(m); console.log('  warn ' + m); };
const log = (m) => console.log(m);

function wavFloat32(ch, sr) {
  const n = ch[0].length, nc = ch.length, b = Buffer.alloc(44 + n * nc * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * nc * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(nc, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * nc * 4, 28); b.writeUInt16LE(nc * 4, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(n * nc * 4, 40);
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { b.writeFloatLE(ch[c][i], o); o += 4; }
  return b;
}
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const slug = (s) => s.replace(/[^a-z0-9._-]+/gi, '_');

(async () => {
  fs.mkdirSync(path.join(OUT, 'events'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'scenarios'), { recursive: true });
  const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'AUDIO_MANIFEST.json'), 'utf8'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const consoleErrors = [], consoleWarnings = [];
  page.on('console', (m) => { const t = m.text(); if (/GPU stall|GL Driver|swiftshader/i.test(t)) return; if (m.type() === 'error') consoleErrors.push(t.slice(0, 400)); else if (m.type() === 'warning') consoleWarnings.push(t.slice(0, 300)); });
  page.on('pageerror', (e) => consoleErrors.push('PAGEERR: ' + e.message.slice(0, 500) + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));

  // ---------------------------------------------------------------- 1. load
  const t0 = Date.now();
  await page.goto('file://' + path.join(GAMEROOT, 'game', 'index.html'));
  await page.waitForFunction(() => window.GAME && window.GAME.G.state === 'menu', null, { timeout: 120000 });
  const tMenu = Date.now() - t0;
  const pre = await page.evaluate(() => { const S = GAME.Snd; return { ctx: !!S.ctx, state: S.ctx && S.ctx.state, sr: S.ctx && S.ctx.sampleRate, manifest: !!S.M, events: S.M ? Object.keys(S.M.events).length : 0, total: S.total, packAudio: Object.keys(window.AUDIO_PACK || {}).length }; });
  log(`menu after ${tMenu} ms; ctx ${pre.state} @ ${pre.sr} Hz; ${pre.events} events, ${pre.total} samples queued`);
  if (!pre.ctx) fail('Snd.ctx missing (AudioContext not created)');
  if (!pre.manifest) fail('AUDIO_MANIFEST not present in the game bundle');
  await page.waitForFunction(() => GAME.Snd.loaded >= GAME.Snd.total, null, { timeout: T.loadSeconds * 1000 }).catch(() => fail(`samples not all decoded within ${T.loadSeconds}s`));
  const tAll = Date.now() - t0;
  const ld = await page.evaluate(() => { const S = GAME.Snd; const sr = S.ctx.sampleRate; const len = {}; for (const id in S.buf) len[id] = S.buf[id].length; return { loaded: S.loaded, total: S.total, failed: Object.keys(S.failed), len, sr, pumpMs: S.stats.pumpMs, pumpMaxMs: S.stats.pumpMaxMs, decodeMs: S.stats.decodeMs, rem: Object.keys(window.AUDIO_PACK || {}).length, baseLatency: S.ctx.baseLatency, outputLatency: S.ctx.outputLatency }; });
  const lenBad = []; let lenChecked = 0;
  for (const id in ld.len) { const f = M.files[id]; if (!f) continue; lenChecked++; const k = ld.sr / f.sr, body = (f.body_samples || f.dur_s * f.sr) * k, full = f.dur_s * f.sr * k; /* decoder may drop the last <=128 samples of the file, which is the encoder's zero/wrap pad: the body must survive */ if (ld.len[id] < body - 2 || ld.len[id] > full + 3) lenBad.push(`${id}: decoded ${ld.len[id]} samples, body ${body.toFixed(1)}, file ${full.toFixed(1)}`); }
  R.load = { menuMs: tMenu, allDecodedMs: tAll, decodeAfterMenuMs: tAll - tMenu, loaded: ld.loaded, total: ld.total, failed: ld.failed, lengthChecked: lenChecked, lengthMismatches: lenBad.length, pumpMs: Math.round(ld.pumpMs), pumpMaxMs: +ld.pumpMaxMs.toFixed(2), packBase64Left: ld.rem, ctxSampleRate: ld.sr, baseLatencyMs: ld.baseLatency != null ? +(ld.baseLatency * 1000).toFixed(2) : null, outputLatencyMs: ld.outputLatency != null ? +(ld.outputLatency * 1000).toFixed(2) : null };
  log(`decoded ${ld.loaded}/${ld.total} in ${tAll - tMenu} ms after menu; failed ${ld.failed.length}; pump total ${Math.round(ld.pumpMs)} ms max step ${ld.pumpMaxMs.toFixed(1)} ms; length mismatches ${lenBad.length}`);
  if (ld.failed.length) fail(`${ld.failed.length} samples failed to decode: ${ld.failed.slice(0, 5).join(', ')}`);
  if (lenBad.length) fail(`${lenBad.length} decoded buffers differ from the manifest length: ${lenBad.slice(0, 3).join('; ')}`);
  if (ld.pumpMaxMs > T.pumpMaxMs) fail(`decode pump step took ${ld.pumpMaxMs.toFixed(1)} ms on the main thread (> ${T.pumpMaxMs} ms)`);
  if (ld.rem > 0 && ld.total > 0 && ld.loaded >= ld.total) { const left = await page.evaluate(() => Object.keys(window.AUDIO_PACK || {}).length); if (left > 0) warn(`${left} base64 strings still held after decode`); }

  // ---------------------------------------------------------------- page helpers
  await page.evaluate(() => {
    const S = GAME.Snd;
    const b64 = (f32) => { const u = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    window.__T = {
      // capture the output for `sec`; fn() runs inside the first audio block and may return a value. returns metrics + base64 stereo (interleaved planar: L then R)
      async cap(sec, fn, o) {
        o = o || {}; let tcall = 0, ret = null, pre = null;
        const c = await S.capture(sec, () => { tcall = S.ctx.currentTime; ret = fn ? fn() : null; });
        const L = c.channels[0], Rr = c.channels[1], n = L.length; let pk = 0, clips = 0;
        for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(Rr[i])); if (a > pk) pk = a; if (a >= 0.9999) clips++; }
        let first = -1; const thr = Math.max(1e-4, pk * Math.pow(10, -40 / 20)); for (let i = 0; i < n; i++) { if (Math.abs(L[i]) > thr || Math.abs(Rr[i]) > thr) { first = i; break; } }
        let preK = 0; for (let i = 0; i < Math.min(n, 1024); i++) preK = Math.max(preK, Math.abs(L[i]), Math.abs(Rr[i]));
        let rms = 0; for (let i = 0; i < n; i++) rms += L[i] * L[i] + Rr[i] * Rr[i]; rms = Math.sqrt(rms / (2 * n));
        const both = new Float32Array(2 * n); both.set(L, 0); both.set(Rr, n);
        return { sr: c.sampleRate, n, pk, clips, rms, preRoll: preK, first, latencyMs: first < 0 ? null : (c.startTime + first / c.sampleRate - tcall) * 1000, ret, data: o.noData ? null : b64(both) };
      },
      // capture-clock bias: schedule a 32-sample pulse straight into the tap at a known context time and see where Snd.capture reports it
      async calib(n) {
        const out = [];
        for (let k = 0; k < n; k++) {
          let T = 0; const c = await S.capture(0.6, () => { T = S.ctx.currentTime + 0.25; const b = S.ctx.createBuffer(1, 32, S.ctx.sampleRate); b.getChannelData(0).fill(0.5); const src = S.ctx.createBufferSource(); src.buffer = b; src.connect(S.tap); src.start(T); });
          const x = c.channels[0]; let i0 = -1; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.01) { i0 = i; break; }
          out.push(i0 < 0 ? null : (c.startTime + i0 / c.sampleRate - T) * 1000);
        }
        return out;
      },
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    };
    // keep the UI loop quiet for deterministic captures
    window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
    S.music.stop(0); GAME.Settings.amb = 0; S.applyVolumes(); S.ambience(0, 0, 0); // menu music and the ambience beds are always on by design: silence them (music stop, ambience slider 0) so the idle floor / sweeps / stress measure only the triggered sounds
  });
  await page.waitForTimeout(3500); // legacy menu music schedules notes ~0.5 s ahead; the bed fades with a ~1 s time constant
  const decodeCap = (r) => { const b = Buffer.from(r.data, 'base64'); const f = new Float32Array(b.buffer, b.byteOffset, b.length / 4); return [f.subarray(0, r.n), f.subarray(r.n, 2 * r.n)]; };
  const cap = async (sec, fnSrc, arg1, file) => {
    const r = await page.evaluate(async ([sec, src, a]) => window.__T.cap(sec, () => (new Function('S', 'a', 'return (' + src + ')(S, a)'))(GAME.Snd, a)), [sec, fnSrc.toString(), arg1 === undefined ? null : arg1]);
    if (file && r.data) fs.writeFileSync(path.join(OUT, file), wavFloat32(decodeCap(r), r.sr));
    delete r.data; return r;
  };
  const evalp = (fn, a) => page.evaluate(fn, a);

  const cal = (await evalp((n) => window.__T.calib(n), 7)).filter((v) => v != null).sort((a, b) => a - b);
  const BIAS = cal.length ? cal[cal.length >> 1] : 0; R.calibration = { pulseOffsetsMs: cal.map((v) => +v.toFixed(2)), biasMs: +BIAS.toFixed(2), note: 'Snd.capture reports a scheduled pulse this many ms late/early; subtracted from every latency figure' };
  log(`capture-clock bias ${BIAS.toFixed(1)} ms (spread ${cal.length ? (cal[cal.length - 1] - cal[0]).toFixed(1) : '?'} ms)`);
  if (!cal.length) fail('capture calibration pulse not found');
  // idle noise floor
  const idle = await cap(0.7, () => null, null, 'scenarios/idle.wav');
  R.idle = { peakDb: +db(idle.pk).toFixed(1) }; log(`idle output peak ${R.idle.peakDb} dBFS`);
  if (db(idle.pk) > T.idleFloorDb) fail(`output not silent while idle (${R.idle.peakDb} dBFS)`);

  // ---------------------------------------------------------------- 2. event sweep
  const oneShots = Object.keys(M.events).filter((n) => !M.events[n].loop && M.events[n].pack === 'audio' && (!ONLY || n.startsWith(ONLY)));
  R.sweep = { tested: 0, events: {} };
  if (!arg('--no-sweep', false)) {
    log(`event sweep: ${oneShots.length} one-shot events`);
    const lat = [];
    for (const name of oneShots) {
      const e = M.events[name]; const dur = Math.max(...e.variations.map((id) => (M.files[id] || { dur_s: 0.5 }).dur_s));
      const sec = Math.min(8, dur * 1.12 + 0.55);
      const r = await cap(sec, (S, a) => { const h = S.play(a, { noCooldown: true, variation: 0 }); return h ? { id: h.id } : h === false ? 'dropped' : 'null'; }, name, 'events/' + slug(name) + '.wav');
      const rec = { id: r.ret && r.ret.id || null, peakDb: +db(r.pk).toFixed(1), rmsDb: +db(r.rms).toFixed(1), clips: r.clips, latencyMs: r.latencyMs == null ? null : +(r.latencyMs - BIAS).toFixed(1), preRollDb: +db(r.preRoll).toFixed(1), seconds: +(r.n / r.sr).toFixed(2) };
      R.sweep.events[name] = rec; R.sweep.tested++;
      if (!r.ret || typeof r.ret === 'string') { fail(`${name}: Snd.play did not start a voice (${r.ret})`); continue; }
      if (db(r.pk) < T.minPeakDb) fail(`${name}: silent at output (peak ${rec.peakDb} dBFS)`);
      if (r.clips > T.maxClipped) fail(`${name}: ${r.clips} clipped output samples`);
      if (r.latencyMs != null) { r.latencyMs -= BIAS; lat.push(r.latencyMs); if (r.latencyMs > T.maxLatencyMs) fail(`${name}: trigger->audible latency ${rec.latencyMs} ms (> ${T.maxLatencyMs})`); }
    }
    R.sweep.latencyMs = { n: lat.length, min: +Math.min(...lat).toFixed(1), p50: +pct(lat, 0.5).toFixed(1), p95: +pct(lat, 0.95).toFixed(1), max: +Math.max(...lat).toFixed(1) };
    log(`sweep done: ${R.sweep.tested} events; latency ms min/p50/p95/max ${R.sweep.latencyMs.min}/${R.sweep.latencyMs.p50}/${R.sweep.latencyMs.p95}/${R.sweep.latencyMs.max}`);
  }

  // ---------------------------------------------------------------- 3. voice limits, stress, debris, spatial, settings
  R.stress = {};
  {
    // (a) one event hammered: per-event voiceLimit must hold
    const one = await evalp(() => {
      const S = GAME.Snd, name = 'combat.hit.light', e = S.M.events[name]; let maxSame = 0, started = 0, falses = 0; const t0 = performance.now();
      for (let i = 0; i < 400; i++) { const h = S.play(name, { noCooldown: true }); if (h) started++; else falses++; let same = 0; for (const v of S.voices) if (v.name === name && !v.dying) same++; if (same > maxSame) maxSame = same; }
      return { limit: e.voiceLimit, maxSame, started, falses, ms: performance.now() - t0, stolen: S.stats.stolen };
    });
    R.stress.singleEvent = one; log(`stress single: limit ${one.limit} maxSame ${one.maxSame} calls 400 in ${one.ms.toFixed(1)} ms`);
    if (one.maxSame > one.limit) fail(`voiceLimit violated: ${one.maxSame} > ${one.limit}`);
    await page.waitForTimeout(1200);
    // (b) everything at once, captured
    const names = oneShots.length ? oneShots : Object.keys(M.events).filter((n) => !M.events[n].loop);
    const mix = await cap(2.5, (S, a) => {
      const t0 = performance.now(); let calls = 0, started = 0, maxV = 0, maxLive = 0; const ev = a;
      for (let i = 0; i < 700; i++) { const n = ev[(Math.random() * ev.length) | 0]; calls++; if (S.play(n, { noCooldown: true, vol: 1 })) started++; if (S.voices.length > maxV) maxV = S.voices.length; let lv = 0; for (const v of S.voices) if (!v.dying) lv++; if (lv > maxLive) maxLive = lv; }
      return { calls, started, maxVoices: maxLive, maxIncludingFading: maxV, cap: S.MAXV, ms: performance.now() - t0, dropped: JSON.parse(JSON.stringify(S.stats.dropped)), stolen: S.stats.stolen };
    }, names, 'scenarios/stress_700.wav');
    const sm = mix.ret; R.stress.mixed = { ...sm, peakDb: +db(mix.pk).toFixed(1), clips: mix.clips, msPerCall: +(sm.ms / sm.calls).toFixed(3) };
    log(`stress mixed: ${sm.calls} calls -> ${sm.started} voices started, max simultaneous audible ${sm.maxVoices}/${sm.cap} (incl. fading ${sm.maxIncludingFading}), ${R.stress.mixed.msPerCall} ms/call, output peak ${R.stress.mixed.peakDb} dBFS, clipped ${mix.clips}`);
    if (sm.maxVoices > sm.cap) fail(`global voice cap exceeded: ${sm.maxVoices} > ${sm.cap}`);
    if (sm.maxIncludingFading > sm.cap + 16) fail(`fading voices unbounded: ${sm.maxIncludingFading}`);
    if (sm.ms / sm.calls > T.stressCallMs) fail(`Snd.play too slow under stress: ${(sm.ms / sm.calls).toFixed(2)} ms/call`);
    if (mix.clips > 0) fail(`output clips under 700-event stress: ${mix.clips} samples (peak ${R.stress.mixed.peakDb} dBFS)`);
    await evalp(() => { for (const v of GAME.Snd.voices.slice()) GAME.Snd._kill(v, 0.02); }); await page.waitForFunction(() => GAME.Snd.voices.length === 0, null, { timeout: 8000 }).catch(() => warn('voices did not drain after stress'));
    // (c) 100 debris pieces in one frame
    const deb = await cap(1.6, (S) => { const d0 = JSON.parse(JSON.stringify(S.stats.debris)), t0 = performance.now(); for (let i = 0; i < 100; i++) S.debris(1, { x: S.listener.x, y: S.listener.y, z: S.listener.z - 4 }, 0.5); return { d0, ms: performance.now() - t0, vb: S.voices.length }; }, null, 'scenarios/debris_100.wav');
    const dd = await evalp(() => GAME.Snd.stats.debris);
    R.stress.debris = { callsAdded: dd.calls - deb.ret.d0.calls, piecesAdded: dd.pieces - deb.ret.d0.pieces, voicesAdded: dd.voices - deb.ret.d0.voices, msFor100: +deb.ret.ms.toFixed(3), peakDb: +db(deb.pk).toFixed(1), clips: deb.clips };
    log(`debris: 100 calls -> ${R.stress.debris.voicesAdded} voices; ${R.stress.debris.msFor100} ms; peak ${R.stress.debris.peakDb} dBFS`);
    if (R.stress.debris.voicesAdded > 6) fail(`100 debris pieces made ${R.stress.debris.voicesAdded} voices (limit 6)`);
    if (R.stress.debris.voicesAdded < 1) fail('debris aggregation produced no sound'); if (deb.clips) fail('debris burst clips');
    // (d) spatial: near louder than far, silent beyond maxDistance
    const sp = {};
    for (const [lab, z] of [['near', -3], ['mid', -15], ['far', -30], ['beyond', -140]]) {
      const r = await cap(0.9, (S, zz) => { const L = S.listener; const h = S.play('combat.hit.heavy', { noCooldown: true, variation: 0, pos: { x: L.x, y: L.y, z: L.z + zz } }); return h ? 'played' : 'dropped'; }, z, 'scenarios/spatial_' + lab + '.wav');
      sp[lab] = { z, result: r.ret, peakDb: +db(r.pk).toFixed(1) };
    }
    R.stress.spatial = sp; log(`spatial peaks near/mid/far/beyond: ${sp.near.peakDb}/${sp.mid.peakDb}/${sp.far.peakDb}/${sp.beyond.peakDb} (${sp.beyond.result})`);
    if (!(sp.near.peakDb > sp.mid.peakDb && sp.mid.peakDb > sp.far.peakDb)) fail('distance attenuation not monotonic');
    if (sp.beyond.result !== 'dropped' || sp.beyond.peakDb > T.minPeakDb) fail('source beyond maxDistance was not culled');
    // (e) volume settings
    const vs = {};
    for (const [lab, set] of [['default', {}], ['master_half', { master: 0.45 }], ['sfx_zero', { sfx: 0 }], ['dynrange', { dynRange: true }]]) {
      await evalp((s) => { const g = GAME; Object.assign(g.Settings, { master: 0.9, sfx: 0.85, dynRange: false }, s); g.Snd.applyVolumes(); }, set); await page.waitForTimeout(500);
      const r = await cap(0.9, (S) => !!S.play('combat.hit.heavy', { noCooldown: true, variation: 0 }), null, 'scenarios/settings_' + lab + '.wav'); vs[lab] = { peakDb: +db(r.pk).toFixed(1), rmsDb: +db(r.rms).toFixed(1) };
    }
    await evalp(() => { const g = GAME; Object.assign(g.Settings, { master: 0.9, sfx: 0.85, dynRange: false }); g.Snd.applyVolumes(); }); await page.waitForTimeout(400);
    R.stress.settings = vs; log(`settings peaks: ${Object.entries(vs).map(([k, v]) => k + ' ' + v.peakDb).join(' | ')}`);
    if (!(vs.master_half.peakDb < vs.default.peakDb - 1)) fail('master slider does not lower the output');
    if (vs.sfx_zero.peakDb > T.minPeakDb) fail(`sfx slider at 0 still produces output (${vs.sfx_zero.peakDb} dBFS)`);
  }

  // ---------------------------------------------------------------- 4. UI + real gameplay
  R.gameplay = {};
  const scenario = async (name, sec, drive, setup, expect, allowMissing) => {
    // drive: run the game tick during the capture window (real gameplay). setup runs in the first audio block.
    const before = await evalp(() => ({ played: JSON.parse(JSON.stringify(GAME.Snd.stats.played)), legacy: GAME.Snd.stats.legacy, dropped: JSON.parse(JSON.stringify(GAME.Snd.stats.dropped)) }));
    const r = await cap(sec, (S, a) => {
      let timer = 0; const g = GAME; if (a.drive) { let last = performance.now(); timer = setInterval(() => { const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000); last = n; try { g.Game.tick(dt); } catch (e) { console.error('tick error ' + e.message); } }, 16); setTimeout(() => clearInterval(timer), a.sec * 1000 - 120); }
      try { (new Function('S', 'g', a.setup))(S, g); } catch (e) { console.error('scenario setup error ' + e.message + ' ' + (e.stack || '').split('\n')[1]); }
      return true;
    }, { drive, sec, setup: setup.toString().replace(/^[^{]*\{/, '').replace(/\}$/, '') }, 'scenarios/' + slug(name) + '.wav');
    const after = await evalp(() => ({ played: JSON.parse(JSON.stringify(GAME.Snd.stats.played)), legacy: GAME.Snd.stats.legacy, dropped: JSON.parse(JSON.stringify(GAME.Snd.stats.dropped)) }));
    const delta = {}; for (const k in after.played) { const d = after.played[k] - (before.played[k] || 0); if (d) delta[k] = d; }
    const rec = { peakDb: +db(r.pk).toFixed(1), clips: r.clips, played: delta, legacyCalls: after.legacy - before.legacy, notLoaded: after.dropped.notLoaded - before.dropped.notLoaded, missing: after.dropped.missing - before.dropped.missing };
    R.gameplay[name] = rec; const missing = [];
    for (const [re, min] of expect || []) { const rx = new RegExp(re); const cnt = Object.entries(delta).filter(([k]) => rx.test(k)).reduce((s, [, v]) => s + v, 0); if (cnt < min) missing.push(`${re} x${min} (got ${cnt})`); }
    log(`  ${name}: peak ${rec.peakDb} dBFS, played ${JSON.stringify(delta)}${rec.legacyCalls ? ', legacy ' + rec.legacyCalls : ''}`);
    if (missing.length) fail(`${name}: expected events not played: ${missing.join(', ')}`);
    if (db(r.pk) < T.minPeakDb) fail(`${name}: silent at output (peak ${rec.peakDb} dBFS)`);
    if (r.clips > 0) fail(`${name}: ${r.clips} clipped samples`);
    if (!allowMissing && (rec.notLoaded || rec.missing)) fail(`${name}: ${rec.notLoaded} samples not loaded / ${rec.missing} events missing in manifest`);
    return rec;
  };

  if (!arg('--no-gameplay', false)) {
    log('UI hooks (menu)');
    await scenario('ui_hover_click_toggle', 1.4, false, () => {
      const b = document.querySelector('button, .btn, [data-a]'); if (b) { b.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); }
      setTimeout(() => { const el = document.querySelector('input[type=checkbox]'); if (el) { el.checked = !el.checked; el.dispatchEvent(new Event('change', { bubbles: true })); } const rg = document.querySelector('input[type=range]'); if (rg) rg.dispatchEvent(new Event('input', { bubbles: true })); S.play('ui.select', { noCooldown: true }); }, 250);
    }, [['^ui\\.nav', 1], ['^ui\\.select', 1]]);

    log('real gameplay');
    await evalp(() => { window.requestAnimationFrame = () => 0; });
    await evalp(() => GAME.Game.newGame()); await page.waitForTimeout(700);
    const done = await page.$('button[data-a=done]'); if (done) await done.click(); await page.waitForTimeout(900);
    const st = await evalp(() => {
      const g = GAME; if (g.G.interior) g.World.exitInterior(); g.G.state = 'play'; g.Cut.q = []; g.Cut.active = false; g.Cam.override = null; g.Player.locked = false; g.UI.cinema(false);
      g.World.timeRate = 0; g.World.setTime(14); g.World.setWeather(0, true); g.Game.tick(1 / 60); g.Snd.music.stop(0);
      return { state: g.G.state, hero: g.Player.hero, hp: g.Player.hp, pos: [g.Player.pos.x, g.Player.pos.y, g.Player.pos.z] };
    });
    R.gameplay._start = st; log('  game state ' + JSON.stringify(st));
    if (st.state !== 'play') fail('could not reach play state for gameplay audio checks (state ' + st.state + ')');
    await page.waitForTimeout(900);

    await scenario('footsteps_run', 3.2, true, () => { g.Input.keys['KeyW'] = true; g.Player.sprinting = false; }, [['^step\\.', 3]]);
    await evalp(() => { GAME.Input.keys = {}; });
    await scenario('footsteps_sprint', 3.0, true, () => { g.Input.keys['KeyW'] = true; g.Input.keys['ShiftLeft'] = true; }, [['^step\\.', 3]]);
    await evalp(() => { GAME.Input.keys = {}; });
    await scenario('jump_and_land', 3.0, true, () => { const P = g.Player; P.vel.y = 14; P.grounded = false; S.sfx('jump'); }, [['^move\\.jump', 1], ['^step\\..*\\.land', 1]]);
    await scenario('melee_hits_and_ko', 3.4, true, () => {
      const P = g.Player, V = g.T.Vector3; const e = g.Foes.spawn('thug', new V(P.pos.x, P.pos.y, P.pos.z - 3), {}); e.hp = 400; e.still = true;
      setTimeout(() => g.Foes.hurt(e, 12, 'light', P.pos, {}), 100); setTimeout(() => g.Foes.hurt(e, 30, 'heavy', P.pos, { knock: 6 }), 700); setTimeout(() => g.Foes.hurt(e, 999, 'heavy', P.pos, {}), 1500);
    }, [['^combat\\.hit\\.(light|heavy|finisher)', 2], ['^combat\\.enemy_ko', 1]]);
    await scenario('player_hurt', 1.6, true, () => { const P = g.Player; P.invuln = 0; P.dodgeT = 0; P.phaseT = 0; P.hurt(18, P.pos.clone().add(new g.T.Vector3(2, 0, 0)), 'hit', { force: true }); }, [['^combat\\.player_hurt', 1]]);
    await scenario('powers_and_dash', 2.6, true, () => { S.sfx('dash'); setTimeout(() => S.sfx('zap'), 300); setTimeout(() => S.sfx('boom'), 700); setTimeout(() => S.sfx('freeze'), 1100); setTimeout(() => S.sfx('phase'), 1500); }, [['^power\\.', 4]]);
    await scenario('crash_and_debris', 2.4, true, () => { const p = g.Player.pos; S.sfx('crash', 1, p.clone ? p.clone().add(new g.T.Vector3(0, 0, -6)) : p); S.debris(60, { x: p.x, y: p.y, z: p.z - 6 }, 0.5); S.sfx('glass', 0.9); }, [['^(impact|plastic)\\.', 2]]);
    await scenario('explosion', 3.4, true, () => { const p = g.Player.pos; S.sfx('explosion', 1, new g.T.Vector3(p.x, p.y, p.z - 14)); }, [['^world\\.explosion', 1]]);
    await scenario('stingers', 4.0, true, () => { S.music.stinger('success'); setTimeout(() => S.music.stinger('failure'), 1700); }, M.events['music.stinger.success'] ? [['^music\\.stinger\\.', 2]] : [], !M.events['music.stinger.success']);
    await scenario('pickup_and_interact', 1.8, true, () => { S.sfx('pickup', 1, g.Player.pos); setTimeout(() => S.play('interact.unlock', { noCooldown: true }), 400); }, [['^interact\\.', 1]]);
    // indoor/outdoor context: the outdoor ambience low-pass must close indoors
    await evalp(() => { GAME.Settings.amb = 0.8; GAME.Snd.applyVolumes(); GAME.Snd.ambience(0.1, 0, 1); }); await page.waitForTimeout(1500); // ambience back on: the occlusion filter only reports a live value while layers feed it
    const ctxT = await evalp(async () => { const S = GAME.Snd; S.setContext({ indoor: false }); await new Promise((r) => setTimeout(r, 600)); const out = S.occ ? S.occ.frequency.value : null; S.setContext({ indoor: true }); await new Promise((r) => setTimeout(r, 900)); const inn = S.occ ? S.occ.frequency.value : null; S.setContext({ indoor: false }); return { outdoorHz: out, indoorHz: inn, space: S.space }; });
    R.gameplay.context = ctxT; log('  occlusion lowpass outdoor/indoor Hz ' + (ctxT.outdoorHz && Math.round(ctxT.outdoorHz)) + ' / ' + (ctxT.indoorHz && Math.round(ctxT.indoorHz)));
    if (ctxT.outdoorHz != null && !(ctxT.indoorHz < ctxT.outdoorHz * 0.5)) fail('indoor context does not close the outdoor ambience low-pass');
  }

  // ---------------------------------------------------------------- 5. ambience / music / vehicles / voices (when present in the manifest)
  R.ambience = { present: !!(M.ambience && M.ambience.layers) }; R.music = { present: !!(M.music && M.music.pieces) }; R.vehicles = { present: Object.keys(M.events).some((n) => n.startsWith('car.engine') || n.startsWith('veh.')) }; R.voice = { present: Object.keys(M.events).some((n) => n.startsWith('voice.')) };
  await evalp(() => { GAME.Settings.amb = 0.8; GAME.Snd.applyVolumes(); });   // ambience slider was 0 for the idle/stress/sweep measurements
  if (R.ambience.present) {
    log('ambience layers (engine mix states)');
    const layerIds = M.ambience.layers; R.ambience.layers = {}; R.ambience.states = {};
    const states = [
      ['city_day', { indoor: false, night: false, machinery: false }, [0.1, 0, 1], ['bed_city_day', 'traffic', 'wind_low']],
      ['city_night', { indoor: false, night: true, machinery: false }, [0.1, 0, 1], ['bed_city_night', 'traffic', 'wind_low']],
      ['fast_wind', { indoor: false, night: false, machinery: false }, [1, 0, 0.3], ['wind_high', 'wind_low']],
      ['rain_light', { indoor: false, night: false, machinery: false }, [0.1, 0.4, 1], ['rain_light']],
      ['rain_heavy', { indoor: false, night: false, machinery: false }, [0.1, 1, 1], ['rain_heavy']],
      ['indoor_room', { indoor: true, night: false, machinery: false }, [0, 0, 1], ['room_tone', 'hum']],
      ['indoor_machinery', { indoor: true, night: false, machinery: true }, [0, 0, 1], ['machinery', 'hum']],
    ];
    for (const [lab, ctx, args, want] of states) {
      await evalp(([ctx, args]) => { const S = GAME.Snd; S.setContext(ctx); S.ambience(...args); }, [ctx, args]); await page.waitForTimeout(4200);
      const info = await evalp(() => { const S = GAME.Snd, o = {}; for (const k in (S._amb || {})) o[k] = +(S._amb[k].cur || 0).toFixed(3); return { active: o, loopEnds: Object.fromEntries(Object.entries(S._amb || {}).map(([k, L]) => [k, +L.src.loopEnd.toFixed(3)])) }; });
      const r = await cap(2.0, () => null, null, 'scenarios/amb_' + lab + '.wav');
      R.ambience.states[lab] = { peakDb: +db(r.pk).toFixed(1), rmsDb: +db(r.rms).toFixed(1), clips: r.clips, ...info };
      log(`  ${lab}: rms ${R.ambience.states[lab].rmsDb} dBFS peak ${R.ambience.states[lab].peakDb}, layers ${JSON.stringify(info.active)}`);
      if (db(r.pk) < T.minPeakDb) fail(`ambience ${lab}: silent`);
      if (r.clips) fail(`ambience ${lab}: clipped`);
      for (const k of want) if (!(info.active[k] > 0.05)) fail(`ambience ${lab}: layer ${k} not active (${info.active[k]})`);
      for (const [k, le] of Object.entries(info.loopEnds)) { const ev = M.events[M.files[layerIds[k]].event]; if (Math.abs(le - ev.loopLen) > 0.002) fail(`ambience layer ${k}: loopEnd ${le} != manifest loopLen ${ev.loopLen}`); }
    }
    await evalp(() => { const S = GAME.Snd; S.setContext({ indoor: false, night: false, machinery: false }); S.ambience(0, 0, 0); });
    for (const lay of Object.keys(layerIds)) { const f = M.files[layerIds[lay]]; R.ambience.layers[lay] = { id: layerIds[lay], seconds: +(f.body_samples / f.sr).toFixed(2), lufsI: f.lufs_i && +f.lufs_i.toFixed(1), seamJump: f.seam_jump, seamDb: f.seam_db }; }
  } else warn('manifest has no ambience section yet');
  if (R.music.present) {
    log('music states');
    R.music.states = {};
    for (const st of Object.keys(M.music.pieces)) {
      await page.waitForTimeout(200);
      const r = await cap(3.0, (S, a) => { S.music.set(a, 0.7); return true; }, st, 'scenarios/music_' + slug(st) + '.wav');
      const info = await evalp((a) => { const m = GAME.Snd._mus; return { stems: m.cur ? Object.keys(m.cur.stems).length : 0, state: m.state }; }, st);
      R.music.states[st] = { peakDb: +db(r.pk).toFixed(1), clips: r.clips, latencyMs: r.latencyMs && +(r.latencyMs - BIAS).toFixed(1), ...info };
      if (db(r.pk) < T.minPeakDb) fail(`music ${st}: silent`); if (r.clips) fail(`music ${st}: clipped`);
    }
    await evalp(() => GAME.Snd.music.stop(0.1));
  } else warn('manifest has no music section yet');

  // ---------------------------------------------------------------- 6. errors
  R.consoleErrors = [...new Set(consoleErrors)]; R.consoleWarnings = [...new Set(consoleWarnings)].slice(0, 20);
  if (R.consoleErrors.length) fail(`${R.consoleErrors.length} console/page errors: ${R.consoleErrors.slice(0, 3).join(' || ')}`);
  R.finalStats = await evalp(() => { const S = GAME.Snd; return { dropped: S.stats.dropped, stolen: S.stats.stolen, legacy: S.stats.legacy, peakActive: S.stats.peakActive, debris: S.stats.debris, maxVoices: S.MAXV }; });
  await browser.close();

  // ---------------------------------------------------------------- 7. offline analysis of the captures
  const an = path.join(OUT, 'analysis.json');
  const pr = cp.spawnSync('python3', [path.join(ROOT, 'tools', 'audio', 'analyze.py'), '--dir', OUT, '--json', an], { encoding: 'utf8' });
  if (pr.status === 0 && fs.existsSync(an)) {
    const A = JSON.parse(fs.readFileSync(an, 'utf8')); const tp = Object.entries(A).map(([k, v]) => [k, v.true_peak_db]).filter(([, v]) => v != null);
    const worst = tp.sort((a, b) => b[1] - a[1])[0];
    R.analysis = { files: Object.keys(A).length, worstTruePeakDb: worst ? +worst[1].toFixed(2) : null, worstFile: worst ? worst[0] : null, over0dBTP: tp.filter(([, v]) => v > 0).length };
    log(`analysed ${R.analysis.files} capture files; worst true peak ${R.analysis.worstTruePeakDb} dBTP (${R.analysis.worstFile})`);
    if (R.analysis.over0dBTP) warn(`${R.analysis.over0dBTP} captures exceed 0 dBTP (inter-sample peaks)`);
  } else warn('analyze.py failed: ' + (pr.stderr || '').slice(0, 300));

  R.finishedAt = new Date().toISOString(); R.pass = R.failures.length === 0;
  fs.writeFileSync(JSON_OUT, JSON.stringify(R, null, 1));
  log(`\n${R.pass ? 'PASS' : 'FAIL'}: ${R.failures.length} failures, ${R.warnings.length} warnings. Results: ${JSON_OUT}`);
  process.exit(R.pass ? 0 : 1);
})().catch((e) => { console.error('test crashed:', e); process.exit(3); });
