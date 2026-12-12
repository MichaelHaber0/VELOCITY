// ============================================================================
// PERFORMANCE TOOLS  (Perf)
//  - records the real, unclamped time of every rendered frame
//  - F3 / Settings > "Show FPS and frame times": small overlay with FPS, 1 % low, p95/p99 frame time
//  - Settings > "Run 60-second benchmark" (from the pause menu): a scripted pass (look around, sprint the streets, fight + destruction)
//    that reports real numbers from the player's own PC. Nothing is sent anywhere: results are shown on screen, kept in local storage
//    and can be copied to the clipboard.  The numbers are only as good as the machine they ran on; they were never measured on a real GPU by the author.
// ============================================================================
const Perf = {
  ring: new Float32Array(1800), n: 0, i: 0, hud: null, hudT: 0, B: null,
  push(dt) {
    this.ring[this.i] = dt; this.i = (this.i + 1) % this.ring.length; if (this.n < this.ring.length) this.n++;
    const B = this.B; if (B && B.t > B.warm && B.t <= B.secs) B.frames.push(dt);
  },
  // FPS = frames / seconds; "1 % low" = FPS equivalent of the mean of the slowest 1 % of frames; p95/p99 = frame-time percentiles in ms
  stats(arr) {
    const n = arr.length; if (!n) return null; const a = Array.from(arr).sort((x, y) => x - y); let sum = 0; for (const v of a) sum += v;
    const q = (p) => a[Math.min(n - 1, Math.floor(p * (n - 1)))], k = Math.max(1, Math.ceil(n * 0.01)); let worst = 0; for (let j = n - k; j < n; j++) worst += a[j];
    return { frames: n, seconds: sum, avgFps: n / sum, low1Fps: k / worst, p50ms: q(0.5) * 1000, p95ms: q(0.95) * 1000, p99ms: q(0.99) * 1000, maxMs: a[n - 1] * 1000, over33ms: a.filter((v) => v > 0.0334).length, over50ms: a.filter((v) => v > 0.05).length };
  },
  recent() { const n = Math.min(this.n, 300), a = new Float32Array(n); for (let j = 0; j < n; j++) a[j] = this.ring[(this.i - 1 - j + this.ring.length * 2) % this.ring.length]; return a; },
  gpu() { try { const gl = Game.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown (extension unavailable)'; } catch (e) { return 'unknown'; } },
  env() { return { gpu: this.gpu(), screen: innerWidth + 'x' + innerHeight, dpr: +(window.devicePixelRatio || 1).toFixed(2), quality: Settings.quality, renderScale: Settings.scale, resCap: Settings.resCap, dynamicResStep: +(Game._dyn || 1).toFixed(2), perfLighting: !!(Game.perfLight || Settings.perfLight), toy: Settings.toy !== false, reduceFx: !!Settings.reduceFx, fpsCap: Settings.fpsCap, aa: Settings.aa, texQ: Settings.texQ, reflQ: Settings.reflQ, shadowQ: Settings.shadowQ, ua: navigator.userAgent.replace(/\s+/g, ' ').slice(0, 140) }; },
  fmt(s) { return s ? `${s.avgFps.toFixed(1)} FPS avg | ${s.low1Fps.toFixed(1)} FPS 1% low | p95 ${s.p95ms.toFixed(1)} ms | p99 ${s.p99ms.toFixed(1)} ms | worst ${s.maxMs.toFixed(1)} ms | ${s.over33ms} frames > 33 ms` : 'no frames'; },
  step(dt) { // once per processed frame (Game.frame)
    if (Input.pressedKeys && Input.pressedKeys.F3) { Settings.showFps = !Settings.showFps; Settings.save && Settings.save(); }
    if (Settings.showFps) { this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.5; this.draw(); } } else if (this.hud && this.hud.style.display !== 'none') this.hud.style.display = 'none';
    if (this.B) this.stepBench(dt);
  },
  draw() {
    if (!this.hud) { const e = this.hud = document.createElement('div'); e.id = 'perfHud'; e.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:60;padding:6px 9px;font:600 12px/1.4 Consolas,Menlo,monospace;color:#d8ffe0;background:rgba(0,0,0,.6);border-radius:6px;pointer-events:none;white-space:pre'; document.body.appendChild(e); }
    const s = this.stats(this.recent()); if (!s) return;
    this.hud.textContent = `${s.avgFps.toFixed(0)} FPS (${(1000 / s.avgFps).toFixed(1)} ms)\n1% low ${s.low1Fps.toFixed(0)}   p95 ${s.p95ms.toFixed(1)} ms   p99 ${s.p99ms.toFixed(1)} ms   worst ${s.maxMs.toFixed(0)} ms\n${innerWidth}x${innerHeight} @ ${Math.round(100 * Settings.scale * (Game._dyn || 1))}% res | ${Settings.quality}${Game.perfLight ? ' + perf lighting' : ''}${Settings.fpsCap && Settings.fpsCap !== 'off' ? ' | cap ' + Settings.fpsCap : ''}\nF3 hides this`;
    this.hud.style.display = 'block';
  },
  // ---- scripted benchmark --------------------------------------------------------------------------------------------
  start(secs = 60) {
    if (this.B) return false; if (G.interior || G.boss || G.state !== 'paused') { UI.toast && UI.toast('BENCHMARK', 'Start it from the pause menu while outdoors and not in a boss fight', 'bad'); return false; }
    const P = Player; this.B = { t: 0, secs, warm: 1.5, frames: [], foes: [], phase: -1, k: 0, nextTurn: 0, nextHit: 0, nextBang: 0, snap: { pos: P.pos.clone(), yaw: P.yaw, hour: World.hour, weather: World.weather, hp: P.hp, camYaw: Cam.yaw } };
    UI.closePanels(); G.state = 'play'; Input.virt = { down: {}, pressed: {} }; World.setTime(12); World.setWeather(0, true); P.teleport(new V3(122, 0, 40), 0); Cam.yaw = 0; UI.toast && UI.toast('BENCHMARK', `${secs} s scripted run — press Esc to cancel`, 'info'); return true;
  },
  stepBench(dt) {
    const B = this.B, P = Player, V = Input.virt, T = B.t += dt; if (!V) return this.finish(true);
    if (Input.keys.Escape) return this.finish(true);
    UI.clickToPlay && UI.clickToPlay(false); P.hp = P.maxHp; P.en = P.maxEn; V.down = {}; V.pressed = {};
    if (T < 15) { Cam.yaw += 0.42 * dt; } // A: stand still, slow 360 degree pan (static scene cost)
    else if (T < 45) { V.down.forward = true; V.down.sprint = T > 22; if (T >= B.nextTurn) { Cam.yaw += (B.k++ % 2 ? -1 : 1) * Math.PI / 2; B.nextTurn = T + 5; } } // B: run the streets
    else { // C: three tough enemies, attacks, brick destruction
      if (B.phase < 2) { B.phase = 2; for (let j = 0; j < 3; j++) { const a = j * 2.1, e = Foes.spawn('thug', P.pos.clone().add(new V3(Math.cos(a) * 7, 0.5, Math.sin(a) * 7)), { hpMul: 1e5 }); if (e) B.foes.push(e); } }
      if (T >= B.nextHit) { B.nextHit = T + 0.45; Input.mouse.lp = true; Input.mouse.l = true; }
      if (T >= B.nextBang) { B.nextBang = T + 0.6; const p = P.pos.clone().add(new V3((Math.random() - 0.5) * 10, 1.5, (Math.random() - 0.5) * 10)); Bricks.shatter(p, 2, 2, 2, [0xcc3333, 0x3366cc, 0xf0c020, 0x33aa55][(T * 10 | 0) % 4], 24); FX.burst && FX.burst(p, 0xffaa44, 18, 9, 0.18, 0.6, 2); }
    }
    if (T >= B.secs) this.finish(false);
  },
  finish(aborted) {
    const B = this.B; this.B = null; if (!B) return; const P = Player; Input.virt = null; for (const e of B.foes) Foes.remove(e); Bricks.clear && Bricks.clear();
    P.teleport(B.snap.pos, B.snap.yaw); Cam.yaw = B.snap.camYaw; World.setTime(B.snap.hour); World.setWeather(B.snap.weather, true); P.hp = B.snap.hp;
    if (aborted) { UI.toast && UI.toast('BENCHMARK', 'Cancelled', 'info'); return; }
    const s = this.stats(B.frames), res = { when: new Date().toISOString(), seconds: B.secs, stats: s, env: this.env() };
    try { Store.set('vats_bench', JSON.stringify(res)); } catch (e) { /* storage full: still show the numbers */ }
    this.show(res);
  },
  text(res) {
    const s = res.stats, e = res.env; if (!s) return 'Benchmark produced no frames.';
    return [`VELOCITY benchmark (${res.seconds} s scripted run: look around -> sprint streets -> fight + destruction)`, this.fmt(s), `frames ${s.frames} over ${s.seconds.toFixed(1)} s, median ${s.p50ms.toFixed(1)} ms, > 50 ms: ${s.over50ms}`,
      `GPU: ${e.gpu}`, `Screen ${e.screen} @ dpr ${e.dpr} | preset ${e.quality} | render scale ${e.renderScale} | height cap ${e.resCap} | dynamic-res step ${e.dynamicResStep} | perf lighting ${e.perfLighting}`,
      `toy style ${e.toy} | reduce FX ${e.reduceFx} | fps cap ${e.fpsCap} | AA ${e.aa} | textures ${e.texQ} | reflections ${e.reflQ} | shadows ${e.shadowQ}`, `${e.ua}`].join('\n');
  },
  show(res) {
    Game.pause(); const txt = this.text(res); const o = UI.panelOpen('paused', `<div class="pbox wide"><h2>BENCHMARK RESULT</h2><pre style="white-space:pre-wrap;text-align:left;font:13px/1.5 Consolas,Menlo,monospace;max-width:880px;margin:8px auto">${txt.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'))}</pre><p class="hint">Targets (1080p High): 60 FPS average, 50 FPS 1 % low, p95 ≤ 20 ms, p99 ≤ 25 ms. These numbers are measured on this PC only.</p><button data-a="copy">Copy to clipboard</button> <button data-a="back">Back</button></div>`, 'dark');
    UI.sub = 1; o.onclick = (e) => { const a = e.target.dataset.a; if (a === 'copy') { try { navigator.clipboard.writeText(txt); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = 'Copy failed — select the text and copy it'; } } else if (a === 'back') UI.showPause(true); };
  },
};
