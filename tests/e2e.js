// End-to-end checks for the simulator page (single file or the split update/app/index.html).
// Usage: node tests/e2e.js <path to html> [suite ...]   suites: load flight alpha dfish voice hiend world pin hud hub police school access server mobile web (default: all; web only for the tools/build_web.py folder)
// The page is served on localhost; the section server (police-uav-sim.lovable.app) is replaced by a mock, all other hosts are blocked.
// Exit code 1 when a check fails. Needs the "playwright" package with Chromium.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const FILE = path.resolve(process.argv[2] || path.join(__dirname, '..', 'update', 'UAV_Simulator.html'));
const ALL = ['load', 'flight', 'alpha', 'dfish', 'tbvtol', 'voice', 'hiend', 'world', 'pin', 'hud', 'hub', 'police', 'ftest', 'airx', 'access', 'server', 'motion3', 'mobile'].concat(/[\\/]out[\\/]web[\\/]/.test(FILE) ? ['web'] : []);
// E2E_SHARD=n: run only part n of the default suites (GitHub runs the parts on separate machines, see check.yml). The last part takes every suite not named here, so a new suite is never skipped.
const SHARDS = [['load', 'flight'], ['voice', 'world'], ['mobile', 'hiend'], ['hud', 'server']], SHARD = +process.env.E2E_SHARD || 0;
const SUITES = process.argv.slice(3).length ? process.argv.slice(3) : !SHARD ? ALL : SHARD <= SHARDS.length ? SHARDS[SHARD - 1] : ALL.filter(n => !SHARDS.flat().includes(n));
const LOAD_MS = +process.env.E2E_LOAD_MS || 25000;
// E2E_CSP=1: serve the page under a content security policy like the claude.ai artifact's (own files, inline scripts, data:/blob: media; fetch/XHR/WebSocket only to the page's own origin)
const CSP = process.env.E2E_CSP ? "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:" : null;
const NOW = Date.now(), D = 864e5;
// the simulator's day is the Israel calendar day and it rolls over at midnight there; a run can cross it (CI runs ~25 min), so read the day when it is used and seed neighbouring days too
const ilDay = (off = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(Date.now() + off * D));
const results = []; let failed = 0;
const check = (name, ok, info = '') => { results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); if (!ok) failed++; console.log(results[results.length - 1]); };

// test hooks: expose the debrief offer and the flight record (only in the copy served to the test browser)
const HOOK = ['    window.flightDebrief = dbOpen;\n', '    window.flightDebrief = dbOpen;\n    window.__dbOffer = dbOffer; window.__voice = { VOICE, MX4, SPK, voxStop, range: scnSpkRange, spotKey, mute: m5pMute, pcm: () => VOICE.buf }; window.__shf = SHF; window.__gi = GI; window.__scat = SCAT; window.__eros = EROS; window.__ssr = () => { const c = new THREE.PerspectiveCamera(60, 1.6, 0.3, 3000), r = renderer, U = SRF.u, k = [U.x, U.y], y = terrainHeight(27, -40) + 2, out = {}; c.position.set(27, y, -40); c.lookAt(37, y - 4, -12); c.updateMatrixWorld(); const neg = () => { renderHQ(c); const w = HQ.rt.width, h = HQ.rt.height, b = new Uint16Array(w * h * 4); r.readRenderTargetPixels(HQ.rt, 0, 0, w, h, b); let n = 0; for (let i = 3; i < b.length; i += 4) if (b[i] > 0x9000) n++; return +(n / (w * h)).toFixed(3); }; U.x = U.y = 0.85; out.wet = neg(); out.k = hqComp.uniforms.uSsrK.value; U.x = U.y = 0; out.dry = neg(); out.k0 = hqComp.uniforms.uSsrK.value; out.flag = !!window.SSRK; U.x = k[0]; U.y = k[1]; r.setRenderTarget(null); out.bad = HQ.bad; out.err = r.getContext().getError(); return out; }; window.__vc = () => { const r = renderer, U = skyU, k = U.uCloud.value, hq = gfx.hq, cl = gfx.clouds, out = {}, half = v => { const e = (v >> 10) & 31, m = v & 1023; return e ? Math.pow(2, e - 15) * (1 + m / 1024) : m / 1024 * Math.pow(2, -14); }; VC.force = true; gfx.hq = gfx.clouds = true; const amt = c => { U.uCloud.value = c; vcStep(true); vcStep(true); const q = 256, b = new Uint16Array(q * q * 4); r.readRenderTargetPixels(VC.rt[1], (VC.N - q) / 2, (VC.N - q) / 2, q, q, b); let a = 0, bad = 0; for (let i = 0; i < b.length; i += 4) { const v = half(b[i + 3]); a += v; if (!(v >= 0 && v <= 1.001) || half(b[i]) > 60) bad++; } out.bad = (out.bad || 0) + bad; return +(a / (q * q)).toFixed(3); }; out.none = amt(0); out.full = amt(1); out.x = U.uVC.value.x; out.no = VC.no; U.uCloud.value = k; gfx.clouds = false; vcStep(); out.freed = !VC.rt && U.uVC.value.x === 0; gfx.hq = hq; gfx.clouds = cl; VC.force = false; r.setRenderTarget(null); out.err = r.getContext().getError(); return out; }; window.__mir = () => { const c = new THREE.PerspectiveCamera(60, 1.6, 0.3, 3000), r = renderer, tm = r.toneMapping, vis = scene.children.filter(o => o.visible).length, half = v => { const e = (v >> 10) & 31, m = v & 1023; return e ? Math.pow(2, e - 15) * (1 + m / 1024) : m / 1024 * Math.pow(2, -14); }; c.position.set(118, terrainHeight(118, 148) + 4, 148); c.lookAt(118, 0, 88); c.updateMatrixWorld(); MIR.force = true; MIR.u.value.x = 0; r.toneMapping = THREE.NoToneMapping; const p0 = r.info.programs.length, ih = state.inHub; state.inHub = false; try { mirStep(c, 640, 400); } finally { state.inHub = ih; } r.toneMapping = tm; const o = { on: MIR.u.value.x, no: MIR.no, calls: MIR.calls, vis: vis - scene.children.filter(o => o.visible).length, lakes: MIR.L.every(m => m.visible), cull: CULL.mf === null && CULL.px === 0.5, prog: r.info.programs.length - p0 }; const w = MIR.rt.width, h = MIR.rt.height, b = new Uint16Array(w * h * 4); r.readRenderTargetPixels(MIR.rt, 0, 0, w, h, b); let n = 0, l = 0; for (let i = 3; i < b.length; i += 4) if (half(b[i]) > 0.5) { n++; l += half(b[i - 2]); } o.part = +(n / (w * h)).toFixed(3); o.light = +(l / Math.max(1, n)).toFixed(3); r.setRenderTarget(null); MIR.force = false; o.err = r.getContext().getError(); return o; }; window.__ps = { PS, dust: () => { const w = state.weather, f = gfx.fx; gfx.fx = true; state.weather = "dust"; applyEnv(true); for (let i = 0; i < 40; i++) stepWeatherFx(0.05); psFlush(); const S = PS.sheets, r = renderer, q0 = PS.mesh.visible; r.render(scene, camera); const q = (r.info.programs || []).find(q => q.cacheKey.indexOf("vec4 iA, iB, iC") >= 0 || q.name === "ShaderMaterial" && q.getAttributes().iA >= 0); const o = { sheets: S.length, bad: S.filter(k => !isFinite(k.position.x + k.position.y + k.position.z)).length, n: PS.g.instanceCount, on: q0, linked: !!q && r.getContext().getProgramParameter(q.program, r.getContext().LINK_STATUS) }; state.weather = w; applyEnv(true); stepWeatherFx(0.05); psFlush(); o.left = S.filter(k => k.visible).length; gfx.fx = f; return o; } }; window.__srf = { u: SRF.u, pane: () => { const c = document.createElement("canvas"), i = FM.white.bumpMap.image; c.width = c.height = 128; const x = c.getContext("2d"); x.drawImage(i, 0, 0, 128, 128); const d = x.getImageData(0, 0, 128, 128).data; let g = 0, h = 0; for (let k = 0; k < d.length; k += 4) { if (d[k + 1] > 200 && d[k] < 60) g++; if (d[k + 1] < 40 && d[k] > 60) h++; } return [g, h]; }, rain: () => { const w = state.weather, r = []; state.weather = "rain"; applyEnv(true); r.push(SRF.u.x, SRF.u.y); state.weather = w; applyEnv(true); r.push(SRF.u.x, SRF.u.y); return r; } }; window.__scatR = () => renderer.info.programs; window.__street = () => STREET.n; window.__m3gain = M3.gain; window.__spotCone = () => { const id = state.droneId, m0 = state.spotM, on0 = state.spotlight, k = Object.keys(SPOTS).find(q => SPOTS[q].drones.includes(id) && !SPOTS[q].cam); state.spotM = { [id]: k }; spotPlace(); state.spotlight = true; spotBeam(); const g = spotCone && spotCone.geometry.attributes.position, r = { k, vis: !!spotCone && spotCone.visible, lamp: 9, far: 0 }; if (g) { r.lamp = 0; r.far = 9; for (let i = 0; i < g.count; i++) { const w = Math.hypot(g.getX(i), g.getY(i)), z = g.getZ(i); if (z > -0.01) r.lamp = Math.max(r.lamp, w); if (z < -0.99) r.far = Math.min(r.far, w); } } state.spotM = m0; state.spotlight = on0; spotPlace(); spotBeam(); return r; }; window.__REC = REC; window.__tb = { BBT, bbU, TB, BB, bbMid, bbRect, bbDo, tbPaySet, tbCap, tbReset, acAct, ac: () => AC, spec: () => DRONE_SPECS[state.droneId], energy: stepBattery, wind: updateWind }; window.__df = { DF, VY, dfStart, vyLock, vyUnlock, dfRay, pickTarget, trackCandidates, startTrack, stopTrack, updateTrack, updateCams, updateMovers, gimbalCam, colliders, mx4Ray, terrainHeight }; window.__gal = () => { const H = GAL.houses.find(h => h.F && rmAt(h.F.x, h.F.z)); if (!H) return { on: galOn() }; return { on: galOn(), n: GAL.houses.length, tris: GAL.stats.tris, inside: !!rmAt(H.F.x, H.F.z), roof: +(surfaceHeight(H.F.x, H.F.z, 999) - terrainHeight(H.F.x, H.F.z)).toFixed(1), pad: !!rmAt(craft.pos.x, craft.pos.z), stuck: movers.filter(m => m.kind === "person" && rmBlocked(m.g.position.x, m.g.position.z, 0)).length, road: RG.roads.length }; };\n    window.__state = state; window.__cars = { lodCells, lodStep: () => { lodFrame = 0; lodStep(); } }; window.__pol = { drl: () => drl, dstep: dt => updateDrill(dt), phys: dt => stepPhysics(dt), rth: () => toggleRth(), gates: () => missionTargets, th: terrainHeight, mx: MX4, fc: () => fcS(), ship: () => SHP, ring: () => { releaseCapsule(); for (let i = 0; i < 80; i++) stepDrops(0.05); }, home: sec => { state.auto = \'rth\'; state.rthPhase = \'climb\'; for (let i = 0; i < sec * 25 && !scnRT.done; i++) { WTIME.value += 0.04; stepPhysics(0.04); if (state.missionActive) updateScenario(0.04); if (SHP.D.stand && !SHP.D.autoLand) shipC1(); } }, pad: () => { state.phase = \'landed\'; craft.pos.set(HOME.x, terrainHeight(HOME.x, HOME.z) + 0.5, HOME.z); fcStep(0.05); updateScenario(0.05); }, load: (sec, x, h, z, len) => { for (let i = 0; i < sec * 20; i++) { craft.pos.set(x, h, z); craft.vel.set(0, 0, 0); craft.quat.identity(); droneGroup.position.copy(craft.pos); droneGroup.quaternion.identity(); droneGroup.updateMatrixWorld(true); state.phase = \'air\'; state.agl = h - DRONE_SPECS.fc100.groundClearance - surfaceHeight(x, z, h); fcS().L = len; fcStep(0.05); updateScenario(0.05); } }, water: () => FLOOD && [waterLevelAt(FLOOD.P[scnRT.rp.k].x, FLOOD.P[scnRT.rp.k].z), FLOOD.rise], drop: () => fcRelease(), fcf: FCF, douse: fcfDouse, rel: (x, y, z) => { releaseCapsule(); const d = drops[drops.length - 1]; d.m.position.set(x, y, z); d.v.set(0, 0, 0); for (let i = 0; i < 400 && !d.landed; i++) stepDrops(0.03); return d.at; }, kit: () => [hasDropper(), (state.slots || []).join()], tgv: polTgView, los: q => mx4Los(gimbalCam.position, new THREE.Vector3(q.x, q.y + 1.5, q.z)), gy: terrainHeight, old: m => { state.mission = m; buildPolice(); return POL; }, oldUp: updatePolice, rt: () => scnRT, up: updateScenario, answer: polAnswer, score: () => scnScore(scnRT), cam: gimbalCam, craft, spk: MX4.spk, pola: POLA }; window.__fin = finishMission0; window.__phys = { stepPhysics, stepBattery, craft, AIR, keys, PHYS, scene, renderer, gfxPR, gfx, SHR, applyGfx, setView, HQ };\n    window.__world = { GA, ISR_CITIES, TX, siteTest: () => { const w = state.realMap; state.map = \'israel\'; state.realMap = false; setIsrael(32.981148, 35.439765, \'Meron\'); buildWorld(); const h = RM.d ? RM.d.h0 : 0, S = (x, z) => surfaceHeight(x + SITE.ox, z + SITE.oz, 900) + h; state.realMap = w; return { on: SITE.on, rm: RM.on, bad: isrSiteProblem(), bld: RM.d.bld.length, court: S(11.18, -8.43), dome: S(0, 0), pad: Math.abs(terrainHeight(0, 12)) }; } };\n'];
// test hooks: note which world features were built (landmarks ported from the web copy, city life)
const BUILT = ['desKhan(x, z)', 'desOasis(x, z)', 'lmPlaza(x, z, r)', 'lmFacade(x, z, w, h, d, glass, ry)', 'ulmStadium(x0, z0, x1, z1)', 'ulmTower(x, z, w, h, v, block)', 'ulmClockSquare(x0, z0, x1, z1)', 'ulmWheelPark(x0, z0, x1, z1, lawn)', 'urbanPeople()']
  .map(f => ['function ' + f + ' {', f.split('(')[0]]);
const root = path.dirname(FILE), entry = path.basename(FILE);
// E2E_HOOKED_OUT=<file>: write the whole simulator with the test hooks in it and stop. Build that with tools/build_split.py to test the minified code
// (the hooks are matched by source text, so they cannot be added after minifying).
if (process.env.E2E_HOOKED_OUT) {
  let t = fs.readFileSync(FILE, 'utf8').replace(/(?<=>)\/\*@src (src\/[A-Za-z0-9_.-]+\.js)\*\/(?=<\/script>)/g, (m, q) => fs.readFileSync(path.join(root, q), 'utf8'));
  for (const [a, b] of [HOOK, ...BUILT.map(([a, k]) => [a, a + ` (window.__built = window.__built || []).push('${k}');`])]) { if (!t.includes(a)) { console.error('hook anchor not found: ' + a.trim().slice(0, 60)); process.exit(1); } t = t.replace(a, () => b); }
  fs.writeFileSync(process.env.E2E_HOOKED_OUT, t); process.exit(0);
}
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/' + entry;
  const f = path.normalize(path.join(root, p)); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); s.end(); return; }
  const ext = path.extname(f), type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }[ext] || 'application/octet-stream';
  let body = fs.readFileSync(f); if (ext === '.html' || ext === '.js') { let t = body.toString('utf8');
  // source html (update/UAV_Simulator.html): its big data blocks live in update/src/*.js (tools/srcpack.py) - put them back
  if (ext === '.html' && t.includes('/*@src src/')) { t = t.replace(/(?<=>)\/\*@src (src\/[A-Za-z0-9_.-]+\.js)\*\/(?=<\/script>)/g, (m, q) => fs.readFileSync(path.join(path.dirname(f), q), 'utf8')); body = Buffer.from(t); } if (t.includes(HOOK[0])) { let u = t.replace(HOOK[0], HOOK[1]); for (const [a, k] of BUILT) u = u.replace(a, a + ` (window.__built = window.__built || []).push('${k}');`); body = Buffer.from(u); } }
  const hd = { 'content-type': type }; if (CSP && ext === '.html') hd['content-security-policy'] = CSP; s.writeHead(200, hd); s.end(body);
});

const pbkdfChain = (code, salt, iter, rounds) => { let x = Buffer.from(code); for (let i = 0; i < rounds; i++) x = Buffer.from(crypto.pbkdf2Sync(x, salt, iter, 32, 'sha256').toString('hex')); return x.toString(); };
const J = (r, o, st = 200) => r.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });

// wait until the loading screen has gone (the menu is up), then a short settle for the late-loading models; LOAD_MS is only the ceiling (it used to be a fixed wait on every load)
async function menuReady(p) {
  await p.waitForFunction(() => !document.getElementById('boot') && typeof window.bootStep === 'function', null, { timeout: LOAD_MS, polling: 250 }).catch(() => {});
  await p.waitForTimeout(+process.env.E2E_SETTLE_MS || 3000);
}
async function page(browser, { seed = {}, mock = null, touch = null, onPage = null, init = null } = {}) {
  const ctx = await browser.newContext(touch
    ? { viewport: touch, hasTouch: true, isMobile: true, acceptDownloads: true }
    : { viewport: { width: 1500, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(), errors = []; if (onPage) onPage(p);
  p.on('pageerror', e => errors.push((e.message || '') + ' ' + String(e.stack || '').split('\n')[1]));
  await p.route(/^https?:/, r => { const u = new URL(r.request().url());
    if (u.host === 'localhost:' + PORT) return r.continue();
    if (mock && u.host.includes('police-uav-sim')) return mock(r, u);
    return r.abort(); });
  if (init) await p.addInitScript(init);
  if (touch) await p.addInitScript(() => { window.__MOBILE = true; });   // the phone UI is only built inside the phone app (TOUCHSPLIT1)
  await p.addInitScript(sd => { if (sessionStorage.getItem('e2e-seeded')) return; sessionStorage.setItem('e2e-seeded', '1'); for (const k in sd) localStorage.setItem(k, JSON.stringify(sd[k])); }, seed);
  await p.goto(`http://localhost:${PORT}/`, { timeout: 300000 }); await menuReady(p);
  return { p, ctx, errors };
}
const noErrors = (name, errors) => check(name + ': no page errors', !errors.length, errors.slice(0, 3).join(' | '));

// TBVTOL1: ThunderB-VTOL: wing flight with the lift motors off, fuel by payload, camera lock centred in the video area of the ground-station screen, lift-pack and fuel failsafes, no DJI screen parts
async function suiteTbvtol(b) {
  const { p, ctx, errors } = await page(b);
  await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(2000);
  await p.evaluate(() => document.querySelector('[data-launch="tbvtol"]').click());
  for (let i = 0; i < 60 && await p.evaluate(() => window.__state.inHub); i++) await p.waitForTimeout(1000); await p.waitForTimeout(4000); await p.evaluate(() => window.__phys.setView('gimbal')); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { const X = window.__phys, S = window.__state, F = window.__df, T = window.__tb, c = X.craft, o = {}; if (window.__envRemote) window.__envRemote({ wk: 10, wg: 4 });
    const go = (sec, stop) => { for (let i = 0; i < sec * 60; i++) { for (X.PHYS.i = 0; X.PHYS.i < 2; X.PHYS.i++) X.stepPhysics(1 / 120); X.PHYS.i = 0; F.updateMovers(1 / 60); F.updateTrack(1 / 60); F.updateCams(1 / 60); T.energy(1 / 60); F.gimbalCam.updateMatrixWorld(); if (stop && stop()) return; } };
    o.pay = ['eo', 'sar'].map(k => { S.inHub = true; T.tbPaySet(k); S.inHub = false; return [+T.tbCap().toFixed(1), Math.round(T.spec().flightMin)]; }); S.inHub = true; T.tbPaySet('eo'); S.inHub = false;
    const up = () => { S.armed = true; S.crashed = false; S.spoolUpTimer = 0; S.phase = 'air'; c.vel.set(0, 0, 0); c.pos.set(0, c.pos.y + 90, 0); T.tbReset(); S.batt = [100, 100]; };
    X.setView('gimbal'); up(); go(2); const l0 = T.TB.lift; go(20); o.hov = +(l0 - T.TB.lift).toFixed(1);
    F.dfStart({ k: 'quick', x: c.pos.x + 60, z: c.pos.z - 150, r: 200, alt: 110, dir: 1 }); go(60); o.wing = +F.DF.w.toFixed(2); o.phase = S.phase; const l1 = T.TB.lift; go(10); o.lift = +(T.TB.lift - l1).toFixed(2); o.rpm = Math.round(T.TB.rpm); o.fuel = S.batt[0] < 100;
    T.bbDo('pw'); o.geo = !!F.DF.geo; const m = T.bbMid(), W = innerWidth, H = innerHeight, cam = F.gimbalCam; let e = 0; go(6); for (let i = 0; i < 20 && F.DF.geo; i++) { go(1); const q = F.DF.geo.clone().project(cam); e = Math.max(e, Math.hypot((q.x + 1) / 2 * W - m[0], (1 - q.y) / 2 * H - m[1])); } o.lock = Math.round(e); o.rect = T.bbRect(); o.big = m[0] > W * 0.55 && m[1] < H * 0.45;
    S.batt = [0.01, 0.01]; S.lowRthDone = true; go(120, () => !S.armed); o.dry = [S.armed, S.crashed, +F.DF.w.toFixed(1)];
    return o; });
  await p.waitForTimeout(1500); const ui = await p.evaluate(() => { const v = s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }; return { on: v('#bbg .bb-pan'), map: v('#bb-mc'), dji: ['#p2-status', '#voy .vy-bar', '#p2-batt'].filter(v), tabs: document.querySelectorAll('#bbg .bb-tb button').length }; });
  check('tbvtol: a heavier payload leaves less fuel and less time', r.pay[0][0] === 10 && r.pay[0][1] === 720 && r.pay[1][0] < 5 && r.pay[1][1] < 350, JSON.stringify(r.pay));
  check('tbvtol: hovering drains the lift packs, the wing does not', r.hov > 3 && r.hov < 6 && r.wing > 0.9 && r.lift >= 0 && r.phase === 'air', JSON.stringify(r));
  check('tbvtol: the engine runs on the wing and burns fuel', r.rpm > 4000 && r.rpm < 7200 && r.fuel, r.rpm + ' rpm');
  check('tbvtol: a locked point stays in the centre of the video area', r.geo && r.big && r.lock < 15, r.lock + ' px ' + JSON.stringify(r.rect));
  check('tbvtol: with no fuel it lands on the lift motors', !r.dry[0] && !r.dry[1], JSON.stringify(r.dry));
  check('tbvtol: ground-station screen only, no DJI parts', ui.on && ui.map && ui.tabs === 4 && !ui.dji.length, JSON.stringify(ui));
  // the screen explains itself on hover, and a snapshot lands in the panel under the map with its place and picture
  const tipNow = () => p.evaluate(() => { const e = document.getElementById('bbtip'); return e && e.style.display === 'block' ? e.textContent : ''; });
  // wait for the tooltip to show the expected text (up to 15 s), re-nudging the mouse now and then: a slow machine draws the tooltip late, and a fixed wait made this check depend on speed
  const tip = async (x, y, want) => { let t = ''; for (let i = 0; i < 30; i++) { if (i % 6 === 0) { await p.mouse.move(x - 3, y); await p.mouse.move(x, y); } await p.waitForTimeout(500); t = await tipNow(); if (want ? want.test(t) : t) break; } return t; }, mid = s => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, s);
  const miss = await p.evaluate(() => { const T = window.__tb, out = []; for (const t of ['Control', 'Comm', 'Param', 'Landing']) { T.bbDo('tab:' + t); T.BB.k = ''; } document.querySelectorAll('#bbg [data-bb],#bbg [data-tk]').forEach(b => { const k = b.dataset.tk || b.dataset.bb; if (!T.BBT[k] && !T.BBT[k.split(':')[0]]) out.push(k); }); T.bbDo('tab:Control'); return out; });
  await p.waitForTimeout(500); const tB = await tip(...await mid('#bbg [data-bb="track"]'), /Track/), pf = await p.evaluate(() => { const r = document.getElementById('bb-pfd').getBoundingClientRect(); return [r.x + r.width * 514 / 545, r.y + r.height * 284 / 365]; }), tA = await tip(...pf, /AFL/);
  check('tbvtol: every button and readout has a hover explanation', !miss.length && /Track/.test(tB) && /AFL/.test(tA), JSON.stringify([miss, tB, tA]));
  await p.evaluate(() => { const S = window.__state, c = window.__phys.craft; S.crashed = false; c.pos.y += 60; window.__phys.setView('gimbal'); S.gimbalPitch = -50; window.__tb.BB.big = window.__tb.BB.bigS = false; }); await p.waitForTimeout(1200); await p.evaluate(() => window.__tb.bbDo('snap'));
  let sn = null; for (let i = 0; i < 20; i++) { await p.waitForTimeout(500); sn = await p.evaluate(() => { const B = window.__tb.BB, o = B.mk[0]; return { n: B.mk.length, img: !!(o && o.img), pan: B.pan, name: (document.querySelector('#bb-inf [data-f="nm"]') || {}).value }; }); if (sn.img && sn.name) break; }
  check('tbvtol: a snapshot opens in the panel under the map', sn.n === 1 && sn.img && sn.pan === 'snap' && sn.name === 'Snapshot-1', JSON.stringify(sn));
  noErrors('tbvtol', errors); await ctx.close();
}
// DFLOCK1: the Dragonfish gimbal lock holds the chosen point or target in the picture centre while the aircraft turns, and takes what the pilot tapped
async function suiteWbvtol(b) {   // WBVTOL1: the electric WanderB-VTOL on the same engine and screen as the ThunderB: two batteries, payload-dependent time, its own emergency buttons
  const { p, ctx, errors } = await page(b);
  await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(2000);
  await p.evaluate(() => document.querySelector('[data-launch="wbvtol"]').click());
  for (let i = 0; i < 60 && await p.evaluate(() => window.__state.inHub); i++) await p.waitForTimeout(1000); await p.waitForTimeout(4000); await p.evaluate(() => window.__phys.setView('gimbal')); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { const X = window.__phys, S = window.__state, F = window.__df, T = window.__tb, c = X.craft, o = {}; if (window.__envRemote) window.__envRemote({ wk: 5, wg: 2 });
    const go = (sec, stop) => { for (let i = 0; i < sec * 60; i++) { for (X.PHYS.i = 0; X.PHYS.i < 2; X.PHYS.i++) X.stepPhysics(1 / 120); X.PHYS.i = 0; F.updateMovers(1 / 60); F.updateTrack(1 / 60); F.updateCams(1 / 60); T.energy(1 / 60); F.gimbalCam.updateMatrixWorld(); if (stop && stop()) return; } };
    o.id = S.droneId; o.el = T.ac().el; o.model = !!X.scene.getObjectByName('wbPush');
    o.pay = ['eo', 'map'].map(k => { S.inHub = true; T.tbPaySet(k); S.inHub = false; return Math.round(T.spec().flightMin); }); S.inHub = true; T.tbPaySet('eo'); S.inHub = false;
    const up = () => { S.armed = true; S.crashed = false; S.spoolUpTimer = 0; S.phase = 'air'; c.vel.set(0, 0, 0); c.pos.set(0, c.pos.y + 90, 0); T.tbReset(); S.batt = [100, 100]; };
    up(); go(2); const l0 = T.TB.lift; go(20); o.hov = +(l0 - T.TB.lift).toFixed(1);
    F.dfStart({ k: 'quick', x: c.pos.x + 60, z: c.pos.z - 150, r: 200, alt: 110, dir: 1 }); go(60); o.wing = +F.DF.w.toFixed(2); o.phase = S.phase; const l1 = T.TB.lift, b1 = S.battery; go(30); o.lift = +(T.TB.lift - l1).toFixed(2); o.rpm = Math.round(T.TB.rpm); o.W = Math.round(T.TB.flow); o.bat = +(b1 - S.battery).toFixed(2);
    const y0 = c.pos.y; T.acAct('hcut'); go(15); o.cut = [T.TB.hcut, Math.round(T.TB.rpm), +(y0 - c.pos.y).toFixed(0), +F.DF.w.toFixed(2), S.armed]; T.acAct('hcut'); go(5); o.back = Math.round(T.TB.rpm);
    S.batt = [0.01, 0.01]; S.lowRthDone = true; go(150, () => !S.armed); o.dry = [S.armed, S.crashed, +F.DF.w.toFixed(1)];
    return o; });
  check('wbvtol: launches on its own model, electric', r.id === 'wbvtol' && r.el && r.model, JSON.stringify(r));
  check('wbvtol: flight time depends on the payload (about 3 h)', r.pay[0] > 170 && r.pay[0] < 190 && r.pay[1] < r.pay[0], JSON.stringify(r.pay));
  check('wbvtol: hovering drains the VTOL battery, the wing does not', r.hov > 5 && r.hov < 12 && r.wing > 0.9 && r.lift >= 0 && r.phase === 'air', JSON.stringify(r));
  check('wbvtol: the pusher runs on the wing and drains the flight battery', r.rpm > 2600 && r.rpm < 7000 && r.W > 250 && r.W < 900 && r.bat > 0.1 && r.bat < 0.6, JSON.stringify(r));
  check('wbvtol: H-CUT stops the pusher and the wing glides down', r.cut[0] && r.cut[1] < 300 && r.cut[2] > 5 && r.cut[3] > 0.9 && r.cut[4] && r.back > 2600, JSON.stringify(r.cut) + ' ' + r.back);
  check('wbvtol: with an empty flight battery it lands on the lift motors', !r.dry[0] && !r.dry[1], JSON.stringify(r.dry));
  const miss = await p.evaluate(() => { const T = window.__tb, out = []; for (const t of ['Control', 'Comm', 'Param', 'Landing']) { T.bbDo('tab:' + t); T.BB.k = ''; } document.querySelectorAll('#bbg [data-bb],#bbg [data-tk]').forEach(b => { const k = b.dataset.tk || b.dataset.bb; if (!T.BBT[k] && !T.BBT[k.split(':')[0]]) out.push(k); }); T.bbDo('tab:Control'); return out.concat(['hcut', 'vcut', 'qhov', 'qland'].filter(k => !document.querySelector(`#bbg [data-bb="${k}"]`)).map(k => 'no button ' + k)); });
  check('wbvtol: its emergency buttons are there and every button has a hover explanation', !miss.length, JSON.stringify(miss));
  noErrors('wbvtol', errors); await ctx.close();
}
async function suiteDfish(b) {
  const { p, ctx, errors } = await page(b);
  await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(2000);
  await p.evaluate(() => document.querySelector('[data-launch="dfish"]').click());
  for (let i = 0; i < 60 && await p.evaluate(() => window.__state.inHub); i++) await p.waitForTimeout(1000); await p.waitForTimeout(6000);
  const r = await p.evaluate(() => { const X = window.__phys, S = window.__state, F = window.__df, c = X.craft, W = innerWidth, H = innerHeight, o = {}, V3 = c.pos.constructor;
    if (window.__envRemote) window.__envRemote({ wk: 10, wg: 4 });
    const go = (sec, f) => { for (let i = 0; i < sec * 60; i++) { for (X.PHYS.i = 0; X.PHYS.i < 2; X.PHYS.i++) X.stepPhysics(1 / 120); X.PHYS.i = 0; F.updateMovers(1 / 60); F.updateTrack(1 / 60); F.updateCams(1 / 60); F.gimbalCam.updateMatrixWorld(); if (f) f(i / 60); } };
    const px = P => { const q = P.clone().project(F.gimbalCam); return q.z > 1 ? 9999 : Math.hypot(q.x * W / 2, q.y * H / 2); };
    const hold = (P, sec) => { let m = 0, gy = S.gimbalYaw, w = 0; go(5); go(sec, () => { if (Math.abs(S.gimbalYaw - gy) > 0.8) { w = 90; o.unw = (o.unw || 0) + 1; } gy = S.gimbalYaw; if (w > 0) w--; else m = Math.max(m, px(P())); }); return Math.round(m); };   // the 1.5 s after the gimbal unwinds at its mechanical end stop do not count
    X.setView('gimbal'); S.armed = true; S.spoolUpTimer = 0; S.phase = 'air'; c.vel.set(0, 0, 0); c.pos.y += 120;
    go(0.2); S.gimbalPitch = -25; o.start = F.dfStart({ k: 'quick', x: c.pos.x + 60, z: c.pos.z - 150, r: 150, alt: 120, dir: 1 }); go(60);
    o.wing = +F.DF.w.toFixed(2); o.phase = S.phase;
    const pt = F.dfRay(W * 0.75, H * 0.6); o.pt = !!pt; if (!pt) return o;
    F.vyLock(W * 0.75, H * 0.6); if (S.track) { F.stopTrack(); F.DF.geo = pt; }
    o.wide = hold(() => F.DF.geo, 40);
    S.lens = 'zoom'; S.zoomIdx = 7; o.zoom = hold(() => F.DF.geo, 40); o.fov = +F.gimbalCam.fov.toFixed(2); S.lens = 'wide'; S.zoomIdx = 0; F.vyUnlock();
    const t = F.trackCandidates().find(q => q.pos().distanceTo(c.pos) < 900); o.t = t && t.name; if (t) { F.startTrack(t); S.track.autoZoom = false; o.track = hold(() => t.pos(), 40); }
    // after the release the picture stays where it was: no jump
    { const a = F.gimbalCam.quaternion.clone(); F.vyUnlock(); F.DF.gtc = null; go(0.2); o.rel = +(F.gimbalCam.quaternion.angleTo(a) * 57.3).toFixed(1); }
    // a tap on a building takes the building, not the ground behind it and not an animal standing nearby
    { let best = null; F.gimbalCam.updateMatrixWorld();
      const bl = F.colliders.filter(q => q.type === 'box' && !q.mission && q.hx > 4 && q.hz > 4 && q.topY - F.terrainHeight(q.x, q.z) > 6 && Math.hypot(q.x - c.pos.x, q.z - c.pos.z) < 700).sort((m, n) => Math.hypot(m.x - c.pos.x, m.z - c.pos.z) - Math.hypot(n.x - c.pos.x, n.z - c.pos.z)); o.nb = bl.length;
      const q = bl[Math.min(2, bl.length - 1)]; if (q) { const roof = new V3(q.x, q.topY, q.z); F.DF.geo = roof; go(5); F.DF.geo = null; F.gimbalCam.updateMatrixWorld(); const s = roof.clone().project(F.gimbalCam), sx = (s.x + 1) / 2 * W, sy = (1 - s.y) / 2 * H;
        const cow = F.trackCandidates().find(m => m.ref.g); const keep = cow.ref.g.position.clone(); const sd = new V3(1, 0, 0).applyQuaternion(F.gimbalCam.quaternion), k = roof.distanceTo(c.pos) * Math.tan(F.gimbalCam.fov * Math.PI / 360) / (H / 2) * 85; cow.ref.g.position.copy(roof).addScaledVector(sd, k);
        F.vyLock(sx, sy); o.roofTrack = !!S.track; o.roof = F.DF.geo ? +F.DF.geo.distanceTo(roof).toFixed(1) : -1; F.vyUnlock();
        const e = cow.pos().project(F.gimbalCam); F.vyLock((e.x + 1) / 2 * W + 12, (1 - e.y) / 2 * H); o.near = !!S.track && S.track.t.ref === cow.ref; F.vyUnlock(); cow.ref.g.position.copy(keep); } }
    return o; });
  check('dfish: flies a circle on the wing', r.wing > 0.9 && r.phase === 'air', JSON.stringify(r));
  check('dfish: a locked ground point stays in the picture centre while turning (wide)', r.wide < 12, r.wide + ' px');
  check('dfish: a locked ground point stays in the picture centre while turning (zoom)', r.zoom < 25, r.zoom + ' px, fov ' + r.fov);
  check('dfish: a locked target stays in the picture centre while turning', r.track < 15, r.t + ' ' + r.track + ' px');
  check('dfish: releasing the lock does not jump the picture', r.rel < 6, r.rel + ' deg');
  check('dfish: a tap on a building locks on the building, not on an animal nearby', !r.roofTrack && r.roof >= 0 && r.roof < 4, JSON.stringify(r));
  check('dfish: a tap on a target locks on it', r.near === true);
  if (process.env.E2E_SHOT) { await p.evaluate(() => { const F = window.__df, S = window.__state; F.updateCams(1 / 60); F.vyLock(innerWidth * 0.7, innerHeight * 0.55); }); await p.waitForTimeout(9000); await p.screenshot({ path: process.env.E2E_SHOT }); }
  noErrors('dfish', errors); await ctx.close();
}

