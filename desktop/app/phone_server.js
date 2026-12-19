// Phone remote: a small LAN web server inside the desktop app. The phone opens the page (QR / address), pairs with a 6-digit code,
// then sends commands (POST /cmd) and gets live state (SSE /events) and the camera picture (MJPEG /cam).
// The page itself, the QR code, the commands and the state all live in the simulator HTML (so they update with the normal updates);
// this file only relays. No dependencies.
const http = require('http'), os = require('os'), crypto = require('crypto');
module.exports = function initPhone({ ipcMain, getWin, log }) {
  const P = { srv: null, port: 0, code: '', page: '<!doctype html><meta charset=utf-8><body style="font:18px sans-serif;background:#0b1220;color:#fff;text-align:center;padding:40px">הסימולטור עדיין נטען. רענן את הדף בעוד רגע.', tokens: new Map(), sse: new Set(), cam: new Set(), fails: [], lockUntil: 0, lastState: '', lastFrame: null };
  const send = (ch, ...a) => { try { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send(ch, ...a); } catch (e) {} };
  const lanIps = () => { const r = []; const n = os.networkInterfaces(); for (const k in n) for (const i of n[k] || []) if (i.family === 'IPv4' && !i.internal) r.push({ name: k, ip: i.address }); const rank = a => /^192\.168\./.test(a.ip) ? 0 : /^10\./.test(a.ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a.ip) ? 2 : 3; return r.sort((a, b) => rank(a) - rank(b)); };
  const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const info = () => ({ running: !!P.srv, port: P.port, code: P.code, ips: lanIps(), phones: [...P.tokens.values()].filter(t => t.live > 0).length, devices: [...P.tokens.values()].map(t => ({ ua: t.ua, live: t.live, since: t.since })), cam: P.cam.size });
  const push = () => send('phone-info', info());
  const auth = (req, u) => { const t = u.searchParams.get('t') || ''; return P.tokens.has(t) ? t : ''; };
  const body = (req, cb) => { let s = '', n = 0; req.on('data', d => { n += d.length; if (n > 4096) { req.destroy(); } else s += d; }); req.on('end', () => { try { cb(JSON.parse(s || '{}')); } catch (e) { cb(null); } }); };
  function handle(req, res) {
    const u = new URL(req.url, 'http://x');
    const hostOk = /^(\d{1,3}(\.\d{1,3}){3}|localhost)(:\d+)?$/.test(req.headers.host || '');   // blocks DNS-rebinding names
    if (!hostOk) { res.writeHead(400); return res.end(); }
    if (req.method === 'POST' && req.headers.origin) { try { if (new URL(req.headers.origin).host !== req.headers.host) { res.writeHead(403); return res.end(); } } catch (e) { res.writeHead(403); return res.end(); } }
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(P.page); }
    if (req.method === 'POST' && u.pathname === '/pair') {
      return body(req, b => {
        const now = Date.now(); P.fails = P.fails.filter(t => now - t < 60000);
        if (now < P.lockUntil) { res.writeHead(429); return res.end('{"err":"locked"}'); }
        if (!b || !eq(b.code || '', P.code)) { P.fails.push(now); if (P.fails.length >= 5) { P.lockUntil = now + 60000; P.fails = []; log('phone: pairing locked 60s'); } res.writeHead(403); return res.end('{"err":"code"}'); }
        const t = crypto.randomBytes(24).toString('hex'); P.tokens.set(t, { ua: String(req.headers['user-agent'] || '').slice(0, 80), live: 0, since: now });
        log('phone: paired', req.socket.remoteAddress); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ t })); push(); send('phone-paired', P.tokens.get(t).ua);
      });
    }
    // USB auto-connect: a loopback-only request can only arrive through "adb reverse" on an authorized USB debugging link to THIS
    // PC (the app itself sets that tunnel up for a recognized DJI controller) - that physical/USB trust stands in for the 6-digit
    // code, so a plugged-in controller app never has to ask its pilot for anything.
    if (req.method === 'POST' && u.pathname === '/pair-usb') {
      const ra = req.socket.remoteAddress || '';
      if (ra !== '127.0.0.1' && ra !== '::1' && ra !== '::ffff:127.0.0.1') { res.writeHead(403); return res.end('{"err":"not-local"}'); }
      const t = crypto.randomBytes(24).toString('hex'); P.tokens.set(t, { ua: String(req.headers['user-agent'] || '').slice(0, 80), live: 0, since: Date.now(), usb: true });
      log('phone: usb auto-paired'); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ t })); push(); send('phone-paired', P.tokens.get(t).ua);
      return;
    }
    const t = auth(req, u);
    if (!t) { res.writeHead(401); return res.end('{"err":"auth"}'); }
    if (req.method === 'GET' && u.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Connection': 'keep-alive' }); res.write('retry: 1500\n\n');
      const c = { res, t }; P.sse.add(c); P.tokens.get(t).live++; push(); if (P.lastState) res.write('data: ' + P.lastState + '\n\n');
      const ka = setInterval(() => { try { res.write(': k\n\n'); } catch (e) {} }, 12000);
      req.on('close', () => { clearInterval(ka); P.sse.delete(c); const tk = P.tokens.get(t); if (tk) tk.live = Math.max(0, tk.live - 1); push(); send('phone-cmd', { c: 'hold-release' }); });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/cam') {
      res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=frm', 'Connection': 'close', 'Pragma': 'no-cache' });
      res.write('--frm\r\n'); P.cam.add(res); push(); if (P.lastFrame) writeFrame(res, P.lastFrame);
      req.on('close', () => { P.cam.delete(res); push(); }); return;
    }
    if (req.method === 'POST' && u.pathname === '/cmd') { return body(req, b => { if (!b || typeof b.c !== 'string' || b.c.length > 40) { res.writeHead(400); return res.end(); } send('phone-cmd', b); res.writeHead(204); res.end(); }); }
    res.writeHead(404); res.end();
  }
  function writeFrame(res, buf) { try { res.write('Content-Type: image/jpeg\r\nContent-Length: ' + buf.length + '\r\n\r\n'); res.write(buf); res.write('\r\n--frm\r\n'); } catch (e) {} }
  function start() {
    if (P.srv) return info();
    P.code = newCode(); P.tokens.clear(); P.fails = []; P.lockUntil = 0;
    return new Promise(resolve => {
      let port = 8787;
      const tryListen = () => {
        const s = http.createServer(handle); s.keepAliveTimeout = 5000;
        s.once('error', e => { if (e.code === 'EADDRINUSE' && port < 8800) { port++; tryListen(); } else { log('phone: server error', e.message); resolve({ running: false, err: e.message }); } });
        s.listen(port, '0.0.0.0', () => { P.srv = s; P.port = port; log('phone: listening', port); resolve(info()); });
      };
      tryListen();
    });
  }
  function stop() { for (const c of P.sse) { try { c.res.end(); } catch (e) {} } for (const r of P.cam) { try { r.end(); } catch (e) {} } P.sse.clear(); P.cam.clear(); P.tokens.clear(); P.lastState = ''; P.lastFrame = null; if (P.srv) { try { P.srv.close(); P.srv.closeAllConnections && P.srv.closeAllConnections(); } catch (e) {} } P.srv = null; P.port = 0; log('phone: stopped'); push(); return info(); }
  ipcMain.handle('phone-start', () => start());
  ipcMain.handle('phone-stop', () => stop());
  ipcMain.handle('phone-info', () => info());
  ipcMain.on('phone-kick', () => { for (const c of P.sse) { try { c.res.end(); } catch (e) {} } for (const r of P.cam) { try { r.end(); } catch (e) {} } P.tokens.clear(); P.code = newCode(); push(); });
  ipcMain.on('phone-page', (e, html) => { if (typeof html === 'string' && html.length < 2e6) P.page = html; });
  ipcMain.on('phone-state', (e, s) => { P.lastState = String(s); const m = 'data: ' + P.lastState + '\n\n'; for (const c of P.sse) { try { c.res.write(m); } catch (er) {} } });
  ipcMain.on('phone-frame', (e, ab) => { const buf = Buffer.from(ab); P.lastFrame = buf; for (const r of P.cam) writeFrame(r, buf); });
  return { start, stop, info };
};
