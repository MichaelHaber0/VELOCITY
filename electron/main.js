'use strict';
const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
const { Updater } = require('./updater');

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('force_high_performance_gpu');

let win, updater;
function setupUpdater() {
  const testBase = process.env.VELOCITY_UPDATE_URL; // test hook: point the updater at a local server
  updater = new Updater({ baseUrl: testBase ? (ref) => testBase.replace(/\/?$/, '/') + encodeURI(ref) + '/' : undefined, refs: testBase ? ['main'] : undefined, bundledDir: path.join(__dirname, '..', 'game'), dataDir: path.join(app.getPath('userData'), 'update'), onProgress: (p) => { if (win && !win.isDestroyed()) win.webContents.send('upd:progress', p); } });
  const safe = (fn) => async () => { try { return await fn(); } catch (e) { return { ok: false, error: String(e && e.message || e) }; } };
  ipcMain.handle('upd:info', safe(() => updater.info()));
  ipcMain.handle('upd:check', safe(() => updater.check()));
  ipcMain.handle('upd:apply', safe(() => updater.apply()));
  ipcMain.handle('upd:reset', safe(() => updater.reset()));
  ipcMain.handle('upd:restart', () => { app.relaunch(); app.exit(0); });
}
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 600,
    backgroundColor: '#05070d', title: 'VELOCITY: After the Strike',
    autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false }
  });
  Menu.setApplicationMenu(null);
  let dir = path.join(__dirname, '..', 'game'); try { dir = updater.resolveGameDir().dir; } catch (e) { }
  const usingUpdate = dir !== path.join(__dirname, '..', 'game');
  win.loadFile(path.join(dir, 'index.html'));
  if (usingUpdate) { // safety net: an update that does not start is removed and the bundled game is used instead
    const rollback = () => { try { updater.reset(); } catch (e) { } app.relaunch(); app.exit(0); };
    win.webContents.once('did-fail-load', rollback);
    setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.executeJavaScript('!!window.GAME').then((ok) => { if (!ok) rollback(); }).catch(rollback); }, 25000);
  }
  win.once('ready-to-show', () => { win.show(); win.setFullScreen(true); });
  // Keep game keys (Ctrl+W etc.) from closing the window; F11 / Alt+Enter toggle fullscreen.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.control && ['w', 'r', 'n', 't'].includes(input.key.toLowerCase())) e.preventDefault();
    if (input.key === 'F12' && input.shift) win.webContents.toggleDevTools();
  });
  win.on('closed', () => { win = null; });
}
app.whenReady().then(() => { try { setupUpdater(); } catch (e) { console.error(e); } createWindow(); });
app.on('window-all-closed', () => app.quit());