async function suiteLoad(b) {
  const { p, ctx, errors } = await page(b);
  check('load: hub is shown', await p.evaluate(() => !!document.getElementById('hub-overlay') && !document.getElementById('hub-overlay').classList.contains('hidden')));
  check('load: three.js ready', await p.evaluate(() => !!window.THREE));
  check('load: loading screen reached 100% and closed', await p.evaluate(() => !document.getElementById('boot') && typeof window.bootStep === 'function'));
  { const n = await p.evaluate(() => ({ menu: document.querySelectorAll('#hub-overlay .mb[data-a="go"]').length, fly: document.querySelectorAll('#hub-overlay .ax-go').length }));
    check('load: one fly button on the hub screen (none in the menu)', n.menu === 0 && n.fly === 1, JSON.stringify(n)); }
  { // THEMES2: every theme in the settings picker can be chosen, is remembered and paints its own scene; a stored theme that no longer exists falls back to the dark one
    const r = await p.evaluate(() => { const o = { bad: [] }; document.querySelector('#ax-h [data-a="settings"]').click(); const bs = [...document.querySelectorAll('#ax-s .thp [data-th-pick]')]; o.ids = bs.map(x => x.dataset.thPick);
      const was = localStorage.getItem('dji_theme'), seen = new Set(), AA = /^(ops|dusk|hangar|sky|forge)$/;   /* AAA1: the four game-menu themes keep the dark palette and set data-aa instead of data-th */ bs.forEach(x => { x.click(); const bg = getComputedStyle(document.querySelector('#ax .ax-bg')).backgroundImage; seen.add(bg);
        if (window.uiTheme() !== x.dataset.thPick || !x.classList.contains('on') || document.querySelectorAll('#ax-s .thp .on').length !== 1 || (AA.test(x.dataset.thPick) ? document.documentElement.getAttribute('data-aa') !== x.dataset.thPick || document.documentElement.hasAttribute('data-th') || !getComputedStyle(document.documentElement).getPropertyValue('--th-' + x.dataset.thPick) : (x.dataset.thPick !== 'classic' && !/^url\("data:image\/webp/.test(bg)) || document.documentElement.hasAttribute('data-aa'))) o.bad.push(x.dataset.thPick); });
      o.scenes = seen.size; localStorage.setItem('dji_theme', 'royal'); o.gone = window.uiTheme(); if (was === null) localStorage.removeItem('dji_theme'); else localStorage.setItem('dji_theme', was);
      window.setUiTheme(window.uiTheme(), true); document.querySelector('#ax .axs.on [data-a="hub"]').click(); return o; });
    check('load: theme picker', r.ids.length === 12 && r.scenes === 7 && !r.bad.length && r.gone === 'classic', JSON.stringify(r)); }
  { // DARKCOL1: the dark theme's colours are chips inside it, not themes: each one paints its own look, is remembered, comes back after another theme, and the chips hide with other themes
    const r = await p.evaluate(() => { const o = { bad: [] }, H = document.documentElement, was = [localStorage.getItem('dji_theme'), localStorage.getItem('dji_dark')], q = s => document.querySelector(s), seen = new Set();
      q('#ax-h [data-a="settings"]').click(); q('#ax-s [data-th-pick="classic"]').click(); const ids = window.UI_DARK.map(c => c[0]); o.n = document.querySelectorAll('#ax-s .thc button').length;
      for (const c of ids) { q('#ax-s [data-dk-pick="' + c + '"]').click(); seen.add(getComputedStyle(q('#ax .ax-bg')).backgroundImage);
        if ((H.dataset.th || '') !== c || window.uiTheme() !== 'classic' || localStorage.getItem('dji_dark') !== c || document.querySelectorAll('#ax-s .thc .cur').length !== 1) o.bad.push(c); }
      o.looks = seen.size; q('#ax-s [data-th-pick="light"]').click(); o.hidden = getComputedStyle(q('#ax-s .thc')).display; q('#ax-s [data-th-pick="classic"]').click(); o.back = H.dataset.th === ids[ids.length - 1];
      ['dji_theme', 'dji_dark'].forEach((k, i) => was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i])); window.setUiTheme(window.uiTheme(), true); q('#ax .axs.on [data-a="hub"]').click(); return o; });
    check('load: dark theme colours', r.n === 9 && r.looks === 9 && !r.bad.length && r.hidden === 'none' && r.back, JSON.stringify(r)); }
  // the check needs something to keep out: put pilot data in storage for the export, then take it away again
  const PRIVATE = ['dji_sim_users', 'dji_sim_recs', 'dji_sim_cur', 'dji_sim_lastid', 'dji_sim_access', 'dji_sim_assign', 'dji_sim_courses', 'dji_sim_errs', 'dji_sim_log', 'dji_sim_pin', 'dji_sim_adm', 'dji_dbhist'];
  const before = await p.evaluate(ks => ks.map(k => { const v = localStorage.getItem(k); localStorage.setItem(k, '"e2e-private"'); return [k, v]; }), PRIVATE);
  const dl = p.waitForEvent('download', { timeout: 10000 }).catch(() => null);
  await p.evaluate(() => window.uavSettingsExport && window.uavSettingsExport()); const d = await dl;
  await p.evaluate(b => b.forEach(([k, v]) => v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)), before);
  { const keys = d ? Object.keys(JSON.parse(fs.readFileSync(await d.path(), 'utf8')).items || {}) : [];
    check('load: settings export has no pilot data', keys.length > 0 && !keys.some(k => PRIVATE.includes(k)), d ? keys.join(',') : 'nothing was exported'); }
  { // DJI smart controller (RC Plus / RC Plus 2 / RC Pro) over Wi-Fi: the controller's browser streams its sticks; the controller check shows them
    const r = await p.evaluate(async () => { const m = document.getElementById('modal-rc'); m.classList.remove('hidden'); m.classList.add('flex'); let src = '';
      for (let i = 0; i < 60 && !/Wi-Fi/.test(src); i++) { window.PHONE.cmd({ c: 'rcax', a: [0.6, -0.9, 0, 0.7, 0, 0], b: 5, nb: 12, id: 'DJI RC Plus 2', model: 'RC Plus 2' }); await new Promise(r => setTimeout(r, 100)); src = (document.getElementById('rcv-src') || {}).textContent || ''; }
      const w = document.getElementById('rc-wifi-status').textContent; m.classList.add('hidden'); m.classList.remove('flex'); return { src, w }; });
    check('load: RC Plus 2 sticks over Wi-Fi reach the controller check', /RC Plus 2 \(Wi-Fi\)/.test(r.src) && /מחובר/.test(r.w), JSON.stringify(r));
  }
  { // the Android app on the controller (RC Pro) feeds sticks and buttons through window.__androidRc
    const r = await p.evaluate(async () => {
      const m = document.getElementById('modal-rc'); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
      let src = ''; for (let i = 0; i < 60 && !/App/.test(src); i++) { window.__androidRc({ c: 'rcax', a: [0.4, -0.5, 0, 0.2], b: 3, nb: 17, id: 'DJI RC Pro', model: 'RC Pro' }); await new Promise(r => setTimeout(r, 100)); src = (document.getElementById('rcv-src') || {}).textContent || ''; }
      if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } return { src }; });
    check('load: RC Pro app input reaches the controller check', /RC Pro \(App\)/.test(r.src), JSON.stringify(r));
    const d = await p.evaluate(async () => { // the app always reports "RC Pro": C3 proves an RC Plus, C4 an RC Plus 2
      const m = document.getElementById('modal-rc'), out = []; m.classList.remove('hidden'); m.classList.add('flex');
      for (const b of [0, 64, 0, 128, 0]) { for (let i = 0; i < 6; i++) { window.__androidRc({ a: [0, 0, 0, 0, 0, 0, 0, 0], b, nb: 17, id: 'DJI RC Pro Enterprise', model: 'RC Pro', raw: [b, 0, 0, 0, 0, 0] }); await new Promise(r => setTimeout(r, 90)); } out.push(document.getElementById('rcp-name').textContent.replace('· ', '')); }
      m.classList.add('hidden'); m.classList.remove('flex'); return out; });
    check('load: the controller model is recognised by its buttons', d.join() === 'RC Pro,RC Plus,RC Plus,RC Plus 2,RC Plus 2', d.join());
    const u = await p.evaluate(async () => { // the desktop app passes on the User-Agent of the paired controller, which holds its model name
      const m = document.getElementById('modal-rc'), out = []; m.classList.remove('hidden'); m.classList.add('flex');
      const ua = n => 'Dalvik/2.1.0 (Linux; U; Android 10; ' + n + ' Build/QKQ1.200830.002)', phone = ua('23113RKC6G');
      for (const l of [['DJI RC Pro'], ['DJI RC Plus'], ['DJI RC Plus 2'], ['rm510b']]) { window.__rcpDevices({ devices: l.map(n => ({ ua: ua(n) })).concat({ ua: phone }) }); for (let i = 0; i < 6; i++) { window.__androidRc({ a: [0, 0, 0, 0, 0, 0, 0, 0], b: 0, nb: 17, id: 'DJI RC Pro Enterprise', model: 'RC Pro', raw: [0, 0, 0, 0, 0, 0] }); await new Promise(r => setTimeout(r, 90)); } out.push(document.getElementById('rcp-name').textContent.replace('· ', '')); }
      window.__rcpDevices({ devices: [] }); m.classList.add('hidden'); m.classList.remove('flex'); return out; });
    check('load: the controller model is read from the name it sends', u.join() === 'RC Pro,RC Plus,RC Plus 2,RC Pro', u.join());
  }
  { // desktop app with no DJI port (smart controllers show only as a file-transfer device): another COM port is never opened
    const r = await p.evaluate(async () => {
      let opened = false; const X = { getInfo: () => ({ usbVendorId: 0x8087 }), open: async () => { opened = true; } };
      Object.defineProperty(navigator, 'serial', { configurable: true, value: { requestPort: async () => X, getPorts: async () => [], addEventListener() {} } });
      const m = document.getElementById('modal-rc'); m.classList.remove('hidden'); m.classList.add('flex'); document.getElementById('btn-rc-dji').click(); await new Promise(r => setTimeout(r, 600));
      const st = document.getElementById('rc-dji-status').textContent; m.classList.add('hidden'); m.classList.remove('flex'); return { opened, st }; });
    check('load: DJI RC by cable: a non-DJI port is not opened and Wi-Fi is suggested', !r.opened && /לא נמצא שלט DJI/.test(r.st) && /Wi-Fi/.test(r.st), JSON.stringify(r));
  }
  { // DJI RC over USB (Web Serial, faked): a port that sends nothing is left for the next one; stick reports of another length (smart controllers) are read
    const r = await p.evaluate(async () => {
      const ch = v => { const x = Math.round(v * 660 + 1024); return [x & 255, x >> 8]; };
      const pk = () => { const b = new Uint8Array(44); b[0] = 0x55; b[1] = 44; b[2] = 4; b[9] = 6; b[10] = 1; [[13, 0.5], [16, 0.8], [19, -0.6], [22, 0.3], [25, 0]].forEach(([o, v]) => { const [lo, hi] = ch(v); b[o] = lo; b[o + 1] = hi; }); return b; };
      const mk = good => ({ getInfo: () => ({ usbVendorId: 0x2ca3 }), open: async () => {}, close: async () => {}, writable: new WritableStream({ write() {} }),
        readable: new ReadableStream({ start(c) { if (good) { const iv = setInterval(() => { try { c.enqueue(pk()); } catch (e) { clearInterval(iv); } }, 20); } } }) });
      const A = mk(false), B = mk(true); Object.defineProperty(navigator, 'serial', { configurable: true, value: { requestPort: async () => A, getPorts: async () => [A, B], addEventListener() {} } });
      const m = document.getElementById('modal-rc'); m.classList.remove('hidden'); m.classList.add('flex'); document.getElementById('btn-rc-dji').click();
      let src = ''; for (let i = 0; i < 150 && src !== 'DJI RC (USB)'; i++) { await new Promise(r => setTimeout(r, 100)); src = document.getElementById('rcv-src').textContent; }
      const st = document.getElementById('rc-dji-status').textContent; m.classList.add('hidden'); m.classList.remove('flex'); return { src, st, diag: JSON.stringify(window.__rcDiag) }; });
    check('load: DJI RC by cable: tries the next port, reads smart-controller stick reports', r.src === 'DJI RC (USB)' && /מחובר בכבל/.test(r.st), JSON.stringify(r));
  }
  noErrors('load', errors); await ctx.close();
  { // graphics settings saved by an older version still load: one "post" switch becomes the separate effects, 0 values from an old menu are repaired
    const { p: q, ctx: c2, errors: e2 } = await page(b, { seed: { dji_sim_gfx: { vsync: 1, res: 0, shadow: 2048, sdist: 0, veg: 1, view: 1, post: true, fps: true } } });
    const g = await q.evaluate(() => { const G = window.__phys.gfx; return { res: G.res, sdist: G.sdist, post: G.post, subs: ['pSsao', 'pBloom', 'pDof', 'pRays', 'pHaze', 'pLens'].every(k => G[k] === true), fps: G.fps }; });
    check('load: older saved graphics settings still load', g.res > 0 && g.sdist > 0 && g.post === true && g.subs && g.fps === true, JSON.stringify(g));
    noErrors('load (older settings)', e2); await c2.close();
  }
}

async function suiteFlight(b) {
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] } });
  for (const [map, mis, drone] of [['airfield', 'free', 'm300'], ['range', 'dr6', 'fc100']]) {
    await p.evaluate(([map, mis]) => { const mb = document.querySelector(`.map-btn[data-map="${map}"]`); if (mb) mb.click(); const s = document.getElementById('hub-mission'); if (s) { s.value = mis; s.dispatchEvent(new Event('change')); } }, [map, mis]);
    await p.waitForTimeout(3000);
    const launched = await p.evaluate(d => { const c = document.querySelector(`[data-launch="${d}"]`); if (!c) return false; c.click(); return true; }, drone);
    check(`flight ${map}/${mis}/${drone}: launched`, launched);
    await p.waitForTimeout(12000); await p.keyboard.press('KeyT'); await p.waitForTimeout(6000);
    await p.keyboard.down('KeyW'); await p.keyboard.down('ArrowUp'); await p.waitForTimeout(3000); await p.keyboard.up('ArrowUp'); await p.keyboard.up('KeyW');
    await p.keyboard.press('Escape'); await p.waitForTimeout(1000); await p.keyboard.press('Escape'); await p.waitForTimeout(4000);
  }
  { // flight physics: the same stick input gives the same flight at 30 and 144 fps; ground effect only near the ground; a low battery climbs slower
    await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(2000);
    await p.evaluate(() => document.querySelector('[data-launch="m300"]').click()); await p.waitForTimeout(8000);
    await p.keyboard.press('KeyT'); await p.waitForTimeout(9000);
    const r = await p.evaluate(() => { const X = window.__phys, S = window.__state, c = X.craft; if (!X) return { err: 'no hook' };
      if (window.__envRemote) window.__envRemote({ wk: 0, wg: 0 }); S.auto = null;
      S.armed = true; S.spoolUpTimer = 0; S.phase = 'air'; c.vel.set(0, 0, 0); X.stepPhysics(1 / 120); c.pos.y += 30 - (S.agl || 0); c.vel.set(0, 0, 0); c._holdY = null; X.stepPhysics(1 / 120);   // hovering at 30 m
      const snap = () => { const o = {}; for (const k in c) { const v = c[k]; o[k] = v && v.clone ? v.clone() : (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v); } return [o, JSON.parse(JSON.stringify({ batt: S.batt, battery: S.battery, phase: S.phase, agl: S.agl }))]; };
      const restore = ([o, s]) => { for (const k in o) { const v = o[k]; if (v && v.clone && c[k] && c[k].copy) c[k].copy(v); else c[k] = v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; } Object.assign(S, s); };
      const fly = (fps, sec, set) => { for (const k in X.keys) X.keys[k] = false; Object.assign(X.keys, set); const dt = 1 / fps; for (let f = 0; f < Math.round(sec * fps); f++) { const n = Math.min(6, Math.max(1, Math.ceil(dt * 120 - 1e-6))), h = dt / n; for (X.PHYS.i = 0; X.PHYS.i < n; X.PHYS.i++) X.stepPhysics(h); X.PHYS.i = 0; } for (const k in X.keys) X.keys[k] = false; return { p: c.pos.clone(), v: c.vel.clone() }; };
      X.stepBattery(0); const base = snap(); const y0 = c.pos.y, x0 = c.pos.clone();
      const a = fly(30, 2, { ArrowUp: true }); restore(base); const b = fly(144, 2, { ArrowUp: true }); restore(base);
      const da = a.p.distanceTo(x0), db = b.p.distanceTo(x0), dd = a.p.distanceTo(b.p);
      const geHigh = (X.stepPhysics(1 / 120), X.AIR.ge);
      const full = fly(60, 1.5, { KeyW: true }).p.y - y0; restore(base); S.batt = S.batt.map(() => 16); X.stepBattery(0);
      const low = fly(60, 1.5, { KeyW: true }).p.y - y0, k = S.battClimbK; restore(base); X.stepBattery(0);
      c.pos.y -= S.agl - 0.35; c.vel.set(0, 0, 0); X.stepPhysics(1 / 120); const geLow = X.AIR.ge; restore(base);
      return { da: +da.toFixed(2), db: +db.toFixed(2), dd: +dd.toFixed(3), geHigh, geLow: +geLow.toFixed(2), full: +full.toFixed(2), low: +low.toFixed(2), k: +(k || 0).toFixed(2), agl: +(S.agl || 0).toFixed(1) }; });
    check('physics: same flight at 30 and 144 fps (2 s forward stick)', r.da > 3 && r.dd < Math.max(0.15, r.da * 0.03), JSON.stringify(r));
    check('physics: ground effect near the ground only', r.geHigh === 0 && r.geLow > 0.3, JSON.stringify(r));
    check('physics: a low battery (16 %) climbs a little slower (voltage sag)', r.k < 0.9 && r.full > 3 && r.low < r.full * 0.95 && r.low > r.full * 0.6, JSON.stringify(r));
    await p.keyboard.press('Escape'); await p.waitForTimeout(1000); await p.keyboard.press('Escape'); await p.waitForTimeout(3000);
  }
  { // graphics have one owner each: one shadow-casting sun, the pixel ratio comes from the one resolution controller, the shadow box leans toward the view
    const r = await p.evaluate(async () => { const X = window.__phys; const ls = []; X.scene.traverse(o => { if (o.isLight && o.castShadow) ls.push(o.type); });
      document.querySelector('[data-launch="m300"]').click(); await new Promise(r => setTimeout(r, 8000));
      let boxes = 0, dup = 0, shb = 0; X.scene.traverse(o => { if (o.isMesh && o.fig === 3 && !o.isSkinnedMesh) shb++; if (o.isMesh && Array.isArray(o.material) && o.geometry.type === 'BoxGeometry') { boxes++; if (o.geometry.groups.length > new Set(o.material).size) dup++; } });
      const pr = X.renderer.getPixelRatio(), want = X.gfxPR(); return { boxes, dup, shb, ls, sh: +X.gfx.shadow || 0, pr: +pr.toFixed(3), want: +want.toFixed(3), d: +X.SHR.d.length().toFixed(2) }; });
    check('graphics: at most one shadow-casting light (the sun, when shadows are on)', r.ls.length === (r.sh > 0 ? 1 : 0) && r.ls.every(t => t === 'DirectionalLight'), JSON.stringify(r));
    check('graphics: pixel ratio set by the one resolution controller', Math.abs(r.pr - r.want) < 0.01, JSON.stringify(r));
    check('graphics: shadow box follows the view heading in flight', r.d > 0.5, JSON.stringify(r));
    check('graphics: building walls are joined (no box drawn once per face) and cast one shadow per cell', r.boxes < 30 && r.dup === 0 && r.shb > 0, JSON.stringify(r));
    const sc = await p.evaluate(() => window.__spotCone()); check('graphics: the spotlight shaft is narrow at the lamp and wide at the far end', sc.vis && sc.lamp < 0.01 && sc.far > 0.9 && sc.far < 1.01, JSON.stringify(sc));
    await p.keyboard.press('Escape'); await p.waitForTimeout(1000); await p.keyboard.press('Escape'); await p.waitForTimeout(3000);
  }
  { // Matrice 400: the LiDAR read-outs are right-to-left label/value rows
    await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(2000);
    await p.evaluate(() => document.querySelector('[data-launch="m400"]').click()); await p.waitForTimeout(8000);
    const li = await p.evaluate(() => { const e = document.getElementById('lidar-info'); return { rows: e.children.length, dir: getComputedStyle(e).direction, t: e.innerText.replace(/\s+/g, ' ') }; });
    check('flight m400: LiDAR rows read right to left', li.rows === 4 && li.dir === 'rtl' && /מכשול קרוב/.test(li.t), JSON.stringify(li));
    await p.keyboard.press('Escape'); await p.waitForTimeout(1000); await p.keyboard.press('Escape'); await p.waitForTimeout(3000);
  }
  { // guided first flight is offered, the controller window has a live check, mission end shows one unified card
    check('flight: guided first flight in the mission list', await p.evaluate(() => !!document.querySelector('#hub-mission option[value="tut"]')));
    check('flight: controller window has the live stick check', await p.evaluate(() => !!document.querySelector('#modal-rc #rcv .rcv-st, #modal-rc #rcv')));
    await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(2000);
    await p.evaluate(() => document.querySelector('[data-launch="m300"]').click()); await p.waitForTimeout(8000);
    const wh = await p.evaluate(async () => { // RC Plus zoom wheel (axis 6 = SDK amount / 660): an amount that returns to 0, then a running position; a resting value must not keep zooming
      // Packets are sent in bursts, as they arrive after a stutter, so the result does not depend on the speed of the machine
      const S = window.__state, z = ms => new Promise(r => setTimeout(r, ms)), out = [], now = () => S.lens === 'wide' ? 0 : S.zoomIdx, scn = window.__phys.scene; let v = 0, fr = 0, on = true;
      (function tick() { fr++; if (on) requestAnimationFrame(tick); })(); scn.visible = false;   // the steps are taken once per drawn frame: draw nothing, and count frames, because a slow machine can need over 8 s for one full picture
      const send = (w, n) => { v = w; for (let i = 0; i < n; i++) window.__androidRc({ a: [0, 0, 0, 0, 0, 0, v / 660, 0], b: 0, nb: 17, id: 'DJI RC', model: 'RC Plus', raw: [0, 0, 0, 0, 0, 0] }); };
      const rec = async want => { let f = fr; for (let i = 0; i < 2400 && (i < 160 || fr < f + 8) && now() !== want; i++) { send(v, 1); await z(50); } f = fr; for (let i = 0; i < 2400 && (i < 12 || fr < f + 3); i++) { send(v, 1); await z(50); } out.push(now()); };   // wait for the frame that takes the steps, then see that nothing follows
      send(0, 30); await rec(0); send(1, 3); send(0, 6); send(1, 3); send(0, 30); await rec(2); send(-1, 3); send(0, 30); await rec(1);
      send(40, 30); await z(1500); await rec(now()); const rest = now(); for (let i = 0; i < 20; i++) { send(40, 1); await z(50); } out[3] = now() === rest ? 'still' : 'runs';
      S.zoomIdx = 2; send(41, 30); await rec(3); send(40, 30); await rec(2); on = false; scn.visible = true; return out; });
    check('flight: the RC Plus scroll wheel zooms in and out', wh.join() === '0,2,1,still,3,2', wh.join());
    const pn = await p.evaluate(async () => { // RC Plus right dial: turns the camera (M300 gimbal), which stays there when the dial is let go; the gimbal of the Avata 2 cannot pan, so there it zooms
      const S = window.__state, z = ms => new Promise(r => setTimeout(r, ms)), out = [];
      const hold = async (v, until) => { for (let i = 0; i < 200 && !until(i); i++) { window.__androidRc({ a: [0, 0, 0, 0, 0, v, 0, 0], b: 0, nb: 17, id: 'DJI RC', model: 'RC Plus', raw: [0, 0, 0, 0, 0, 0] }); await z(40); } };
      S.gimbalYaw = 0; await hold(1, () => S.gimbalYaw < -12); out.push(S.gimbalYaw < -12 ? 'right' : S.gimbalYaw); await hold(0, i => i > 10); const y = S.gimbalYaw; await hold(0, i => i > 40); out.push(Math.abs(S.gimbalYaw - y) < 0.01 ? 'stays' : 'moves');
      await hold(-1, () => S.gimbalYaw > 5); out.push(S.gimbalYaw > 5 ? 'left' : S.gimbalYaw); S.gimbalYaw = 0;
      const id = S.droneId; S.droneId = 'avata2'; S.lens = 'wide'; S.zoomIdx = 0; await hold(1, i => i > 25); out.push(Math.abs(S.gimbalYaw) < 0.01 ? 'fixed' : 'pans'); S.droneId = id; S.lens = 'wide'; S.zoomIdx = 0; return out; });
    check('flight: the RC Plus right dial turns the camera', pn.join() === 'right,stays,left,fixed', pn.join());
    const lr = await p.evaluate(async () => { // RC Plus: the dial also turns the gimbals without a pan control of their own (only on that controller), within their limits; L1-L3 / R1-R3 arrive as raw byte 6
      const S = window.__state, z = ms => new Promise(r => setTimeout(r, ms)), out = [], id = S.droneId;
      const pk = (v, b6, model) => window.__androidRc({ a: [0, 0, 0, 0, 0, v, 0, 0], b: 0, nb: 17, id: 'DJI ' + model, model, raw: [0, 0, 0, 0, 0, 0, b6] });
      const hold = async (v, b6, until, model = 'RC Plus') => { for (let i = 0; i < 200 && !until(i); i++) { pk(v, b6, model); await z(40); } };
      for (const d of ['m5t', 'm4t', 'evo4n', 'mavic3t', 'alpha']) { S.droneId = d; S.gimbalYaw = d === 'alpha' ? -88 : d === 'mavic3t' ? -20 : -40; await hold(1, 0, i => i > 25); out.push(d + Math.round(S.gimbalYaw)); }
      S.droneId = id; S.gimbalYaw = 0; S.lens = 'wide'; S.zoomIdx = 0; await hold(0, 0, i => i > 5);
      await hold(0, 2, () => S.view === 'los'); out.push('L2:' + S.view); await hold(0, 0, i => i > 5); await hold(0, 1, () => S.view === 'gimbal'); out.push('L1:' + S.view); await hold(0, 0, i => i > 5); return out; });
    check('flight: the RC Plus dial turns the M5T, M4T, EVO and Alpha gimbals; L1 and L2 work', lr.join() === 'm5t-60,m4t-60,evo4n-45,mavic3t-27,alpha-90,L2:los,L1:gimbal', lr.join());
    const card = await p.evaluate(async () => { const S = window.__state, R = window.__REC; if (!window.__fin) return { err: 'no hook' };
      S.mission = 'rings'; S.missionTimer = 60; for (let i = 0; i < 20; i++) R.s.push([i * 0.25, 0, 0, 0, 0, 0, 0, 1, 0, 0, 5, 1]); window.__fin();
      await new Promise(r => setTimeout(r, 1500)); const el = document.getElementById('score-card'), u = el && el.querySelector('.scu');
      const r = { shown: !!el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).position === 'fixed', scu: !!u, btns: u ? [...u.querySelectorAll('.scu-b [data-a]')].map(b => b.dataset.a).join() : '', offer: (document.getElementById('db-offer') || { style: {} }).style.display || '' };
      if (u) u.querySelector('[data-a="close"]').click(); await new Promise(r => setTimeout(r, 400)); r.closed = !el || getComputedStyle(el).display === 'none' || el.classList.contains('hidden'); return r; });
    check('flight: mission end shows one card (score, retry, debrief, close) and no second offer', card.shown && card.scu && card.btns === 'again,db,close' && card.offer !== 'block' && card.closed, JSON.stringify(card));
    await p.keyboard.press('Escape'); await p.waitForTimeout(1000); await p.keyboard.press('Escape'); await p.waitForTimeout(3000);
  }
  { // English status texts stay, with a Hebrew explanation; the instructor can change wind/weather/hour live
    const r = await p.evaluate(async () => { const st = document.getElementById('p2-status'); if (st) st.textContent = 'Ready to GO (GPS)';
      if (window.__envRemote) { window.__envRemote({ wd: 90, wk: 20, wg: 8 }); window.__envRemote({ hr: 19 }); }
      await new Promise(r => setTimeout(r, 2500));
      const S = window.__state; return { tip: st && st.getAttribute('data-tip'), kn: S && S.wind ? Math.round(S.wind.speed * 1.943844) : null, h: S && S.hour }; });
    check('flight: status keeps its English text with a Hebrew explanation', /Ready to GO/.test(r.tip || '') && /[\u0590-\u05FF]/.test(r.tip || ''), JSON.stringify(r));
    check('flight: instructor sets wind and hour live', r.kn === 20 && r.h === 19, JSON.stringify(r));
  }
  { // the phone virtual joysticks exist in the page but stay off on a desktop (non-touch) browser, even mid-flight
    const on = await p.evaluate(() => ['vjoy-l', 'vjoy-r', 'vgimb'].map(id => document.getElementById(id).classList.contains('on')));
    check('flight: virtual joysticks stay hidden on a non-touch browser', on.every(v => v === false), JSON.stringify(on));
  }
  noErrors('flight', errors); await ctx.close();
}

