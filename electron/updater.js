'use strict';
// Manual in-game updater. Downloads changed game files (game/*.js, index.html, assets.pack.js) from the GitHub repo,
// verifies every file against the SHA-256 in the repo's game/manifest.json, and stores them in the user data folder.
// The bundled copy inside the app is never modified, so "Reset to bundled" always works. Plain Node (no Electron imports) so it can be tested.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILES = ['index.html', 'vendor.js', 'assets.pack.js', 'game.js']; // only these names are ever read/written
const SHELL = 1; // bump when electron/main.js / preload.js change in a way old shells cannot run new game files
const MAX_FILE = 96 * 1024 * 1024;
const OWNER_REPO = 'MichaelHaber0/VELOCITY';
const DEFAULT_REFS = ['main', 'claude/bold-ramanujan-nx1b35']; // newest manifest among these wins
const defaultBase = (ref) => `https://raw.githubusercontent.com/${OWNER_REPO}/${encodeURI(ref)}/game/`;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const readJSON = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
const rm = (p) => fs.rmSync(p, { recursive: true, force: true });

function validManifest(m) {
  if (!m || typeof m !== 'object' || typeof m.version !== 'string' || typeof m.built !== 'string' || !Number.isInteger(m.shell) || !m.files || typeof m.files !== 'object') return false;
  for (const k of Object.keys(m.files)) { if (!FILES.includes(k)) return false; const f = m.files[k]; if (!f || !/^[0-9a-f]{64}$/.test(f.sha256) || !Number.isInteger(f.size) || f.size < 0 || f.size > MAX_FILE) return false; }
  return FILES.every((k) => m.files[k]);
}
function dirIsIntact(dir) { // manifest valid and every file present with the right hash
  const m = readJSON(path.join(dir, 'manifest.json')); if (!validManifest(m)) return null;
  for (const k of FILES) { try { const b = fs.readFileSync(path.join(dir, k)); if (b.length !== m.files[k].size || sha256(b) !== m.files[k].sha256) return null; } catch (e) { return null; } }
  return m;
}

class Updater {
  constructor(o) {
    this.bundled = o.bundledDir; this.data = o.dataDir; this.refs = o.refs || DEFAULT_REFS; this.base = o.baseUrl || defaultBase; this.fetch = o.fetchImpl || ((...a) => fetch(...a));
    this.shell = o.shell == null ? SHELL : o.shell; this.progress = o.onProgress || (() => { }); this.busy = false; this.pending = null;
  }
  get currentDir() { return path.join(this.data, 'current'); }
  // Which folder the window should load. Sync, used at startup. An installed update is only used if it is intact, matches this shell and is newer than the bundled copy.
  resolveGameDir() {
    const b = readJSON(path.join(this.bundled, 'manifest.json')); const u = dirIsIntact(this.currentDir);
    if (u && u.shell === this.shell && (!validManifest(b) || u.built > b.built)) return { dir: this.currentDir, source: 'update', manifest: u };
    return { dir: this.bundled, source: 'bundled', manifest: validManifest(b) ? b : null };
  }
  info() { const r = this.resolveGameDir(); const b = readJSON(path.join(this.bundled, 'manifest.json')); return { source: r.source, version: r.manifest ? r.manifest.version : 'unknown', built: r.manifest ? r.manifest.built : null, bundledVersion: b && b.version || 'unknown', shell: this.shell, canReset: r.source === 'update' || fs.existsSync(this.currentDir) }; }
  async get(url, timeout = 30000) {
    const res = await this.fetch(url, { signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'velocity-updater', 'cache-control': 'no-cache' } });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url.split('/').slice(-2).join('/')); return res;
  }
  async remoteManifest() {
    let best = null, lastErr = null;
    for (const ref of this.refs) { try { const res = await this.get(this.base(ref) + 'manifest.json', 20000); const m = JSON.parse(await res.text()); if (!validManifest(m)) throw new Error('bad manifest'); if (!best || m.built > best.m.built) best = { m, ref }; } catch (e) { lastErr = e; } }
    if (!best) throw new Error('Could not reach the update server' + (lastErr ? ' (' + lastErr.message + ')' : '')); return best;
  }
  async check() {
    const cur = this.resolveGameDir(); const { m, ref } = await this.remoteManifest();
    const have = cur.manifest; const newer = !have || m.built > have.built; // never "downgrade"
    if (!newer || (have && m.version === have.version)) return { available: false, current: have && have.version, latest: m.version };
    if (m.shell !== this.shell) return { available: false, needsInstall: true, current: have && have.version, latest: m.version, message: 'This update needs a newer game installer (the app itself changed). Download the new zip once; later updates work in-game.' };
    const todo = FILES.filter((k) => !have || !have.files[k] || have.files[k].sha256 !== m.files[k].sha256).map((k) => ({ name: k, size: m.files[k].size }));
    this.pending = { m, ref }; return { available: true, current: have && have.version, latest: m.version, ref, files: todo, bytes: todo.reduce((s, f) => s + f.size, 0) };
  }
  async apply() {
    if (this.busy) throw new Error('An update is already running'); this.busy = true;
    try {
      if (!this.pending) { const c = await this.check(); if (!c.available) return { ok: true, nothing: true, message: 'Already up to date.' }; }
      const { m, ref } = this.pending; const cur = this.resolveGameDir(); fs.mkdirSync(this.data, { recursive: true });
      const stage = path.join(this.data, 'staging'); rm(stage); fs.mkdirSync(stage, { recursive: true });
      const todo = FILES.filter((k) => !cur.manifest || !cur.manifest.files[k] || cur.manifest.files[k].sha256 !== m.files[k].sha256); const total = todo.reduce((s, k) => s + m.files[k].size, 0); let done = 0;
      for (const k of FILES) {
        const want = m.files[k], dst = path.join(stage, k);
        if (!todo.includes(k)) { fs.copyFileSync(path.join(cur.dir, k), dst); continue; } // unchanged: reuse the local copy
        const res = await this.get(this.base(ref) + k, 120000); const chunks = []; let n = 0;
        if (res.body && res.body.getReader) { const rd = res.body.getReader(); for (;;) { const { done: d, value } = await rd.read(); if (d) break; chunks.push(Buffer.from(value)); n += value.length; if (n > MAX_FILE) throw new Error(k + ' is too large'); this.progress({ name: k, got: done + n, total }); } } else { const b = Buffer.from(await res.arrayBuffer()); chunks.push(b); n = b.length; }
        const buf = Buffer.concat(chunks); done += buf.length;
        if (buf.length !== want.size || sha256(buf) !== want.sha256) throw new Error(k + ' did not verify (the server may still be refreshing its cache; try again in a few minutes)');
        fs.writeFileSync(dst, buf); this.progress({ name: k, got: done, total });
      }
      fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify(m, null, 1));
      if (!dirIsIntact(stage)) throw new Error('Downloaded files failed the final check');
      const old = path.join(this.data, 'old'); rm(old); if (fs.existsSync(this.currentDir)) fs.renameSync(this.currentDir, old); fs.renameSync(stage, this.currentDir); rm(old);
      this.pending = null; return { ok: true, version: m.version, message: 'Update installed. Restart the game to use it.' };
    } catch (e) { rm(path.join(this.data, 'staging')); this.pending = null; return { ok: false, error: String(e && e.message || e) }; } finally { this.busy = false; }
  }
  reset() { rm(this.currentDir); rm(path.join(this.data, 'staging')); rm(path.join(this.data, 'old')); return { ok: true }; }
}
module.exports = { Updater, FILES, SHELL, validManifest, dirIsIntact, sha256 };
