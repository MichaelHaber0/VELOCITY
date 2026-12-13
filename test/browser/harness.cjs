// Shared helper for the headless-Chromium regression tests in this folder.
// Needs Playwright (`npm i -D playwright` or a global install) and a built game (node tools/build.mjs).
// Rendering is software GL (SwiftShader): these tests check behaviour and page errors, never frame rate.
const path = require('path');
const { chromium } = require('playwright');
exports.GAME_URL = 'file://' + path.resolve(__dirname, '..', '..', 'game', 'index.html');
// opts.query (e.g. '?ape=1') is appended to the game URL; opts.init is a function run in the page before any game script (e.g. to stub a browser API).
exports.open = async (w = 1280, h = 720, opts = {}) => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/AudioContext|GPU stall|GL Driver/.test(t)) errors.push('console.error: ' + t.slice(0, 400)); });
  p.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message.slice(0, 500)));
  if (opts.init) await p.addInitScript(opts.init);
  await p.goto(exports.GAME_URL + (opts.query || ''));
  await p.waitForFunction(() => window.GAME && window.GAME.G.state === 'menu', null, { timeout: 60000 });
  return { b, p, errors };
};
exports.startPlay = async (p) => {
  await p.evaluate(() => { window.requestAnimationFrame = () => 0; GAME.Game.newGame(); });
  await p.waitForTimeout(600); await p.click('button[data-a=done]'); await p.waitForTimeout(800);
  await p.evaluate(() => { const g = GAME; if (g.G.interior) g.World.exitInterior(); g.G.state = 'play'; g.Cam.override = null; g.Cut.q = []; g.Cut.active = false; g.Cut.camFn = null; g.Player.locked = false; g.UI.cinema(false); g.Cut.done = null; for (let k = 0; k < 30; k++) g.Game.tick(1 / 60); });
};
