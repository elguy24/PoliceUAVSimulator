// Police UAV Simulator: desktop shell. Serves the game from an app:// origin (so WebGL may use the local textures), full screen, offline.
const { app, BrowserWindow, protocol, net, session, ipcMain, Menu, powerSaveBlocker } = require('electron');
const os = require('os');
const path = require('path'), fs = require('fs'), url = require('url');
// ASCII app name and data folder: the Hebrew product name contains a quote mark (כטב"מ), which is not allowed in a Windows path,
// so Chromium could not create its profile folder and the app closed before showing a window.
app.setName('Police UAV Simulator');
app.setPath('userData', path.join(app.getPath('appData'), 'PoliceUAVSimulator'));
const LOG = path.join(app.getPath('userData'), 'log.txt');
const log = (...a) => { try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch (e) {} };
process.on('uncaughtException', e => { log('uncaught', e && e.stack || e); try { require('electron').dialog.showErrorBox('Police UAV Simulator', 'שגיאה בהפעלה:\n' + (e && e.message) + '\n\nפרטים נשמרו ב-' + LOG); } catch (e2) {} });
log('start', app.getVersion(), process.versions.electron, process.platform, process.arch);
// ---------- install lock: the app runs only on the computer where the installer set it up ----------
// The installer runs "Police UAV Simulator.exe --uavsim-activate=<installer token>" once after copying the files. That sends this computer's
// Windows MachineGuid to our server, which signs it with a private key (Ed25519), and the signature is saved in license.dat next to the exe.
// Every start checks the signature here, offline, with the public key only: a copy of the app holds nothing that can make a license, and a
// folder copied to another computer brings a license for the wrong MachineGuid. Internet is needed once, while installing.
// Only enforced in the packed Windows build (running main.js from the repo, as the tests do, is never blocked).
const crypto = require('crypto');
const LIC_URL = 'https://police-uav-sim.police-uav-sim-server.workers.dev/api/license/sign';
const LIC_PUB = 'MCowBQYDK2VwAyEA6S/Vs9wnEA+0K33m34XeCQ/QNUgiJe0eGeY1zrBjbHU=';   // base64 SPKI; its private half is only the server secret LICENSE_SK
const LIC_FILE = path.join(path.dirname(process.execPath), 'license.dat');
function machineId() {
  try { const o = require('child_process').execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { timeout: 5000, windowsHide: true }).toString(); const m = o.match(/MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]{16,})/); if (m) return m[1].toLowerCase(); } catch (e) {}
  return '';
}
function licValid(id, sig) {
  try { return !!id && crypto.verify(null, Buffer.from('license|v2|' + id), crypto.createPublicKey({ key: Buffer.from(LIC_PUB, 'base64'), format: 'der', type: 'spki' }), Buffer.from(sig, 'hex')); } catch (e) { return false; }
}
const licSaved = () => { try { return fs.readFileSync(LIC_FILE, 'utf8').trim(); } catch (e) { return ''; } };
const actArg = (process.argv.find(a => a.startsWith('--uavsim-activate=')) || '').split('=')[1] || '';
// run by the installer. Exit code: 0 licensed, 2 the server was not reached, 3 the server refused, 1 anything else
async function activate() {
  const id = machineId();
  if (licValid(id, licSaved())) return 0;   // an update over a licensed install needs no internet
  try { fs.unlinkSync(LIC_FILE); } catch (e) {}
  if (!id) { log('activate: no MachineGuid'); return 1; }
  let code = 2;
  for (let n = 0; n < 3; n++) {
    try {
      const r = await net.fetch(LIC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ machineId: id, token: actArg }), signal: AbortSignal.timeout(12000) });
      if (r.ok) { const sig = String((await r.json()).sig || ''); if (!licValid(id, sig)) { log('activate: bad signature'); return 1; } fs.writeFileSync(LIC_FILE, sig); return 0; }
      log('activate: server answered', r.status); code = 3; if (r.status < 500) return code;
    } catch (e) { log('activate:', e && e.message); code = 2; }
    await new Promise(r => setTimeout(r, 1500));
  }
  return code;
}
const licenseOk = () => process.platform !== 'win32' || !app.isPackaged || licValid(machineId(), licSaved());
const CFG = path.join(app.getPath('userData'), 'config.json');
const cfg = (() => { try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { return {}; } })();
const saveCfg = () => { try { fs.mkdirSync(path.dirname(CFG), { recursive: true }); fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2)); } catch (e) {} };
// GPU fallback is per session, never sticky (Guy's laptop stayed in software mode for good after two GPU crashes in 1.9.30).
// Every normal launch tries the hardware GPU with the user's engine choice. After GPU crashes the app relaunches itself
// with --uavsim-gpu=d3d9, then --uavsim-gpu=soft. The next manual launch starts on the hardware GPU again.
// Older builds saved the fallback in config.json (safeGpu / gfxApi 'd3d9' without gfxApiUser), so clear that once per app version.
if (cfg.cfgVer !== app.getVersion()) { if (cfg.safeGpu) log('clearing sticky safe mode from an older version'); delete cfg.safeGpu; if (cfg.gfxApi === 'd3d9' && !cfg.gfxApiUser) delete cfg.gfxApi; cfg.cfgVer = app.getVersion(); saveCfg(); }
const GPU_ARG = (process.argv.find(a => a.startsWith('--uavsim-gpu=')) || '').split('=')[1] || '';
const gpuApi = GPU_ARG === 'd3d9' ? 'd3d9' : cfg.gfxApi;
if (GPU_ARG === 'soft' || cfg.safeGpuUser) { app.disableHardwareAcceleration(); log('software rendering', GPU_ARG ? '(fallback for this session only)' : '(user setting)'); }
else if (gpuApi && gpuApi !== 'auto') { app.commandLine.appendSwitch('use-angle', gpuApi); log('angle', gpuApi, GPU_ARG ? '(fallback for this session only)' : ''); }   // d3d11 / d3d9 / gl / vulkan
if (cfg.vsync === false) app.commandLine.appendSwitch('disable-gpu-vsync');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu');
// game-style performance: full use of the GPU, more script memory on machines that have it, no throttling of a game in the background
const memGB = os.totalmem() / 2 ** 30, heap = memGB >= 15 ? 4096 : memGB >= 7 ? 2560 : 1536;
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=' + heap);
['enable-gpu-rasterization', 'enable-zero-copy', 'disable-renderer-backgrounding', 'disable-background-timer-throttling', 'disable-backgrounding-occluded-windows', 'enable-accelerated-video-decode'].forEach(f => app.commandLine.appendSwitch(f));
app.commandLine.appendSwitch('enable-features', 'CanvasOopRasterization');
log('cpu', os.cpus()[0] && os.cpus()[0].model, 'x' + os.cpus().length, 'ram', memGB.toFixed(1) + 'GB', 'heap', heap);
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
// USB controller auto-connect: when a DJI RC Pro (Android, USB debugging already authorized once) is plugged in, run
// "adb reverse" ourselves so the controller app's loopback request (see phone_server.js /pair-usb) reaches this app's
// server - the pilot never runs adb or types anything. Uses a copy of Android's adb bundled with the installer
// (desktop/vendor/platform-tools/win), so pilots don't need the Android SDK installed either.
const { execFile } = require('child_process');
// adb.exe lives next to app.asar (resources/vendor/...), never inside it - a binary packed in the asar archive is not a
// real file the OS can spawn. The __dirname fallback is for running main.js unpacked, straight from this repo.
const ADB_PATH = [path.join(process.resourcesPath || '', 'vendor', 'platform-tools', 'win', 'adb.exe'), path.join(__dirname, 'vendor', 'platform-tools', 'win', 'adb.exe')].find(p => { try { return fs.existsSync(p); } catch (e) { return false; } }) || '';
let adbReversedPort = 0;
function startUsbReverseWatcher(getPhoneApi) {
  if (process.platform !== 'win32' || !ADB_PATH) return;
  let usbLogged = false;
  // A fixed setInterval can fire again before the previous "adb devices" call returns (the very first one, which has
  // to spin up adb's own background server, is the slowest) - two adb clients racing to start that server at once
  // leaves it half-initialized and refusing every connection after ("protocol fault: connection reset") until the
  // app is restarted. A self-rescheduling setTimeout guarantees only one adb command ever runs at a time.
  let tick; tick = () => {
    const api = getPhoneApi();
    const port = api && api.info().port;
    if (!port) { h_setTimeout(); return; }
    execFile(ADB_PATH, ['devices'], { timeout: 8000 }, (err, stdout) => {
      if (err) { if (!usbLogged) { log('usb-reverse: "adb devices" failed -', err.message); usbLogged = true; } h_setTimeout(); return; }
      const hasDevice = /\tdevice\b/.test(stdout || '');
      if (!hasDevice) { adbReversedPort = 0; h_setTimeout(); return; }
      if (adbReversedPort === port) { h_setTimeout(); return; }   // already reversed for the current port
      execFile(ADB_PATH, ['reverse', 'tcp:' + port, 'tcp:' + port], { timeout: 8000 }, (err2) => {
        if (err2) { log('usb-reverse: failed', err2.message); } else { adbReversedPort = port; log('usb-reverse: tcp:' + port + ' -> tcp:' + port); }
        h_setTimeout();
      });
    });
  };
  function h_setTimeout() { setTimeout(tick, 4000); }
  // A broken adb daemon from an earlier run (e.g. two adb.exe processes once raced to spawn it, got it half-started,
  // and it now resets every new connection) keeps failing forever once it exists, since nothing normally restarts
  // it - kill whatever's there once at launch, so each run of the app starts from a clean daemon.
  execFile(ADB_PATH, ['kill-server'], { timeout: 4000 }, () => tick());
}
let win, lastPorts = [];
function create() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({ width: 1600, height: 900, backgroundColor: '#020617', show: false, fullscreen: cfg.fullscreen !== false, autoHideMenuBar: true, icon: path.join(__dirname, 'www', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, backgroundThrottling: false, spellcheck: false } });
  win.once('ready-to-show', () => { log('ready-to-show'); win.show(); });
  try { powerSaveBlocker.start('prevent-display-sleep'); } catch (e) {}
  win.webContents.once('did-finish-load', () => { try { const pid = win.webContents.getOSProcessId(); os.setPriority(pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); os.setPriority(process.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); log('priority above normal', pid); } catch (e) { log('priority', e.message); }
    try { const gi = app.getGPUFeatureStatus(); log('gpu', JSON.stringify(gi)); } catch (e) {} });
  setTimeout(() => { if (win && !win.isDestroyed() && !win.isVisible()) { log('ready-to-show timeout: showing anyway'); win.show(); } }, 6000);
  win.webContents.on('did-fail-load', (e, code, desc, u) => log('did-fail-load', code, desc, u));
  win.webContents.on('render-process-gone', (e, d) => { log('render-process-gone', JSON.stringify(d)); if (d.reason !== 'clean-exit') { try { win.reload(); } catch (e2) {} } });
  win.webContents.on('console-message', (e, l, m, line, src) => { if (l >= 3) log('console', m, src + ':' + line); });
  if (process.env.UAVSIM_SHOT) win.webContents.on('did-finish-load', () => win.webContents.executeJavaScript('window.__errs=[];addEventListener("error",e=>__errs.push(e.message+" "+e.filename+":"+e.lineno));'));
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } if (i.type === 'keyDown' && i.key === 'F12' && i.control && i.shift) win.webContents.toggleDevTools(); });
  win.webContents.setWindowOpenHandler(({ url: u }) => { if (/^https?:/.test(u)) require('electron').shell.openExternal(u); return { action: 'deny' }; });
  win.loadURL('app://sim/index.html');
  if (process.env.UAVSIM_SHOT) { win.webContents.on('console-message', (e, l, m) => { if (l >= 2) console.log('CON', m); }); setTimeout(async () => { const im = await win.webContents.capturePage(); fs.writeFileSync(process.env.UAVSIM_SHOT, im.toPNG()); console.log('SHOT', await win.webContents.executeJavaScript('JSON.stringify({dApp: !!window.desktopApp, tw: getComputedStyle(document.querySelector(".fixed")||document.body).position, font: getComputedStyle(document.body).fontFamily, three: !!window.THREE, hubT0: window.__hubT0 || 0, boot: (document.getElementById("boot")||{}).className, errs: (window.__errs||[]).slice(0,5)})')); app.quit(); }, +process.env.UAVSIM_WAIT || 20000); }
}
// ---------- automatic updates (elguy24/PoliceUAVSimulator on GitHub, folder update/) ----------
// update/latest.json names the newest simulator. Two forms:
//  * app.files (desktop app 1.10+): the simulator split into index.html + f/<name>.<hash>.js|css. Only files whose SHA-256 is not
//    already here (downloaded before, or bundled in www/) are fetched, so a normal update is a few MB. Every file is checked against
//    its SHA-256; the new version is switched on only after all its files are present (a cut connection leaves the old one running).
//  * html (older desktop apps): the whole simulator in one ~70 MB file.
// The new version is served instead of the bundled copy from the next start (or at once, if the pilot agrees).
const UPD_URL = cfg.updateUrl || 'https://raw.githubusercontent.com/elguy24/PoliceUAVSimulator/main/update/latest.json';
const UPD_DIR = path.join(app.getPath('userData'), 'update'), UPD_HTML = path.join(UPD_DIR, 'index.html');
const UPD_APP = path.join(UPD_DIR, 'app'), UPD_MAN = path.join(UPD_DIR, 'app.json'), WWW = path.join(__dirname, 'www');
const vnum = v => String(v || '0').split('.').map(n => parseInt(n, 10) || 0).reduce((a, n, i) => a + n * Math.pow(1000, 3 - i), 0);
const sha256 = buf => require('crypto').createHash('sha256').update(buf).digest('hex');
let MAN;   // the active split version: { version, files: { 'index.html': '<sha>.html', 'f/app.123.js': '<sha>.js', ... } }
const readMan = () => { try { const m = JSON.parse(fs.readFileSync(UPD_MAN, 'utf8')); return m && m.files && m.files['index.html'] && Object.values(m.files).every(n => fs.existsSync(path.join(UPD_APP, n))) ? m : null; } catch (e) { return null; } };
const updActive = () => {
  if (!cfg.updVersion || vnum(cfg.updVersion) <= vnum(app.getVersion())) return false;
  if (cfg.updMode === 'app') { if (MAN === undefined) MAN = readMan(); return !!MAN; }
  return fs.existsSync(UPD_HTML);
};
const contentVersion = () => updActive() ? cfg.updVersion : app.getVersion();
const okPath = p => /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(p) && !p.split('/').some(x => x === '..' || x === '.');
async function fetchBuf(u) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 180000);
  try { const r = await net.fetch(u, { signal: ac.signal, cache: 'no-store' }); if (!r.ok) throw new Error('http ' + r.status); return Buffer.from(await r.arrayBuffer()); } finally { clearTimeout(to); }
}
async function updateApp(m) {
  const base = new URL(m.app.base || 'app/', UPD_URL), files = {}; let got = 0, bytes = 0, reused = 0;
  fs.mkdirSync(UPD_APP, { recursive: true });
  for (const f of m.app.files) {
    const p = String(f && f.p || ''), sha = String(f && f.sha256 || '').toLowerCase();
    if (!okPath(p) || !/^[0-9a-f]{64}$/.test(sha)) throw new Error('bad manifest entry ' + p);
    const ext = (path.extname(p).toLowerCase().match(/^\.[a-z0-9]{1,5}$/) || [''])[0], name = sha + ext, dest = path.join(UPD_APP, name);
    files[p] = name;
    if (fs.existsSync(dest)) continue;
    let buf = null;
    const bundled = path.join(WWW, p);   // a fresh install already holds most files of the next version
    if (fs.existsSync(bundled)) { const b = fs.readFileSync(bundled); if (sha256(b) === sha) { buf = b; reused++; } }
    if (!buf) { buf = await fetchBuf(new URL(p, base).toString()); if (sha256(buf) !== sha) throw new Error('checksum ' + p); got++; bytes += buf.length; }
    fs.writeFileSync(dest + '.tmp', buf); fs.renameSync(dest + '.tmp', dest);
  }
  if (!files['index.html']) throw new Error('manifest without index.html');
  fs.writeFileSync(UPD_MAN + '.tmp', JSON.stringify({ version: m.version, files })); fs.renameSync(UPD_MAN + '.tmp', UPD_MAN);
  MAN = undefined; cfg.updVersion = m.version; cfg.updMode = 'app'; saveCfg();
  log('update: installed', m.version, 'split:', got, 'files downloaded,', bytes, 'bytes,', reused, 'from the install');
  const keep = new Set(Object.values(files));   // old files: no longer served
  for (const n of fs.readdirSync(UPD_APP)) if (!keep.has(n)) { try { fs.unlinkSync(path.join(UPD_APP, n)); } catch (e) {} }
  try { fs.unlinkSync(UPD_HTML); } catch (e) {}
}
async function updateHtml(m) {
  const buf = await fetchBuf(new URL(m.html || 'UAV_Simulator.html', UPD_URL).toString());
  if (m.sha256 && sha256(buf) !== String(m.sha256).toLowerCase()) throw new Error('checksum');
  fs.mkdirSync(UPD_DIR, { recursive: true }); fs.writeFileSync(UPD_HTML + '.tmp', buf); fs.renameSync(UPD_HTML + '.tmp', UPD_HTML);
  cfg.updVersion = m.version; cfg.updMode = 'html'; saveCfg(); log('update: installed', m.version, buf.length, 'bytes (single file)');
}
let updBusy = null;
function checkUpdate(manual) { if (!updBusy) updBusy = checkUpdate0(manual).finally(() => { updBusy = null; }); return updBusy; }
async function checkUpdate0(manual) {
  if (cfg.autoUpdate === false && !manual) return { state: 'off' };
  try {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 15000);
    const r = await net.fetch(UPD_URL + '?t=' + Date.now(), { signal: ac.signal, cache: 'no-store' }); clearTimeout(to);
    if (!r.ok) { log('update: manifest http', r.status); return { state: 'error', msg: 'http ' + r.status }; }
    const m = await r.json(); log('update: latest', m.version, 'have', contentVersion());
    if (!m.version || vnum(m.version) <= vnum(contentVersion())) return { state: 'latest', version: contentVersion() };
    if (m.app && Array.isArray(m.app.files) && m.app.files.length) await updateApp(m); else await updateHtml(m);
    const info = { state: 'ready', version: m.version, notes: m.notes || '' };
    if (win && !win.isDestroyed()) win.webContents.send('update-ready', info);
    return info;
  } catch (e) { log('update: failed', e && e.message); return { state: /checksum|manifest/.test(e && e.message) ? 'error' : 'offline', msg: e && e.message }; }
}
app.whenReady().then(async () => {
  if (actArg) { let c = 1; try { c = await activate(); } catch (e) { log('activate', e && e.message); } app.exit(c); return; }
  if (!licenseOk()) { log('license: missing or for another computer - exiting'); require('electron').dialog.showErrorBox('סימולטור מדור כטב"מ', 'ההתקנה הזו אינה מורשית במחשב הזה.\nיש להתקין את הסימולטור במחשב בעזרת קובץ ההתקנה (Setup).\n\nThis copy was not installed on this computer. Please run the installer.'); app.exit(1); return; }
  const root = path.join(__dirname, 'www');
  protocol.handle('app', req => { let p = decodeURIComponent(new URL(req.url).pathname);
    if (updActive()) {
      if (cfg.updMode === 'app') { const n = MAN && MAN.files[p === '/' ? 'index.html' : p.replace(/^\/+/, '')]; if (n) return net.fetch(url.pathToFileURL(path.join(UPD_APP, n)).toString()); }
      else if (p === '/index.html' || p === '/') return net.fetch(url.pathToFileURL(UPD_HTML).toString());
    }
    const f = path.normalize(path.join(root, p)); if (!f.startsWith(root)) return new Response('no', { status: 403 }); if (!fs.existsSync(f)) return new Response('', { status: 404 }); return net.fetch(url.pathToFileURL(f).toString()); });
  const ses = session.defaultSession;
  // DJI RC over USB (Web Serial) and gamepads: allow, and pick the DJI port (vendor 0x2CA3) without a browser chooser
  ses.setPermissionCheckHandler(() => true); ses.setPermissionRequestHandler((wc, perm, cb) => cb(true));
  ses.setDevicePermissionHandler(() => true);
  ses.on('select-serial-port', (event, ports, wc, cb) => { event.preventDefault(); lastPorts = ports.map(p => ({ portName: p.portName, displayName: p.displayName, vendorId: p.vendorId, productId: p.productId }));
    const dji = ports.find(p => String(p.vendorId).toLowerCase() === '2ca3' || +p.vendorId === 0x2ca3) || ports[0]; cb(dji ? dji.portId : ''); });
  ipcMain.on('cfg-get', e => { e.returnValue = cfg; });
  ipcMain.on('cfg-set', (e, k, v) => { cfg[k] = v; if (k === 'gfxApi') cfg.gfxApiUser = true; saveCfg(); });
  ipcMain.on('ports', e => { e.returnValue = lastPorts; });
  ipcMain.on('fullscreen', (e, on) => { if (win) win.setFullScreen(!!on); });
  ipcMain.on('quit', () => app.quit());
  let phoneApi = null;
  try { phoneApi = require('./phone_server')({ ipcMain, getWin: () => win, log }); phoneApi.start(); } catch (e) { log('phone server unavailable', e && e.message); }   // phone remote (LAN); started right away so a USB controller can auto-connect without the pilot opening the Wi-Fi panel first
  startUsbReverseWatcher(() => phoneApi);
  ipcMain.handle('update-check', () => checkUpdate(true));
  ipcMain.on('cfg-get-version', e => { e.returnValue = contentVersion(); });
  setTimeout(() => checkUpdate(false), 8000);
  ipcMain.on('relaunch', () => { log('relaunch, gfxApi', cfg.gfxApi); app.relaunch(); app.exit(0); });
  create();
});
app.on('window-all-closed', () => app.quit());
// GPU process crash (old or blocklisted graphics drivers): fall back to ANGLE D3D9 first, then to software rendering, and restart
let gpuFails = 0;
app.on('child-process-gone', (e, d) => {
  log('child-process-gone', JSON.stringify(d));
  if (d.type !== 'GPU' || d.reason === 'clean-exit') return;
  const v = app.getVersion(); if (!cfg.gpuCrash || cfg.gpuCrash.ver !== v) cfg.gpuCrash = { ver: v, n: 0 }; cfg.gpuCrash.n++; cfg.gpuCrash.last = new Date().toISOString(); saveCfg();   // crash count per version (diagnostics only)
  if (++gpuFails < 3) return;   // Chromium restarts the GPU process by itself. Fall back only after repeated crashes in this session
  const next = GPU_ARG === 'soft' ? '' : (GPU_ARG === 'd3d9' || gpuApi === 'd3d9') ? 'soft' : 'd3d9';
  if (!next) return;
  log('gpu fallback for this session ->', next); app.relaunch({ args: process.argv.slice(1).filter(a => !a.startsWith('--uavsim-gpu=')).concat('--uavsim-gpu=' + next) }); app.exit(0);
});