async function suiteHiend(b) {   // the HIGH END graphics level: chosen in the menu, renders in every camera, and leaves nothing behind when another level is chosen
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }], dji_sim_access: [{ k: 'map', i: 'urban', s: 'all' }, { k: 'mis', i: 'free', s: 'all' }] } });
  await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); document.querySelector('.map-btn[data-map="urban"]').click(); }); await p.waitForTimeout(4000);
  await p.evaluate(() => document.querySelector('[data-launch="m300"]').click()); await p.waitForTimeout(8000);
  const pick = k => p.evaluate(k => { document.querySelector(`#gfx-presets [data-p="${k}"]`).click(); document.getElementById('gfx-res').value = '0.5'; document.getElementById('gfx-pip').value = '0'; document.getElementById('gfx-apply').click(); }, k);
  const stat = () => p.evaluate(() => { const X = window.__phys, H = X.HQ; let glass = 0, a2c = 0; X.scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) { if (m.userData.hqG) glass++; if (m.alphaToCoverage) a2c++; } }); const g = X.renderer.getContext(); return { hq: !!X.gfx.hq, last: H.last, bad: H.bad, glass, a2c, sh: X.renderer.shadowMap.type, tm: X.renderer.toneMapping, err: g.getError() }; });
  const until = f => p.waitForFunction(f, null, { timeout: 120000 }).then(() => true, () => false);
  await pick('hiend'); await until(() => window.__phys.HQ.last || window.__phys.HQ.bad);
  for (const v of ['chase', 'fpv', 'gimbal', 'los']) { await p.evaluate(v => { const X = window.__phys; X.setView(v); X.HQ.last = false; }, v); await until(() => window.__phys.HQ.last || window.__phys.HQ.bad); const r = await stat(); check(`hiend: renders in the ${v} view`, r.hq && r.last && !r.bad && !r.err && r.tm === 4, JSON.stringify(r)); }
  const on = await stat(); check('hiend: glass towers and leaf edges use the high-end materials', on.glass > 0 && on.a2c > 0 && on.sh === 1, JSON.stringify(on));
  // edge smoothing choice: the scene buffer really gets the chosen number of samples, and every choice renders
  await p.evaluate(() => { const G = WebGL2RenderingContext.prototype, o = G.renderbufferStorageMultisample; window.__ms = []; G.renderbufferStorageMultisample = function (t, n, ...r) { o.call(this, t, n, ...r); window.__ms.push([n, this.getRenderbufferParameter(t, this.RENDERBUFFER_SAMPLES), r[0]]); }; const bl = G.blitFramebuffer; window.__bl = new Set(); G.blitFramebuffer = function (...a) { window.__bl.add(a[8]); bl.apply(this, a); }; });
  const ms = async v => { await p.evaluate(v => { window.__ms.length = 0; window.__phys.HQ.last = false; document.querySelector('[data-act="gfx"]').click(); document.getElementById('gfx-msaa').value = String(v); document.getElementById('gfx-apply').click(); }, v);
    await p.waitForFunction(v => (window.__phys.HQ.ms === v && window.__phys.HQ.last) || window.__phys.HQ.bad, v, { timeout: 120000 }).catch(() => {}); return Object.assign(await stat(), { set: await p.evaluate(() => window.__phys.gfx.msaa), got: await p.evaluate(() => window.__ms.slice(0, 4)) }); };
  for (const v of [2, 0, 4]) { const r = await ms(v); check(`hiend: edge smoothing ${v} renders`, r.set === v && r.last && !r.bad && !r.err && r.got.length > 0 && r.got.every(q => q[0] === v), JSON.stringify(r)); }
  { const bits = await p.evaluate(() => [...window.__bl]); check('hiend: the scene buffer copy leaves out the slow stencil part', bits.length > 0 && bits.every(b => !(b & 0x400) && (b & 0x4100) === 0x4100), JSON.stringify(bits)); }
  { const r = await p.evaluate(() => { const X = window.__phys, cv = X.renderer.domElement, el = document.getElementById('gfx-res'), out = [];
      for (const v of ['1080', '1440', '2160', '0.5']) { document.querySelector('[data-act="gfx"]').click(); el.value = v; document.getElementById('gfx-apply').click(); out.push([v, X.gfx.res, cv.width * cv.height / 1e6]); } document.querySelector('[data-act="gfx"]').click(); return out; });
    const near = (a, b) => Math.abs(a / b - 1) < 0.01; check('hiend: the resolution list sets FULL HD / 2K / 4K pictures, and a percentage again', near(r[0][2], 2.0736) && near(r[1][2], 3.6864) && near(r[2][2], 8.2944) && r[3][1] === 0.5 && r[3][2] < 1, JSON.stringify(r));
  { const set = v => p.evaluate(v => { document.querySelector('[data-act="gfx"]').click(); document.getElementById('gfx-res').value = v; document.getElementById('gfx-apply').click(); }, v), mp = () => p.evaluate(() => { const c = window.__phys.renderer.domElement; return c.width * c.height / 1e6; }), vp = p.viewportSize();
    await set('720'); const a = await mp(); await p.setViewportSize({ width: 1100, height: 700 }); await p.waitForTimeout(800); const b2 = await mp(); await p.setViewportSize(vp); await p.waitForTimeout(500); await set('0.5'); await p.evaluate(() => document.querySelector('[data-act="gfx"]').click());
    check('hiend: a fixed resolution survives a window resize', Math.abs(a / 0.9216 - 1) < 0.01 && Math.abs(b2 / 0.9216 - 1) < 0.01, JSON.stringify([a, b2])); 
    if (process.env.E2E_SHOT) { await p.waitForTimeout(1500); await p.screenshot({ path: process.env.E2E_SHOT }); } }
  }
  { // the PiP is drawn in another colour format than the main picture: switching between them must not look every material's program up again, and the picture must be the one a full look-up gives
    const r = await p.evaluate(() => { const X = window.__phys, R = X.renderer, T = window.THREE, cam = new T.PerspectiveCamera(50, 1.6, 0.5, 2600), P = T.Material.prototype, ck = P.customProgramCacheKey; let n = 0;
      cam.position.set(X.craft.pos.x + 40, X.craft.pos.y + 35, X.craft.pos.z + 40); cam.lookAt(X.craft.pos.x, X.craft.pos.y, X.craft.pos.z); cam.updateMatrixWorld();
      const a = new T.WebGLRenderTarget(160, 100), b = new T.WebGLRenderTarget(160, 100); b.texture.encoding = T.sRGBEncoding; const au = R.shadowMap.autoUpdate, tm = R.toneMapping; R.shadowMap.autoUpdate = false;
      const pair = () => { R.toneMapping = T.NoToneMapping; R.setRenderTarget(a); R.clear(); R.render(X.scene, cam); R.toneMapping = tm; R.setRenderTarget(b); R.clear(); R.render(X.scene, cam); const px = new Uint8Array(64000); R.readRenderTargetPixels(b, 0, 0, 160, 100, px); return px; };
      P.customProgramCacheKey = function () { n++; return ck.call(this); };
      pair(); pair(); n = 0; const q = pair(), again = n; X.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); n = 0; const f = pair(), full = n; P.customProgramCacheKey = ck; R.setRenderTarget(null); R.toneMapping = tm; R.shadowMap.autoUpdate = au; a.dispose(); b.dispose();
      let d = 0, lit = 0; for (let i = 0; i < q.length; i++) { d = Math.max(d, Math.abs(q[i] - f[i])); if (q[i] > 40 && i % 4 < 3) lit++; }
      let fig = 0, open = 0; X.scene.traverse(o => { if (o.cullHip) { fig++; if (!o.frustumCulled) open++; } }); return { again, full, d, lit, fig, open }; });
    check('hiend: PiP and main picture share the looked-up programs, same picture', r.full > 40 && r.again < r.full * 0.1 && r.d <= 2 && r.lit > 5000, JSON.stringify(r)); check('hiend: people out of view are not drawn', r.fig > 0 && r.open === 0, JSON.stringify(r));
    const c = await p.evaluate(() => { const X = window.__phys, hips = new Map(); X.scene.updateMatrixWorld(true); X.scene.traverse(o => { if (!o.cullHip) return; const e = hips.get(o.cullHip) || { sk: new Set(), n: [0, 0, 0, 0], cast: 0 }; hips.set(o.cullHip, e); e.sk.add(o.skeleton); e.n[o.fig || 0]++; if (o.fig !== 3 && o.castShadow) e.cast++; }); const v = [...hips.values()]; return { people: v.length, skel: Math.max(...v.map(e => e.sk.size)), far: v.every(e => e.n[2] === 1), shadow: v.every(e => e.n[3] >= 1 && e.n[3] <= 3), cast: v.reduce((a, e) => a + e.cast, 0) }; });
    check('hiend: every person has one skeleton, one far body and a merged shadow body', c.people > 5 && c.skel === 1 && c.far && c.shadow && c.cast === 0, JSON.stringify(c)); }
  { // the wide sun-shadow map (off on weak GPUs such as this software renderer, so forced here): drawn in slices into one half, then used; the shader compiles with it
    await p.evaluate(() => { window.__shf.force = true; }); await until(() => window.__shf.ok && window.__shf.u.x === 1); const f = await p.evaluate(() => { const F = window.__shf, X = window.__phys; return { ok: F.ok, on: F.u.x, n: F.n, m: Array.from(F.m.elements).every(Number.isFinite), err: X.renderer.getContext().getError() }; });
    check('hiend: the wide sun-shadow map is drawn and in use', f.ok && f.on === 1 && f.n >= 1 && f.m && f.err === 0, JSON.stringify(f));
    // the bounced light (GIB1): height map, bake and both halves; the baked values must be sane (sky seen 0..1, mostly open ground on the airfield)
    await until(() => { const G = window.__gi; G.P = 1e4; for (let i = 0; i < 8 && G.s !== 2 && !(G.ok && G.s === 0); i++) G.step(true); return G.ok && G.u.x > 0.1; });   /* the software renderer draws about one frame a second: the bake steps are driven here */ const g = await p.evaluate(() => { const G = window.__gi, X = window.__phys, b = new Uint16Array(64 * 64 * 4), h = v => { const e = (v >> 10) & 31, m = v & 1023; return (v >> 15 ? -1 : 1) * (e ? Math.pow(2, e - 15) * (1 + m / 1024) : m / 1024 * Math.pow(2, -14)); };
      X.renderer.readRenderTargetPixels(G.rt, G.half * G.T * 2 + 224, 224, 64, 64, b); let n = 0, sky = 0, bad = 0; for (let i = 0; i < b.length; i += 4) { const v = h(b[i + 2]), r = h(b[i]); if (!(r >= 0 && r <= 1.001)) bad++; if (v > 0.5) { n++; sky += r / v; } } return { no: !!G.no, n: G.n, s: G.s, i: G.i, list: G.L && G.L.length, valid: n, sky: +(sky / n).toFixed(3), bad, err: X.renderer.getContext().getError() }; });
    check('hiend: the bounced-light map is baked and in use', !g.no && g.n >= 1 && g.valid > 2000 && g.sky > 0.6 && g.bad === 0 && g.err === 0, JSON.stringify(g)); await p.evaluate(() => { window.__shf.force = false; });
    const sc = await p.evaluate(() => { const S = window.__scat, P = window.__scatR(), w = P.filter(q => q.getUniforms().map.uScA).length; return { len: Math.hypot(S.a.x, S.a.y, S.a.z), on: S.a.w, lit: S.b.x, blue: S.b.w, w, n: P.length }; });
    check('hiend: far things take the colour of the air (direction of the sun, shaders in use)', Math.abs(sc.len - 1) < 0.05 && sc.on === 1 && sc.w > 3 && sc.lit >= 0 && sc.blue >= 0 && isFinite(sc.lit + sc.blue), JSON.stringify(sc));
    const ss = await p.evaluate(() => window.__ssr()); check('hiend: wet roads are marked for reflections in the picture, dry ones are not', ss.wet > 0.05 && ss.k === 1 && ss.dry === 0 && ss.k0 === 0 && !ss.flag && !ss.bad && ss.err === 0, JSON.stringify(ss));
    const vc = await p.evaluate(() => window.__vc()); check('hiend: the clouds are ray-marched into the sky picture (few in a clear sky, closed when overcast) and are let go when switched off', vc.none < 0.25 && vc.full > 0.8 && vc.bad === 0 && vc.x > 0 && !vc.no && vc.freed && vc.err === 0, JSON.stringify(vc));
    const sf = await p.evaluate(() => ({ pane: window.__srf.pane(), rain: window.__srf.rain() }));
    check('hiend: facades know their window panes, and rain wets the world and dries again', sf.pane[0] > 500 && sf.pane[1] > 5000 && sf.rain[0] > 0.5 && sf.rain[1] > 0.5 && sf.rain[2] === 0 && sf.rain[3] === 0, JSON.stringify(sf)); }
  await pick('low'); await p.waitForTimeout(6000); const off = await stat(); check('hiend: another level restores the standard renderer', !off.hq && !off.last && !off.glass && !off.a2c && off.sh === 2 && !off.err, JSON.stringify(off));
  noErrors('hiend', errors); await ctx.close();
}
async function suiteWorld(b) {   // map features ported from the web copy (1.9.188 + its own edits): CC0 asset packs, urban landmarks, desert khan / oasis, Israel-map façades and plazas
  const open = ['urban', 'desert', 'israel', 'galil'].map(i => ({ k: 'map', i, s: 'all' })).concat([{ k: 'map', i: 'airfield', s: 'all' }, { k: 'mis', i: 'free', s: 'all' }]);
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }], dji_sim_access: open } });
  const go = async (map, city) => {
    await p.evaluate(([map, city]) => { window.__built = []; if (city) { const C = window.__world.ISR_CITIES.find(q => q[0] === city); window.__state.isr = { lat: C[1] + 0.0022, lon: C[2] + 0.0041, name: C[0] }; }
      const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); document.querySelector(`.map-btn[data-map="${map}"]`).click(); }, [map, city]);
    await p.waitForTimeout(4000); return p.evaluate(() => window.__built.slice());
  };
  // the water shader must really use the per-vertex depth (aDep): without it a lake turns into a flat grey sheet (1.9.304)
  await go('airfield'); const wat = await p.evaluate(() => { const X = window.__phys, r = X.renderer; let m = null; X.scene.traverse(o => { if (!m && o.isMesh && o.geometry.attributes.aDep) m = o; }); if (!m) return 'no water mesh';
    m.geometry.computeBoundingSphere(); const c = new THREE.PerspectiveCamera(60, 1.6, 0.1, 3000); c.position.set(m.position.x, 40, m.position.z + 1); c.lookAt(m.position); c.updateMatrixWorld(); r.render(X.scene, c);
    const q = (r.info.programs || []).find(q => /water-v/.test(q.cacheKey)); return q ? (r.getContext().getProgramParameter(q.program, r.getContext().LINK_STATUS) ? (q.getAttributes().aDep >= 0 ? 'ok' : 'aDep unused') : 'link failed') : 'no water program'; });
  check('world: the lake is drawn with its depth (colour, waves, reflection, foam)', wat === 'ok', String(wat));
  const mi = await p.evaluate(() => window.__mir()); check('world: the lake mirrors what stands round it, and the pass leaves the world as it was', mi.on === 1 && !mi.no && mi.calls > 20 && mi.part > 0.03 && mi.part < 0.8 && mi.light > 0.01 && mi.light < 3 && mi.vis === 0 && mi.lakes && mi.cull && mi.err === 0, JSON.stringify(mi));
  const ero = await p.evaluate(() => { const E = window.__eros, r = window.__phys.renderer, n = E.S, b = new Uint8Array(n * 4 * 64), o = []; for (const y of [0.1, 0.5]) { r.readRenderTargetPixels(E.rt, 0, Math.floor(n * y), n, 64, b); let a = 0, v = 0; for (let i = 0; i < b.length; i += 4) { a += b[i + 3] / 255; v += Math.abs(b[i + 2] - 128) / 128 * b[i + 3] / 255; } o.push(+(a / (n * 64)).toFixed(3), +(v / (n * 64)).toFixed(3)); } return { k: E.k.value, o }; });
  check('world: the slopes carry erosion gullies, stronger in the hills than round the pad', ero.k > 0.5 && ero.o[0] > 0.03 && ero.o[1] > 0.005 && ero.o[0] > ero.o[2], JSON.stringify(ero));
  const tex = await p.evaluate(() => ['asphalt_a.jpg', 'pavers_i.jpg', 'plaster_w.jpg', 'roof_b.jpg', 'roof_b_n.jpg', 'ground_rock.jpg'].filter(f => !(window.TEXDATA && /^data:image\/jpeg;base64,/.test(window.TEXDATA[f] || ''))));
  check('world: the 6 photo textures of the web copy are embedded (TEXDATA)', !tex.length, tex.join());
  const u = await go('urban'); await p.waitForTimeout(8000);
  const ga = await p.evaluate(() => { const G = window.__world.GA, sc = window.__phys.scene, keys = ['trash_can', 'street_lamp', 'aircon', 'palm_straight', 'manhole', 'shutter_window'], used = {};
    keys.forEach(k => { const gs = new Set((G.parts[k] || []).map(q => q.geo)); used[k] = 0; sc.traverse(o => { if (o.isInstancedMesh && (gs.has(o.geometry) || gs.has(o.geometry.userData.src))) used[k] += o.count; }); });
    return { st: G.st, parts: Object.keys(G.parts).length, pending: G.req.length, used, packLeft: window.ASSET_GLB ? Object.keys(window.ASSET_GLB).length : 0 }; });
  check('world: CC0 asset packs (city, nature) loaded and parsed', ga.st.city === 2 && ga.st.nature === 2 && ga.parts >= 25 && ga.packLeft === 0, JSON.stringify(ga));
  check('world: urban props come from the asset packs, none left waiting on a built stand-in', ga.pending === 0 && Object.values(ga.used).every(n => n > 0), JSON.stringify(ga.used));
  const stn = await p.evaluate(() => window.__street()); check('world: street details stand along the city roads (signs, bollards, hydrants, bins)', stn > 200, String(stn));
  const cnt = (l, k) => l.filter(x => x === k).length;
  check('world: urban landmarks built inside the street grid (stadium, 3 towers, clock square, Ferris-wheel park)', cnt(u, 'ulmStadium') === 1 && cnt(u, 'ulmTower') === 3 && cnt(u, 'ulmClockSquare') === 1 && cnt(u, 'ulmWheelPark') === 1, u.join());
  check('world: city life (strollers, couples, groups) on the urban map', u.includes('urbanPeople'), u.join());
  const d = await go('desert');
  check('world: desert caravanserai (khan) and oasis', cnt(d, 'desKhan') === 1 && cnt(d, 'desOasis') === 1, d.join());
  const ps = await p.evaluate(() => window.__ps.dust()); check('world: a dust storm drives sheets of sand over the ground, in one draw, and they stop with it', ps.sheets > 20 && ps.bad === 0 && ps.n > 10 && ps.on && ps.linked && ps.left === 0, JSON.stringify(ps));
  await go('galil'); const gl = await p.evaluate(() => window.__gal());
  check('world: Galilee village: houses built and solid, roofs can be landed on, the take-off pad is clear, nobody stands inside a wall', gl.on && gl.n > 700 && gl.tris < 450000 && gl.inside && gl.roof > 2 && !gl.pad && !gl.stuck && gl.road > 25, JSON.stringify(gl));
  await go('urban'); const go2 = await p.evaluate(() => window.__gal().on).catch(e => String(e)); check('world: leaving the village switches its solid houses off', go2 === false, String(go2));
  const i = await go('israel', 'רמת גן'); await p.waitForTimeout(3000);
  const dc = await p.evaluate(() => { let boxes = 0, dup = 0; window.__phys.scene.traverse(o => { if (o.isMesh && Array.isArray(o.material) && o.geometry.type === 'BoxGeometry') { boxes++; if (o.geometry.groups.length > new Set(o.material).size) dup++; } }); return { boxes, dup }; });
  check('world: Israel map city landmark gets its plaza and real façades', i.includes('lmPlaza') && i.includes('lmFacade'), i.join());
  check('world: landmark façades draw once per material', dc.boxes > 0 && dc.dup === 0, JSON.stringify(dc));
  // event site (Meron): built from the embedded data when the live map is unreachable, fine terrain, real levels, a clear take-off pad
  const mo = await p.evaluate(() => window.__world.siteTest());
  check('world: Meron site: tomb, levels, buildings and take-off pad from the built-in data', mo.on && mo.rm && !mo.bad && mo.bld > 300 && Math.abs(mo.court - 727.4) < 0.6 && mo.dome > 736 && mo.pad < 0.6, JSON.stringify(mo));
  noErrors('world', errors); await ctx.close();
}

