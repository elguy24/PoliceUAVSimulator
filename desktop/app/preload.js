const { contextBridge, ipcRenderer } = require('electron');
const cfg = ipcRenderer.sendSync('cfg-get') || {};
contextBridge.exposeInMainWorld('desktopApp', {
  version: ipcRenderer.sendSync('cfg-get-version'), shellVersion: '1.10.0', installed: true, network: cfg.network !== false, networkOff: cfg.networkOff === true || cfg.network === false,
  serverUrl: cfg.serverUrl || '',
  setGfxApi: v => ipcRenderer.send('cfg-set', 'gfxApi', v),
  relaunch: () => ipcRenderer.send('relaunch'),
  autoUpdate: cfg.autoUpdate !== false,
  setAutoUpdate: on => ipcRenderer.send('cfg-set', 'autoUpdate', !!on),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  onUpdate: fn => ipcRenderer.on('update-ready', (e, info) => fn(info)),
  setVsync: on => ipcRenderer.send('cfg-set', 'vsync', !!on),
  setFullscreen: on => ipcRenderer.send('fullscreen', on),
  lastSerialPorts: () => ipcRenderer.sendSync('ports'),
  quit: () => ipcRenderer.send('quit'),
  phone: {   // phone remote: the LAN server lives in main.js (phone_server.js); the page, QR and commands come from the simulator HTML
    start: () => ipcRenderer.invoke('phone-start'), stop: () => ipcRenderer.invoke('phone-stop'), info: () => ipcRenderer.invoke('phone-info'), kick: () => ipcRenderer.send('phone-kick'),
    setPage: html => ipcRenderer.send('phone-page', html), sendState: s => ipcRenderer.send('phone-state', s), sendFrame: ab => ipcRenderer.send('phone-frame', ab),
    onCmd: fn => ipcRenderer.on('phone-cmd', (e, c) => fn(c)), onInfo: fn => ipcRenderer.on('phone-info', (e, i) => fn(i)), onPaired: fn => ipcRenderer.on('phone-paired', (e, ua) => fn(ua))
  }
});
