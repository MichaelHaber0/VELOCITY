// Tests for the in-game updater against a local fake "GitHub": node --test test/
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const { Updater, FILES } = createRequire(import.meta.url)('../electron/updater.js');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vupd-'));

function makeGame(dir, tag, built, shell = 1) { // writes a fake game folder + manifest
  fs.mkdirSync(dir, { recursive: true }); const files = {};
  for (const f of FILES) { const b = Buffer.from(f === 'assets.pack.js' ? 'assets-same' : `${f}:${tag}`); fs.writeFileSync(path.join(dir, f), b); files[f] = { sha256: sha(b), size: b.length }; }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ version: tag, built, shell, files })); return dir;
}
const servers = []; after(() => { for (const s of servers) { s.closeAllConnections(); s.close(); } });
function serve(roots) { // roots: { ref: dir }; counts requests per file
  const hits = {}; const corrupt = new Set();
  const srv = http.createServer((req, res) => { const m = /^\/([^/]+)\/(.+)$/.exec(req.url.split('?')[0]); const dir = m && roots[m[1]]; if (!dir) { res.statusCode = 404; return res.end(); } const f = path.join(dir, path.basename(m[2])); if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); } hits[m[2]] = (hits[m[2]] || 0) + 1; let b = fs.readFileSync(f); if (corrupt.has(m[2])) b = Buffer.from('X' + b.toString()); res.end(b); });
  servers.push(srv); return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, hits, corrupt, url: (ref) => `http://127.0.0.1:${srv.address().port}/${ref}/` })));
}
const mk = (s, bundled, data, refs = ['main']) => new Updater({ bundledDir: bundled, dataDir: data, refs, baseUrl: s.url });

test('no update when remote equals bundled', async () => {
  const b = makeGame(tmp(), 'v1', '2026-01-01T00:00:00Z'); const s = await serve({ main: b });
  const r = await mk(s, b, tmp()).check(); assert.equal(r.available, false); s.srv.close();
});
test('update: downloads only changed files, installs, resolves to update dir, survives reset', async () => {
  const b = makeGame(tmp(), 'v1', '2026-01-01T00:00:00Z'); const remote = makeGame(tmp(), 'v2', '2026-02-01T00:00:00Z'); const s = await serve({ main: remote }); const data = tmp(); const u = mk(s, b, data);
  const c = await u.check(); assert.equal(c.available, true); assert.deepEqual(c.files.map((f) => f.name).sort(), ['game.js', 'index.html', 'vendor.js']); // assets.pack.js unchanged
  const r = await u.apply(); assert.equal(r.ok, true, r.error); assert.equal(s.hits['assets.pack.js'], undefined); assert.equal(s.hits['game.js'], 1);
  const res = new Updater({ bundledDir: b, dataDir: data, refs: [], baseUrl: s.url }).resolveGameDir(); assert.equal(res.source, 'update'); assert.equal(res.manifest.version, 'v2');
  assert.equal(fs.readFileSync(path.join(res.dir, 'game.js'), 'utf8'), 'game.js:v2'); assert.equal(fs.readFileSync(path.join(res.dir, 'assets.pack.js'), 'utf8'), 'assets-same');
  assert.equal((await u.check()).available, false); // now up to date
  u.reset(); assert.equal(u.resolveGameDir().source, 'bundled'); s.srv.close();
});
test('corrupt download is rejected and the old state is untouched', async () => {
  const b = makeGame(tmp(), 'v1', '2026-01-01T00:00:00Z'); const remote = makeGame(tmp(), 'v2', '2026-02-01T00:00:00Z'); const s = await serve({ main: remote }); s.corrupt.add('game.js'); const data = tmp(); const u = mk(s, b, data);
  const r = await u.apply(); assert.equal(r.ok, false); assert.match(r.error, /game\.js/); assert.equal(u.resolveGameDir().source, 'bundled'); assert.equal(fs.existsSync(path.join(data, 'staging')), false); s.srv.close();
});
test('installed update that was tampered with is ignored at startup', async () => {
  const b = makeGame(tmp(), 'v1', '2026-01-01T00:00:00Z'); const remote = makeGame(tmp(), 'v2', '2026-02-01T00:00:00Z'); const s = await serve({ main: remote }); const data = tmp(); const u = mk(s, b, data);
  assert.equal((await u.apply()).ok, true); fs.appendFileSync(path.join(data, 'current', 'game.js'), 'evil'); assert.equal(u.resolveGameDir().source, 'bundled'); s.srv.close();
});
test('a newer bundled game (fresh install) beats an older installed update', async () => {
  const b1 = makeGame(tmp(), 'v1', '2026-01-01T00:00:00Z'); const remote = makeGame(tmp(), 'v2', '2026-02-01T00:00:00Z'); const s = await serve({ main: remote }); const data = tmp();
  assert.equal((await mk(s, b1, data).apply()).ok, true); const b3 = makeGame(tmp(), 'v3', '2026-03-01T00:00:00Z');
  assert.equal(new Updater({ bundledDir: b3, dataDir: data, refs: [], baseUrl: s.url }).resolveGameDir().source, 'bundled'); s.srv.close();
});
test('shell mismatch is reported, not installed', async () => {
  const b = makeGame(tmp(), 'v1', '2026-01-01T00:00:00Z'); const remote = makeGame(tmp(), 'v2', '2026-02-01T00:00:00Z', 2); const s = await serve({ main: remote });
  const r = await mk(s, b, tmp()).check(); assert.equal(r.available, false); assert.equal(r.needsInstall, true); s.srv.close();
});
test('newest manifest among refs wins; unreachable ref is tolerated', async () => {
  const b = makeGame(tmp(), 'v1', '2026-01-01T00:00:00Z'); const a = makeGame(tmp(), 'v2', '2026-02-01T00:00:00Z'); const c = makeGame(tmp(), 'v3', '2026-03-01T00:00:00Z'); const s = await serve({ main: a, dev: c });
  const r = await mk(s, b, tmp(), ['main', 'dev', 'missing']).check(); assert.equal(r.latest, 'v3'); s.srv.close();
});
test('manifest with a path-traversal file name is rejected', async () => {
  const b = makeGame(tmp(), 'v1', '2026-01-01T00:00:00Z'); const remote = makeGame(tmp(), 'v2', '2026-02-01T00:00:00Z'); const m = JSON.parse(fs.readFileSync(path.join(remote, 'manifest.json'))); m.files['../evil.js'] = m.files['game.js']; fs.writeFileSync(path.join(remote, 'manifest.json'), JSON.stringify(m));
  const s = await serve({ main: remote }); await assert.rejects(mk(s, b, tmp()).check(), /Could not reach/); s.srv.close();
});
test('the real repo game/ folder has a valid, matching manifest', () => {
  const dir = path.resolve(import.meta.dirname, '..', 'game'); const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json')));
  for (const f of FILES) assert.equal(sha(fs.readFileSync(path.join(dir, f))), m.files[f].sha256, f + ' differs from manifest.json (run node tools/build.mjs)');
});