async function suiteWeb(b) {   // the folder tools/build_web.py makes for the claude.ai artifact (run with E2E_CSP=1): boots offline, heavy files load on demand, a flight works
  const cons = [];
  const { p, ctx, errors } = await page(b, { onPage: q => q.on('console', m => { if (m.type() === 'error') cons.push(m.text().slice(0, 160)); }) });
  const m = await p.evaluate(() => ({ ver: (document.querySelector('meta[name="sim-version"]') || {}).content, search: !!document.querySelector('meta[name="claude:search"]'), lazy: window.LAZY ? Object.keys(window.LAZY) : null,
    got: performance.getEntriesByType('resource').map(e => e.name.replace(/^https?:\/\/[^/]+\//, '')) }));
  check('web: version meta and lazy file table', /^\d+\.\d+\.\d+/.test(m.ver || '') && m.search && m.lazy && m.lazy.length >= 7, JSON.stringify({ ver: m.ver, lazy: m.lazy }));
  check('web: every request stays on the page\'s own origin', m.got.every(u => !/^https?:/.test(u)), m.got.filter(u => /^https?:/.test(u)).join());
  check('web: hub is shown', await p.evaluate(() => !!document.getElementById('hub-overlay') && !document.getElementById('hub-overlay').classList.contains('hidden')));
  { // WEBUPD2: settings row "עדכוני תוכנה" checks the folder's own version.json: same version -> up to date, newer -> offers the update
    const row = async () => { await p.evaluate(() => { document.querySelector('#ax .axs.on [data-a="hub"]')?.click(); document.querySelector('#ax-h [data-a="settings"]').click(); delete document.getElementById('upd-box').dataset.st; document.querySelector('#ax-s .srow[data-s="upd"]').click(); });
      for (let i = 0; i < 20 && await p.evaluate(() => /^(checking)?$/.test(document.getElementById('upd-box').dataset.st || '')); i++) await p.waitForTimeout(500);
      return p.evaluate(() => { const r = document.querySelector('#ax-s .srow[data-s="upd"]'), b = r.querySelector('b'), q = r.getBoundingClientRect();
        return { shown: q.width > 0 && q.height > 0, text: b.textContent, cls: b.className, st: document.getElementById('upd-box').dataset.st, msg: document.getElementById('upd-msg').textContent, btn: !!document.querySelector('#upd-msg button') }; }); };
    const same = await row();
    check('web: settings row "עדכוני תוכנה" says the same version is up to date', same.shown && same.st === 'latest' && same.text.replace(/[\u2068\u2069]/g, '').startsWith(m.ver) && same.text.includes('עדכנית') && !same.btn, JSON.stringify(same));
    await p.route(/\/version\.json(\?|$)/, r => J(r, { version: '99.0.0', commit: 'x' }));
    const nw = await row(); await p.unroute(/\/version\.json(\?|$)/);
    check('web: settings row reports a newer version and offers the update', nw.shown && nw.st === 'new' && nw.text.replace(/[\u2068\u2069]/g, '') === 'עדכן ל-99.0.0' && /new/.test(nw.cls) && nw.btn && nw.msg.includes('99.0.0'), JSON.stringify(nw));
    await p.evaluate(() => document.querySelector('#ax .axs.on [data-a="hub"]')?.click());
  }
  await p.evaluate(() => document.querySelector('[data-launch="m300"]').click()); await p.waitForTimeout(12000);
  await p.keyboard.press('KeyT'); await p.waitForTimeout(3000); await p.keyboard.down('KeyW');   // auto take-off, then climb (the software renderer is slow: wait for height, not for time)
  for (let i = 0; i < 60 && await p.evaluate(() => (window.__state.agl || 0) < 3); i++) await p.waitForTimeout(1000);
  await p.keyboard.up('KeyW');
  const f = await p.evaluate(() => { const S = window.__state; return { phase: S.phase, agl: +(S.agl || 0).toFixed(1), hub: S.inHub, got: performance.getEntriesByType('resource').map(e => e.name.split('/').pop()) }; });
  check('web: a flight starts and the drone takes off', !f.hub && f.agl > 2, JSON.stringify({ phase: f.phase, agl: f.agl }));
  const want = ['models', 'models3', 'assets_city', 'assets_nature'], got = want.filter(k => f.got.some(n => n.startsWith(k + '.')));
  check('web: heavy files were loaded on demand by their hashed names', got.length === want.length, got.join());
  const other = cons.filter(t => !/police-uav-sim|Content Security Policy|ERR_FAILED|net::/.test(t));
  check('web: no console errors apart from the blocked section server', !other.length, other.slice(0, 3).join(' | ') + (cons.length ? '  (blocked: ' + cons.length + ')' : ''));
  noErrors('web', errors); await ctx.close();
}

const sayInit = () => { window.__said = []; const S = window.speechSynthesis; if (S) S.speak = u => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 700); }; };
const flyFree = async (p, d) => { await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(1500);
  const shown = await p.evaluate(d => { document.querySelector(`[data-launch="${d}"]`).click(); return !!document.getElementById('fly-load'); }, d); await p.waitForTimeout(8000);
  const gone = await p.waitForFunction(() => !document.getElementById('fly-load'), null, { timeout: 25000, polling: 250 }).then(() => true, () => false); return { shown, gone }; };   // FLYLOAD1: the loading screen covers the controls until the aircraft is drawn (many seconds in software rendering)
async function suiteVoice(b) { await Promise.all([suiteVoiceAs1(b), suiteVoiceLp12(b).then(() => suiteVoiceAs2(b)), suiteVoiceDu4(b).then(() => suiteVoiceX10(b))]); }
async function suiteVoiceAs1(b) {   // loudspeaker messages (VOICE1): AS1 on the M4T, LP12 on the M30T
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] }, init: sayInit }); await flyFree(p, 'm4t');
  const a = await p.evaluate(async () => { const V = window.__voice, z = ms => new Promise(r => setTimeout(r, ms)), sp = document.getElementById('m4-spk'), sel = document.getElementById('m4-vox'), ta = sp.querySelector('textarea'), o = {};
    const say = t => { ta.value = t; sp.querySelector('[data-sp="say"]').click(); };
    o.n = window.VOX_CLIPS.length; o.opts = sel.options.length - 1; o.quiet = V.range();
    o.pre = []; for (const x of sp.querySelectorAll('[data-sp="pre"]')) { x.click(); await z(500); o.pre.push(!!V.VOICE.src); }
    o.loud = V.range() > 0; o.dur = Object.values(V.pcm()).map(x => +x.duration.toFixed(1)); o.peak = Object.values(V.pcm()).every(x => x.getChannelData(0).some(v => Math.abs(v) > 0.3));
    sp.querySelector('[data-sp="stop"]').click(); o.stopped = !V.VOICE.on && !V.MX4.spk.on && !V.range();
    sel.selectedIndex = 5; sel.dispatchEvent(new Event('change')); await z(500); o.list = !!V.VOICE.src && ta.value === window.VOX_CLIPS[4][0]; V.voxStop();
    say('הרימו ידיים'); await z(6000); o.ended = !V.VOICE.on && !V.MX4.spk.on; o.sysBefore = window.__said.length;
    say('טקסט חופשי לבדיקה'); await z(200); o.free = window.__said.join('|'); o.freeOn = V.range() > 0; await z(1500); o.freeEnd = !V.VOICE.on;
    sp.querySelector('[data-sp="rep"]').click(); say('שלום'); for (let i = 0; i < 60 && window.__said.filter(x => x === 'שלום').length < 2; i++) await z(250); o.rep = window.__said.filter(x => x === 'שלום').length; sp.querySelector('[data-sp="stop"]').click(); const k = window.__said.length; await z(2500); o.repStop = window.__said.length === k;
    sp.querySelector('[data-sp="siren"]').click(); await z(300); const s = V.MX4.spk.siren; if (s) { const c = s.l.buffer.getChannelData(0); let lo = 1e9, hi = 0; for (const v of c) { lo = Math.min(lo, v); hi = Math.max(hi, v); } o.sir = [Math.round(lo), Math.round(hi), +s.l.buffer.duration.toFixed(1), s.l.loop, s.g.gain.value > 0]; } sp.querySelector('[data-sp="stop"]').click(); o.sirOff = !V.MX4.spk.siren; return o; });
  check('voice AS1: police siren sweeps 740-1660 Hz in a loop, stop ends it (POLSIREN1)', a.sir && a.sir[0] === 740 && a.sir[1] > 1650 && a.sir[1] <= 1660 && a.sir[3] && a.sir[4] && a.sirOff, JSON.stringify([a.sir, a.sirOff]));
  check('voice AS1: every ready message has a clip and is in the list', a.n >= 12 && a.opts === a.n && a.pre.length === 4 && a.pre.every(Boolean) && a.list, JSON.stringify(a));
  check('voice AS1: clips have sound and a sane length', a.peak && a.dur.every(d => d > 1 && d < 9), a.dur.join());
  check('voice AS1: heard by people in the scene only while speaking', a.quiet === 0 && a.loud && a.stopped && a.ended, JSON.stringify(a));
  check('voice AS1: free text goes to the computer voice, ready text does not', a.sysBefore === 0 && a.free === 'טקסט חופשי לבדיקה' && a.freeOn && a.freeEnd, JSON.stringify(a));
  check('voice AS1: repeat works and stop ends it', a.rep >= 2 && a.repStop, JSON.stringify(a));
  noErrors('voice AS1', errors); await ctx.close();
}
async function suiteVoiceX10(b) {   // Skydio X10: Spotlight + Speaker mounted on the pad, their two buttons show only while mounted (X1ATT1)
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] }, init: sayInit }); await flyFree(p, 'x10');
  const r = await p.evaluate(async () => { const V = window.__voice, S = window.__state, z = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s), vis = s => !q(s).classList.contains('hidden'), o = {}, bs = () => [vis('#sky [data-sk=spk]'), vis('#sky [data-sk=lamp]')].join(), till = async f => { for (let i = 0; i < 160 && !f(); i++) await z(250); };
    await till(() => vis('#btn-spotmount')); o.bare = bs(); o.kg0 = S.payloadKg || 0;
    for (const k of ['x10l', 'x1s']) { await till(() => vis('#btn-spotmount')); q('#btn-spotmount').click(); q(`#spot-pick [data-sp="${k}"]`).click(); await z(300); (S.spotJob || S.x1Job).t = 99; await till(() => !S.spotJob && !S.x1Job); await z(900); }
    o.on = bs(); o.kg = S.payloadKg; q('#sky [data-sk=lamp]').click(); await z(200); o.lamp = !!S.spotlight; q('#sky [data-sk=spk]').click(); o.panel = vis('#sk-sp'); o.r0 = V.range();
    q('#sk-sp [data-x1="play:siren"]').click(); await z(300); o.siren = V.range(); q('#sk-sp [data-x1="play:siren"]').click(); o.off = V.range(); q('#sk-sp [data-x1="play:evac"]').click(); await z(700); o.evac = !!V.VOICE.src && V.range();
    q('#sk-sp [data-x1="play:evac"]').click(); q('#sk-sp [data-x1="more:evac"]').click(); q('#sk-sp [data-x1="pre:evac"]').click(); await z(400); o.pre = V.VOICE.on && V.range() === 0; q('#sk-sp [data-x1="pre:evac"]').click();
    q('#sk-sp .ptt').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); o.ptt = V.range(); dispatchEvent(new PointerEvent('pointerup')); o.end = V.range(); return o; });
  check('voice X10: Spotlight and Speaker mount on the pad, 215 g, buttons only while mounted', r.bare === 'false,false' && r.kg0 === 0 && r.on === 'true,true' && Math.abs(r.kg - 0.2152) < 1e-6 && r.lamp && r.panel, JSON.stringify(r));
  check('voice X10: siren, recording and Push to Talk are heard, a preview is not', r.r0 === 0 && r.siren === 150 && r.off === 0 && r.evac === 150 && r.pre && r.ptt === 150 && r.end === 0, JSON.stringify(r));
  noErrors('voice X10', errors); await ctx.close();
}
async function suiteVoiceAs2(b) {   // the Matrice 5T's AS2 shares the AS1 panel, only when it is mounted
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] }, init: sayInit }); await flyFree(p, 'm5t');
  const r = await p.evaluate(async () => { const V = window.__voice, z = ms => new Promise(r => setTimeout(r, ms)), sp = document.getElementById('m4-spk'), sel = document.getElementById('m4-vox'), o = {};
    window.__state.m5p = { as2: true }; await z(1500); sel.selectedIndex = 5; sel.dispatchEvent(new Event('change')); await z(700); o.clip = !!V.VOICE.src; o.range = Math.round(V.range()); o.st = document.getElementById('m4-spk-st').textContent;
    V.mute(); o.off = !V.VOICE.on && !V.VOICE.src && !V.range(); sp.querySelector('textarea').value = 'בדיקה חופשית'; sp.querySelector('[data-sp="say"]').click(); await z(200); o.free = window.__said.join(); V.voxStop(); return o; });
  check('voice AS2 (Matrice 5T): ready and free messages play, taking it off silences it', r.clip && r.range > 160 && r.off && r.free === 'בדיקה חופשית', JSON.stringify(r));
  noErrors('voice AS2', errors); await ctx.close();
}
async function suiteVoiceDu4(b) {   // DU4 light + loudspeaker on the EVO Max 4N: mounted on the pad, weighs on the flight, speaks from the panel and from the phone
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] }, init: sayInit }); await flyFree(p, 'evo4n');
  const l = await p.evaluate(async () => { const V = window.__voice, S = window.__state, z = ms => new Promise(r => setTimeout(r, ms)), P = document.getElementById('spot-panel'), o = { bare: V.spotKey(), kg0: S.payloadKg || 0 };
    for (let i = 0; i < 40 && document.getElementById('btn-spotmount').classList.contains('hidden'); i++) await z(250);
    document.getElementById('btn-spotmount').click(); const pick = document.querySelector('#spot-pick [data-sp="du4"]'); o.offered = !!pick; if (!pick) return o; pick.click(); o.job = !!S.spotJob;
    for (let i = 0; i < 160 && S.spotJob; i++) await z(500); await z(600); o.key = V.spotKey(); o.kg = S.payloadKg;
    document.getElementById('btn-psdk').click(); o.title = P.querySelector('.spp-h').textContent; o.panel = !P.querySelector('.spp-spk').classList.contains('hidden');
    P.querySelector('[data-sp="light"]').click(); o.light = !!S.spotlight;
    P.querySelector('[data-sp="say"]').click(); await z(600); o.say = !!V.VOICE.src; o.r = V.range(); V.voxStop(); o.r0 = V.range();
    window.PHONE.cmd({ c: 'lp12siren' }); await z(100); o.siren = V.SPK.on; window.PHONE.cmd({ c: 'lp12say', t: window.VOX_CLIPS[3][0] }); await z(600); o.phone = !!V.VOICE.src; window.PHONE.cmd({ c: 'spkstop' }); await z(100); o.quiet = !V.SPK.on && !V.VOICE.on && !V.range(); return o; });
  check('DU4 on the EVO Max 4N: mounted on the pad, 195 g, light', !l.bare && l.kg0 === 0 && l.offered && l.job && l.key === 'du4' && Math.abs(l.kg - 0.195) < 1e-6 && l.light, JSON.stringify(l));
  check('DU4 loudspeaker: panel, siren and phone', /DU4/.test(l.title || '') && l.panel && l.say && l.r > 100 && l.r0 === 0 && l.siren && l.phone && l.quiet, JSON.stringify(l));
  noErrors('voice DU4', errors); await ctx.close();
  await suiteSpotEarly(b);
}
async function suiteSpotEarly(b) {   // the models load in the background: a payload mounted before its own model has arrived must not raise errors, and the model takes its place once it is there
  const hold = () => { const W = window.Worker, Q = []; window.__go = () => { window.__gone = true; Q.splice(0).forEach(f => f()); };   // keep every model back until __go()
    window.Worker = function (u, o) { const w = new W(u, o), pm = w.postMessage.bind(w); if (/^blob:/.test(String(u))) w.postMessage = (...a) => { window.__gone ? pm(...a) : Q.push(() => pm(...a)); }; return w; }; };
  for (const [id, key] of [['evo4n', 'du4']]) {
    const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] }, init: hold }); await flyFree(p, id);
    const n = () => p.evaluate(() => { let c = 0; const G = []; window.__phys.scene.traverse(o => { if (o.userData.k && o.userData.head) G.push(o); }); G.forEach(g => g.traverse(o => { if (o.isMesh) c++; })); return { k: G.map(g => g.userData.k).join(), c }; });
    await p.evaluate(async k => { const B = document.getElementById('btn-spotmount'); for (let i = 0; i < 60 && B.classList.contains('hidden'); i++) await new Promise(r => setTimeout(r, 250)); B.click(); document.querySelector('#spot-pick [data-sp="' + k + '"]').click(); }, key);
    await p.waitForTimeout(3000); const early = await n(); await p.evaluate(() => { window.__phys.scene.visible = false; window.__go(); });   // nothing drawn while waiting: software rendering would starve the loading
   
    let late = early; for (let i = 0; i < 120 && late.c < early.c + 2; i++) { await p.waitForTimeout(1000); late = await n(); }
    check('voice: ' + key + ' mounted before its model has loaded, model takes its place later', early.k === key && early.c < 3 && late.k === key && late.c > early.c + 1, JSON.stringify([early, late]));
    noErrors('voice early ' + key, errors); await ctx.close();
  }
}
async function suiteVoiceLp12(b) {
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] }, init: sayInit }); await flyFree(p, 'm30'); await p.evaluate(() => { window.__state.spotM = { m30: 'lp12' }; });   // every flight starts with no kit mounted (NOPAYLOAD1)
  const l = await p.evaluate(async () => { const V = window.__voice, z = ms => new Promise(r => setTimeout(r, ms)), P = document.getElementById('spot-panel'), o = { key: V.spotKey() };
    P.querySelector('[data-sp="say"]').click(); await z(600); o.def = !!V.VOICE.src; o.r = V.range(); const e = document.getElementById('spp-vox'); o.opts = e.options.length - 1; e.selectedIndex = 9; e.dispatchEvent(new Event('change')); await z(600); o.list = !!V.VOICE.src && document.getElementById('spp-msg').value === window.VOX_CLIPS[8][0];
    o.sys = window.__said.length; V.voxStop(); o.r0 = V.range(); return o; });
  check('voice LP12: ready messages play and are heard in the scene', l.key === 'lp12' && l.def && l.list && l.opts >= 12 && l.r > 0 && l.r0 === 0 && l.sys === 0, JSON.stringify(l));
  noErrors('voice LP12', errors); await ctx.close();
}

async function suiteMobile(b) {
  { // a touch-screen PC (no phone-app flag) keeps the desktop UI
    const ctx0 = await b.newContext({ viewport: { width: 1500, height: 900 }, hasTouch: true }); const p0 = await ctx0.newPage();
    await p0.route(/^https?:/, r => new URL(r.request().url()).host === 'localhost:' + PORT ? r.continue() : r.abort());
    await p0.goto(`http://localhost:${PORT}/`, { timeout: 300000 }); await menuReady(p0);
    const tp = await p0.evaluate(() => [navigator.maxTouchPoints > 0, !!document.querySelector('#vjoy-l.on, #vgimb.on'), document.getElementById('rotate-prompt').classList.contains('on')].join('/'));
    check('mobile: a touch-screen PC gets no phone controls', tp === 'true/false/false', tp); await ctx0.close();
  }
  const { p, ctx, errors } = await page(b, { touch: { width: 844, height: 390 } });
  await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(2000);
  const launched = await p.evaluate(() => { const c = document.querySelector('[data-launch="m300"]'); if (!c) return false; c.click(); return true; });
  check('mobile: flight launched on an emulated phone', launched);
  await p.waitForTimeout(8000);
  const on = await p.evaluate(() => ['vjoy-l', 'vjoy-r', 'vgimb'].map(id => document.getElementById(id).classList.contains('on')));
  check('mobile: virtual joysticks and gimbal slider appear while flying', on.every(v => v === true), JSON.stringify(on));
  { // dragging the left stick with a synthetic touch feeds a real touchmove event into its handler and visibly moves the knob
    const before = await p.evaluate(() => document.querySelector('#vjoy-l .vjoy-knob').style.transform);
    const box = await p.evaluate(() => { const r = document.getElementById('vjoy-l').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.evaluate(({ x, y }) => { const el = document.getElementById('vjoy-l');
      const mk = (cx, cy) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk(x, y)], changedTouches: [mk(x, y)] }));
      el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [mk(x, y - 30)], changedTouches: [mk(x, y - 30)] }));
    }, box);
    await p.waitForTimeout(300);
    const after = await p.evaluate(() => document.querySelector('#vjoy-l .vjoy-knob').style.transform);
    check('mobile: dragging the left stick moves its knob (feeds the flight input)', after !== before && /translate/.test(after), JSON.stringify({ before, after }));
  }
  noErrors('mobile', errors); await ctx.close();
  await suiteMobileFit(b);
  await suiteMobileApk(b);
}

// APKEXIT1 / APKUPD1: inside the Android phone app (window.AndroidApk, android/phone/), "יציאה" closes the app and the software-update UI drives the app's updater
const FAKE_APK = () => { window.__apkCalls = []; let auto = true;
  window.AndroidApk = { apk: () => true, exit: () => window.__apkCalls.push('exit'), version: () => '1.9.300', appVersion: () => '2.0', staged: () => '',
    checkUpdate: () => window.__apkCalls.push('check'), relaunch: () => window.__apkCalls.push('relaunch'),
    getAutoUpdate: () => auto, setAutoUpdate: v => { auto = !!v; window.__apkCalls.push('auto:' + auto); } }; };
async function suiteMobileApk(b) {
  const { p, ctx, errors } = await page(b, { touch: { width: 844, height: 390 }, init: FAKE_APK });
  check('mobile app: the phone UI is on with window.AndroidApk', await p.evaluate(() => navigator.maxTouchPoints > 0 && !!window.AndroidApk));
  { // APKUPD1: the "עדכוני תוכנה" settings row / #upd-box use the app's updater: version from AndroidApk.version(), auto checkbox, check -> callback, ready -> relaunch
    const r = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), o = {};
      document.querySelector('#ax .axs.on [data-a="hub"]')?.click(); document.querySelector('#ax-h [data-a="settings"]').click(); await w(300);
      const row = () => document.querySelector('#ax-s .srow[data-s="upd"]'), txt = () => row().querySelector('b').textContent.replace(/[\u2068\u2069]/g, ''), box = document.getElementById('upd-box');   // row(): the menu rebuilds its settings rows 1.5 s and 5 s after start, so a kept row goes stale
      o.shown = row().getBoundingClientRect().height > 0; o.ver = document.getElementById('upd-ver').textContent; o.auto = document.getElementById('upd-auto').checked;
      const au = document.getElementById('upd-auto'); au.checked = false; au.dispatchEvent(new Event('change'));
      window.__apkCalls.length = 0; row().click(); await w(200); o.afterTap = window.__apkCalls.join(); o.checking = box.dataset.st;
      window.__apkUpdate({ state: 'latest', version: '1.9.300' }); await w(200); o.latest = [box.dataset.st, txt(), document.getElementById('upd-msg').textContent];
      document.getElementById('upd-check').click(); await w(100); window.__apkUpdate({ state: 'offline' }); await w(200); o.offline = [box.dataset.st, document.getElementById('upd-msg').textContent];
      window.__apkUpdate({ state: 'ready', version: '1.9.400', notes: 'בדיקה' }); await w(200); o.ready = [box.dataset.st, txt(), !!document.querySelector('#upd-msg button')];
      window.__apkCalls.length = 0; row().click(); await w(200); o.afterReadyTap = window.__apkCalls.join();
      document.querySelector('#ax .axs.on [data-a="hub"]')?.click(); return o; });
    check('mobile app: update row shows the app\'s simulator version and auto-update setting', r.shown && r.ver === 'גרסה 1.9.300' && r.auto === true, JSON.stringify(r));
    check('mobile app: tapping the update row calls AndroidApk.checkUpdate (auto-update toggle reaches the app)', /auto:false/.test(await p.evaluate(() => 'auto:' + window.AndroidApk.getAutoUpdate())) && r.afterTap === 'check' && r.checking === 'checking', JSON.stringify(r));
    check('mobile app: "latest" and "offline" answers are shown', r.latest[0] === 'latest' && r.latest[1].includes('עדכנית') && r.latest[2].includes('הגרסה האחרונה') && r.offline[0] === 'offline' && r.offline[1].includes('אין חיבור'), JSON.stringify(r));
    check('mobile app: a "ready" callback offers restart, and tapping it calls AndroidApk.relaunch()', r.ready[0] === 'new' && r.ready[1] === 'הפעל מחדש ל-1.9.400' && r.ready[2] && r.afterReadyTap === 'relaunch', JSON.stringify(r));
  }
  { // the app's Back button (BACK_JS in android/phone/.../MainActivity.java): closes an open window, goes back from a menu screen, and only on the main menu asks to leave the app
    const src = path.join(__dirname, '..', 'android', 'phone', 'src', 'main', 'java', 'com', 'policeuav', 'sim', 'MainActivity.java');
    const m = fs.existsSync(src) && fs.readFileSync(src, 'utf8').match(/BACK_JS = ([\s\S]*?);\n/), BACK = m && eval(m[1]);
    if (BACK) {
      const back = async () => { const v = await p.evaluate(BACK); await p.waitForTimeout(400); return v; };
      const r = {};
      r.main = await back();
      await p.evaluate(() => document.getElementById('hub-gfx').click()); await p.waitForTimeout(400);
      r.modal = await back(); r.modalClosed = await p.evaluate(() => document.getElementById('modal-gfx').classList.contains('hidden'));
      await p.evaluate(() => document.querySelector('#ax-h [data-a="settings"]').click()); await p.waitForTimeout(400);
      r.sub = await back(); r.subBack = await p.evaluate(() => document.querySelector('#ax .axs.on').id);
      r.again = await back();
      check('mobile app: Back closes a window, returns from a menu screen, exits only from the main menu', r.main === 'exit' && r.modal === 'ok' && r.modalClosed && r.sub === 'ok' && r.subBack === 'ax-h' && r.again === 'exit', JSON.stringify(r));
    } else check('mobile app: Back script found in MainActivity.java', false, src);
  }
  { // "יציאה" (main menu) calls AndroidApk.exit() instead of the browser's "close the tab yourself" screen
    const r = await p.evaluate(async () => { const x = document.querySelector('#ax [data-a="exit"]'); (x || document.getElementById('hub-exit')).click(); await new Promise(r => setTimeout(r, 300));
      return { calls: window.__apkCalls.join(), screen: !!document.getElementById('exit-screen'), via: x ? 'menu' : 'hub-exit' }; });
    check('mobile app: יציאה calls AndroidApk.exit() and closes the app', /\bexit\b/.test(r.calls) && !r.screen, JSON.stringify(r));
  }
  noErrors('mobile app', errors); await ctx.close();
}

// MOBILEFIT1: on a small phone held sideways (667x375) every menu either fits or scrolls with a finger, and its last button can be reached and tapped
async function suiteMobileFit(b) {
  const { p, ctx, errors } = await page(b, { touch: { width: 667, height: 375 }, seed: hubSeed() });
  const cdp = await ctx.newCDPSession(p);
  const drag = async (x, y0, y1) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / 10 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(250); };
  // swipe up inside the scroller until it stops moving; then is its bottom-most button on screen and the thing a tap there hits?
  const reach = async (scSel, btnSel) => {
    const box = await p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(), t = Math.max(r.top, 0), bt = Math.min(r.bottom, innerHeight);
      return { x: Math.round(r.left + r.width / 2), y0: Math.round(bt - 20), y1: Math.round(t + 20), sh: e.scrollHeight, ch: e.clientHeight }; }, scSel);
    let top = -1, top0 = await p.evaluate(s => document.querySelector(s).scrollTop, scSel);
    for (let i = 0; i < 14; i++) { await drag(box.x, box.y0, box.y1); const t = await p.evaluate(s => document.querySelector(s).scrollTop, scSel); if (t === top) break; top = t; }
    const r = await p.evaluate(([s, bs]) => { const sc = document.querySelector(s), bl = [...sc.querySelectorAll(bs)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible');
      const last = bl.sort((a, c) => a.getBoundingClientRect().bottom - c.getBoundingClientRect().bottom).pop(); if (!last) return { none: true };
      const q = last.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2, hit = document.elementFromPoint(cx, cy);
      return { label: (last.id || last.textContent.trim()).slice(0, 30), onScreen: q.top >= 0 && q.bottom <= innerHeight + 1 && q.left >= 0 && q.right <= innerWidth + 1, hit: !!hit && (hit === last || last.contains(hit)) }; }, [scSel, btnSel]);
    return Object.assign(r, { fits: box.sh <= box.ch + 1, scrolled: top > top0, sh: box.sh, ch: box.ch });
  };
  const ok = r => !r.none && r.onScreen && r.hit && (r.fits || r.scrolled);
  await drag(330, 200, 190);   // the first touch only starts full screen
  { // main menu screens: the scaled stage fits the screen
    const r = await p.evaluate(async () => { const out = {}; for (const a of ['settings', 'mission', 'drone']) { document.querySelector('#ax .axs.on [data-a="hub"]')?.click(); document.querySelector(`#ax-h [data-a="${a}"]`).click(); await new Promise(r => setTimeout(r, 400));
      const s = document.querySelector('#ax .axs.on'); for (let i = 0; i < 80 && s.getAnimations({ subtree: true }).some(q => q.playState === 'running' && q.effect.getComputedTiming().endTime !== Infinity); i++) await new Promise(r => setTimeout(r, 50));   // the slide-in runs late on a busy machine
      out[a] = [...s.querySelectorAll('button,.srow,.mt,.tile,.ml')].filter(e => e.getClientRects().length).every(e => { const q = e.getBoundingClientRect(); return q.bottom <= innerHeight + 1 && q.right <= innerWidth + 1 && q.left >= -1 && q.top >= -1; }); }
      document.querySelector('#ax .axs.on [data-a="hub"]')?.click(); return out; });
    check('mobile 667x375: main-menu settings, mission and drone screens fit the screen', Object.values(r).every(Boolean), JSON.stringify(r));
  }
  { // settings window (graphics): longer than the screen, scrolls with a finger, its last button is reachable
    await p.evaluate(() => document.getElementById('hub-gfx').click()); await p.waitForTimeout(500);
    const r = await reach('#modal-gfx > .dji-card', 'button'); await p.evaluate(() => document.querySelector('#modal-gfx [data-close]').click());
    check('mobile 667x375: graphics settings scroll and their bottom-most button is reachable', ok(r), JSON.stringify(r));
  }
  { // controller window: the longest settings window
    await p.evaluate(() => { const m = document.getElementById('modal-rc'); m.classList.remove('hidden'); m.classList.add('flex'); }); await p.waitForTimeout(400);
    const hd = await p.evaluate(() => { const c = document.querySelector('#modal-rc [data-close]'); c.closest('.dji-card').scrollTop = 99999; const q = c.getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight && document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2) === c; });
    await p.evaluate(() => { document.querySelector('#modal-rc > .dji-card').scrollTop = 0; });
    const r = await reach('#modal-rc > .dji-card', 'button,select'); await p.evaluate(() => document.querySelector('#modal-rc [data-close]').click());
    check('mobile 667x375: controller settings scroll to their last control, the ✕ stays on screen', ok(r) && hd, JSON.stringify(Object.assign(r, { closeVisible: hd })));
  }
  { // admin dashboard (PIN), every section open
    await p.evaluate(() => document.querySelector('[data-act="admin"]').click()); await p.waitForTimeout(400);
    await p.fill('#pin-input', 'zx9qw'); await p.click('#pin-ok', { force: true }); await p.waitForTimeout(2000);
    await p.evaluate(() => document.querySelectorAll('#admin details').forEach(d => { d.open = true; }));
    const r = await reach('#admin', 'button,select,input:not([type=hidden]),summary');
    check('mobile 667x375: admin dashboard scrolls and its bottom-most control is reachable', ok(r), JSON.stringify(r));
    await p.evaluate(() => document.getElementById('adm-close').click()); await p.waitForTimeout(300);
    check('mobile 667x375: closing the dashboard still ends instructor mode', await p.evaluate(() => document.getElementById('admin').classList.contains('hidden') && !document.getElementById('ac-instr').checked));
  }
  { // in flight: the ☰ simulator menu is taller than the screen, so it scrolls
    await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelector('[data-launch="m300"]').click()); await p.waitForTimeout(9000);
    await p.evaluate(() => { ['tut-offer', 'rcv-offer'].forEach(id => document.getElementById(id)?.remove()); document.querySelector('#mission-brief .mb-ok')?.click(); });
    await p.tap('#p2-sim'); await p.waitForTimeout(500);
    const r = await reach('#menu', 'button');
    check('mobile 667x375: in-flight menu (over the pre-flight checklist) scrolls and its last item is reachable', ok(r) && r.scrolled, JSON.stringify(r));
    const top = await p.evaluate(() => { const r = document.getElementById('p2-more').getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0; });
    check('mobile 667x375: the ••• drone-settings button stays on screen', top);
    const on = await p.evaluate(() => ['vjoy-l', 'vjoy-r', 'vgimb'].map(id => document.getElementById(id).classList.contains('on')));
    check('mobile 667x375: virtual sticks still shown while flying', on.every(Boolean), JSON.stringify(on));
  }
  noErrors('mobile 667x375', errors); await ctx.close();
}

