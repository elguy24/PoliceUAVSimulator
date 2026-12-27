// Frame rate of whole maps, side by side in one session (default: judea, urban, galil), on the HIGH END and the laptop presets. Needs only Node 22+ and Chrome.
//   node map_bench.js <chrome> [repo dir | "github"] [out dir] [seconds per case]      env: MAPS=judea,urban,galil PRESETS=hiend,laptop REF=<branch> W H RES
// Reads the source html (update/UAV_Simulator.html + update/src), so a branch can be measured before it is released. The aircraft is pinned to three poses per map.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const CHROME = process.argv[2], SRC = process.argv[3] || 'github', OUT = path.resolve(process.argv[4] || 'map-bench'), SEC = +(process.argv[5] || 3);
const W = +(process.env.W || 2560), H = +(process.env.H || 1440), RES = +(process.env.RES || 1), MAPS = (process.env.MAPS || 'base').split(','), PRESETS = (process.env.PRESETS || 'hiend,laptop').split(','), RAW = 'https://raw.githubusercontent.com/elguy24/policeuavsimulator/' + (process.env.REF || 'main') + '/update/';
const HOOK = '    window.flightDebrief = dbOpen;\n', ADD = '    window.__B = { get dg(){return droneGroup}, get camera(){return camera}, HQ, toggleSpotlight, spotSave, spotPlace, x1Place, spotPick, spotJobStart, x1Toggle, state, craft, scene, renderer, gfx, applyGfx, setView, terrainHeight, THREE, presets: GFX_PRESETS };\n';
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

      await ev(() => { const B = window.__B; B.x1Toggle(); }); await sleep(500); await ev(() => { if (window.__B.state.x1Job) window.__B.state.x1Job.t = 99; }); await sleep(1500);
      await ev(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: '9', code: 'Digit9', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: '9', code: 'Digit9', bubbles: true })); }); await sleep(600);
      log('mounted by the menu:', await ev(() => { const b = document.querySelector('#spot-pick [data-sp=x10l]'); if (!b) return 'no button'; b.click(); return !!window.__B.state.spotJob; })); await sleep(3000); await ev(() => { if (window.__B.state.spotJob) window.__B.state.spotJob.t = 99; }); await sleep(1500);
      log(await ev(() => { const B = window.__B, X = B.THREE, gl = B.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'), c = B.camera, o = c.updateMatrixWorld;
        B.setView('chase'); B.state.armed = true; B.state.phase = 'air'; window.__P = { y: 3.6 }; const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = f => raf(t => { if (f.name === 'loop') { const H = B.craft.pos; if (!window.__h) window.__h = [H.x, H.z]; H.set(window.__h[0], B.terrainHeight(...window.__h) + 2.5, window.__h[1]); B.craft.vel.set(0, 0, 0); B.craft.quat.setFromAxisAngle(new X.Vector3(0, 1, 0), window.__P.y); } f(t); if (f.name === 'loop' && window.__want) { window.__want = 0; const cv = B.renderer.domElement, b = new Uint8Array(cv.width * cv.height * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, b); window.__px = b; } });
        window.__V = [[-.55, .8, .36], [-.06, 0, .04], 16]; c.updateMatrixWorld = function (f) { const q = B.dg.quaternion, P = B.dg.position; c.position.set(...window.__V[0]).applyQuaternion(q).add(P); c.up.set(0, 1, 0); c.lookAt(new X.Vector3(...window.__V[1]).applyQuaternion(q).add(P)); if (c.fov !== window.__V[2] || c.near > .05) { c.fov = window.__V[2]; c.near = .03; c.updateProjectionMatrix(); } c.updateMatrix(); return o.call(this, f); };
        if (!B.dg.children.find(c => c.userData.k === 'x10l')) { B.spotSave('x10', 'x10l'); B.state.x1s = true; B.spotPlace(); B.x1Place(); }
        window.__cab = () => B.dg.children.find(c => c.userData.k === 'x10l').userData.cab;
        window.__lum = () => { const m = window.__cab(), P = m.geometry.attributes.position, cv = B.renderer.domElement, w = cv.width, h = cv.height, b = window.__px || []; if (b.length !== w * h * 4) return null; const v = []; for (let i = 0; i < P.count; i += 3) { const q = new X.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).project(c), x = Math.round((q.x * .5 + .5) * w), y = Math.round((q.y * .5 + .5) * h); if (x > 0 && y > 0 && x < w && y < h) { const k = (y * w + x) * 4; v.push((b[k] + b[k + 1] + b[k + 2]) / 3); } } v.sort((a, b) => a - b); return [Math.round(v[v.length >> 1]), Math.round(v[Math.floor(v.length * .9)]), Math.round(v[v.length - 1])]; };
        return gl.getParameter(d.UNMASKED_RENDERER_WEBGL); }));
      let hits = 0; const read = async () => { await ev(() => { window.__want = 1; }); for (let i = 0; i < 40 && await ev(() => window.__want); i++) await sleep(50); return await ev(() => window.__lum()); };
      const pic = async n => { const sh = await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); fs.writeFileSync(path.join(OUT, n.replace(/\W+/g, '_') + '.jpg'), Buffer.from(sh.data, 'base64')); };
      const VIEWS = { close: [[-.55, .8, .36], [-.06, 0, .04], 16], far: [[-1.3, 2.6, 1.2], [0, 0, 0], 26] };
      const go = async (name, shoot) => { let best = [0], at = ''; for (const vn in VIEWS) for (const y of [.4, 1.7, 3, 4.3, 5.6]) { await ev((v, y) => { window.__V = v; window.__P.y = y; }, VIEWS[vn], y); await sleep(160); const m = await read(); if (m && m[0] > best[0]) { best = m; at = vn + ' ' + y; } if (m && m[0] > 200 && hits < 6) { hits++; await pic('HIT ' + name + ' ' + vn + ' ' + y); 
            log('   HIT', name, vn, y, m.join('/')); await ev(() => { const c = window.__cab(); window.__om = c.material; c.material = new window.__B.THREE.MeshLambertMaterial({ color: window.__om.color }); }); await sleep(400); log('   same with a plain matte material:', (await read()).join('/')); await ev(() => { window.__cab().material = window.__om; }); } }
        log(name.padEnd(40), 'worst median/p90/max', best.join('/'), at); if (shoot) await pic(name); };
      const gf = (pr, o) => ev((pr, o, res) => { const B = window.__B; Object.assign(B.gfx, B.presets[pr], { dyn: false, vsync: 0, hq: false }, B.presets[pr], { res }, o); B.applyGfx(false); }, pr, o || {}, RES), hour = h => ev(h => { const e = document.getElementById('env-hour'); e.value = h; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }, h);
      if (await ev(() => window.__B.state.spotlight)) await ev(() => window.__B.toggleSpotlight());
      const QUICK = !!process.env.QUICK;
      for (const pr of QUICK ? ['hiend'] : ['hiend', 'ultra', 'high', 'med']) { await gf(pr); await sleep(QUICK ? 500 : 3000); for (const lamp of [0, 1]) { if (lamp !== +await ev(() => window.__B.state.spotlight)) await ev(() => window.__B.toggleSpotlight()); await go(pr + ' 13:00 lamp ' + lamp, pr === 'hiend'); } }
      await gf('hiend'); await sleep(QUICK ? 200 : 2500); for (const h of QUICK ? [17] : [6.5, 7.5, 9, 11, 15, 16, 16.75, 17.5, 21]) { await hour(h); await sleep(900); await go('hiend hour ' + h + ' lamp 1', true); }
      await hour(13); for (const ms of QUICK ? [] : [0, 2, 8]) { await gf('hiend', { msaa: ms }); await sleep(1500); await go('hiend msaa ' + ms); }
      await gf('hiend'); for (const [n, o] of QUICK ? [] : [['no post effects', { pBloom: false, pSsao: false, pDof: false, pRays: false }], ['no reflections', { env: false }]]) { await gf('hiend', o); await sleep(1500); await go('hiend ' + n); }
      await gf('hiend'); await ev(() => { window.__B.state.auxMode = 'on'; }); await sleep(600); await go('hiend aux light on');
      for (const v of ['gimbal', 'fpv']) { await ev(v => window.__B.setView(v), v); await sleep(1200); } await ev(() => window.__B.setView('chase')); await sleep(800); await go('hiend after the camera views', true);
    }
  } catch (e) { log('ERROR', e.stack || e); code = 1; }
  if (proc) proc.kill(); server.close(); await sleep(800); log('DONE'); process.exit(code);
});
