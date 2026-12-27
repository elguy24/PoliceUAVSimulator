// What limits the frame rate at a busy site of the Israel map (default: the Rashbi tomb, Meron)? Needs only Node 22+ and Chrome; downloads nothing but the simulator itself and the live map.
//   node site_bench.js <chrome> [app dir | "github"] [out dir] [seconds per case]
// MAP=urban HOUR=21 POSE='[x,z,height,heading]' measures another map or hour (outside the Israel map the height is metres above the pad).
// Flies nowhere: the aircraft is pinned to one pose, then suspects are switched off one at a time. Per case: FPS (no vsync), main-thread ms, GPU ms, CPU ms of Chrome's GPU process.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const CHROME = process.argv[2], SRC = process.argv[3] || 'github', OUT = path.resolve(process.argv[4] || 'site-bench'), SEC = +(process.argv[5] || 3);
const W = +(process.env.W || 2560), H = +(process.env.H || 1440), RES = +(process.env.RES || 1.5), POSE = JSON.parse(process.env.POSE || '[0,-130,827.6,275]'), MAP = process.env.MAP || 'israel', HOUR = process.env.HOUR, RAW = 'https://raw.githubusercontent.com/elguy24/policeuavsimulator/' + (process.env.REF || 'main') + '/update/app/';
const HOOK = '    window.flightDebrief = dbOpen;\n';
const ADD = '    window.__B = { state, craft, scene, renderer, gfx, applyGfx, setView, sun, worldGroup, decoGroup, moverGroup, droneGroup, LIDAR, RM, THREE, HQ, DSH, presets: GFX_PRESETS, applyEnv };\n';
fs.mkdirSync(path.join(OUT, 'cache'), { recursive: true });
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'result.txt'), s + '\n'); };
// OVERLAY=<dir>: files found there (index.html, f/...) win over the source, to measure an unreleased build: python3 tools/build_split.py update/UAV_Simulator.html <dir>, keep only the files that changed
async function file(p) {
  if (process.env.OVERLAY) { const o = path.join(process.env.OVERLAY, p); if (fs.existsSync(o)) return fs.promises.readFile(o); }
  if (SRC !== 'github') return fs.promises.readFile(path.join(SRC, p));
  const c = path.join(OUT, 'cache', p.replace(/\//g, '_')); if (fs.existsSync(c) && p !== 'index.html') return fs.promises.readFile(c);
  const r = await fetch(RAW + p); if (!r.ok) throw new Error(p + ' ' + r.status); const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(c, b); return b;
}
const server = http.createServer(async (q, s) => { try { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html'; if (p.includes('..')) throw 0; let b = await file(p);
  if (/app\.[0-9a-f]+\.js$/.test(p)) { const t = b.toString('utf8'); if (!t.includes(HOOK)) log('HOOK NOT FOUND'); b = Buffer.from(t.replace(HOOK, () => HOOK + ADD)); }
  s.writeHead(200, { 'content-type': /\.html$/.test(p) ? 'text/html; charset=utf-8' : /\.js$/.test(p) ? 'text/javascript' : /\.css$/.test(p) ? 'text/css' : 'application/octet-stream' }); s.end(b); } catch (e) { s.writeHead(404); s.end(); } });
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
    const seed = { dji_sim_users: [{ id: 'u1', name: 'T', num: '1234567' }], dji_sim_access: [{ k: 'map', i: MAP, s: 'all' }, { k: 'mis', i: 'free', s: 'all' }, { k: 'drone', i: 'm400', s: 'all' }], dji_net_off: true, dji_gfx_user: true };
    await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: `{const s=${JSON.stringify(seed)};for(const k in s)if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(s[k]));}` });
    await pg.send('Page.navigate', { url: `http://127.0.0.1:${port}/` }); await until(() => !!window.__B && !document.getElementById('boot'), 120000, 'boot');
    await ev(MAP => { window.__B.state.isr = { lat: 32.981148, lon: 35.439765, name: 'Meron' }; const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); document.querySelector(`.map-btn[data-map="${MAP}"]`).click(); }, MAP);
    if (MAP === 'israel') await until(() => window.__B.RM.on && window.__B.RM.d && window.__B.RM.d.bld.length > 300, 90000, 'real map'); await sleep(2000);
    await ev(() => { window._scnTry = true; document.querySelector('[data-launch="m400"]').click(); }); await sleep(1500);
    await ev(() => { const b = [...document.querySelectorAll('button')].find(b => /ממנחת ברירת המחדל/.test(b.textContent) && b.getClientRects().length); if (b) b.click(); }); await until(() => !window.__B.state.inHub, 30000, 'launch');
    log(await ev(([x, z, asl, hd], res) => {
      const B = window.__B, T = B.THREE, R = B.renderer, S = B.state, c = B.craft, gl = R.getContext(); Object.assign(B.gfx, B.presets.hiend, { res, dyn: false, vsync: 0, pip: 1 }); B.applyGfx(false); B.LIDAR.on = true; B.setView('chase'); S.armed = true; S.phase = 'air';
      const y = B.state.map === 'israel' ? asl - B.RM.d.h0 : asl, yaw = -hd * Math.PI / 180, pin = () => { c.pos.set(x, y, z); c.vel.set(0, 0, 0); c.yaw = yaw; c.quat.setFromEuler(new T.Euler(0, yaw, 0)); };
      const M = window.__M = { on: false, n: 0, js: 0, gpu: [], q: [], calls: 0, tris: 0, busy: false, fn: null }, ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); M.ext = !!ext;
      const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { if (f.name !== 'loop' || (M.fn && f !== M.fn)) return f(t); pin(); R.info.autoReset = false; const c0 = R.info.render.calls, t0c = R.info.render.triangles; let q = null; if (M.on && ext && M.q.length < 12) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
        const t0 = performance.now(); M.seen = false; f(t); const d = performance.now() - t0; if (!M.fn && M.seen) M.fn = f; M.seen = false; if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); M.q.push(q); }
        if (M.on) { M.n++; M.js += d; }
        while (M.q.length && gl.getQueryParameter(M.q[0], gl.QUERY_RESULT_AVAILABLE)) { const k = M.q.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) M.gpu.push(gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(k); } });
      const rr = R.render; M.draws = {}; R.render = function (sc, cam) { if (sc === B.scene && !M.fn) M.seen = true; const a = R.info.autoReset; R.info.reset(); const r = rr.call(this, sc, cam); if (M.on) { const k = sc !== B.scene ? 'post' : (cam.aspect && Math.abs(cam.aspect - innerWidth / innerHeight) > 0.05 ? 'pip' : 'main') + (R.shadowMap.autoUpdate ? '+shadow' : ''), e = M.draws[k] = M.draws[k] || [0, 0, 0]; e[0]++; e[1] += R.info.render.calls; e[2] += R.info.render.triangles; } return r; };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info'); return 'gpu ' + gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) + ' | canvas ' + R.domElement.width + 'x' + R.domElement.height + ' | version ' + (window.SIM_VERSION || (document.title || '')) + ' | buildings ' + (B.RM.d ? B.RM.d.bld.length : '-'); }, POSE, RES));
    if (HOUR) await ev(h => { window.__B.state.hour = +h; window.__B.applyEnv(true); }, HOUR);
    await sleep(9000);
    const pids = async () => { const r = await br.send('SystemInfo.getProcessInfo'); const o = {}; for (const p of r.processInfo) o[p.type] = Math.max(o[p.type] || 0, p.cpuTime); return o; };
    const on = {   // switch off -> returns nothing; each has its undo
      pip_off: ['B.gfx.pip = 0', 'B.gfx.pip = 1'], shadow_off: ['B.renderer.shadowMap.enabled = false; B.renderer.shadowMap.type = B.renderer.shadowMap.type; W.sa = B.gfx.shadowHalf; W.nu = B.renderer.shadowMap.needsUpdate; W.rs = B.sun.castShadow; B.sun.castShadow = false', 'B.sun.castShadow = true; B.renderer.shadowMap.enabled = true'],
      pip_no_copy: ['W.cp = B.renderer.copyFramebufferToTexture; B.renderer.copyFramebufferToTexture = () => {}', 'B.renderer.copyFramebufferToTexture = W.cp'],
      hud_hidden: ['W.h = [...document.body.children].filter(e => !e.contains(B.renderer.domElement) && e.style.display !== "none" && !/SCRIPT|STYLE/.test(e.tagName)); W.h.forEach(e => { e._v = e.style.visibility; e.style.setProperty("visibility", "hidden", "important"); })', 'W.h.forEach(e => { e.style.removeProperty("visibility"); e.style.visibility = e._v; })'],
      lidar_off: ['B.LIDAR.on = false', 'B.LIDAR.on = true'], crowd_hidden: ['B.moverGroup.visible = false', 'B.moverGroup.visible = true'], drone_hidden: ['W.d = B.droneGroup.children.filter(c => c.visible && !c.isLight); W.dk = setInterval(() => W.d.forEach(c => c.scale.setScalar(1e-4)), 5)', 'clearInterval(W.dk); W.d.forEach(c => c.scale.setScalar(1))'],
      world_hidden: ['B.worldGroup.visible = false', 'B.worldGroup.visible = true'], res_small: ['B.gfx.res = 0.6; B.applyGfx(false)', 'B.gfx.res = ' + RES + '; B.applyGfx(false)'], msaa_off: ['B.gfx.msaa = 0', 'B.gfx.msaa = 4'], scene_empty_js_only: ['W.r = B.renderer.render; B.renderer.render = () => {}', 'B.renderer.render = W.r'] };
    const run = async (name) => { const f = s => ev(s => { const B = window.__B, W = window.__W = window.__W || {}; (0, eval)('(function(B,W){' + s + '})')(B, W); }, s); if (on[name]) { await f(on[name][0]); await sleep(name === 'shadow_off' ? 3000 : 1200); }
      const p0 = await pids(), t0 = Date.now(); await ev(() => { const M = window.__M; M.n = 0; M.js = 0; M.gpu = []; M.draws = {}; M.on = true; }); await sleep(SEC * 1000); const m = await ev(() => { const M = window.__M; M.on = false; const g = M.gpu.slice().sort((a, b) => a - b); return { n: M.n, js: M.js, gpu: g.length ? g.reduce((a, b) => a + b, 0) / g.length : -1, draws: M.draws }; }); const dt = (Date.now() - t0) / 1000, p1 = await pids();
      if (on[name]) { await f(on[name][1]); await sleep(name === 'shadow_off' ? 2500 : 700); } const n = Math.max(1, m.n), cp = k => (((p1[k] || 0) - (p0[k] || 0)) * 1000 / n).toFixed(1);
      log(name.padEnd(20), 'FPS', (m.n / dt).toFixed(1).padStart(6), ' frame', (1000 * dt / n).toFixed(1).padStart(6), ' js', (m.js / n).toFixed(1).padStart(5), ' gpu', m.gpu.toFixed(1).padStart(5), ' gpuProcCPU', cp('GPU').padStart(5), ' rendererCPU', cp('renderer').padStart(5), ' ', Object.entries(m.draws).map(([k, e]) => `${k} x${(e[0] / n).toFixed(2)} ${Math.round(e[1] / e[0])}c ${(e[2] / e[0] / 1e6).toFixed(2)}Mt`).join(', ')); };
    const shot = await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); fs.writeFileSync(path.join(OUT, 'pose.jpg'), Buffer.from(shot.data, 'base64'));
    const cases = (process.env.CASES || 'base,pip_off,pip_no_copy,shadow_off,base,hud_hidden,lidar_off,crowd_hidden,drone_hidden,base,world_hidden,res_small,msaa_off,scene_empty_js_only,base').split(','); for (const c of cases) await run(c);
    await pg.send('Profiler.enable'); await pg.send('Profiler.setSamplingInterval', { interval: 250 }); const n0 = await ev(() => { const M = window.__M; M.n = 0; M.on = true; return 0; }); await pg.send('Profiler.start'); await sleep(4000); const nf = await ev(() => window.__M.n); const { profile } = await pg.send('Profiler.stop');
    const N = new Map(profile.nodes.map(n => [n.id, n])), par = new Map(); for (const n of profile.nodes) for (const c of n.children || []) par.set(c, n.id); const self = new Map(), inc = new Map(), nm = n => (n.callFrame.functionName || '(anon)') + ':' + n.callFrame.lineNumber;
    profile.samples.forEach((id, i) => { const d = profile.timeDeltas[i] / 1000; self.set(nm(N.get(id)), (self.get(nm(N.get(id))) || 0) + d); const seen = new Set(); for (let q = id; q !== undefined; q = par.get(q)) { const k = nm(N.get(q)); if (!seen.has(k)) { seen.add(k); inc.set(k, (inc.get(k) || 0) + d); } } });
    const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([a, b]) => (b / nf).toFixed(2) + ' ' + a).join(' | '); log('CPU profile, ms per frame,', nf, 'frames'); log('SELF', top(self, 30)); log('INCL', top(inc, 55)); br.close(); pg.close();
  } catch (e) { log('ERROR', e.stack || e); code = 1; }
  if (proc) proc.kill(); server.close(); await sleep(800); log('DONE'); process.exit(code);
});