async function suiteAlpha(b) {   // Autel Alpha: real airframe and gimbal, weight and flight time with the DG-L35T, Autel screen without the EVO's Starlight wording
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] } }); await flyFree(p, 'alpha');
  const r = await p.evaluate(async () => { const S = window.__state, z = ms => new Promise(r => setTimeout(r, ms)), T = id => (document.getElementById(id) || {}).textContent; await z(1500);
    const o = { id: S.droneId, kg: S.payloadKg, hud: document.body.classList.contains('au-on'), mode: T('au-mode') }; document.querySelector('#au-lens [data-aul="zoom"]').click(); await z(700); o.nv = T('au-nvn'); o.zoom = T('au-zv'); document.querySelector('#au-lens [data-aul="thermal"]').click(); await z(500); o.ir = S.lens; return o; });
  check('alpha: flies with its gimbal weight and the Autel screen', r.id === 'alpha' && r.kg === 0.92 && r.hud && r.mode === 'Standard' && r.nv === 'ZOOM' && r.zoom === '1.4X' && r.ir === 'thermal', JSON.stringify(r));
  noErrors('alpha', errors); await ctx.close();
}
async function suiteHud(b) {   // the flight screens laid out like each aircraft's real app (HX1)
  const seed = { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] }, z = 'const z = ms => new Promise(r => setTimeout(r, ms)), V = e => { const r = e.getBoundingClientRect(); return [(r.left + r.width / 2) / innerWidth, r.width]; };';
  // RCMENU2: the ••• settings open in the look of the maker's own app, with the real cell count, and a changed setting is kept
  const menu = p => p.evaluate(`(async () => { ${z} const $ = q => document.querySelector(q), S = window.__state, C = () => $('#djim-content'), tab = t => $('#djim-tabs [data-tab="' + t + '"]').click(), o = {}, L = JSON.stringify(S.limits);
      if ($('#djim').classList.contains('hidden')) $('#p2-more').click(); await z(150); o.look = ($('#djim').className.match(/dj-\\w+/) || [''])[0]; o.right = Math.round($('#djim').getBoundingClientRect().right) === innerWidth; tab('batt'); o.cells = C().querySelectorAll('.djce i').length; o.volt = +(/([\\d.]+) V/.exec(C().textContent) || [])[1];
      const lo = C().querySelector('[data-du="lowB"]'); lo.value = 40; lo.oninput(); lo.onchange(); o.low = S.limits.lowB; const cr = C().querySelector('[data-du="critB"]'); cr.value = 55; cr.oninput(); cr.onchange(); o.gap = S.limits.lowB - S.limits.critB;
      tab('fc'); const n = [...C().querySelectorAll('.djn')].find(e => /RTH/.test(e.closest('.djr').textContent)); n.value = '99999'; n.onchange(); o.rth = S.limits.rthAlt;
      tab('sense'); const bp = [...C().querySelectorAll('.djr')].find(e => /צליל/.test(e.textContent)); bp.querySelector('.djsw').click(); o.beep = S.oaBeep; o.saved = JSON.parse(localStorage.getItem('dji_sim_prefs')).oaBeep; S.oaBeep = true;
      S.menuLang = 'en'; tab('fc'); o.en = /RTH Altitude/.test(C().textContent) && C().dir === 'ltr'; S.menuLang = 'he'; tab('fc'); Object.assign(S.limits, JSON.parse(L)); $('#djim-x').click(); o.shut = $('#djim').classList.contains('hidden'); return o; })()`);
  const dji = async () => { const { p, ctx, errors } = await page(b, { seed }); await flyFree(p, 'm4t');
    { const m = await menu(p); check('hud Pilot 2: the settings look like DJI Pilot 2, 4 battery cells, changes are kept', m.look === 'dj-p2' && m.right && m.cells === 4 && m.volt > 13 && m.volt <= 17 && m.low === 40 && m.gap >= 5 && m.rth === 1500 && m.beep === false && m.saved === false && m.en && m.shut, JSON.stringify(m)); }
    { const j = await p.evaluate(async () => { const S = window.__state, z = ms => new Promise(r => setTimeout(r, ms)), f = n => { let q = null; window.__phys.scene.traverse(o => { if (o.name === n && !q) for (let u = o; u; u = u.parent) if (u === window.__phys.scene) q = o; }); return q; }; let y = null; for (let i = 0; i < 60 && !(y = f('rig_yaw')); i++) await z(500); if (!y) return { err: 'no joints' };
        const x = f('rig_box'); let n = 0; for (let i = 0; i < 100; i++) { S.panHold = true; S.gimbalYaw = 30; S.gimbalPitch = -50; if (Math.abs(y.rotation.y - 0.5236) < 0.02 && Math.abs(x.rotation.x + 0.8727) < 0.02) { n = 1; break; } await z(50); } x.traverse(o => { if (o.isMesh) n++; }); S.panHold = false; S.gimbalYaw = 0; S.gimbalPitch = 0; return { ok: n > 5, n }; });
      check('hud M4T: the camera of the model pans and tilts on its own joints', j.ok === true, JSON.stringify(j)); }
    const r = await p.evaluate(`(async () => { ${z} const $ = q => document.querySelector(q), o = {};
      $('#hx-strip [data-view="gimbal"]').click(); await z(900); o.pip = !$('#p2-pip').classList.contains('hidden'); $('#p2-lenstabs [data-lens="thermal"]').click(); await z(900); $('[data-m4="sbs"]').click(); await z(1500);
      const f = [...document.querySelectorAll('.p2-reticle')]; o.x = f.map(e => +V(e)[0].toFixed(3)); o.cross = f.map(e => +V(e.querySelector('.x'))[0].toFixed(3));
      const W = async ok => { let a = -1; for (let i = 0; i < 60; i++) { await z(250); const w = V(f[0])[1]; if (Math.abs(w - a) < 0.5 && ok(w)) return w; a = w; } return V(f[0])[1]; };   // the zoom eases in: wait until the frame stops at the expected size (a slow machine needs more than a fixed time)
      o.w0 = await W(w => w > 0);
      $('#btn-zin').click(); $('#btn-zin').click(); o.w1 = await W(w => w < o.w0 * 0.8); $('#btn-zout').click(); $('#btn-zout').click(); o.w2 = await W(w => Math.abs(w - o.w0) < 2);
      $('[data-m4="sbs"]').click(); for (let i = 0; i < 40 && V(f[1])[1] > 0; i++) await z(250); o.one = f.map(e => +V(e)[0].toFixed(3)); return o; })()`);
    check('hud Pilot 2: side by side has a green frame and an X in the middle of each half, one frame otherwise', r.x.join() === '0.25,0.75' && r.cross.join() === '0.25,0.75' && r.one[0] === 0.5 && r.one[1] === 0, JSON.stringify(r));
    check('hud Pilot 2: the green frame shrinks with the zoom and opens again', r.w1 < r.w0 * 0.8 && Math.abs(r.w2 - r.w0) < 2 && r.pip, JSON.stringify(r)); noErrors('hud Pilot 2', errors); await ctx.close(); };
  const evo = async () => { const { p, ctx, errors } = await page(b, { seed }); await flyFree(p, 'evo4n');
    { const m = await menu(p); check('hud EVO Max 4N: the settings look like Autel Enterprise, with its own limits', m.look === 'dj-au' && m.volt > 13 && m.volt <= 17 && m.low === 40 && m.gap >= 5 && m.rth === 800 && m.beep === false && m.saved === false && m.en && m.shut, JSON.stringify(m)); }
    const r = await p.evaluate(`(async () => { ${z} const $ = q => document.querySelector(q), S = window.__state, P = $('#spot-panel'), o = {}, shown = e => { const r = e.getBoundingClientRect(); return r.width > 20 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('button') === e; };
      for (let i = 0; i < 40 && $('#btn-spotmount').classList.contains('hidden'); i++) await z(250); o.seen = shown($('#btn-pay')) && !shown($('#btn-spk'));   /* BEACON2: no speaker button before a DU4 is mounted */
      $('#btn-pay').click(); await z(200); const d = $('#spot-pick [data-sp="du4"]'); o.pick = !!d; if (!d) return o; d.click(); for (let i = 0; i < 160 && S.spotJob; i++) await z(500); await z(600); P.classList.add('hidden');
      $('#btn-spk').click(); await z(200); o.spk = !P.classList.contains('hidden') && P.querySelector('[data-sp="say"]').offsetParent !== null; $('#btn-pay').click(); await z(200); o.pay = !P.classList.contains('hidden') && P.querySelector('[data-sp="light"]').offsetParent !== null; $('#btn-pay').click(); o.shut = P.classList.contains('hidden');
      const panes = () => [...document.querySelectorAll('#au-panes i')].map(e => Math.round(e.getBoundingClientRect().width / innerWidth * 100)).filter(Boolean).join();
      $('#au-split [data-sp="1"]').click(); await z(1500); o.two = panes(); o.names = [...document.querySelectorAll('#au-panes b')].slice(0, 2).map(e => e.textContent).join(); $('#au-split [data-sp="2"]').click(); await z(1500); o.three = panes(); $('#au-split [data-sp="2"]').click(); await z(800); o.off = panes() === '' && !document.body.classList.contains('au-sp'); return o; })()`);
    check('hud EVO Max 4N: payload button mounts the DU4 on the pad, the speaker button shows only with it, both open the DU4', r.seen && r.pick && r.spk && r.pay && r.shut, JSON.stringify(r));
    check('hud EVO Max 4N: both split buttons really divide the picture', r.two === '50,50' && /IR/.test(r.names) && r.three === '68,32,32' && r.off, JSON.stringify(r)); noErrors('hud EVO Max 4N', errors); await ctx.close(); };
  const edit = async () => { const { p, ctx, errors } = await page(b, { seed }); const fl = await flyFree(p, 'm4t'); check('hud: the flight loading screen shows at the press and closes by itself', fl.shown && fl.gone, JSON.stringify(fl));   // HUDED1: the HUD editor on the computer (mouse), saved per drone
    await p.evaluate(() => document.querySelector('#menu [data-act="hudedit"]').click()); await p.waitForTimeout(1200);
    const boxes = await p.evaluate(() => [...document.querySelectorAll('#mhud .mhb')].map(d => { const r = d.getBoundingClientRect(); return { n: d.textContent, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }));
    if (process.env.HUD_SHOT) await p.screenshot({ path: process.env.HUD_SHOT });
    const t = boxes.find(x => x.n === 'מצפן ומחוונים'); let r = { n: boxes.length };
    if (t) { await p.mouse.move(t.x, t.y); await p.mouse.down(); await p.mouse.move(t.x + 80, t.y + 60, { steps: 6 }); await p.mouse.up(); await p.mouse.wheel(0, -300); await p.waitForFunction(() => Object.values(window.__hudEd.layout).some(v => v.s > 1), null, { timeout: 20000, polling: 250 }).catch(() => {});
      r = await p.evaluate(() => { const L = window.__hudEd.layout, k = Object.keys(L)[0], v = L[k] || {}; return { k, x: v.x, y: v.y, s: v.s, saved: !!JSON.parse(localStorage.getItem('hud_layout_by') || '{}').m4t }; }); }
    await p.evaluate(() => document.querySelector('#mhD').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await p.waitForTimeout(300);
    r.off = await p.evaluate(() => !document.getElementById('mhud')); r.n = boxes.length;
    check('hud editor on the computer: menu opens it, a drag moves a part, the wheel resizes it, the layout is saved for the drone', boxes.length >= 3 && r.x > 20 && r.y > 20 && r.s > 1 && r.saved && r.off, JSON.stringify(r) + ' ' + boxes.map(x => x.n).join('|')); noErrors('hud editor', errors); await ctx.close(); };
  const gg = async () => { const { p, ctx, errors } = await page(b, { seed }); await flyFree(p, 'avata2');   // the goggles figures are drawn on a canvas: they are editable too
    await p.evaluate(() => window.__hudEd.edit(true)); await p.waitForTimeout(1500);
    const t = await p.evaluate(() => { const d = [...document.querySelectorAll('#mhud .mhb')].find(d => d.textContent === 'מצב ונתוני טיסה'); if (!d) return null; const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top }; });
    let top = 0; if (t) { await p.mouse.move(t.x, t.y); await p.mouse.down(); await p.mouse.move(t.x, t.y - 120, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(800); top = await p.evaluate(() => window.__hudV['gg-fly'].r.top); }
    if (process.env.HUD_SHOT) await p.screenshot({ path: process.env.HUD_SHOT.replace('.png', '_gg.png') });
    check('hud editor: the Avata goggles figures move too (canvas groups)', !!t && t.top - top > 90, JSON.stringify({ t, top })); noErrors('hud editor goggles', errors); await ctx.close(); };
  // GCS3: the Sentinel G3 screen follows the maker's ground station: every button works, the parts do not cover each other
  const g3 = async () => { const { p, ctx, errors } = await page(b, { seed }); await flyFree(p, 'g3');
    await p.evaluate(() => document.querySelector('#hx-strip [data-view="gimbal"]').click()); await p.waitForTimeout(1200);
    const r = await p.evaluate(`(async () => { ${z} const $ = q => document.querySelector(q), S = window.__state, o = {}, B = document.body.classList, hit = a => $('#hx-g3 [data-hx="' + a + '"]').click(), T = id => $('#' + id).textContent;
      o.shown = $('#hx-g3').getClientRects().length > 0; o.volt = parseFloat(T('hg-vt')); o.ln = T('hg-ln'); o.gp = +T('hg-gp'); o.hf = +T('hg-hf'); o.ck = /^\\d\\d:\\d\\d:\\d\\d$/.test(T('hg-ck')); o.mode = T('hg-md') + T('hg-ds');
      const L = ['hg-l', 'hg-bat', 'hg-gim', 'hg-sts', 'hg-logo', 'hg-t', 'hg-kb', 'hg-b', 'hg-sc', 'hg-pfd', 'p2-map', 'p2-pip', 'hx-strip'].map(i => document.getElementById(i)).filter(e => e && e.getClientRects().length), over = [];
      L.forEach((e, i) => L.slice(i + 1).forEach(f => { const a = e.getBoundingClientRect(), c = f.getBoundingClientRect(); if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 3 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 3) over.push(e.id + '/' + f.id); })); o.parts = L.length; o.over = over.join();
      hit('hgmode'); await z(200); const sp = [...document.querySelectorAll('.p2-left .hgm')].filter(e => e.getClientRects().length).find(e => /sport/i.test(e.textContent)); o.list = !!sp; hit('hgmode'); await z(200); o.shut = !B.contains('hg-mode');
      hit('hgcam'); await z(300); o.cam = $('#ks-ctl').getClientRects().length > 0; const ink = () => { const c = $('#ks-osd'), w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, Math.round(w * 0.19), Math.round(h * 0.65)).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 120) n++; return n; }; o.clean = ink(); $('[data-ks="osd"]').click(); await z(500); o.data = ink(); $('[data-ks="osd"]').click(); hit('hgcam'); hit('hgswap'); await z(700); o.swap = B.contains('hg-swap') && $('#p2-map').getBoundingClientRect().width > innerWidth * 0.95; hit('hgswap'); await z(500); o.back = !B.contains('hg-swap');
      hit('hgmap'); await z(200); o.nomap = B.contains('hg-nomap'); hit('hgmap'); const g0 = T('hg-gs'); for (let i = 0; i < 3; i++) hit('hgzout'); await z(500); o.cell = g0 !== T('hg-gs'); return o; })()`);
    check('hud Sentinel G3: ground station screen, live values, no part covers another', r.shown && r.volt > 20 && /%/.test(r.ln) && r.gp > 5 && r.hf > 0 && r.ck && r.mode.length > 2 && r.parts >= 12 && !r.over, JSON.stringify(r));
    check('hud Sentinel G3: Mode, CAM, MAP, map swap and map zoom buttons work, the camera text and scales show only with CAM > DATA', r.list && r.shut && r.cam && r.swap && r.back && r.nomap && r.cell && r.clean < 50 && r.data > 500, JSON.stringify(r)); noErrors('hud Sentinel G3', errors); await ctx.close(); };
  await Promise.all([dji(), evo()]); await Promise.all([edit(), gg()]); await g3();   // two pages at a time: four in parallel made the Pilot 2 timing checks flaky on GitHub
}
// ACCSRV2 / ACCSTRICT1: a pilot gets exactly what the instructor opened (for them, their course or all pilots), whatever is left on the computer; an instructor station sends its lists and takes the server's
async function suiteAccess(b) {
  const D = { mine: { grants: [{ k: 'mis', i: 'plj' }], all: [{ k: 'map', i: 'airfield' }, { k: 'mis', i: 'free' }, { k: 'mis', i: 'dr1' }] }, adm: { access: { 2: [{ k: 'mis', i: 'plj' }] }, shared: null }, posts: [], role: 'pilot' };
  const mock = (r, u) => { const P = u.pathname, M = r.request().method();
    if (M === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (P === '/api/me') return J(r, { user: { id: D.role === 'admin' ? 1 : 2, name: 'Test', unit: 'x', num: '111', role: D.role, status: 'approved' } });
    if (P === '/api/access/mine') return J(r, D.mine);
    if (P === '/api/admin/access') return J(r, D.adm);
    const m = P.match(/^\/api\/admin\/access\/(\w+)$/); if (m && M === 'POST') { const g = JSON.parse(r.request().postData()).grants; D.posts.push([m[1], g]); if (m[1] === 'shared') D.adm.shared = g; else D.adm.access[m[1]] = g; return J(r, { ok: true }); }
    if (P === '/api/admin/users') return J(r, { users: [{ id: 2, name: 'Pilot Two', unit: 'x', role: 'pilot', status: 'approved' }] });
    return J(r, { ok: true, scenarios: [], live: [], flights: [], courses: [], days: [] }); };
  const open = p => p.evaluate(() => ({ mis: [...new Set([...document.querySelectorAll('[data-mission]')].filter(x => x.dataset.lock !== '1').map(x => x.dataset.mission))].sort().join(), map: [...document.querySelectorAll('.map-btn[data-map]')].filter(x => x.dataset.lock !== '1').map(x => x.dataset.map).sort().join() }));
  { const { p, ctx, errors } = await page(b, { seed: { dji_net_off: true } }); const o = await open(p); check('access: a new computer opens only free flight on the airfield', o.mis === 'free' && o.map === 'airfield', JSON.stringify(o)); noErrors('access', errors); await ctx.close(); }
  const stale = [{ id: 'a', k: 'map', i: 'judea', s: 'all' }, { id: 'b', k: 'mis', i: 'dr5', s: 'all' }, { id: 'c', k: 'scn', i: 'pol_house', s: 'all' }];
  { const { p, ctx, errors } = await page(b, { mock, seed: { dji_net_tok: 'x'.repeat(43), dji_sim_access: stale } }); await p.waitForTimeout(3000);
    let o = await open(p); check('access: a pilot sees open exactly what the server lists, not an old list left on the computer', o.mis === 'dr1,free,plj' && o.map === 'airfield', JSON.stringify(o));
    const go = await p.evaluate(async () => { const c = m => document.querySelector(`[data-mission="${m}"]`).click(), S = window.__state; c('plh'); await new Promise(r => setTimeout(r, 800)); const a = [S.mission, S.scnId || ''].join(); c('plj'); await new Promise(r => setTimeout(r, 2500)); return [a, S.mission, S.scnId].join('|'); });
    check('access: a locked ready mission cannot be chosen, an opened one can', !/pol_house/.test(go) && go.endsWith('scn|pol_junction'), go);
    D.mine = { grants: [{ k: 'map', i: 'eilat' }], all: [{ k: 'map', i: 'airfield' }, { k: 'mis', i: 'free' }] }; await p.evaluate(() => window.accPilotSync()); await p.waitForTimeout(2500);
    o = await open(p); check('access: closing and opening reaches the pilot without a new login', o.mis === 'free' && o.map === 'airfield,eilat', JSON.stringify(o)); noErrors('access', errors); await ctx.close(); }
  { D.role = 'admin'; const { p, ctx, errors } = await page(b, { mock, seed: { dji_net_tok: 'x'.repeat(43), dji_sim_users: [{ id: 'n2', sid: 2, net: true, name: 'Pilot Two', unit: 'x', role: 'pilot', status: 'approved' }], dji_sim_access: [{ id: 'a', k: 'mis', i: 'free', s: 'all' }, { id: 'b', k: 'mis', i: 'plh', s: 'all' }, { id: 'c', k: 'map', i: 'judea', s: 'user', t: 'n2' }] } }); await p.waitForTimeout(3000);
    check('access: an instructor station sends the all-pilots list it had, and keeps the server list of a pilot', D.posts.length === 1 && D.posts[0][0] === 'shared' && D.posts[0][1].length === 2, JSON.stringify(D.posts));
    const sw = async (sc, t, id, on) => { await p.evaluate(([sc, t, id, on]) => { const s = document.getElementById('ac-scope'); s.value = sc; s.dispatchEvent(new Event('change')); if (t) { const q = document.getElementById('ac-target'); q.value = t; q.dispatchEvent(new Event('change')); } const c = document.querySelector(`[data-ack="${id}"]`); c.checked = on; c.onchange(); }, [sc, t, id, on]); await p.waitForTimeout(1500); };
    await sw('user', 'n2', 'mis|mtnj', true); await sw('all', '', 'mis|plh', false);
    const u = JSON.stringify(D.adm.access[2]), sh = JSON.stringify(D.adm.shared); check('access: switches for one pilot and for all pilots reach the server', /plj/.test(u) && /mtnj/.test(u) && !/judea/.test(u) && !/plh/.test(sh) && /free/.test(sh), u + ' ' + sh);
    D.adm.shared = [{ k: 'mis', i: 'dr3', s: 'all' }]; await p.evaluate(() => window.accPilotSync()); const l = await p.evaluate(() => localStorage.getItem('dji_sim_access')); check('access: a change made on another instructor station arrives here', /dr3/.test(l) && !/"free"/.test(l), l);
    noErrors('access', errors); await ctx.close(); }
}
async function suitePin(b) {
  const salt = crypto.randomBytes(16), seedDays = [0, 1, -1].map(o => ({ date: ilDay(o), salt: salt.toString('hex'), iter: 1000, rounds: 3, h: pbkdfChain('ZX9QW', salt, 1000, 3) }));
  let online = true;
  const mock = (r, u) => { if (!online) return r.abort();
    if (u.pathname === '/api/daily-code/verify') { const c = JSON.parse(r.request().postData() || '{}').code; return J(r, { ok: c === 'AB2CD', date: ilDay() }); }
    if (u.pathname === '/api/health') return J(r, {}, 503); return r.abort(); };
  const { p, ctx, errors } = await page(b, { seed: { dji_pin_days: seedDays, dji_net_off: true }, mock });
  const tryCode = async c => { await p.evaluate(() => { document.getElementById('admin').classList.add('hidden'); const b = document.querySelector('[data-act="admin"]'); if (b) b.click(); }); await p.waitForTimeout(400);
    await p.fill('#pin-input', c); await p.click('#pin-ok', { force: true }); await p.waitForTimeout(2000);
    const r = await p.evaluate(() => ({ admin: !document.getElementById('admin').classList.contains('hidden'), err: document.getElementById('pin-err').textContent }));
    if (r.admin) await p.evaluate(() => document.getElementById('adm-close').click()); else await p.evaluate(() => document.getElementById('modal-pin').classList.add('hidden'));
    return r; };
  check('pin: 4-digit code refused by format', /5 תווים/.test((await tryCode('1234')).err));
  check('pin: wrong code refused (server)', !(await tryCode('QQQQQ')).admin);
  check('pin: right code accepted, any case (server)', (await tryCode('ab2cd')).admin);
  check('pin: instructor mode off after closing the dashboard', !(await p.evaluate(() => document.getElementById('ac-instr').checked)));
  online = false;
  check('pin: right code accepted offline (chained hash)', (await tryCode('zx9qw')).admin);
  let last; for (let i = 0; i < 5; i++) last = await tryCode('ZX9Q' + i);
  check('pin: 5 wrong codes lock the entry', /נעולה/.test(last.err), last.err);
  const locked = await tryCode('ZX9QW'); check('pin: right code refused while locked', !locked.admin && /נסה שוב בעוד/.test(locked.err));
  await p.evaluate(() => { localStorage.removeItem('dji_pin_lock'); localStorage.removeItem('dji_pin_days'); });
  check('pin: no cache offline gives a clear message', /אין קוד שמור/.test((await tryCode('ZX9QW')).err));
  noErrors('pin', errors); await ctx.close();
}

function hubSeed() {
  const users = [['u1', 'רועי כהן', 'יס"מ מרכז'], ['u2', 'מיכל לוי', 'יס"מ מרכז'], ['u3', 'אבי פרץ', 'מג"ב צפון'], ['u5', 'דני אזולאי', 'תחנת עפולה'], ['u6', 'שירה גולן', 'תחנת עפולה']].map(([id, name, unit], i) => ({ id, name, unit, num: String(1234560 + i), created: NOW - 40 * D }));
  const recs = [{ m: 'buoy', u: 'u1', ts: NOW - D, d: 'DJI Matrice 30T', t: 200, s: 90, pass: true }, { m: 'night', u: 'u1', ts: NOW - D, d: 'DJI Matrice 30T', t: 200, s: 80, pass: true },
    { m: 'buoy', u: 'u2', ts: NOW - 2 * D, d: 'DJI Matrice 30T', t: 200, s: 40, pass: false }, { m: 'flight', u: 'u1', ts: NOW - D, d: 'DJI Matrice 30T', t: 900, alt: 60, emg: [], crash: false, mission: 'buoy' }];
  const courses = [{ id: 'c1', name: 'קורס מטיסים 12', members: ['u1', 'u2'], start: new Date(NOW - 20 * D).toISOString().slice(0, 10), end: new Date(NOW + 30 * D).toISOString().slice(0, 10), req: ['buoy', 'night'] }];
  const salt = crypto.randomBytes(16);
  return { dji_sim_users: users, dji_sim_recs: recs, dji_sim_courses: courses, dji_net_off: true, dji_pin_days: [0, 1, -1].map(o => ({ date: ilDay(o), salt: salt.toString('hex'), iter: 1000, rounds: 1, h: pbkdfChain('ZX9QW', salt, 1000, 1) })) };
}
// ---- Israel map: starting point (ISRAIR4). The choice lives in the mission screen, in the Israel map's panel; the picker shows the chosen city and any point of it can be taken ----
const ISR_SEED = { dji_sim_access: [{ id: 'g1', k: 'map', i: 'israel', s: 'all' }, { id: 'g2', k: 'mis', i: 'free', s: 'all' }, { id: 'g3', k: 'map', i: 'airfield', s: 'all' }] };
const isrTap = (p, dx, dz) => p.evaluate(([dx, dz]) => {   // metres from the middle of the freshly opened picker (4200 m high)
  const c = document.getElementById('ap-c'), r = c.getBoundingClientRect(), k = Math.min(r.width, r.height) / 4200, o = { clientX: r.left + r.width / 2 + dx * k, clientY: r.top + r.height / 2 + dz * k, pointerId: 1, bubbles: true };
  c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new PointerEvent('pointerup', o));
  return { ok: !document.getElementById('ap-go').disabled, info: document.getElementById('ap-info').textContent, note: document.getElementById('ap-note').textContent, warn: document.getElementById('ap-warn').textContent }; }, [dx, dz]);
const isrTapFree = async (p, dx, dz) => { let r; for (let k = 0; k < 14; k++) { r = await isrTap(p, dx + k * 14, dz + (k % 3) * 9); if (r.ok) break; } return r; };
const isrWhere = p => p.evaluate(() => { const S = window.__state, c = window.__phys.craft; return { isr: [S.isr.lat, S.isr.lon], name: S.isr.name, x: c.pos.x, z: c.pos.z, agl: S.agl, phase: S.phase, armed: S.armed, hub: S.inHub, modal: document.getElementById('modal-apick').style.display }; });
const isrSettled = p => p.waitForFunction(() => window.__state.map !== 'israel' || !window.__state.realMap || /לא הצלחתי|פעילה/.test(document.getElementById('rm-st').textContent), null, { timeout: 90000, polling: 500 });   // the real map arrived or gave up
const isrScreen = async p => { await p.waitForFunction(() => window.isrPickStart && document.querySelector('.ax-go') && window.__state.inHub, null, { timeout: 90000, polling: 500 }); await p.evaluate(() => { document.querySelector('.map-btn[data-map="israel"]').click(); document.querySelector('.ax-menu [data-a="mission"]').click(); }); await p.waitForTimeout(1200); await isrSettled(p); };
const isrCity = async (p, n) => { await p.evaluate(n => { const c = document.getElementById('isr-city'); c.value = [...c.options].find(o => o.textContent.includes(n)).value; c.dispatchEvent(new Event('change')); }, n); await p.waitForTimeout(2500); await isrSettled(p); };
const isrBtn = async (p, k) => { await p.evaluate(k => document.querySelector(`#isr-start [data-i="${k}"]`).click(), k); await p.waitForTimeout(900); };
const isrFly = async p => { await p.evaluate(() => document.querySelector('.ax-go').click()); await p.waitForFunction(() => !window.__state.inHub || document.getElementById('modal-apick').style.display === 'flex', null, { timeout: 90000, polling: 300 }); await p.waitForTimeout(6000); };

async function suiteIsr(b) {   // the question at launch when nothing was chosen before; "start in the air" from there
  const { p, ctx, errors } = await page(b, { seed: ISR_SEED });
  await isrScreen(p); await isrFly(p);
  check('isr: launch without a choice opens the picker', (await isrWhere(p)).modal === 'flex' && (await isrWhere(p)).hub);
  const t = await isrTapFree(p, 0, 190); if (t.ok) { await p.evaluate(() => document.getElementById('ap-air').click()); await p.waitForTimeout(14000); }
  const a = await isrWhere(p);
  check('isr: air start hovers about 100 m up', t.ok && a.armed && a.phase === 'air' && a.agl > 80 && a.agl < 120, JSON.stringify([t, a]));
  noErrors('isr', errors); await ctx.close();
}

async function suiteIsrBar(b) {   // where the choice is, and what each button does
  const { p, ctx, errors } = await page(b, { seed: ISR_SEED });
  const box = q => p.evaluate(q => { const e = document.querySelector(q); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; }, q);
  await p.evaluate(() => document.querySelector('.map-btn[data-map="israel"]').click()); await p.waitForTimeout(500);
  check('isrbar: no starting-point row on the main menu', await p.evaluate(() => !document.getElementById('ax-isr') && !/נקודת התחלה/.test(document.getElementById('ax-h').innerText)));
  await isrScreen(p); const map = await box('#ax-m .mmap'), mis = await box('#ax-m .mgrid'), br = await box('#ax-m .brief'), st = await box('#isr-start');
  check('isrbar: maps on top, missions under them, starting point visible in the panel beside', map && mis && br && st && map.b < mis.t && st.t >= br.t && st.b <= br.b && br.r <= map.l + 12, JSON.stringify({ map, mis, br, st }));
  await isrBtn(p, 'air'); const air = await p.evaluate(() => document.getElementById('isr-start').innerText);
  await isrCity(p, 'חיפה'); const air2 = await p.evaluate(() => [document.getElementById('isr-start').innerText, window.__state.isrPre]);
  check('isrbar: the air choice is shown and survives a change of city', /מתחיל 100|תתחיל 100/.test(air) && /חיפה/.test(air2[0]) && air2[1] && air2[1].air === true, JSON.stringify([air, air2]));
  await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = [...s.options].find(o => !['free', 'scn', 'tut'].includes(o.value)).value; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(500);
  const other = await p.evaluate(() => ({ map: window.__state.map, dis: (document.querySelector('#isr-start [data-i="air"]') || {}).disabled }));
  await p.evaluate(() => { const s = document.getElementById('hub-mission'); s.value = 'free'; s.dispatchEvent(new Event('change')); document.querySelector('.map-btn[data-map="israel"]').click(); }); await p.waitForTimeout(800);
  check('isrbar: air start is offered for free flight only', other.map !== 'israel' || other.dis === true, JSON.stringify(other));
  if (!await p.evaluate(() => window.__state.isrPre && window.__state.isrPre.air)) await isrBtn(p, 'air');
  await isrFly(p); const a = await isrWhere(p);
  check('isrbar: air choice launches without asking, 100 m up', a.modal === 'none' && !a.hub && a.armed && a.agl > 80 && a.agl < 120, JSON.stringify(a));
  noErrors('isrbar', errors); await ctx.close();
}

async function suiteIsrFly(b) {   // choose a city, take a point in it (inside and outside the loaded area), fly from it; restart; a returning pilot with a moved pad
  const takeoff = p => p.evaluate(() => { const X = window.__phys, S = window.__state, c = X.craft; S.armed = true; S.spoolUpTimer = 0; X.keys.KeyW = true; const y0 = c.pos.y; for (let f = 0; f < 240; f++) { X.PHYS.i = 0; X.stepPhysics(1 / 60); } X.keys.KeyW = false; return { dy: c.pos.y - y0, phase: S.phase }; });
  const ll = t => t.split(' · ')[0].split(',').map(Number), near = (w, t) => { const [la, lo] = ll(t), k = Math.cos(la * Math.PI / 180); return Math.hypot((w.isr[0] - w.z / 110540 - la) * 110540, (w.isr[1] + w.x / (111320 * k) - lo) * 111320 * k); };   // metres between the drone and the clicked point
  const { p, ctx, errors } = await page(b, { seed: { ...ISR_SEED, 'dji_sim_home_isr_תל אביב-יפו': { x: 150, z: -90 } } });
  await isrScreen(p); await isrCity(p, 'תל אביב');
  await isrBtn(p, 'pick'); const view = await p.evaluate(() => [document.getElementById('ap-area').textContent, document.getElementById('ap-lat').value]);
  check('isrfly: the picker opens on the chosen city', /תל אביב/.test(view[0]) && Math.abs(+view[1] - 32.085) < 0.02, JSON.stringify(view));
  const t1 = await isrTapFree(p, 230, 150); await p.evaluate(() => document.getElementById('ap-go').click()); await p.waitForTimeout(3500);
  const row = await p.evaluate(() => document.getElementById('isr-start').innerText);
  await isrFly(p); const a = await isrWhere(p), d1 = near(a, t1.info), tk = await takeoff(p);
  check('isrfly: point inside the loaded area - on the ground there (old moved pad ignored), takes off', t1.ok && /מהנקודה שבחרת/.test(row) && a.modal === 'none' && !a.hub && d1 < 25 && a.agl < 1.5 && !a.armed && tk.dy > 3, JSON.stringify({ t1, row, a, d1, tk }));
  await p.reload(); await p.waitForTimeout(LOAD_MS); await isrScreen(p);
  const re = await p.evaluate(() => ({ isr: [window.__state.isr.lat, window.__state.isr.lon], city: document.getElementById('isr-city').selectedOptions[0].textContent }));
  await isrFly(p); const ask = (await isrWhere(p)).modal; await p.evaluate(() => document.getElementById('ap-here').click()); await p.waitForTimeout(7000); const r2 = await isrWhere(p);
  check('isrfly: after a restart the point and the city name are kept', Math.abs(re.isr[0] - a.isr[0]) < 1e-6 && Math.abs(re.isr[1] - a.isr[1]) < 1e-6 && /תל אביב/.test(re.city) && ask === 'flex' && !r2.hub && near(r2, t1.info) < 25, JSON.stringify({ re, ask, r2 }));
  noErrors('isrfly', errors); await ctx.close();
}

async function suiteIsrCity(b) {   // a point elsewhere in the city, typed coordinates far away, and the real map (mock tiles and buildings) arriving with a building right on the picked point
  const { p, ctx, errors } = await page(b, { seed: { ...ISR_SEED, dji_realmap: false } });
  await isrScreen(p); await isrCity(p, 'תל אביב'); await isrBtn(p, 'pick');
  const t = await isrTap(p, 1100, -1400); await p.evaluate(() => document.getElementById('ap-go').click()); await p.waitForTimeout(4000);
  const nm = await p.evaluate(() => window.__state.isr.name); await isrFly(p); const a = await isrWhere(p), [la, lo] = t.info.split(' · ')[0].split(',').map(Number);
  check('isrcity: a point in the same city outside the loaded area', t.ok && /ייטען סביב/.test(t.note) && nm === 'תל אביב-יפו' && !a.hub && a.modal === 'none' && a.agl < 1.5 && Math.hypot((a.isr[0] - a.z / 110540 - la) * 110540, (a.isr[1] + a.x / 94300 - lo) * 94300) < 160, JSON.stringify({ t, nm, a }));
  noErrors('isrcity', errors); await ctx.close();
  // real map: flat terrain tile (50 m), a grey photo, one 40 x 40 m building centred on the picked point
  const g = await page(b, { seed: ISR_SEED, onPage: null }), q = g.p, cors = { 'access-control-allow-origin': '*' };
  const png = async c => Buffer.from((await q.evaluate(c => { const k = document.createElement('canvas'); k.width = k.height = 256; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 256, 256); return k.toDataURL('image/png'); }, c)).split(',')[1], 'base64');
  const dem = await png('rgb(128,50,0)'), pic = await png('rgb(120,120,110)'); let spot = null;
  await q.route(/elevation-tiles-prod/, r => r.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: dem }));
  await q.route(/arcgisonline/, r => r.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: pic }));
  await q.route(/overpass/, r => { const el = []; if (spot) { const dy = 20 / 110540, dx = 20 / 94300, P = (i, k) => ({ lat: spot[0] + i * dy, lon: spot[1] + k * dx }); el.push({ type: 'way', id: 1, tags: { building: 'yes', height: '12' }, geometry: [P(-1, -1), P(-1, 1), P(1, 1), P(1, -1), P(-1, -1)] }); } return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ elements: el }) }); });
  const ready = () => q.waitForFunction(() => /פעילה|✓/.test(document.getElementById('rm-st').textContent) && !/מוריד|טוען/.test(document.getElementById('rm-st').textContent), null, { timeout: 90000, polling: 500 }).then(() => q.waitForTimeout(1500));
  await isrScreen(q); await isrCity(q, 'תל אביב'); await ready(); await isrBtn(q, 'pick');
  const t2 = await isrTap(q, 400, 300), inside = t2.note === ''; spot = t2.info.split(' · ')[0].split(',').map(Number);
  await q.evaluate(() => document.getElementById('ap-go').click()); await q.waitForTimeout(1500); await ready();
  await isrFly(q); const w = await isrWhere(q), off = Math.hypot((w.isr[0] - w.z / 110540 - spot[0]) * 110540, (w.isr[1] + w.x / 94300 - spot[1]) * 94300);
  check('isrcity: real map - a building on the picked point moves the take-off to the nearest clear ground', t2.ok && inside && !w.hub && w.modal === 'none' && w.agl < 1.5 && off > 20 && off < 70, JSON.stringify({ t2, w, off, st: await q.evaluate(() => document.getElementById('rm-st').textContent) }));
  noErrors('isrcity (real map)', g.errors); await g.ctx.close();
}

