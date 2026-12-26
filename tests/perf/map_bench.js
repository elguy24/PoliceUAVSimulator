// Frame rate of whole maps, side by side in one session (default: judea, urban, galil), on the HIGH END and the laptop presets. Needs only Node 22+ and Chrome.
//   node map_bench.js <chrome> [repo dir | "github"] [out dir] [seconds per case]      env: MAPS=judea,urban,galil PRESETS=hiend,laptop REF=<branch> W H RES
// Reads the source html (update/UAV_Simulator.html + update/src), so a branch can be measured before it is released. The aircraft is pinned to three poses per map.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const CHROME = process.argv[2], SRC = process.argv[3] || 'github', OUT = path.resolve(process.argv[4] || 'map-bench'), SEC = +(process.argv[5] || 3);
const W = +(process.env.W || 2560), H = +(process.env.H || 1440), RES = +(process.env.RES || 1), MAPS = (process.env.MAPS || 'judea,urban,galil').split(','), PRESETS = (process.env.PRESETS || 'hiend,laptop').split(','), RAW = 'https://raw.githubusercontent.com/elguy24/policeuavsimulator/' + (process.env.REF || 'main') + '/update/';
const HOOK = '    window.flightDebrief = dbOpen;\n', ADD = '    window.__B = { state, craft, scene, renderer, gfx, applyGfx, setView, terrainHeight, THREE, presets: GFX_PRESETS };\n';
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
    const seed = { dji_sim_users: [{ id: 'u1', name: 'T', num: '1234567' }], dji_sim_access: [...MAPS.map(i => ({ k: 'map', i, s: 'all' })), { k: 'mis', i: 'free', s: 'all' }, { k: 'drone', i: 'm400', s: 'all' }], dji_net_off: true, dji_gfx_user: true };
    await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: `{const s=${JSON.stringify(seed)};for(const k in s)if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(s[k]));}` });
    for (const map of MAPS) {
      await pg.send('Page.navigate', { url: `http://127.0.0.1:${port}/?m=${map}` }); await sleep(1500); if (!await until(() => !!window.__B && !document.getElementById('boot'), 180000, 'boot')) continue;
      await ev(map => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); document.querySelector('.map-btn[data-map="' + map + '"]').click(); window._scnTry = true; }, map); await sleep(1500);
      await ev(() => document.querySelector('[data-launch="m400"]').click()); await sleep(1500);
      await ev(() => { const b = [...document.querySelectorAll('button')].find(b => /ממנחת ברירת המחדל/.test(b.textContent) && b.getClientRects().length); if (b) b.click(); }); if (!await until(() => !window.__B.state.inHub, 120000, 'launch')) continue;
      const info = await ev(() => { const B = window.__B, T = B.THREE, R = B.renderer, c = B.craft, gl = R.getContext(), M = window.__M = { on: false, n: 0, t: [], tris: 0, calls: 0, js: 0, pose: [0, 60, 0, 0] };
        B.setView('chase'); B.state.armed = true; B.state.phase = 'air'; R.info.autoReset = false; const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = f => raf(t => { if (f.name !== 'loop') return f(t); const [x, h, z, hd] = M.pose, yaw = -hd * Math.PI / 180; c.pos.set(x, B.terrainHeight(x, z) + h, z); c.vel.set(0, 0, 0); c.yaw = yaw; c.quat.setFromEuler(new T.Euler(0, yaw, 0)); R.info.reset(); const t0 = performance.now(); f(t);
          if (M.on) { M.n++; M.js += performance.now() - t0; M.t.push(t); M.tris += R.info.render.triangles; M.calls += R.info.render.calls; } });
        const d = gl.getExtension('WEBGL_debug_renderer_info'); return 'map ' + B.state.map + ' | ' + gl.getParameter(d.UNMASKED_RENDERER_WEBGL); }); log('\n' + info);
      for (const pr of PRESETS) { await ev((pr, res) => { const B = window.__B; Object.assign(B.gfx, B.presets[pr], { dyn: false, vsync: 0 }, pr === 'hiend' ? { res } : {}); B.applyGfx(false); }, pr, RES); await sleep(5000);
        for (const k in POSES) { await ev(p => { window.__M.pose = p; }, POSES[k]); await sleep(2500); await ev(() => { Object.assign(window.__M, { n: 0, t: [], tris: 0, calls: 0, js: 0, on: true }); }); await sleep(SEC * 1000);
          const m = await ev(() => { const M = window.__M; M.on = false; const d = M.t.slice(1).map((v, i) => v - M.t[i]).sort((a, b) => a - b), n = Math.max(1, M.n); return { fps: 1000 * (M.t.length - 1) / (M.t[M.t.length - 1] - M.t[0]), p99: d[Math.floor(d.length * 0.99)], js: M.js / n, tris: M.tris / n, calls: M.calls / n }; });
          log(map.padEnd(9), pr.padEnd(7), k.padEnd(11), 'FPS', m.fps.toFixed(1).padStart(6), ' p99 ms', (m.p99 || 0).toFixed(1).padStart(6), ' js', m.js.toFixed(1).padStart(5), ' calls', Math.round(m.calls), ' ktris', Math.round(m.tris / 1000));
          if (SEC > 0.5) { const sh = await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(path.join(OUT, `${map}_${pr}_${k}.jpg`), Buffer.from(sh.data, 'base64')); } } }
    }
  } catch (e) { log('ERROR', e.stack || e); code = 1; }
  if (proc) proc.kill(); server.close(); await sleep(800); log('DONE'); process.exit(code);
});
