// How fast does the main menu come up, and how often does the page freeze in the seconds after it? Needs only Node 22+ and Chrome.
//   node menu_bench.js <chrome> <out dir> <ref|app dir> [<ref|app dir> ...]      a git ref (branch, commit) is downloaded from GitHub (update/app), once
// Every version is loaded RUNS times (default 3) in turn, each time with a fresh profile. "menu" = the loading screen starts to close; freezes = main-thread tasks over 50 ms after that;
// "select" = click on the drone screen until the live drone shows; "fly" = click until the second flight frame. env: W, H, RUNS, SEC (seconds watched after the menu), GFX (saved graphics settings, JSON)
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const [, , CHROME, OUT0, ...REFS] = process.argv, OUT = path.resolve(OUT0), W = +(process.env.W || 2560), H = +(process.env.H || 1440), RUNS = +(process.env.RUNS || 3), SEC = +(process.env.SEC || 12);
const RAW = r => `https://raw.githubusercontent.com/elguy24/policeuavsimulator/${r}/update/app/`, sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true }); const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'result.txt'), s + '\n'); };
async function get(ref) {
  if (fs.existsSync(path.join(ref, 'index.html'))) return path.resolve(ref);
  const dir = path.join(OUT, 'app-' + ref.replace(/\W+/g, '_')), f = async p => { const r = await fetch(RAW(ref) + p); if (!r.ok) throw new Error(p + ' ' + r.status); return Buffer.from(await r.arrayBuffer()); };
  fs.mkdirSync(path.join(dir, 'f'), { recursive: true }); const idx = await f('index.html'); fs.writeFileSync(path.join(dir, 'index.html'), idx);
  for (const p of new Set(idx.toString('utf8').match(/f\/[a-z0-9_]+\.[0-9a-f]{10}\.(?:js|css)/g))) if (!fs.existsSync(path.join(dir, p))) fs.writeFileSync(path.join(dir, p), await f(p));
  return dir;
}
const cdp = url => new Promise((ok, no) => { const ws = new WebSocket(url), wait = new Map(); let id = 0; ws.onerror = no; ws.onmessage = m => { const d = JSON.parse(m.data), w = wait.get(d.id); if (w) { wait.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); } };
  ws.onopen = () => ok({ send: (method, params = {}) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); }) }); });
const INIT = `(() => { const M = window.__M = { long: [] }; new PerformanceObserver(l => l.getEntries().forEach(e => M.long.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true });
  let h; Object.defineProperty(window, 'hideBoot', { configurable: true, get: () => h, set: f => { h = function () { M.menu = M.menu || performance.now(); return f.apply(this, arguments); }; } });
  for (const [k, v] of Object.entries({ dji_sim_users: [{ id: 'u1', name: 'T', num: '1234567' }], dji_net_off: true, dji_sim_access: [{ k: 'drone', i: 'm400', s: 'all' }], ...${process.env.GFX ? `{ dji_sim_gfx: ${process.env.GFX} }` : '{}'} })) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v)); })()`;
async function run(dir, prof) {
  const srv = http.createServer((q, s) => { const p = path.join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html')); if (!p.startsWith(dir) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(s); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--ignore-gpu-blocklist', '--force_high_performance_gpu', `--window-size=${W},${H}`, ...(process.env.CHROME_ARGS || '').split(' ').filter(Boolean), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const u = await new Promise((ok, no) => { let b = ''; proc.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error('chrome did not start')), 30000); });
    const tab = (await (await fetch(`http://127.0.0.1:${new URL(u).port}/json`)).json()).find(t => t.type === 'page'), pg = await cdp(tab.webSocketDebuggerUrl);
    await pg.send('Page.enable'); await pg.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
    const ev = async e => { const r = await pg.send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    await pg.send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/` });
    for (let i = 0; i < 600 && !await ev('!!(window.__M && __M.menu)').catch(() => false); i++) await sleep(100);
    await sleep(SEC * 1000);
    const r = await ev(`(() => { const a = __M.long.filter(x => x[0] + x[1] > __M.menu + 5).map(x => Math.round(x[1])); return { menu: Math.round(__M.menu), n: a.length, sum: a.reduce((p, q) => p + q, 0), max: Math.max(0, ...a) }; })()`);
    r.select = await ev(`(async () => { const t = performance.now(); document.querySelector('#ax [data-a=drone]').click(); for (;;) { const c = document.querySelector('.ax-live'); if (c && c.style.opacity === '1') break; if (performance.now() - t > 15000) return -1; await new Promise(r => requestAnimationFrame(r)); } return Math.round(performance.now() - t); })()`);
    await sleep(1500);
    r.fly = await ev(`(async () => { const t = performance.now(); window._scnTry = true; const b = document.querySelector('[data-launch=m400]'); delete b.dataset.lock; b.click(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await new Promise(r => setTimeout(r)); return Math.round(performance.now() - t); })()`);
    r.gpu = await ev(`(() => { const g = document.createElement('canvas').getContext('webgl'), d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''; })()`);
    return r;
  } finally { proc.kill(); srv.close(); await sleep(800); }
}
(async () => {
  const dirs = []; for (const r of REFS) dirs.push(await get(r));
  for (let n = 0; n < RUNS; n++) for (let i = 0; i < REFS.length; i++) { const r = await run(dirs[i], fs.mkdtempSync(path.join(OUT, 'prof-')));
    if (!n && !i) log('gpu', r.gpu); log(`${REFS[i].slice(-24).padEnd(24)} run ${n + 1}: menu ${r.menu} ms | freezes after the menu ${r.n}, total ${r.sum} ms, longest ${r.max} ms | select ${r.select} ms | fly ${r.fly} ms`); }
  process.exit(0);
})().catch(e => { log('ERR', e.stack); process.exit(1); });