async function suiteSchool(b) {   // SCHOOL1: school mode of a course: members start with the Mavic 3T and the concrete range only; the instructor opens more with switches
  const seed = hubSeed(); seed.dji_sim_courses = [{ id: 'cs1', name: 'בית ספר', members: ['u1'], school: { on: true, drones: ['mavic3t'], maps: ['range'], mis: ['free', 'dr1'] } }, { id: 'cp1', name: 'רגיל', members: ['u2'] }]; seed.dji_sim_cur = 'u1';
  const lock = p => p.evaluate(() => ({ d: [...document.querySelectorAll('[data-launch]')].filter(x => x.dataset.lock !== '1').map(x => x.dataset.launch), m: [...document.querySelectorAll('.map-btn[data-map]')].filter(x => x.dataset.lock !== '1').map(x => x.dataset.map), s: [...document.querySelectorAll('[data-mission]')].filter(x => x.dataset.lock !== '1').map(x => x.dataset.mission) }));
  let { p, ctx, errors } = await page(b, { seed });
  let r = await lock(p);
  check('school: member sees only the Mavic 3T', r.d.join() === 'mavic3t', r.d.join());
  check('school: member sees only the concrete range', r.m.join() === 'range', r.m.join());
  check('school: member sees only the course missions', r.s.slice().sort().join() === 'dr1,free', r.s.join());
  await p.waitForTimeout(700); check('school: wind, night and emergencies stay locked by default', await p.evaluate(() => ['sch-nowind', 'sch-nonight', 'sch-noemg'].every(c => document.body.classList.contains(c))));
  await p.evaluate(() => document.querySelector('[data-launch="m400"]').click()); await p.waitForTimeout(300);
  check('school: a locked drone does not launch', await p.evaluate(() => !!document.getElementById('hub-overlay') && !document.getElementById('hub-overlay').classList.contains('hidden')));
  await ctx.close();
  seed.dji_sim_courses[0].school.users = { u1: { drones: ['m5t'], cond: { emg: true } } }; ({ p, ctx, errors } = await page(b, { seed })); r = await lock(p); await p.waitForTimeout(700);
  check('school: a drone opened for one trainee shows only for that trainee', r.d.slice().sort().join() === 'm5t,mavic3t', r.d.join());
  check('school: a condition opened for one trainee (emergencies) is open, the others stay locked', await p.evaluate(() => document.body.classList.contains('sch-nowind') && !document.body.classList.contains('sch-noemg')));
  await ctx.close(); delete seed.dji_sim_courses[0].school.users;
  seed.dji_sim_cur = 'u2'; ({ p, ctx, errors } = await page(b, { seed })); r = await lock(p);
  check('school: a pilot of an ordinary course keeps all drones', r.d.length >= 10, r.d.join());
  await p.evaluate(() => document.querySelector('[data-act="admin"]').click()); await p.waitForTimeout(400);
  await p.fill('#pin-input', 'zx9qw'); await p.click('#pin-ok', { force: true }); await p.waitForTimeout(2000);
  await p.click('text=מרכז קורסים ומטיסים'); await p.waitForTimeout(800); await p.click('[data-ih="cr"]'); await p.waitForTimeout(300);
  await p.click('[data-ihsel="cs1"]'); await p.waitForTimeout(300);
  check('school: course card shows the switches', await p.evaluate(() => !!document.querySelector('[data-ihsch="drones:m4t"]')));
  await p.evaluate(() => document.querySelector('[data-ihsch="drones:m4t"]').click()); await p.waitForTimeout(300);
  const cs = await p.evaluate(() => JSON.parse(localStorage.getItem('dji_sim_courses')).find(c => c.id === 'cs1'));
  check('school: switching a drone on is saved in the course', cs.school.on && cs.school.drones.includes('m4t') && cs.school.drones.includes('mavic3t'), JSON.stringify(cs.school));
  await p.selectOption('#ihsch-u', 'u1'); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('[data-ihsch="u:u1:maps:airfield"]').click()); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('[data-ihsch="cond:night"]').click()); await p.waitForTimeout(200);
  const cu = await p.evaluate(() => JSON.parse(localStorage.getItem('dji_sim_courses')).find(c => c.id === 'cs1').school);
  check('school: personal unlock and a condition switch are saved', cu.users.u1.maps.includes('airfield') && cu.cond.night === true && !cu.maps.includes('airfield'), JSON.stringify(cu));
  await p.click('[data-ihx="newc"]'); await p.fill('#ihc-name', 'חדש'); await p.click('[data-ihx="savec"]'); await p.waitForTimeout(300);
  const nc = await p.evaluate(() => JSON.parse(localStorage.getItem('dji_sim_courses')).find(c => c.name === 'חדש'));
  check('school: a new course starts in school mode', !!nc && nc.school && nc.school.on && nc.school.drones.join() === 'mavic3t' && nc.school.maps.join() === 'range', JSON.stringify(nc && nc.school));
  noErrors('school', errors); await ctx.close();
}
// POLMIS10: a trainee in school mode opens the flight test: five stages, a sudden fault, the score card; a collision fails it
// AIRX1: instructor-injected helicopter / crop duster: warning, avoidance, result in the debrief, radio order with acknowledgement, instructor pages carry the controls
async function suiteAirx(b) {
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] } });
  await p.evaluate(() => { const mb = document.querySelector('.map-btn[data-map="airfield"]'); if (mb) mb.click(); const s = document.getElementById('hub-mission'); if (s) { s.value = 'free'; s.dispatchEvent(new Event('change')); } }); await p.waitForTimeout(2500);
  await p.evaluate(() => document.querySelector('[data-launch="m300"]').click()); await p.waitForTimeout(8000);
  await p.keyboard.press('KeyT'); await p.waitForTimeout(9000);
  await p.waitForFunction(() => window.__state.phase === 'air', null, { timeout: 90000, polling: 500 }).catch(() => {});
  const r0 = await p.evaluate(() => { const S = window.__state, c = window.__phys.craft; if (window.__envRemote) window.__envRemote({ wk: 0, wg: 0 }); S.auto = null; c.pos.y += 40 - (S.agl || 0); c.vel.set(0, 0, 0); return { agl: S.agl, ph: S.phase, api: !!window.AIRX }; });
  check('airx: API present and the drone is airborne', r0.api && r0.ph === 'air', JSON.stringify(r0));
  const on = await p.evaluate(() => { AIRX.clear(); return AIRX.spawn('heli', { dy: 0 }); });
  check('airx: helicopter spawns in the air', on === true);
  await p.waitForTimeout(1500);
  const hud = await p.evaluate(() => { const h = document.getElementById('airx-hud'); return { shown: !!h && h.style.display === 'block', txt: h ? h.textContent : '', st: AIRX.status() }; });
  check('airx: HUD warns with clock position, distance and time to crossing', hud.shown && /בשעה \d+/.test(hud.txt) && hud.st.on && hud.st.tc > 10, JSON.stringify(hud));
  // look at both aircraft 70 m ahead of the drone (held still)
  for (const k of ['heli', 'duster']) {
    await p.evaluate(k => { AIRX.clear(); AIRX.spawn(k, { dy: 0 }); const a = AIRX.cur, c = window.__phys.craft, f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quat); a.v = 0.001; a.x = c.pos.x + f.x * 45 + f.z * 20; a.z = c.pos.z + f.z * 45 - f.x * 20; a.y = c.pos.y + 3; a.hx = -f.z; a.hz = f.x; }, k);
    await p.waitForTimeout(700); await p.screenshot({ path: `/tmp/airx_${k}.png` });
  }
  // case 1: the crop duster, the pilot climbs away: passes, reaction recorded
  await p.evaluate(() => { AIRX.clear(); AIRX.last = null; AIRX.spawn('duster', { dy: 0 }); const a = AIRX.cur, c = window.__phys.craft; a.x = c.pos.x - a.hx * 200; a.z = c.pos.z - a.hz * 200; c.pos.y += 90; });
  await p.waitForFunction(() => AIRX.last, null, { timeout: 300000, polling: 500 }).catch(() => {});   // the air traffic runs on the frame clock (dt capped at 0.1 s), so a slow machine needs more wall time for the same flight
  const res2 = await p.evaluate(() => AIRX.last || { dbg: AIRX.status(), ph: window.__state.phase, cr: window.__state.crashed });
  check('airx: climbing away from the crop duster passes with a reaction time', res2 && res2.pass && res2.react != null, JSON.stringify(res2));
  // case 2: the pilot does nothing, the helicopter is brought close: collision, a failed result is logged
  await p.evaluate(() => { AIRX.clear(); AIRX.last = null; const c = window.__phys.craft; c.pos.y -= 90; AIRX.spawn('heli', { dy: 0 }); const a = AIRX.cur; a.x = c.pos.x - a.hx * 70; a.z = c.pos.z - a.hz * 70; a.y = c.pos.y; });
  await p.waitForFunction(() => AIRX.last, null, { timeout: 120000, polling: 500 }).catch(() => {});
  const res1 = await p.evaluate(() => AIRX.last);
  check('airx: ignoring the traffic ends in a failed separation or a collision', res1 && !res1.pass, JSON.stringify(res1));
  await p.evaluate(() => { const S = window.__state; S.crashed = false; });
  const o = await p.evaluate(() => { AIRX.ordr({ k: 'rth' }); const e = document.getElementById('airx-ord'); const shown = e && e.style.display === 'block'; e.querySelector('button').click(); return { shown, s: AIRX.status().ord }; });
  check('airx: radio order shown and acknowledged with a time', o.shown && o.s && o.s.ack != null, JSON.stringify(o));
  const pg = await p.evaluate(() => { const W = document.documentElement.innerHTML; return /data-air="heli"/.test(W) ? 1 : 0; });
  noErrors('airx', errors); await ctx.close();
}

