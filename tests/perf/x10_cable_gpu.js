// Frame rate of whole maps, side by side in one session (default: judea, urban, galil), on the HIGH END and the laptop presets. Needs only Node 22+ and Chrome.
//   node map_bench.js <chrome> [repo dir | "github"] [out dir] [seconds per case]      env: MAPS=judea,urban,galil PRESETS=hiend,laptop REF=<branch> W H RES
// Reads the source html (update/UAV_Simulator.html + update/src), so a branch can be measured before it is released. The aircraft is pinned to three poses per map.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const CHROME = process.argv[2], SRC = process.argv[3] || 'github', OUT = path.resolve(process.argv[4] || 'map-bench'), SEC = +(process.argv[5] || 3);
const W = +(process.env.W || 2560), H = +(process.env.H || 1440), RES = +(process.env.RES || 1), MAPS = (process.env.MAPS || 'base').split(','), PRESETS = (process.env.PRESETS || 'hiend,laptop').split(','), RAW = 'https://raw.githubusercontent.com/elguy24/policeuavsimulator/' + (process.env.REF || 'main') + '/update/';
const HOOK = '    window.flightDebrief = dbOpen;\n', ADD = '    window.__B = { get dg(){return droneGroup}, get camera(){return camera}, HQ, toggleSpotlight, spotSave, spotPlace, x1Place, state, craft, scene, renderer, gfx, applyGfx, setView, terrainHeight, THREE, presets: GFX_PRESETS };\n';
const POSES = { overview: [20, 45, 120, 0], low_street: [10, 22, -60, 0], side: [-200, 70, -40, 300] };   // x, metres above ground, z, heading
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'result.txt'), s + '\n'); };
async function get(p) { if (SRC !== 'github') return fs.readFileSync(path.join(SRC, 'update', p), 'utf8'); const r = await fetch(RAW + p); if (!r.ok) throw new Error(p + ' ' + r.status); return r.text(); }
let page = '';
const server = http.createServer((q, s) => { if (new URL(q.url, 'http://x').pathname !== '/') { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(page); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
function cdp(url) { return new Promise((ok, no) => { const ws = new WebSocket(url), wait = new Map(); let id = 0; ws.onerror = no;
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { const [a, b] = wait.get(d.id); wait.delete(d.id); d.error ? b(new Error(d.error.message)) : a(d.result); } };
  ws.onopen = () => ok({ send: (method, params = {}) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); }), close: () => ws.close() }); }); }
