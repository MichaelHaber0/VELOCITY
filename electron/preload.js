'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('velocityUpdater', {
  info: () => ipcRenderer.invoke('upd:info'),
  check: () => ipcRenderer.invoke('upd:check'),
  apply: () => ipcRenderer.invoke('upd:apply'),
  reset: () => ipcRenderer.invoke('upd:reset'),
  restart: () => ipcRenderer.invoke('upd:restart'),
  onProgress: (cb) => { ipcRenderer.removeAllListeners('upd:progress'); ipcRenderer.on('upd:progress', (e, p) => cb(p)); },
});