async function suiteFtest(b) {
  const seed = hubSeed(); seed.dji_sim_courses = [{ id: 'cs1', name: 'בית ספר', members: ['u1'], school: { on: true, drones: ['mavic3t'], maps: ['range'], mis: ['free', 'dr12', 'dr14'] } }]; seed.dji_sim_cur = 'u1';
  for (const [mis, fault, crash] of [['dr12', 'link', false], ['dr14', 'batt', false], ['dr12', 'link', true]]) {
    const n = `flight test ${mis}/${crash ? 'crash' : fault}`, { p, ctx, errors } = await page(b, { seed });
    const L = await p.evaluate(m => [...document.querySelectorAll('[data-mission^="dr"]')].filter(x => x.dataset.lock !== '1').map(x => x.dataset.mission).join(), mis); check(`${n}: school mode opens only the levels the instructor chose`, L === 'dr12,dr14', L);
    await p.evaluate(m => document.querySelector(`[data-mission="${m}"]`).click(), mis); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelector('[data-launch="mavic3t"]').click()); for (let i = 0; i < 60 && await p.evaluate(() => window.__state.inHub); i++) await p.waitForTimeout(500); await p.waitForTimeout(1500);
    const r = await p.evaluate(([fault, crash]) => { const Q = window.__pol, S = window.__state, D = Q.drl(), P = Q.craft.pos, o = {}; D.fault = fault; S.armed = true; S.phase = 'air'; S.view = 'gimbal'; const H = Q.th(0, 12);
      const at = (x, y, z) => { P.set(x, y, z); Q.craft.vel.set(0, 0, 0); S.agl = y - H; Q.dstep(0.05); }, ph = s => { for (let i = 0; i < s * 25 && !D.done; i++) { Q.phys(0.04); Q.dstep(0.04); } }, look = q => { P.set(q.x + 12, q.y + 10, q.z); Q.cam.position.copy(P); Q.cam.lookAt(q.x, q.y, q.z); Q.cam.updateMatrixWorld(); D.onShot(); };
      if (crash) { at(0, H + 5, -10); P.set(-6.5, H + 1.4, -34); Q.craft.vel.set(0, 0, -9); S.agl = 1.4; for (let i = 0; i < 60 && !D.done; i++) { if (!S.crashed) Q.craft.vel.z = -9; Q.phys(0.04); Q.dstep(0.04); } o.res = D.res; o.crashed = S.crashed || S.phase === 'falling'; return o; }
      let y = 0; for (let i = 0; i < 440; i++) { y += 0.02; Q.craft.quat.set(0, Math.sin(y / 2), 0, Math.cos(y / 2)); at(0, H + 5, -10); } o.hover = D.st;
      let a = [0, H + 5, -10]; for (const g of Q.gates().slice()) for (const k of [-4, 4]) { const c = [g.x + g.n.x * k, g.y, g.z + g.n.z * k]; for (let i = 1; i <= 30; i++) at(...a.map((v, j) => v + (c[j] - v) * i / 30)); a = c; } o.course = D.st; o.ppl = D.ppl && D.ppl.length;
      look(D.ppl[1]); o.wrong = D.wrong; look(D.ppl[0]); o.photo = D.st; S.auto = null; P.y = H + 30; ph(6); o.f = D.step; o.rc = !!S.emg.rc; o.batt = S.battery < 19; if (fault === 'batt') { Q.rth(); ph(3); } else { ph(11); o.back = !S.emg.rc && S.auto === 'rth'; Q.rth(); ph(2); } o.fixed = D.st;
      S.auto = 'land'; P.set(11, H + 2.5, 5); Q.craft.vel.set(0, 0, 0); ph(25); o.res = D.res; o.st = D.res5.map(q => q.s); return o; }, [fault, crash]);
    await p.waitForTimeout(3500); const card = await p.evaluate(() => (document.getElementById('score-card') || {}).textContent || '');
    if (crash) check(`${n}: hitting a wall ends the test as a fail`, r.crashed && r.res && !r.res.pass && r.res.score <= 20 && /התנגשות/.test(r.res.detail), JSON.stringify(r));
    else { check(`${n}: hover, course, photo, fault and landing are each scored`, r.hover === 1 && r.course === 2 && r.photo === 3 && r.wrong === 1 && r.fixed === 4 && r.st && r.st.length === 5 && r.ppl === (mis === 'dr12' ? 4 : 6), JSON.stringify(r)); check(`${n}: the fault really happens`, fault === 'link' ? r.f === 'link' && r.rc && r.back : r.f === 'batt' && r.batt, JSON.stringify(r)); check(`${n}: the result card lists the stages`, /ריחוף ברוח/.test(card) && /נחיתה מדויקת/.test(card), card.slice(0, 300)); }
    noErrors(n, errors); await ctx.close();
  }
}
// POLMIS1: the ready police missions can be played from takeoff to the last observed step
async function suitePolice(b) {
  for (const [btn, drone, name] of [['plh', 'm4t', 'house'], ['plj', 'm30', 'junction'], ['plc', 'm30', 'chase'], ['plb', 'dfish', 'border'], ['plo', 'm5t', 'bag'], ['pls', 'm400', 'smoke'], ['plk', 'm30', 'crash'], ['plf', 'fc100', 'crashfc'], ['plm', 'm4t', 'mass'], ['plr', 'fc100', 'cliff'], ['plw', 'fc100', 'wadi'], ['ply', 'm400', 'sea'], ['ply', 'm4t', 'seaspk']].filter(q => !process.env.E2E_POL || process.env.E2E_POL.split(',').includes(q[2]))) {
    const { p, ctx, errors } = await page(b, { seed: { dji_sim_access: [{ k: 'map', i: 'airfield', s: 'all' }, { k: 'mis', i: 'free', s: 'all' }, { k: 'mis', i: btn, s: 'all' }] } });
    await p.evaluate(m => document.querySelector(`[data-mission="${m}"]`).click(), btn); await p.waitForTimeout(1500);
    const lock = await p.evaluate(m => document.querySelector(`[data-mission="${m}"]`).dataset.lock, btn); check(`police ${name}: the instructor's switch opens it`, !lock);
    await p.evaluate(d => document.querySelector(`[data-launch="${d}"]`).click(), drone);
    for (let i = 0; i < 60 && await p.evaluate(() => window.__state.inHub); i++) await p.waitForTimeout(500); await p.waitForTimeout(2000);
    const tx = await p.evaluate(() => ({ hub: document.getElementById('hub-mdesc').textContent, box: document.getElementById('hub-scn-d').textContent, brief: document.getElementById('mission-brief').textContent }));
    check(`police ${name}: short description, no generic scenario text`, tx.hub === '' && tx.box.length > 20 && tx.box.length < 110 && !/תרחישים|בחר תרחיש/.test(tx.brief), JSON.stringify(tx));
    const r = await p.evaluate(kind => { const P = window.__pol, S = window.__state, R = P.rt(), o = { n: R.steps.length }; S.view = 'gimbal';
      const run = (sec, x, y, z, at) => { for (let i = 0; i < sec * 20; i++) { const q = typeof at === 'function' ? at() : at; S.armed = true; S.phase = 'air'; S.agl = y; P.craft.pos.set(x, y, z); P.craft.vel.set(0, 0, 0); P.cam.position.set(x, y, z); P.cam.lookAt(q[0], q[1], q[2]); P.cam.updateMatrixWorld(); P.up(0.05); } };
      run(1, 0, 52, 12, [0, 0, 0]); o.takeoff = R.i;
      if (kind === 'house') { const c = [147, 1.5, -44]; o.guards = P.pola.filter(a => a.rifleG).length === R.rp.cnt;
        run(3, 147, 100, -175, c); run(3, 280, 100, -44, c); run(3, 147, 100, 90, c); o.three = R.i; run(3, 15, 100, -44, c); o.orbit = R.i; P.answer(R.steps[2].opts.indexOf(R.rp.cnt)); o.report = R.i;
        run(6, 147, 95, 80, c); o.silent = R.i; P.spk.on = true; P.spk.vol = 1; run(6, 147, 95, 80, c); P.spk.on = false; o.called = R.i; run(13, 147, 95, 80, c); o.last = R.i; o.hands = P.pola.filter(a => a.pose === 'hands').length === R.rp.cnt; o.pen = R.pen.length;
      } else if (kind === 'chase') { let az = 0; // follow the suspect from whichever side has a clear view, like a pilot would
        const fol = sec => { for (let i = 0; i < sec * 20; i++) { const q = R.tg; for (let a = 0; a < 8; a++) { const b = az + a * 0.785; P.craft.pos.set(q.x + Math.cos(b) * 32, q.y + 60, q.z + Math.sin(b) * 32); P.craft.vel.set(0, 0, 0); P.cam.position.copy(P.craft.pos); P.cam.lookAt(q.x, q.y + 1, q.z); P.cam.updateMatrixWorld(); if (P.tgv({}, 170)) { az = b; break; } } S.agl = 60; P.up(0.05); } };
        S.lens = 'thermal'; fol(7); o.thermal = R.i; S.lens = 'wide'; fol(6); o.found = R.i; const x0 = R.tg.x, z0 = R.tg.z; fol(5); o.ran = Math.hypot(R.tg.x - x0, R.tg.z - z0) > 5;
        run(17, 0, 60, 300, [0, 0, 900]); o.lost = R.pen.filter(q => q.k === 'lost').length; fol(60); o.tired = R.i; fol(25); o.last = R.i; o.caught = R.caught === 1;
      } else if (kind === 'border') { let az = 1.57; const fol = (sec, tg) => { for (let i = 0; i < sec * 20; i++) { const q = tg || R.tg; for (let a = 0; a < 8; a++) { const b = az + a * 0.785; P.craft.pos.set(q.x + Math.cos(b) * 110, q.y + 100, q.z + Math.sin(b) * 110); P.craft.vel.set(0, 0, 0); P.cam.position.copy(P.craft.pos); P.cam.lookAt(q.x, q.y + 1.2, q.z); P.cam.updateMatrixWorld(); if (P.los(q)) { az = b; break; } } S.agl = 100; P.up(0.05); } };
        o.drones = window.missionDrones().join(); S.lens = 'thermal'; fol(5, { x: R.rp.hx, y: P.gy(R.rp.hx, R.rp.hz), z: R.rp.hz }); o.found = R.i; const x0 = R.tg.x, z0 = R.tg.z; fol(7); P.answer(R.steps[2].opts.indexOf(R.rp.cnt)); o.count = R.i; fol(5); P.answer(R.rp.an); o.armed = R.i;
        fol(5); o.early = R.i; fol(70); o.last = R.i; o.caught = R.caught === 1; o.moved = Math.hypot(R.tg.x - x0, R.tg.z - z0) > 3; o.hands = P.pola.filter(a => a.pose === 'hands').length === R.rp.cnt;
      } else if (kind === 'bag') { const X = R.rp.hx, Z = R.rp.hz, q = { x: X, y: P.gy(X, Z) + 0.8, z: Z }; let last = 0; // look at the bag from height h and distance r, from side az or from any side with a clear view
        const fol = (sec, h, r, az) => { for (let i = 0; i < sec * 20; i++) { for (let a = 0; a < 8; a++) { const b = az === undefined ? last + a * 0.785 : az; P.craft.pos.set(X + Math.cos(b) * r, h, Z + Math.sin(b) * r); P.craft.vel.set(0, 0, 0); P.cam.position.copy(P.craft.pos); P.cam.lookAt(q.x, q.y, q.z); P.cam.updateMatrixWorld(); if (az !== undefined || P.los(q)) { last = b; break; } } S.agl = h; P.up(0.05); } };
        const say = (h, r) => { P.mx.spk.on = true; P.mx.spk.vol = 1; fol(8, h, r); P.mx.spk.on = false; }, near = () => P.pola.filter(a => Math.hypot(a.g.position.x - X, a.g.position.z - Z) < 38).length;
        fol(5, 60, 40); o.found = R.i; // the bag's place is random: where a building hides one side, climb and come closer until it is in view, as a pilot would
        const side = a => { for (const [h, r] of [[75, 45], [95, 38], [120, 32], [150, 28]]) { P.cam.position.set(X + Math.cos(a) * r, h, Z + Math.sin(a) * r); P.cam.lookAt(q.x, q.y, q.z); P.cam.updateMatrixWorld(); P.craft.pos.copy(P.cam.position); if (P.los(q)) return [h, r]; } return [75, 45]; };
        for (const a of [0, 1.57, 3.14, 4.71]) { const [h, r] = side(a); fol(3, h, r, a); } o.sides = R.i; const n0 = near(); fol(8, 60, 45); o.silent = R.i; say(60, 45); o.called = R.i; fol(50, 70, 45); o.left = near() === R.rp.cnt && n0 > R.rp.cnt;
        P.answer(R.steps[4].opts.indexOf(R.rp.cnt)); o.count = R.i; say(45, 35); o.again = R.i; o.pen0 = R.pen.length; fol(3, 14, 3); o.pen1 = R.pen.filter(p => p.k === 'near').length; o.safe0 = R.safe || 0; fol(40, 60, 45); o.empty = near() === 0; o.safe = R.safe; o.last = R.i;
      } else if (kind === 'smoke') { const ox = R.rp.hx - 432, oz = R.rp.hz + 14, Y = R.tg.y; // the plaza stands on a raised platform: the rounds must land on it
        const fol = sec => { for (let i = 0; i < sec * 20; i++) { const q = R.tg; P.craft.pos.set(q.x - 43, Y + 60, q.z + 26); P.craft.vel.set(0, 0, 0); P.cam.position.copy(P.craft.pos); P.cam.lookAt(q.x, Y + 1, q.z); P.cam.updateMatrixWorld(); S.agl = 60; P.up(0.05); } }, rel = (x, z) => { P.craft.pos.set(ox + x, Y + 40, oz + z); S.agl = 40; const a = P.rel(ox + x, Y + 40, oz + z); P.up(0.05); return +(a.y - Y).toFixed(1); };
        o.kit = P.kit().join(); o.up = Y > 3; fol(5); o.found = R.i; fol(5); o.fy = rel(404, -14); o.early = [R.pen.length, R.sm || 0].join(); P.answer(R.steps[2].opts.indexOf(R.rp.ex)); fol(1); o.ok = R.i; o.roof = rel(420, 60); o.pen = R.pen.length;
        [-24, -14, -4].forEach(z => rel(404, z)); fol(1); o.sm = R.sm; o.go = R.i; const x0 = R.tg.x, z0 = R.tg.z; fol(45); o.moved = Math.hypot(R.tg.x - x0, R.tg.z - z0) > 25; o.clear = R.clear; o.last = R.i;
      } else if (kind === 'crash') { let az = 0; const X = R.rp.hx, Z = R.rp.hz, y = R.cf.y, fol = (sec, tg) => { for (let i = 0; i < sec * 20; i++) { const q = tg || R.tg; for (let a = 0; a < 8; a++) { const b = az + a * 0.785; P.craft.pos.set(q.x + Math.cos(b) * 45, q.y + 60, q.z + Math.sin(b) * 45); P.craft.vel.set(0, 0, 0); P.cam.position.copy(P.craft.pos); P.cam.lookAt(q.x, q.y + 1, q.z); P.cam.updateMatrixWorld(); if (P.tgv({}, 260)) { az = b; break; } } S.agl = 60; P.up(0.05); } };
        o.drones = window.missionDrones().join(); P.answer(1); o.early = R.i; for (let i = 0; i < 100; i++) { P.craft.pos.set(X + 5, y + 90, Z + 60); P.cam.position.copy(P.craft.pos); P.cam.lookAt(X, y + 1, Z); P.cam.updateMatrixWorld(); P.up(0.05); } P.answer(R.steps[1].opts.indexOf(R.rp.cnt)); o.count = R.i; P.up(0.05); P.answer(R.steps[2].opts.indexOf(R.rp.acc)); o.road = R.i;
        { const c = window.__cars, cam = P.cam, L = f => { cam.fov = f; cam.updateProjectionMatrix(); cam.position.set(X, y + 90, Z + 160); c.lodStep(); return c.lodCells.filter(e => e.mid).reduce((q, e) => { q[e.im.geometry === e.hi ? 0 : e.im.geometry === e.mid ? 1 : 2]++; return q; }, [0, 0, 0]); }, f0 = cam.fov; o.wide = L(60); o.zoom = L(2); L(f0); }   // CARLOD1: zooming in brings the detailed cars
        fol(5); o.driver = R.i; o.arr0 = R.arr || 0; fol(45); o.arr = R.arr; o.near = Math.hypot(R.tg.x - X, R.tg.z - Z); fol(30); o.out = R.fout; o.hp = R.cf.hp; o.last = R.i;
      } else if (kind === 'mass') { let last = 0; // look at a point from the side, 45 m away and 50 m above it
        const fol = (sec, tg, dr) => { for (let i = 0; i < sec * 20; i++) { const q = tg || R.tg, y = q.y === undefined ? q.gyc : q.y; for (let a = 0; a < 8; a++) { const b = last + a * 0.785, r = dr === undefined ? 45 : dr; P.craft.pos.set(q.x + Math.cos(b) * r, y + 50, q.z + Math.sin(b) * r); P.craft.vel.set(0, 0, 0); P.cam.position.copy(P.craft.pos); P.cam.lookAt(q.x, y + 1, q.z); P.cam.updateMatrixWorld(); if (P.los({ x: q.x, y, z: q.z })) { last = b; break; } } S.agl = 50; P.up(0.05); } }, AB = ['א', 'ב', 'ג'], until = (n, max) => { let t = 0; while (R.i < n && t < max) { fol(1); t++; } return t; };
        o.drones = window.missionDrones().join(); o.pts = R.pts.length; fol(3.3, R.pts[0]); fol(3.3, R.pts[1]); o.two = R.i; fol(3.3, R.pts[2]); o.scan = R.i; P.up(0.05); P.answer(AB.indexOf(R.rp.den)); o.den = R.i; P.up(0.05); P.answer(AB.indexOf(R.rp.ext)); o.ext = R.i;
        fol(7); o.silent = R.i; P.mx.spk.on = true; P.mx.spk.vol = 1; fol(7); P.mx.spk.on = false; o.called = R.i; o.calm0 = R.calm || 0; o.tCalm = until(6, 120); o.calm = R.calm; o.pen0 = R.pen.length; fol(4, R.pts.find(q => q.n === R.rp.den), 0.5); o.over = R.pen.length;
        until(7, 12); o.child = R.i; o.tHand = until(8, 60); o.last = R.i; o.hand = R.hand;
      } else if (kind === 'sea' || kind === 'seaspk') { const T = P.ship(), t = R.tg, at = () => [t.x, t.y + 0.6, t.z]; o.drones = window.missionDrones().join(); o.away = Math.hypot(t.x - T.A.x, t.z - T.A.z) > 300;
        run(5, t.x + 60, 45, t.z + 40, at); o.found = R.i; const d0 = Math.hypot(t.x - T.A.x, t.z - T.A.z);
        if (kind === 'sea') { P.craft.pos.set(t.x + 4, 18, t.z); P.craft.vel.set(0, 0, 0); S.agl = 18; S.armed = true; S.phase = 'air'; P.ring(); o.left = S.dropLeft; run(20, t.x + 20, 25, t.z, at); o.grab = R.grab; }
        else { run(7, t.x + 40, 30, t.z, at); o.silent = R.i; P.mx.spk.on = true; P.mx.spk.vol = 1; run(8, t.x + 40, 30, t.z, at); P.mx.spk.on = false; }
        o.aid = R.i; run(100, t.x + 20, 45, t.z + 20, at); o.pick = R.pick; o.last = R.i; o.aboard = P.pola[0].g.parent === T.A.hull; P.home(110); o.done = R.done; o.pen = R.pen.length; o.sailed = d0; o.phase = S.phase; o.ab = [T.D.aborts, S.auto, S.rthPhase, +P.craft.pos.y.toFixed(1), T.D.hs];
      } else if (kind === 'cliff' || kind === 'wadi') { const F = P.fc(), l = R.rp.pl, mx = R.rp.mx, mz = R.rp.mz, gz = P.gy(mx, mz), st = () => F.R.vic.map(v => v.st).join(); o.drones = window.missionDrones().join(); o.cargo = F.type; o.up = l.y - P.gy(0, 12); o.water = P.water();
        for (let k = 0; k < 8 && R.i < 2; k++) run(4, l.x + Math.cos(k * 0.785 + 0.59) * 72, l.y + 30, l.z + Math.sin(k * 0.785 + 0.59) * 72, [l.x, l.y + 0.5, l.z]); o.found = R.i;   // the cliff itself hides the ledge from some sides
        if (kind === 'cliff') { P.load(1, l.x, l.y + 20, l.z, 22); P.drop(); P.load(3, l.x, l.y + 22, l.z, 0); o.kit = R.i; o.far = F.attached; P.pad(); o.basket = F.type; }
        const trip = () => { P.load(8, l.x, l.y + 20, l.z, 22); const a = [R.i, st()]; P.load(6, mx, gz + 18, mz, 20); P.load(8, mx, gz + 22, mz, 0); return [...a, R.i, st()].join(); };
        P.load(1, l.x, l.y + 20, l.z + 5, 0); o.pen0 = R.pen.length; P.load(3, l.x, l.y + 6, l.z, 0); o.pen1 = R.pen.length; o.t1 = trip(); if (kind === 'wadi') { o.vest = R.vst; o.t2 = trip(); o.rise = P.water()[1]; } o.last = R.i; o.left = R.steps.length - R.i;
      } else if (kind === 'crashfc') { const F = P.fc(); o.drones = window.missionDrones().join(); o.cargo = F.type; o.fires = P.fcf.fires.length; o.wait = R.i; P.douse({ x: R.cf.x + 0.5, z: R.cf.z, r: 4, h: 10, L: 60 }); P.up(0.05); o.fire = R.i; o.hp = R.cf.hp; o.still = F.type;
        S.phase = 'landed'; P.craft.pos.set(0, P.gy(0, 12), 12); P.up(0.05); o.med = F.type; S.phase = 'air'; const s = R.steps[2], drop = d => { const m = new window.THREE.Object3D(); m.position.set(s.x + d, P.gy(s.x + d, s.z) + 0.1, s.z); F.dropped.push({ mesh: m, type: 'med', ch: 0.23, vy: 0 }); P.up(0.05); }; drop(25); o.miss = R.i; drop(3); o.last = R.i;
      } else { const c = [180, 1.5, -60], d = [[0, -1], [1, 0], [0, 1], [-1, 0]][R.rp.dir];
        P.answer(1); o.early = R.i; run(5, 180, 90, 50, c); P.answer(R.steps[1].opts.indexOf(R.rp.cnt)); o.report = R.i; run(7, R.rp.hx - d[0] * 60, 90, R.rp.hz - d[1] * 60, [R.rp.hx, 1.5, R.rp.hz]); o.found = R.i; P.answer(R.rp.dir); o.dir = R.i;
        const g = R.steps[4].g; run(14, 180, 100, 40, () => [g.position.x, 1, g.position.z]); o.last = R.i; o.car = g.visible && Math.hypot(g.position.x - 180, g.position.z + 60) < 25; }
      o.score = P.score().score; return o; }, name);
    if (name === 'house') { check('police house: takeoff, four sides, report', r.takeoff === 1 && r.guards && r.three === 1 && r.orbit === 2 && r.report === 3, JSON.stringify(r)); check('police house: gives up only after the loudspeaker', r.silent === 3 && r.called === 4 && r.last === 5 && r.hands, JSON.stringify(r)); }
    else if (name === 'chase') { check('police chase: thermal does not count, the regular camera does', r.takeoff === 1 && r.thermal === 1 && r.found === 2, JSON.stringify(r)); check('police chase: he runs, losing him costs points, officers arrest him', r.ran && r.lost === 1 && r.last === 4 && r.caught, JSON.stringify(r)); }
    else if (name === 'border') { check('police border: Dragonfish or G3, the cut is found, infiltrators counted, weapons reported', r.drones === 'dfish,g3' && r.takeoff === 1 && r.found === 2 && r.count === 3 && r.armed === 4, JSON.stringify(r)); check('police border: they move on, the force arrives and arrests all of them', r.moved && r.early === 4 && r.last === 5 && r.caught && r.hands, JSON.stringify(r)); }
    else if (name === 'bag') { check('police bag: found, four sides, people leave only after the loudspeaker', r.takeoff === 1 && r.found === 2 && r.sides === 3 && r.silent === 3 && r.called === 4 && r.left, JSON.stringify(r)); check('police bag: second call empties the ring, hovering over the bag costs points, the robot neutralizes it', r.count === 5 && r.again === 6 && r.pen0 === 0 && r.pen1 === 1 && !r.safe0 && r.empty && r.safe === 1 && r.last === 7, JSON.stringify(r)); }
    else if (name === 'mass') { check('police mass: three passages, densest and free one reported, crowd thins only after the loudspeaker', r.drones === 'm4t,mavic3t' && r.takeoff === 1 && r.pts === 3 && r.two === 1 && r.scan === 2 && r.den === 3 && r.ext === 4 && r.silent === 4 && r.called === 5 && !r.calm0 && r.calm === 1 && r.tCalm < 100, JSON.stringify(r)); check('police mass: flying over the crowd costs points, the lost girl is found and an officer reaches her', r.pen0 === 0 && r.over === 1 && r.child === 7 && r.last === 8 && r.hand === 1, JSON.stringify(r)); }
    else if (name === 'smoke') { check('police smoke: drop kit loaded with smoke, crowd found on the plaza, no drop before the approval', r.takeoff === 1 && r.kit.startsWith('true,smoke,smoke') && r.up && r.found === 2 && Math.abs(r.fy) < 0.3 && r.early === '1,0' && r.ok === 3, JSON.stringify(r)); check('police smoke: a round on the mosque roof costs points, three in the strip move the crowd out', r.roof > 3 && r.pen === 2 && r.sm === 3 && r.go === 4 && r.moved && r.clear === 1 && r.last === 5, JSON.stringify(r)); }
    else if (name === 'crash') { check('police crash: zooming in brings the detailed cars', r.zoom[0] > r.wide[0] && r.zoom[2] < r.wide[2], JSON.stringify([r.wide, r.zoom])); check('police crash: M30T only, casualties and the open side reported, the driver found', r.drones === 'm30' && r.takeoff === 1 && r.early === 1 && r.count === 2 && r.road === 3 && r.driver === 4, JSON.stringify(r)); check('police crash: the rescue vehicles arrive on the road and put the fire out', !r.arr0 && r.arr === 1 && r.near < 30 && r.out === 1 && r.hp === 0 && r.last === 6, JSON.stringify(r)); }
    else if (name === 'sea' || name === 'seaspk') { check(`police ${name}: M400 or M4T, the swimmer is found far from the boat, help reaches them`, r.drones === 'm400,m4t' && r.takeoff === 1 && r.away && r.found === 2 && r.aid === 3 && (name === 'sea' ? r.left === 2 && r.grab === 1 : r.silent === 2), JSON.stringify(r)); check(`police ${name}: the boat picks them up and the drone lands on its deck`, r.pick === 1 && r.aboard && r.last === 4 && r.done && r.pen === 0 && r.phase !== 'air', JSON.stringify(r)); }
    else if (name === 'cliff') { check('police cliff: FlyCart only, the hiker is found, the kit is released on the ledge', r.drones === 'fc100' && r.takeoff === 1 && r.cargo === 'med' && r.up > 40 && r.found === 2 && r.kit === 3, JSON.stringify(r)); check('police cliff: the basket is clipped on at the pad, low hover costs points, the hiker reaches the safe zone', !r.far && r.basket === 'resc' && r.pen0 === 0 && r.pen1 === 1 && r.t1 === '4,in,5,safe' && r.left === 1, JSON.stringify(r)); }
    else if (name === 'wadi') { check('police wadi: FlyCart only, basket on the hook, the car stands in the flood and is found', r.drones === 'fc100' && r.takeoff === 1 && r.cargo === 'resc' && r.water && r.water[0] < r.up + 1 && r.found === 2, JSON.stringify(r)); check('police wadi: two trips, a life vest for the one who waits, rising water, low hover costs points', r.pen0 === 0 && r.pen1 === 1 && r.t1 === '3,in,wait,4,safe,wait' && r.vest === 1 && r.t2 === '5,safe,in,6,safe,safe' && r.rise > 0.01 && r.left === 1, JSON.stringify(r)); }
    else if (name === 'crashfc') { check('police crash FlyCart: bucket on the hook, the burning car is put out', r.drones === 'fc100' && r.takeoff === 1 && r.cargo === 'bambi' && r.fires === 1 && r.wait === 1 && r.fire === 2 && r.hp === 0, JSON.stringify(r)); check('police crash FlyCart: the medical load is hooked at the pad and counts only inside the ring', r.still === 'bambi' && r.med === 'med' && r.miss === 2 && r.last === 3, JSON.stringify(r)); }
    else { check('police junction: no report before the scene was seen', r.takeoff === 1 && r.early === 1 && r.report === 2, JSON.stringify(r)); check('police junction: shooter, direction, patrol car', r.found === 3 && r.dir === 4 && r.last === 5 && r.car, JSON.stringify(r)); }
    noErrors('police ' + name, errors); await ctx.close();
  }
  for (const m of ['shooters', 'cache']) {   // the two older police missions share helpers with the new ones (1.9.402 broke them)
    const { p, ctx, errors } = await page(b);
    const r = await p.evaluate(m => { const P = window.__pol.old(m), S = window.__state, up = window.__pol.oldUp; S.phase = 'air'; S.agl = 100; const at = a => [a.g.position.x, a.g.position.z];
      if (m === 'shooters') { const d = P.sh.map(a => Math.hypot(...at(a))); for (let i = 0; i < 800; i++) up(0.05); return { d, ok: d.every(v => v > 60), run: P.sh.some(a => a.t > 30) && P.sh.every(a => Number.isFinite(a.g.position.x)) }; }
      P.car.position.x = P.park[0]; P.car.position.z = P.park[1]; P.ph = 'arrive'; up(0.05); const o = at(P.su), ok = Math.hypot(o[0] - P.park[0], o[1] - P.park[1]) < 6; for (let i = 0; i < 700; i++) up(0.05); const q = at(P.su); return { ok, ph: P.ph, run: Math.hypot(q[0] - o[0], q[1] - o[1]) > 5 }; }, m);
    check(`police ${m}: people stand and move where they should`, r.ok && r.run, JSON.stringify(r)); noErrors('police ' + m, errors); await ctx.close();
  }
}
async function suiteHub(b) {
  const { p, ctx, errors } = await page(b, { seed: hubSeed() });
  await p.evaluate(() => document.querySelector('[data-act="admin"]').click()); await p.waitForTimeout(400);
  await p.fill('#pin-input', 'zx9qw'); await p.click('#pin-ok', { force: true }); await p.waitForTimeout(2000);
  await p.click('text=מרכז קורסים ומטיסים'); await p.waitForTimeout(1000);
  { // Dragonfish Pro on the drone-choice screen: each wingtip propeller sits on its tilted motor (the pods and the rotors share one pose)
    const r = await p.waitForFunction(() => { const L = window.__HL && window.__HL.HUBLIVE.dfish; if (!L || !L.cad) return false; const T = window.THREE, out = []; L.obj.updateMatrixWorld(true);
      const sp = [], mo = []; let blades = 0, dark = 0; L.obj.traverse(o => { if (!o.isMesh) return; if (o.material.name === 'df_carbon') { blades++; if (o.material.map && o.geometry.attributes.uv) dark++; } const c = new T.Box3().setFromObject(o).getCenter(new T.Vector3()); if (o.material.name === 'df_spinner') sp.push(c); let q = o; while (q && !/^tip[LR]$/.test(q.name)) q = q.parent; if (q && o.material.name === 'df_motorb') mo.push(c); });
      sp.forEach(c => out.push(+Math.min(...mo.map(m => m.distanceTo(c))).toFixed(3))); return { gap: out, n: mo.length, carbon: blades > 0 && blades === dark }; }, null, { timeout: 60000 }).then(h => h.jsonValue(), () => null);
    check('hub: Dragonfish Pro carbon propellers sit on their motors', !!r && r.gap.length === 2 && r.n >= 2 && r.gap.every(d => d < 0.12) && r.carbon, JSON.stringify(r));
  }
  check('hub: instructor centre opens', await p.evaluate(() => document.getElementById('ihub').classList.contains('on')));
  for (const t of ['pl', 'cr', 'rs', 'ov']) { await p.click(`[data-ih="${t}"]`); await p.waitForTimeout(500); }
  await p.click('[data-ih="cr"]'); await p.click('[data-ihx="newc"]'); await p.fill('#ihc-name', 'קורס בדיקה'); await p.click('.ih-mis label:nth-child(1)'); await p.click('[data-ihx="savec"]'); await p.waitForTimeout(400);
  await p.selectOption('#ihc-addunit', 'תחנת עפולה'); await p.waitForTimeout(400);
  const cs = await p.evaluate(() => JSON.parse(localStorage.getItem('dji_sim_courses')));
  const nc = cs.find(c => c.name === 'קורס בדיקה'); check('hub: course created with a whole unit', !!nc && nc.members.length === 2 && nc.req.length === 1);
  await p.click('[data-ihsel="c1"]'); await p.waitForTimeout(400);
  check('hub: certificate button only for a pilot who finished', await p.evaluate(() => [...document.querySelectorAll('[data-ihcert]')].map(b => b.dataset.ihcert).join()) === 'u1');
  await p.click('[data-ihx="rep"]'); await p.waitForTimeout(1200);
  const rep = await p.evaluate(() => { const f = [...document.querySelectorAll('iframe')].pop(); const d = f && f.contentDocument; return d ? { h: d.querySelector('h1').textContent, rows: d.querySelectorAll('tr').length } : null; });
  check('hub: course report printed', !!rep && /קורס מטיסים 12/.test(rep.h) && rep.rows === 3, JSON.stringify(rep));
  await p.click('[data-ihx="certs"]'); await p.waitForTimeout(1200);
  check('hub: certificates for graduates only', await p.evaluate(() => { const d = [...document.querySelectorAll('iframe')].pop().contentDocument; return d.querySelectorAll('.cert').length === 1 && d.querySelector('.n').textContent === 'רועי כהן'; }));
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.click('[data-ihx="xls"]')]);
  const buf = fs.readFileSync(await dl.path());
  check('hub: Excel file is a zip with 3 sheets', buf.readUInt32LE(0) === 0x04034b50 && buf.includes('xl/worksheets/sheet3.xml') && buf.includes('rightToLeft="1"'));
  await p.click('[data-ih="pl"]'); await p.fill('#ih-q', 'מיכל'); await p.waitForTimeout(300);
  check('hub: pilot search', await p.evaluate(() => document.querySelectorAll('#ih-body .ih-tbl tr').length - 1) === 1);
  await p.click('[data-ih="sc"]'); await p.waitForTimeout(500);
  check('hub: scenarios nav sends you to its one home, the admin dashboard, instead of repeating the editor in the centre too', await p.evaluate(() => {
    const ihubOpen = document.getElementById('ihub').classList.contains('on'), admOpen = !document.getElementById('admin').classList.contains('hidden');
    const sec = document.querySelector('.adm-sec[data-sec="scn"]');
    return !ihubOpen && admOpen && !!sec && sec.open && /תרחיש/.test(sec.textContent);
  }));
  { // one place for pilots and courses: the dashboard links to the centre instead of repeating its lists
    const r = await p.evaluate(async () => { const dup = [...document.querySelectorAll('#admin [data-dup]')].every(d => d.style.display === 'none');
      document.querySelector('#admin [data-ihgo="cr"]').click(); await new Promise(r => setTimeout(r, 800));
      return { dup, on: document.getElementById('ihub').classList.contains('on'), cr: !!document.querySelector('#ihub [data-ihx="newc"]') }; });
    check('hub: dashboard has no second pilot/course list; its link opens the courses tab', r.dup && r.on && r.cr, JSON.stringify(r));
  }
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  check('hub: Esc closes the centre, the dashboard stays', await p.evaluate(() => !document.getElementById('ihub').classList.contains('on') && !document.getElementById('admin').classList.contains('hidden')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  check('hub: second Esc closes the dashboard and instructor mode', await p.evaluate(() => document.getElementById('admin').classList.contains('hidden') && !document.getElementById('ac-instr').checked));
  // debrief offer after a mission: the pilot chooses
  const off = await p.evaluate(async () => { const R = window.__REC, S = window.__state; if (!R || !window.__dbOffer) return 'no hooks';
    R.s = Array.from({ length: 12 }, (_, i) => [i * 0.25, 0, 0, 0, 0, 0, 0, 1, 0, 0, 5, 1]); R.id = 99; S.inHub = false; window.__dbOffer();
    const el = document.getElementById('db-offer'), a = el.style.display; el.querySelector('[data-a="n"]').click(); const b = el.style.display;
    window.__dbOffer(); const c = el.style.display; S.inHub = true; await new Promise(r => setTimeout(r, 1200)); return [a, b, c, el.style.display].join('/'); });
  check('hub: debrief offer shown, "not now" hides it, gone in the hub', off === 'block/none/block/none', off);
  const scr = await p.evaluate(async () => { const R = window.__REC, S = window.__state, el = document.getElementById('db-offer'); const m0 = R.mission, i0 = S.inHub;
    R.mission = 'screen'; R.id = 100; S.inHub = false; el.style.display = 'none'; window.__dbOffer(); const shown = el.style.display;
    window.flightDebrief(); await new Promise(r => setTimeout(r, 300)); const db = !!document.querySelector('#db-panel:not(.hidden), [id^="db-"][style*="display: block"]:not(#db-offer)');
    R.mission = m0; S.inHub = i0; return { shown, db }; });
  check('hub: no debrief offer or debrief in the screening test', scr.shown === 'none', JSON.stringify(scr));
  { // MDRONES1: a mission that needs specific drones leaves only those on the drone select screen
    const r = await p.evaluate(async () => { const S = window.__state, m0 = S.mission, i0 = S.scnId, w = () => new Promise(r => setTimeout(r, 300));
      const tiles = async () => { document.querySelector('#ax-h [data-a="drone"]').click(); await w(); const t = [...document.querySelectorAll('#ax-d .tile')].map(x => x.dataset.id), sel = (document.querySelector('#ax-d .tile.sel') || { dataset: {} }).dataset.id; document.querySelector('#ax-d [data-a="hub"]')?.click(); return { t, sel }; };
      const out = {}; try { S.mission = 'rescue'; out.drop = await tiles(); S.mission = 'scn'; document.getElementById('hub-scn-sel'); window.__scnPick && window.__scnPick('pol_house'); S.scnId = 'pol_house'; out.house = await tiles();
        S.scnId = 'pol_junction'; out.junction = window.missionDrones(); S.mission = 'free'; out.free = await tiles(); } finally { S.mission = m0; S.scnId = i0; } return out; });
    check('hub: drop missions show only dropper drones', r.drop.t.length >= 2 && r.drop.t.includes('m400') && !r.drop.t.includes('m30') && r.drop.t.includes(r.drop.sel), JSON.stringify(r.drop));
    check('hub: armed-house mission shows only loudspeaker drones', r.house.t.length === 5 && ['m4t', 'm5t', 'm30', 'evo4n', 'x10'].every(i => r.house.t.includes(i)) && r.house.t.includes(r.house.sel), JSON.stringify(r.house));
    check('hub: junction mission needs a zoom camera; free flight shows all', !!r.junction && !r.junction.includes('avata') && r.junction.includes('m30') && r.free.t.length > r.junction.length, JSON.stringify([r.junction, r.free.t]));
  }
  noErrors('hub', errors); await ctx.close();
}

async function serverDown(b) {   // SRVDOWN1: health answers but the database is down: the pilot is not stuck at the sign-in screen
  const mock = (r, u) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (u.pathname === '/api/health') return J(r, { ok: true });
    if (hang) return;   // SRVDOWN2: no answer at all, as with a paused database
    return J(r, { error: 'שגיאת שרת' }, 500); };
  let hang = false;
  for (const [name, seed] of [['remembered pilot', { dji_net_tok: 'x'.repeat(43) }], ['sign-in', {}], ['no answer', {}]]) {
    hang = name === 'no answer';
    const { p, ctx, errors } = await page(b, { mock, seed });
    if (name !== 'remembered pilot') { await p.fill('#ng-id', '12345'); await p.fill('#ng-pw', 'abcd1234'); await p.click('#ng-ok'); await p.waitForTimeout(name === 'no answer' ? 17000 : 800); }
    check(`server down (${name}): local mode is offered`, await p.evaluate(() => !document.getElementById('net-gate').classList.contains('hidden') && !document.getElementById('ng-local').classList.contains('hidden')));
    await p.click('#ng-local'); await p.waitForTimeout(400);
    check(`server down (${name}): the pilot gets into the simulator`, await p.evaluate(() => document.getElementById('net-gate').classList.contains('hidden')));
    noErrors(`server down (${name})`, errors); await ctx.close();
  }
}
async function suiteServer(b) {   // instructor logged in to the section server: shared courses
  await serverDown(b);   // instructor logged in to the section server: shared courses
  const SRV = { courses: new Map([['cS1', { id: 'cS1', data: { name: 'קורס שרת', req: ['buoy'], members: [2], created: 1 }, updated: 1000, deleted: 0 }], ['cDEL', { id: 'cDEL', data: { name: 'נמחק', members: [] }, updated: NOW, deleted: 1 }]]), posts: [], dels: [] };
  const mock = (r, u) => { const P = u.pathname, M = r.request().method();
    if (M === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (P === '/api/me') return J(r, { user: { id: 1, name: 'מדריך ראשי', unit: 'מדור', num: '111', role: 'admin', status: 'approved' } });
    if (P === '/api/admin/users') { const U = [{ id: 1, name: 'מדריך ראשי', role: 'admin', status: 'approved' }, { id: 2, name: 'יוסי מזרחי', unit: 'יס"מ דרום', role: 'pilot', status: 'approved' }];
      return J(r, SRV.owner ? { owner: true, users: U.map(x => ({ ...x, ghost: x.id === 2 && !!SRV.ghost })) } : { users: U.filter(x => !(SRV.ghost && x.id === 2)) }); }
    if (P === '/api/admin/users/2/ghost' && M === 'POST') { SRV.ghost = JSON.parse(r.request().postData()).on; return J(r, { ok: true, ghost: SRV.ghost }); }
    if (P === '/api/admin/flights') return J(r, { flights: [{ id: 2, uid: 2, kind: 'mission', ts: NOW - 3000e3, drone: 'Matrice 30T', mission: 'buoy', dur: 300, score: 88, pass: 1, summary: {} }] });
    if (P === '/api/admin/daily-code') return J(r, { code: 'AB2CD', date: ilDay() });
    if (P === '/api/owner/check') return J(r, { owner: !!SRV.owner });
    if (P === '/api/daily-code/offline') return J(r, { days: [{ date: ilDay(), salt: '00', iter: 1000, rounds: 25, h: 'x' }] });
    if (P === '/api/courses/mine') return J(r, { courses: [{ id: 'cS1', name: 'קורס שרת', req: ['buoy'] }] });
    if (P === '/api/admin/courses' && M === 'GET') return J(r, { courses: [...SRV.courses.values()] });
    if (P === '/api/admin/courses' && M === 'POST') { const q = JSON.parse(r.request().postData()); SRV.posts.push(q); const row = { id: q.id, data: q.data, updated: q.updated, deleted: 0 }; SRV.courses.set(q.id, row); return J(r, { ok: true, course: row }); }
    const dm = P.match(/^\/api\/admin\/courses\/([^/]+)\/delete$/); if (dm) { SRV.dels.push(dm[1]); return J(r, { ok: true }); }
    return J(r, { ok: true, scenarios: [], live: [] }); };
  const shD = { name: 'נמחק', start: '', end: '', desc: '', req: [], closed: false, created: 0, members: [] };
  const { p, ctx, errors } = await page(b, { mock, seed: { dji_net_tok: 'x'.repeat(43), dji_sim_users: [{ id: 'u9', name: 'מטיס מקומי', unit: 'תחנה' }],
    dji_sim_courses: [{ id: 'cL1', name: 'קורס מקומי', members: ['n2', 'u9'], req: ['buoy'], created: 5 }, { id: 'cDEL', name: 'נמחק', members: [] }], dji_sim_courses_sync: { cDEL: { h: JSON.stringify(shD), upd: 500 } } } });
  check('server: logged in as instructor', await p.evaluate(() => document.getElementById('net-gate').classList.contains('hidden')));
  check('server: pilot courses cached', /cS1/.test(await p.evaluate(() => localStorage.getItem('dji_sim_mycourses'))));
  check('server: offline code cache keeps rounds', await p.evaluate(() => JSON.parse(localStorage.getItem('dji_pin_days') || '[]')[0].rounds) === 25);
  await p.evaluate(() => window.ihubOpen('cr'));
  let L = '';   // wait for the sync itself: on a slow machine it takes longer than 4 s
  for (let i = 0; i < 60; i++) { L = await p.evaluate(() => JSON.parse(localStorage.getItem('dji_sim_courses')).map(c => c.id + ':' + c.members.join('/')).join(' ')); if (L === 'cL1:n2/u9 cS1:n2') break; await p.waitForTimeout(500); }
  check('server: local course shared, server course received, deleted course removed', L === 'cL1:n2/u9 cS1:n2', L);
  check('server: only server pilots are sent', SRV.posts.length === 1 && JSON.stringify(SRV.posts[0].data.members) === '[2]', JSON.stringify(SRV.posts.map(q => q.data.members)));
  await p.click('[data-ihsel="cL1"]'); await p.waitForTimeout(400); await p.click('[data-ihx="delc"]'); await p.waitForTimeout(200); await p.click('[data-ihx="delc"]'); await p.waitForTimeout(2500);
  check('server: deleting a course here deletes it on the server', SRV.dels.join() === 'cL1', SRV.dels.join());
  const na = await p.evaluate(async () => { const b = document.getElementById('hub-net-admin'), pin = document.getElementById('modal-pin'); if (!b || !pin) return 'missing';
    const vis = !b.classList.contains('hidden'); let opened = 0; const wo = window.open; window.open = () => { opened++; }; window._admPinT = 0; pin.classList.add('hidden'); b.click(); await new Promise(r => setTimeout(r, 600));
    const asked = !pin.classList.contains('hidden'); pin.classList.add('hidden'); pin.classList.remove('flex'); window.open = wo; return [vis, asked, opened].join('/'); });
  check('server: central admin panel shown to admins but asks for the admin code', na === 'true/true/0', na);
  // owner account (server says owner:true): no code asked, panel opens, instructor tools open without the code
  SRV.owner = true;
  const ow = await p.evaluate(async () => { const b = document.getElementById('hub-net-admin'), pin = document.getElementById('modal-pin'); let opened = 0; const wo = window.open; window.open = () => { opened++; }; window._admPinT = 0; pin.classList.add('hidden'); b.click(); await new Promise(r => setTimeout(r, 600));
    const asked = !pin.classList.contains('hidden'); window.open = wo; return [asked, opened, !!window._admPinT].join('/'); });
  check('server: owner account opens the central admin panel with no admin code', ow === 'false/1/true', ow);
  // GHOST accounts: only the owner marks them and sees them; an instructor who syncs afterwards loses them, records included
  const gh = () => p.evaluate(async () => { window.ihubClose && window.ihubClose(); window.ihubOpen('pl'); await new Promise(r => setTimeout(r, 300)); document.querySelector('[data-ihx="sync"]').click(); await new Promise(r => setTimeout(r, 2500));
    const h = document.getElementById('ihub'); return { pilot: /יוסי מזרחי/.test(h.innerText), badge: h.querySelectorAll('.ih-tbl .ih-badge').length && /👻 GHOST/.test(h.querySelector('.ih-tbl').innerText), btn: !!h.querySelector('[data-ihgh="n2"]') }; });
  SRV.owner = true;
  let g = await gh();
  check('server: owner gets the GHOST button', g.pilot && g.btn, JSON.stringify(g));
  await p.click('[data-ihgh="n2"]'); await p.waitForTimeout(2500);
  check('server: owner marks a GHOST and still sees it', SRV.ghost === true && await p.evaluate(() => /n2/.test(localStorage.getItem('dji_sim_hidden')) && /יוסי מזרחי/.test(document.querySelector('#ihub .ih-tbl').innerText) && /בטל GHOST/.test(document.querySelector('#ihub .ih-tbl').innerText)));
  SRV.owner = false;
  await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('dji_sim_recs') || '[]'); a.unshift({ u: 'n2', un: 'יוסי מזרחי', m: 'flight', d: 'Matrice 30T', t: 60, ts: Date.now() }); localStorage.setItem('dji_sim_recs', JSON.stringify(a)); });
  g = await gh();
  check('server: another instructor does not see the GHOST or the button', !g.pilot && !g.btn && !g.badge, JSON.stringify(g));
  const ov = await p.evaluate(async () => { document.querySelector('#ihub [data-ih="ov"]').click(); await new Promise(r => setTimeout(r, 800)); return document.getElementById('ihub').innerText; });
  check('server: GHOST records stored on the station stay hidden', !/יוסי מזרחי/.test(ov));
  noErrors('server', errors); await ctx.close();
}