server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port, prof = fs.mkdtempSync(path.join(OUT, 'prof-')); let proc, code = 0;
  try {
    proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--window-size=${W},${H}`, '--force-device-scale-factor=1', ...(process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(' ') : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    log('chrome pid', proc.pid); const wsu = await new Promise((ok, no) => { let b = ''; proc.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error('chrome did not start: ' + b.slice(-300))), 30000); });
    const br = await cdp(wsu), base = `http://127.0.0.1:${new URL(wsu).port}`, tab = (await (await fetch(base + '/json')).json()).find(t => t.type === 'page'), pg = await cdp(tab.webSocketDebuggerUrl);
    await pg.send('Page.enable'); await pg.send('Runtime.enable'); await pg.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    const ev = async (f, ...a) => { const r = await pg.send('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
    const until = async (f, ms, what) => { const t = Date.now(); for (;;) { if (await ev(f).catch(() => false)) return true; if (Date.now() - t > ms) { log('TIMEOUT', what); return false; } await sleep(400); } };
    page = await get('UAV_Simulator.html'); for (const m of [...page.matchAll(/\/\*@src (src\/[\w.]+)\*\//g)]) { const t = await get(m[1]); page = page.replace(m[0], () => t); }
    if (!page.includes(HOOK)) throw new Error('hook not found'); page = page.replace(HOOK, () => HOOK + ADD);
    const seed = { dji_sim_users: [{ id: 'u1', name: 'T', num: '1234567' }], dji_sim_access: [...MAPS.map(i => ({ k: 'map', i, s: 'all' })), { k: 'mis', i: 'free', s: 'all' }, { k: 'drone', i: 'x10', s: 'all' }], dji_net_off: true, dji_gfx_user: true };
    await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: `{const s=${JSON.stringify(seed)};for(const k in s)if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(s[k]));}` });
    for (const map of MAPS) {
      await pg.send('Page.navigate', { url: `http://127.0.0.1:${port}/?m=${map}` }); await sleep(1500); if (!await until(() => !!window.__B && !document.getElementById('boot'), 180000, 'boot')) continue;
      await ev(map => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); window._scnTry = true; }, map); await sleep(1500);
      await ev(() => document.querySelector('[data-launch="x10"]').click()); await sleep(1500);
      await ev(() => { const b = [...document.querySelectorAll('button')].find(b => /ממנחת ברירת המחדל/.test(b.textContent) && b.getClientRects().length); if (b) b.click(); }); if (!await until(() => !window.__B.state.inHub, 120000, 'launch')) continue;

      log(await ev(() => { const B = window.__B, X = B.THREE, gl = B.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'), c = B.camera, o = c.updateMatrixWorld;
        B.setView('chase'); B.state.armed = true; B.state.phase = 'air'; window.__P = { y: 3.6 }; const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = f => raf(t => { if (f.name === 'loop') { const H = B.craft.pos; if (!window.__h) window.__h = [H.x, H.z]; H.set(window.__h[0], B.terrainHeight(...window.__h) + 2.5, window.__h[1]); B.craft.vel.set(0, 0, 0); B.craft.quat.setFromAxisAngle(new X.Vector3(0, 1, 0), window.__P.y); } f(t); });
        const V = [[-.55, .8, .36], [-.06, 0, .04]]; c.updateMatrixWorld = function (f) { const q = B.dg.quaternion, P = B.dg.position; c.position.set(...V[0]).applyQuaternion(q).add(P); c.up.set(0, 1, 0); c.lookAt(new X.Vector3(...V[1]).applyQuaternion(q).add(P)); if (c.fov !== 16 || c.near > .05) { c.fov = 16; c.near = .03; c.updateProjectionMatrix(); } c.updateMatrix(); return o.call(this, f); };
        B.spotSave('x10', 'x10l'); B.state.x1s = true; B.spotPlace(); B.x1Place();
        window.__cab = () => B.dg.children.find(c => c.userData.k === 'x10l').userData.cab;
        window.__lum = () => { const m = window.__cab(), P = m.geometry.attributes.position, L = B.HQ.ld; if (!L) return 'no HQ'; const w = L.width, h = L.height, b = new Uint8Array(w * h * 4); B.renderer.readRenderTargetPixels(L, 0, 0, w, h, b); const v = []; for (let i = 0; i < P.count; i += 3) { const q = new X.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).project(c), x = Math.round((q.x * .5 + .5) * w), y = Math.round((q.y * .5 + .5) * h); if (x > 0 && y > 0 && x < w && y < h) { const k = (y * w + x) * 4; v.push((b[k] + b[k + 1] + b[k + 2]) / 3); } } v.sort((a, b) => a - b); return 'cable n ' + v.length + ' median ' + Math.round(v[v.length >> 1]) + ' p90 ' + Math.round(v[Math.floor(v.length * .9)]) + ' max ' + Math.round(v[v.length - 1]); };
        return gl.getParameter(d.UNMASKED_RENDERER_WEBGL); }));
      await ev(res => { const B = window.__B; Object.assign(B.gfx, B.presets.hiend, { dyn: false, vsync: 0, res }); B.applyGfx(false); }, RES); await sleep(4000);
      const one = async (n, pic) => { await sleep(700); log(n.padEnd(34), await ev(() => window.__lum())); if (pic) { const sh = await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); fs.writeFileSync(path.join(OUT, n.replace(/\W+/g, '_') + '.jpg'), Buffer.from(sh.data, 'base64')); } };
      for (const lamp of [0, 1]) { if (lamp) await ev(() => window.__B.toggleSpotlight()); for (const y of [0, .8, 1.6, 2.4, 3.2, 4, 4.8, 5.6]) { await ev(y => { window.__P.y = y; }, y); await one('lamp ' + lamp + ' yaw ' + y, y === 0 || y === 3.2); } }
      await ev(() => { window.__P.y = 3.2; }); const T = { 'light source intensity 0': () => { let L; window.__B.dg.traverse(o => { if (o.isSpotLight && o.intensity > 0) L = o; }); window.__L = L; if (L) L.intensity = 0; }, 'light source back, 5 cm forward': () => { const L = window.__L; if (L) { L.intensity = 4.8; L.position.z = -.05; } }, 'source at pivot, roughness 0.95': () => { const L = window.__L; if (L) L.position.z = 0; window.__cab().material.roughness = .95; }, 'env 0': () => { window.__cab().material.envMapIntensity = 0; }, 'cable black': () => { window.__cab().material.color.set(0); }, 'msaa 0': () => { const B = window.__B; B.gfx.msaa = 0; B.applyGfx(false); } };
      for (const k in T) { await ev(T[k]); await one('test ' + k, true); }
    }
  } catch (e) { log('ERROR', e.stack || e); code = 1; }
  if (proc) proc.kill(); server.close(); await sleep(800); log('DONE'); process.exit(code);
});
