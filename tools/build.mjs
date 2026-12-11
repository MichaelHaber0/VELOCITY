import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const minify = process.argv.includes('--min');
await build({ entryPoints: [path.join(root, 'src/vendor.js')], bundle: true, format: 'iife', outfile: path.join(root, 'game/vendor.js'), minify: true, logLevel: 'warning' });
// audio packs (tools/audio -> assets/audio/pack/*.pack.js, window.AUDIO_MANIFEST / AUDIO_PACK / MUSIC_PACK) are appended to vendor.js: the in-game updater
// only distributes index.html, vendor.js, assets.pack.js and game.js, so the manifest hashes cover the audio too. Missing packs = legacy synth audio.
{
  let extra = ''; const sizes = [];
  for (const f of ['audio.pack.js', 'music.pack.js']) { const p = path.join(root, 'assets/audio/pack', f); if (fs.existsSync(p)) { const t = fs.readFileSync(p, 'utf8'); extra += '\n' + t; sizes.push(f + ' ' + (t.length / 1048576).toFixed(1) + 'MB'); } }
  if (extra) { fs.appendFileSync(path.join(root, 'game/vendor.js'), extra); console.log('audio packs appended to vendor.js:', sizes.join(', ')); }
}
const order = fs.readFileSync(path.join(root, 'src/order.txt'), 'utf8').split(/\s+/).filter(Boolean);
let code = '';
for (const f of order) code += `\n// ===== ${f} =====\n` + fs.readFileSync(path.join(root, 'src', f), 'utf8') + '\n';
fs.writeFileSync(path.join(root, 'game/game.src.js'), code);
await build({ entryPoints: [path.join(root, 'game/game.src.js')], bundle: false, format: 'iife', outfile: path.join(root, 'game/game.js'), minify, logLevel: 'warning', target: 'chrome120' });
fs.copyFileSync(path.join(root, 'src/index.html'), path.join(root, 'game/index.html'));
console.log('built', (fs.statSync(path.join(root, 'game/game.js')).size / 1024).toFixed(0) + 'KB game,', (fs.statSync(path.join(root, 'game/vendor.js')).size / 1024).toFixed(0) + 'KB vendor');

// update manifest: hashes of the files the in-game updater distributes. `built` only changes when file contents change.
{
  const FILES = ['index.html', 'vendor.js', 'assets.pack.js', 'game.js']; const files = {};
  for (const f of FILES) { const b = fs.readFileSync(path.join(root, 'game', f)); files[f] = { sha256: crypto.createHash('sha256').update(b).digest('hex'), size: b.length }; }
  const mp = path.join(root, 'game/manifest.json'); let old = null; try { old = JSON.parse(fs.readFileSync(mp, 'utf8')); } catch (e) { }
  const same = old && FILES.every((f) => old.files && old.files[f] && old.files[f].sha256 === files[f].sha256);
  const built = same ? old.built : new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const h = crypto.createHash('sha256').update(FILES.map((f) => files[f].sha256).join('')).digest('hex').slice(0, 8);
  const m = { version: built.slice(0, 10).replace(/-/g, '') + '-' + h, built, shell: 1, files };
  fs.writeFileSync(mp, JSON.stringify(m, null, 1) + '\n'); console.log('manifest', m.version, same ? '(unchanged)' : '(new)');
}