// MOTION3: DJI RC Motion 3 (seen as an Xbox pad through the bridge): every control after DJI's manual, on a mocked pad, with a stepped clock
async function suiteMotion3(b) {
  const init = () => { const gp = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) }; window.__gp = gp; navigator.getGamepads = () => [gp, null, null, null]; };
  const { p, ctx, errors } = await page(b, { seed: { dji_sim_users: [{ id: 'u1', name: 'Test Pilot', num: '1234567' }] }, init });
  await p.evaluate(() => { const e = new Event('gamepadconnected'); Object.defineProperty(e, 'gamepad', { value: window.__gp }); window.dispatchEvent(e); });
  await flyFree(p, 'avata2'); await p.waitForTimeout(4000);
  const offer = await p.evaluate(() => { const o = document.getElementById('rcv-offer'), t = o ? o.innerText : ''; const y = o && [...o.querySelectorAll('[data-a]')].find(q => /Motion 3/.test(q.textContent)); if (y) y.click(); const m = document.getElementById('modal-rc'), w = !m.classList.contains('hidden'); m.classList.add('hidden'); return { w, t: t.slice(0, 60), on: !!window.__state.motion3 }; });
  check('motion3: with the Avata 2 and an Xbox-type pad the simulator asks which controller it is', offer.on, JSON.stringify(offer));
  const r = await p.evaluate(() => {
    const X = window.__phys, S = window.__state, c = X.craft, G = window.__gp, o = {}, real = performance.now; let T = real.call(performance); performance.now = () => T;
    if (window.__envRemote) window.__envRemote({ wk: 0, wg: 0 }); S.motion3 = true; S.usePad = true; S.limits.maxAlt = 500; S.limits.fence = 5000;
    const pad = a => { G.axes[0] = a.roll || 0; G.axes[1] = -(a.tilt || 0) / 60; G.axes[2] = a.jx || 0; G.axes[3] = -(a.jy || 0); const t = a.acc || 0; G.buttons.forEach((q, i) => { const v = i === 7 ? Math.max(0, t) : i === 6 ? Math.max(0, -t) : a.b === i ? 1 : 0; q.value = v; q.pressed = v > 0.1; }); };
    const run = sec => { for (let i = 0; i < Math.round(sec * 60); i++) { T += 1000 / 60; for (X.PHYS.i = 0; X.PHYS.i < 2; X.PHYS.i++) X.stepPhysics(1 / 120); X.PHYS.i = 0; } };
    const go = (a, sec) => { pad(a); run(sec); }, tap = (i, a) => { go({ ...a, b: i }, 0.1); go({ ...a }, 0.1); };
    const fwd = () => { const v = c.pos.clone().set(0, 0, -1).applyQuaternion(c.quat); v.y = 0; v.normalize(); const h = c.vel.clone(); h.y = 0; return { f: h.dot(v), s: h.x * -v.z + h.z * v.x, u: c.vel.y }; };
    const rate = a => { go(a, 1.5); const h0 = Math.atan2(...(() => { const v = c.pos.clone().set(0, 0, -1).applyQuaternion(c.quat); return [v.x, -v.z]; })()); run(0.5); const h1 = Math.atan2(...(() => { const v = c.pos.clone().set(0, 0, -1).applyQuaternion(c.quat); return [v.x, -v.z]; })()); let d = h1 - h0; d = Math.atan2(Math.sin(d), Math.cos(d)); return +(d * 180 / Math.PI / 0.5).toFixed(1); };   // + = to the right
    S.flightMode = 'N'; S.auto = null; go({}, 0.5);
    // ground
    go({ acc: 1 }, 1); o.gAcc = S.armed; go({ b: 2 }, 1.2); go({}, 0.3); o.gHold = S.armed; run(2.5); tap(2); o.g1 = S.armed; tap(2); o.g2 = S.armed; run(3); go({ acc: 1 }, 0.5); o.accStays = S.armed && S.phase !== 'air'; go({}, 0.3);
    go({ jy: 0.6 }, 3); go({}, 0.5); o.joyUp = S.phase + '/' + (S.agl > 0.6); go({ jy: -1 }, 9); go({}, 0.3); o.joyDown = S.armed + '/' + S.phase; run(1); tap(2); tap(2); run(3);   // manual p. 12: slow joystick up takes off, down lands and then stops the motors
    const tr = o.tr = []; go({ b: 2 }, 1.2); for (let i = 0; i < 8; i++) { tr.push([S.auto, S.phase, +S.agl.toFixed(2), S.spoolUpTimer]); go({}, 1); } o.air = S.phase === 'air'; o.agl = +S.agl.toFixed(2);
    S.auto = null; c.pos.y += 60; c.vel.set(0, 0, 0); c._holdY = null; S.oaOn = false; go({}, 1.5);
    // joystick
    go({ jy: 1 }, 2); o.up = +c.vel.y.toFixed(2); go({}, 2); go({ jy: -1 }, 2); o.down = +c.vel.y.toFixed(2); go({}, 2); go({ jx: 1 }, 3); o.right = +fwd().s.toFixed(2); go({ jx: -1 }, 4); o.left = +fwd().s.toFixed(2); go({}, 4);
    // tilt without the accelerator only moves the gimbal; first stop turns on the spot
    o.tiltOnly = rate({ roll: 1 }); const q0 = c.pos.clone(); o.turnR = rate({ roll: 0.6, acc: 0.2 }); o.turnR2 = rate({ roll: 1, acc: 0.2 }); o.turnL = rate({ roll: -0.6, acc: 0.2 }); o.drift = +c.pos.distanceTo(q0).toFixed(2); go({}, 2);
    // toward the circle
    o.dir = [30, 15, 0, -20, -45, -70].map(t => { c.pos.y += 60; c._holdY = null; go({ tilt: t }, 2.5); go({ tilt: t, acc: 0.75 }, 5); const v = fwd(), g = S.gimbalPitch, a = Math.atan2(v.u, v.f) * 180 / Math.PI; go({}, 3); return { t, g: +g.toFixed(1), a: +a.toFixed(1), sp: +Math.hypot(v.f, v.u).toFixed(1), s: +v.s.toFixed(2) }; });
    c.pos.y += 60; c._holdY = null; go({ acc: 0.5 }, 6); o.half = +fwd().f.toFixed(2); go({ acc: 1 }, 6); o.full = +fwd().f.toFixed(2); go({ acc: -1 }, 8); o.back = +fwd().f.toFixed(2); go({}, 4); o.hover = +c.vel.length().toFixed(2);
    // (the stop must be gradual, not a wall: average deceleration under ~8 m/s2 = distance above v^2/16; runs measured 0.09-0.105 v^2, so the old v^2/11 bound sat right on the edge)
    // Gain Tuning: each direction has its own top speed; Sport brakes in about the 30 m of DJI's manual
    const gi = (k, v) => { window.__m3gain[k] = v; }; gi('fN', 4); gi('bN', 3); gi('sN', 2); gi('vN', 1.5); go({ acc: 1 }, 5); o.gF = +fwd().f.toFixed(1); go({ acc: -1 }, 6); o.gB = +fwd().f.toFixed(1); go({}, 3); go({ jx: 1 }, 5); o.gS = +fwd().s.toFixed(1); go({}, 3); go({ jy: 1 }, 3); o.gV = +c.vel.y.toFixed(1); go({}, 3); gi('fN', 8); gi('bN', 8); gi('sN', 8); gi('vN', 6);
    S.flightMode = 'S'; go({ acc: 1 }, 8); { const v0 = fwd().f, a = c.pos.clone(); go({}, 12); o.stop = +c.pos.distanceTo(a).toFixed(1); o.stopV = +v0.toFixed(1); } S.flightMode = 'N';
    // mode, lock, dial, shutter
    tap(1); o.m1 = S.flightMode; go({ acc: 1 }, 7); o.sport = +fwd().f.toFixed(2);
    tap(2, { acc: 1 }); go({ acc: 1 }, 5); o.brake = +c.vel.length().toFixed(2); go({}, 0.5); go({ acc: 1 }, 5); o.resume = +fwd().f.toFixed(2); go({}, 5);
    tap(1); o.m2 = S.flightMode; tap(1); tap(1); o.m3 = S.flightMode;
    const dk = S.gimbalPitch; go({ b: 12 }, 0.5); go({}, 0.5); o.dial = +(S.gimbalPitch - dk).toFixed(1);
    go({ b: 1 }, 1.2); go({}, 0.2); o.rth = S.auto; run(2); tap(1); o.rthOff = S.auto; o.modeKept = S.flightMode; go({}, 2.5);
    const pv0 = !!S.videoMode; go({ b: 0 }, 1.2); go({}, 0.2); o.pv = pv0 !== !!S.videoMode; go({ b: 0 }, 1.2); go({}, 0.2);
    let sh = 0; document.getElementById('btn-shutter').addEventListener('click', () => sh++); tap(0); o.shutter = sh;
    // hold lock in the air = land; four presses = motors stop
    go({ b: 2 }, 1.2); o.land = S.auto; go({}, 0.3); run(2.2); tap(2); o.landOff = S.auto; run(2.5); go({}, 1); tap(2); tap(2); tap(2); o.three = S.armed; tap(2); run(0.3); o.four = S.armed + '/' + S.phase;
    pad({}); performance.now = real; return o; }).catch(e => ({ err: e.message.split('\n').slice(0, 3).join(' ') }));
  console.log(JSON.stringify(r)); const J = (...k) => JSON.stringify(k.map(q => [q, r[q]]));
  check('motion3: on the ground the accelerator and a long lock press do nothing, two lock presses start the motors, a long press takes off', !r.err && !r.gAcc && !r.gHold && !r.g1 && r.g2 && r.accStays && r.air && r.agl > 1 && r.agl < 1.5, r.err || J('gAcc', 'gHold', 'g1', 'g2', 'accStays', 'air', 'agl'));
  check('motion3: joystick up takes off, held down lands and stops the motors', r.joyUp === 'air/true' && /^false/.test(r.joyDown || ''), J('joyUp', 'joyDown'));
  check('motion3: joystick up / down / right / left', r.up > 4 && r.down < -4 && r.right > 5 && r.left < -5, J('up', 'down', 'right', 'left'));
  check('motion3: tilt turns only with the accelerator at the first stop, faster with more tilt, without flying off', Math.abs(r.tiltOnly) < 2 && r.turnR > 20 && r.turnR2 > r.turnR * 1.3 && r.turnL < -20 && r.drift < 1, J('tiltOnly', 'turnR', 'turnR2', 'turnL', 'drift'));
  check('motion3: the drone flies straight at the circle, up and down with the gimbal', !!r.dir && r.dir.every(q => Math.abs(q.g - q.t) < 2 && Math.abs(q.a - q.g) < 4 && q.sp > 3 && Math.abs(q.s) < 0.5), JSON.stringify(r.dir));
  check('motion3: more accelerator = faster, pushed = backwards, released = hover', r.half > 1 && r.full > 7 && r.half < r.full * 0.6 && r.back < -6 && r.hover < 0.6, J('half', 'full', 'back', 'hover'));
  check('motion3: Gain Tuning limits every direction by itself; braking distance from Sport', r.gF > 2.5 && r.gF < 5.5 && r.gB < -1.8 && r.gB > -5 && r.gS > 0.8 && r.gS < 4 && Math.abs(r.gV - 1.5) < 0.3 && r.stop > r.stopV * r.stopV / 16 && r.stop < 45, J('gF', 'gB', 'gS', 'gV', 'stop', 'stopV'));
  check('motion3: mode switches Normal / Sport only, hold = RTH, a press cancels it', r.m1 === 'S' && r.m2 === 'N' && r.m3 === 'N' && r.sport > 11 && r.rth === 'rth' && !r.rthOff && r.modeKept === 'N', J('m1', 'm2', 'm3', 'sport', 'rth', 'rthOff', 'modeKept'));
  check('motion3: lock brakes with the accelerator still pressed; hold lands, four presses stop the motors', r.brake < 0.6 && r.resume > 7 && r.land === 'land' && !r.landOff && r.three === true && /^false\//.test(r.four || ''), J('brake', 'resume', 'land', 'landOff', 'three', 'four'));
  check('motion3: dial scroll does not move the gimbal in flight; shutter press / hold', Math.abs(r.dial) < 1 && r.pv && r.shutter === 1, J('dial', 'pv', 'shutter'));
  await p.evaluate(() => { const m = document.getElementById('modal-rc'); m.classList.remove('hidden'); window.__gp.axes[2] = 1; window.__gp.buttons[7].value = 0.6; }); await p.waitForTimeout(6000);
  const w = await p.evaluate(() => ({ grip: !!document.getElementById('m3-grip'), chk: (document.getElementById('rcv-chk') || {}).innerText || '', rows: document.querySelectorAll('#rcb-rows .rcb-r').length, stop: !!document.getElementById('m3-st') }));
  if (process.env.E2E_SHOT) await p.screenshot({ path: process.env.E2E_SHOT });
  check('motion3: the controller window shows the Motion 3 and ticks what it receives', w.grip && w.stop && w.rows >= 16 && /✓ ג'ויסטיק ימינה/.test(w.chk) && /✓ מצערת: לחיצה/.test(w.chk) && /○ Lock/.test(w.chk), JSON.stringify(w));
  // learning: one function, then swapped back; the run over all functions; the joystick wins over a hand tilt that moves with it
  const lr = await p.evaluate(async () => { const G = window.__gp, o = {}, w = ms => new Promise(r => setTimeout(r, ms)), map = () => JSON.parse(localStorage.getItem('dji_m3_map') || '{}'), rest = () => { G.axes.fill(0); G.buttons.forEach(b => { b.value = 0; b.pressed = false; }); }, press = (i, v) => { G.buttons[i].value = v; G.buttons[i].pressed = v > 0; };
    const until = async f => { for (let i = 0; i < 100 && !f(); i++) await w(100); }, btn = k => document.querySelector(`#rcb-rows [data-m3l="${k}"]`), busy = () => document.getElementById('m3-learn');
    rest(); await w(500); btn('g2').click(); await w(300); o.ask = busy() && busy().innerText.slice(0, 12); press(9, 1); await until(() => !busy()); press(9, 0); o.lock = map().g2;
    btn('jy+').click(); await w(300); G.axes[0] = 0.9; G.axes[1] = 0.8; G.axes[3] = 0.7; await until(() => !busy()); rest(); o.joy = map()['jy+'] + map()['jy-'];
    btn('jx+').click(); await w(300); G.axes[1] = 0.6; await w(1200); o.early = !!busy(); G.axes[2] = 0.9; await until(() => !busy()); rest(); o.joy2 = map()['jx+'];   // the hand tilts first, the joystick follows
    btn('def').click(); await w(200); o.def = localStorage.getItem('dji_m3_map');
    document.getElementById('rcb-learn').click(); await w(300); const q = [], act = { 'מצערת: לחיצה': () => press(7, 1), 'מצערת: דחיפה קדימה': () => press(6, 1), 'הטיה שמאלה': () => { G.axes[0] = -1; } };
    for (let n = 0; n < 3; n++) { const t = busy() ? busy().innerText.split('\n')[0].replace('עכשיו: ', '') : '-'; q.push(t); act[t] && act[t](); await until(() => !busy() || !busy().innerText.includes(t)); rest(); if (n < 2) await w(60); }   // the next control right after the last one, as an impatient pilot does
    o.q = q; o.next = busy() && busy().innerText.split('\n')[0]; if (btn('stop')) btn('stop').click(); await w(200); o.same = map()['acc+'] + map()['acc-'] + map()['r-']; o.closed = !busy(); btn('def').click(); document.getElementById('rcb-learn').click(); await w(300); return o; }).catch(e => ({ err: e.message }));
  check('motion3: "learn" teaches a button and the joystick, back to default, and runs through all functions', lr.lock === 'b9' && lr.joy === 'a3+a3-' && lr.early && lr.joy2 === 'a2+' && lr.def === null && lr.q.length === 3 && /הטיה ימינה/.test(lr.next || '') && lr.same === 'b7b6a0-' && lr.closed, JSON.stringify(lr));
  if (process.env.E2E_SHOT) await p.screenshot({ path: process.env.E2E_SHOT });
  noErrors('motion3', errors); await ctx.close();
}

let PORT;
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); PORT = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const S = { police: suitePolice, load: suiteLoad, flight: suiteFlight, alpha: suiteAlpha, dfish: suiteDfish, tbvtol: b => suiteTbvtol(b).then(() => suiteWbvtol(b)), wbvtol: suiteWbvtol, isr: suiteIsr, isrfly: suiteIsrFly, isrbar: suiteIsrBar, isrcity: suiteIsrCity, voice: suiteVoice, hiend: suiteHiend, world: suiteWorld, web: suiteWeb, pin: suitePin, access: suiteAccess, hud: suiteHud, hub: suiteHub, school: suiteSchool, ftest: suiteFtest, airx: suiteAirx, server: suiteServer, motion3: suiteMotion3, mobile: suiteMobile };
  for (const n of SUITES) { if (!S[n]) { check('unknown suite ' + n, false); continue; } try { await S[n](browser); } catch (e) { check(`${n}: ran to the end`, false, e.message.split('\n')[0]); } }
  await browser.close(); server.close();
  console.log(`\n${results.length - failed}/${results.length} checks passed (${path.basename(FILE)})`);
  process.exit(failed ? 1 : 0);
})();
