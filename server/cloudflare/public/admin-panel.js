'use strict';
(() => {
  const API = (window.API_BASE || '').replace(/\/+$/, '');   // empty = same server; Lovable Cloud: the api function URL
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = t => t ? new Date(t).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
  const fmtDur = s => { s = Math.round(s || 0); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')} שע׳` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} דק׳`; };
  const ST = { pending: 'ממתין', approved: 'מאושר', rejected: 'נדחה', suspended: 'מושעה', removed: 'הוסר' };
  const MIS = { free: 'טיסה חופשית', screen: 'מבחן מיון', rescue: 'הטלת ערכות חילוץ', buoy: 'גלגל הצלה', night: 'חילוץ לילי', search: 'חיפוש תרמי', land: 'נחיתה מדויקת', course1: 'חישוקים 1', course2: 'חישוקים 2', course3: 'חישוקים 3', course4: 'חישוקים 4' };
  let tok = sessionStorage.getItem('adm_tok') || '', me = null, users = [], tab = 'pending', liveTimer = null, dailyTimer = null;

  async function api(path, body) {
    const r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { logout(); throw new Error(j.error || 'נדרשת התחברות'); }
    if (!r.ok) throw new Error(j.error || ('שגיאה ' + r.status));
    return j;
  }
  function stopDailyCode() { clearInterval(dailyTimer); dailyTimer = null; $('daily-code').classList.add('hidden'); }
  async function loadDailyCode() {
    if (!tok || me?.role !== 'admin') { $('daily-code').classList.add('hidden'); return; }
    try {
      const j = await api('/api/admin/daily-code');
      if (!tok || me?.role !== 'admin') return;
      $('daily-code-value').textContent = j.code;
      $('daily-code-date').textContent = j.date;
      $('daily-code').classList.remove('hidden');
    } catch (e) { $('daily-code').classList.add('hidden'); }
  }
  function startDailyCode() { stopDailyCode(); loadDailyCode(); dailyTimer = setInterval(loadDailyCode, 600000); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadDailyCode(); });
  function logout() { if (tok) fetch(API + '/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } }).catch(() => {}); tok = ''; sessionStorage.removeItem('adm_tok'); $('app').classList.add('hidden'); $('login').classList.remove('hidden'); clearInterval(liveTimer); stopDailyCode(); }
  async function login() {
    $('l-err').textContent = '';
    try {
      const r = await fetch(API + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: $('l-id').value, password: $('l-pw').value }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'שגיאה');
      if (j.user.role !== 'admin') { tok = j.token; logout(); throw new Error('לחשבון זה אין הרשאת מדריך'); }
      tok = j.token; sessionStorage.setItem('adm_tok', tok); start();
    } catch (e) { $('l-err').textContent = e.message; }
  }
  $('l-go').onclick = login; $('l-pw').onkeydown = e => { if (e.key === 'Enter') login(); };
  $('logout').onclick = logout;

  async function start() {
    try { me = (await api('/api/me')).user; } catch (e) { return; }
    if (me.role !== 'admin') return logout();
    $('login').classList.add('hidden'); $('app').classList.remove('hidden'); $('me').textContent = me.name;
    startDailyCode();
    await loadUsers(); show(tab);
    clearInterval(liveTimer); liveTimer = setInterval(() => { if (tab === 'live') renderLive(); else pollBadges(); }, 3000);
  }
  async function pollBadges() { try { const l = (await api('/api/admin/live')).live; setBadge('b-live', l.length); if (Date.now() % 15000 < 3000) { await loadUsers(); if (tab === 'pending') renderPending(); } } catch (e) {} }
  function setBadge(id, n) { const b = $(id); b.textContent = n; b.classList.toggle('hidden', !n); }
  async function loadUsers() { users = (await api('/api/admin/users')).users; setBadge('b-pending', users.filter(u => u.status === 'pending').length); }

  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => show(b.dataset.tab));
  function show(t) {
    tab = t; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    ['pending', 'users', 'flights', 'live', 'audit'].forEach(x => $('t-' + x).classList.toggle('hidden', x !== t));
    ({ pending: renderPending, users: renderUsers, flights: () => renderFlights(), live: renderLive, audit: renderAudit })[t]();
  }

  async function act(id, a, confirmText) {
    if (confirmText && !confirm(confirmText)) return;
    try { await api(`/api/admin/users/${id}/${a}`, {}); await loadUsers(); show(tab); } catch (e) { alert(e.message); }
  }
  const userRow = (u, actions) => `<tr><td><span class="dot ${u.online ? 'on' : ''}"></span> <b>${esc(u.name)}</b>${u.role === 'admin' ? ' <span class="pill st-approved">מדריך</span>' : ''}</td><td>${esc(u.unit)}</td><td class="ltr">${esc(u.num)}</td>
    <td class="hide-sm ltr">${esc(u.email)}</td><td class="hide-sm ltr">${esc(u.phone || '')}</td><td><span class="pill st-${u.status}">${ST[u.status] || u.status}</span></td>
    <td class="hide-sm">${u.flights} · ${fmtDur(u.flightTime)}</td><td>${actions(u)}</td></tr>`;
  const head = `<tr><th>שם</th><th>יחידה</th><th>מספר אישי</th><th class="hide-sm">מייל</th><th class="hide-sm">טלפון</th><th>סטטוס</th><th class="hide-sm">טיסות</th><th></th></tr>`;
  function bind(root) {
    root.querySelectorAll('[data-act]').forEach(b => b.onclick = e => { e.stopPropagation(); const [id, a] = b.dataset.act.split(':'); const u = users.find(x => x.id === +id);
      const txt = { remove: `להסיר את ${u.name}? הוא לא יוכל להיכנס לסימולטור. הנתונים נשמרים.`, purge: `למחוק לצמיתות את ${u.name} וכל הטיסות שלו? לא ניתן לבטל.`, reject: `לדחות את בקשת ההרשמה של ${u.name}?`, suspend: `להשעות את ${u.name}?`, 'make-admin': `להפוך את ${u.name} למדריך עם גישה לפאנל הניהול?` }[a];
      act(id, a, txt); });
    root.querySelectorAll('[data-pilot]').forEach(b => b.onclick = () => renderFlights(+b.dataset.pilot));
  }
  function renderPending() {
    const p = users.filter(u => u.status === 'pending'), el = $('t-pending');
    el.innerHTML = `<h3 style="margin-top:0">בקשות הרשמה הממתינות לאישור</h3>` + (p.length ? `<table>${head}${p.map(u => userRow(u, u => `<button class="btn ok" data-act="${u.id}:approve">אשר</button> <button class="btn bad" data-act="${u.id}:reject">דחה</button>`)).join('')}</table>
      <div class="muted" style="margin-top:8px">נרשם: ${p.map(u => esc(u.name) + ' — ' + fmtDate(u.created)).join(' · ')}</div>` : '<div class="muted">אין בקשות ממתינות.</div>');
    bind(el);
  }
  function renderUsers() {
    const el = $('t-users');
    const f = (el.querySelector('#u-filter') || {}).value || 'all', s = ((el.querySelector('#u-search') || {}).value || '').trim();
    const list = users.filter(u => (f === 'all' || u.status === f) && (!s || (u.name + u.unit + u.num + u.email).includes(s)));
    el.innerHTML = `<div class="tools"><b style="flex:1">כל המטיסים (${users.length})</b><input id="u-search" placeholder="חיפוש…" value="${esc(s)}"><select id="u-filter">${['all', 'approved', 'pending', 'suspended', 'removed', 'rejected'].map(x => `<option value="${x}" ${x === f ? 'selected' : ''}>${x === 'all' ? 'הכל' : ST[x]}</option>`).join('')}</select></div>
      <table>${head}${list.map(u => userRow(u, u => `<button class="btn" data-pilot="${u.id}">טיסות</button> ` + (u.id === me.id ? '' :
        (u.status === 'approved' ? `<button class="btn" data-act="${u.id}:suspend">השעה</button> <button class="btn bad" data-act="${u.id}:remove">הסר</button>` : `<button class="btn ok" data-act="${u.id}:approve">${u.status === 'pending' ? 'אשר' : 'החזר'}</button> `) +
        (u.status !== 'approved' && u.status !== 'pending' ? ` <button class="btn bad" data-act="${u.id}:purge">מחק לצמיתות</button>` : '') +
        (u.status === 'approved' ? (u.role === 'admin' ? ` <button class="btn" data-act="${u.id}:make-pilot">בטל מדריך</button>` : ` <button class="btn" data-act="${u.id}:make-admin">הפוך למדריך</button>`) : '')))).join('')}</table>`;
    el.querySelector('#u-filter').onchange = renderUsers; const si = el.querySelector('#u-search'); si.oninput = () => { clearTimeout(si._t); si._t = setTimeout(() => { renderUsers(); const n = $('t-users').querySelector('#u-search'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    bind(el);
  }
  async function renderFlights(uid) {
    if (uid) { tab = 'flights'; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'flights')); ['pending', 'users', 'flights', 'live', 'audit'].forEach(x => $('t-' + x).classList.toggle('hidden', x !== 'flights')); }
    const el = $('t-flights'); el.innerHTML = '<div class="muted">טוען…</div>';
    const fl = (await api('/api/admin/flights' + (uid ? '?uid=' + uid : ''))).flights, u = uid && users.find(x => x.id === uid);
    el.innerHTML = `<div class="tools"><b style="flex:1">${u ? 'טיסות של ' + esc(u.name) : 'כל הטיסות האחרונות'} (${fl.length})</b>${u ? '<button class="btn" id="fl-all">כל המטיסים</button>' : ''}</div>
      <table><tr><th>תאריך</th><th>מטיס</th><th>סוג</th><th>משימה</th><th class="hide-sm">רחפן</th><th>משך</th><th>תוצאה</th><th>הערכה</th></tr>${fl.map(f => `<tr class="click" data-fl="${f.id}">
      <td>${fmtDate(f.ts)}</td><td>${esc(f.name)}</td><td>${f.kind === 'screen' ? 'מבחן מיון' : f.kind === 'mission' ? 'משימה' : 'טיסה'}</td><td>${esc(MIS[f.mission] || f.mission)}</td><td class="hide-sm">${esc(f.drone)}</td><td>${fmtDur(f.dur)}</td>
      <td>${f.crash ? '<span style="color:var(--bad)">התרסקות</span>' : f.pass === 1 ? '<span style="color:var(--ok)">עבר</span>' : f.pass === 0 ? '<span style="color:var(--bad)">נכשל</span>' : '—'}${f.score != null ? ' · ' + Math.round(f.score) : ''}</td><td>${esc(f.grade || '')}</td></tr>`).join('')}</table>`;
    if (u) el.querySelector('#fl-all').onclick = () => renderFlights();
    el.querySelectorAll('[data-fl]').forEach(r => r.onclick = () => openFlight(+r.dataset.fl));
  }
  async function openFlight(id) {
    const f = (await api('/api/admin/flights/' + id)).flight, s = f.summary || {}, d = $('drawer-in');
    const emg = (s.emgNames || s.emg || []).join(', ');
    d.innerHTML = `<div class="tools"><h3 style="flex:1;margin:0">${esc(f.name)} · ${esc(MIS[f.mission] || f.mission || 'טיסה')}</h3><button class="btn" id="dr-x">סגור</button></div>
      <div class="muted">${fmtDate(f.ts)} · ${esc(f.drone)} · מפה: ${esc(s.mapName || f.map || '')}</div>
      <div class="kv"><div>משך<b>${fmtDur(f.dur)}</b></div><div>גובה מרבי<b>${s.maxAlt != null ? Math.round(s.maxAlt) + ' מ׳' : '—'}</b></div><div>תוצאה<b>${f.crash ? 'התרסקות' : f.pass === 1 ? 'עבר' : f.pass === 0 ? 'נכשל' : '—'}${f.score != null ? ' · ' + Math.round(f.score) : ''}</b></div>
      <div>מרחק מרבי<b>${s.maxDist != null ? Math.round(s.maxDist) + ' מ׳' : '—'}</b></div><div>מהירות מרבית<b>${s.maxSpd != null ? Math.round(s.maxSpd * 3.6) + ' קמ״ש' : '—'}</b></div><div>מצבי חירום<b style="font-size:13px">${esc(emg) || 'אין'}</b></div></div>
      ${s.details ? `<div class="card" style="margin-bottom:10px">${esc(s.details)}</div>` : ''}
      ${f.track && f.track.length > 1 ? `<div class="muted">מסלול הטיסה (מבט מלמעלה, צבע לפי גובה) — נקודה ירוקה: המראה · אדומה: סיום</div><canvas id="trk" width="1300" height="760"></canvas><div class="muted" style="margin-top:8px">פרופיל גובה לאורך הזמן</div><canvas id="alt" width="1300" height="300"></canvas>` : '<div class="muted">לא נשמר מסלול לטיסה זו.</div>'}
      <h3>הערכת מדריך</h3><select id="rv-g" class="btn">${['', 'מצוין', 'טוב', 'עבר', 'דרוש שיפור', 'נכשל'].map(g => `<option ${g === (f.grade || '') ? 'selected' : ''} value="${g}">${g || '— ללא —'}</option>`).join('')}</select>
      <textarea id="rv-t" placeholder="הערות למטיס…">${esc(f.review || '')}</textarea><button class="btn acc" id="rv-save" style="margin-top:6px">שמור הערכה</button> <span id="rv-ok" class="muted"></span>`;
    $('drawer').classList.add('on'); $('dr-x').onclick = () => $('drawer').classList.remove('on');
    $('rv-save').onclick = async () => { await api(`/api/admin/flights/${id}/review`, { grade: $('rv-g').value, review: $('rv-t').value }); $('rv-ok').textContent = 'נשמר ✓'; };
    if (f.track && f.track.length > 1) { drawTrack($('trk'), f.track.map(p => [p[1], p[2], p[3]])); drawAlt($('alt'), f.track); }
  }
  $('drawer').onclick = e => { if (e.target.id === 'drawer') $('drawer').classList.remove('on'); };
  function drawTrack(cv, pts, small) {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, aMax = 1; pts.forEach(([x, z, a]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); aMax = Math.max(aMax, a || 0); });
    const span = Math.max(x1 - x0, z1 - z0, 20), pad = small ? 12 : 40, sc = Math.min(W - pad * 2, H - pad * 2) / span, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const P = (x, z) => [W / 2 + (x - cx) * sc, H / 2 + (z - cz) * sc];
    g.strokeStyle = '#1f2b45'; g.lineWidth = 1; const step = Math.pow(10, Math.floor(Math.log10(span / 2))) || 10;
    for (let v = Math.floor((cx - span) / step) * step; v < cx + span; v += step) { const [px] = P(v, 0); g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke(); }
    for (let v = Math.floor((cz - span) / step) * step; v < cz + span; v += step) { const [, pz] = P(0, v); g.beginPath(); g.moveTo(0, pz); g.lineTo(W, pz); g.stroke(); }
    g.lineWidth = small ? 2 : 4; g.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) { const t = Math.min(1, (pts[i][2] || 0) / aMax); g.strokeStyle = `hsl(${200 - t * 170},90%,${55 + t * 10}%)`; g.beginPath(); g.moveTo(...P(pts[i - 1][0], pts[i - 1][1])); g.lineTo(...P(pts[i][0], pts[i][1])); g.stroke(); }
    const dot = (p, c) => { g.fillStyle = c; g.beginPath(); g.arc(...P(p[0], p[1]), small ? 4 : 9, 0, 7); g.fill(); };
    dot(pts[0], '#4ade80'); dot(pts[pts.length - 1], '#f87171');
    if (!small) { g.fillStyle = '#7c8aa5'; g.font = '22px system-ui'; g.direction = 'rtl'; g.textAlign = 'right'; g.fillText(`קנה מידה: משבצת = ${step} מ׳ · גובה מרבי ${Math.round(aMax)} מ׳`, W - 20, H - 16); }
  }
  function drawAlt(cv, tr) {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, t1 = tr[tr.length - 1][0] || 1, aMax = Math.max(5, ...tr.map(p => p[3] || 0));
    g.strokeStyle = '#1f2b45'; for (let i = 0; i <= 4; i++) { const y = 20 + (H - 50) * i / 4; g.beginPath(); g.moveTo(50, y); g.lineTo(W, y); g.stroke(); g.fillStyle = '#7c8aa5'; g.font = '20px system-ui'; g.direction = 'ltr'; g.textAlign = 'left'; g.fillText(Math.round(aMax * (1 - i / 4)) + ' מ׳', 4, y + 6); }
    g.strokeStyle = '#38bdf8'; g.lineWidth = 3; g.beginPath(); tr.forEach((p, i) => { const x = 60 + (W - 60) * (p[0] / t1), y = 20 + (H - 50) * (1 - (p[3] || 0) / aMax); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    g.fillStyle = '#7c8aa5'; g.direction = 'rtl'; g.textAlign = 'right'; g.fillText('משך: ' + fmtDur(t1), W - 10, H - 6);
  }
  async function renderLive() {
    const el = $('t-live'); let l;
    try { l = (await api('/api/admin/live')).live; } catch (e) { return; }
    setBadge('b-live', l.length);
    if (!l.length) { el.innerHTML = '<div class="card muted">אין כרגע מטיסים מחוברים לסימולטור.</div>'; return; }
    el.innerHTML = `<div class="grid">${l.map(v => `<div class="card"><div style="display:flex;gap:8px;align-items:center"><span class="dot on"></span><b style="flex:1">${esc(v.name)}</b><span class="muted">${esc(v.unit)}</span></div>
      <div class="muted">${esc(v.drone)} · ${esc(MIS[v.mission] || v.mission)} · ${v.armed ? (v.crashed ? '<span style="color:var(--bad)">התרסק</span>' : 'באוויר / חמוש') : 'על הקרקע'}</div>
      <div class="kv" style="grid-template-columns:repeat(4,1fr)"><div>גובה<b>${v.alt ?? '—'}</b></div><div>מהירות<b>${v.spd != null ? Math.round(v.spd * 3.6) : '—'}</b></div><div>סוללה<b>${v.bat != null ? Math.round(v.bat) + '%' : '—'}</b></div><div>מרחק<b>${v.dist != null ? Math.round(v.dist) : '—'}</b></div></div>
      ${v.emg && v.emg.length ? `<div style="color:var(--warn)">⚠ ${v.emg.map(esc).join(', ')}</div>` : ''}<canvas data-trail="${v.uid}" width="520" height="300"></canvas></div>`).join('')}</div>`;
    l.forEach(v => { const c = el.querySelector(`[data-trail="${v.uid}"]`); if (c && v.trail && v.trail.length > 1) drawTrack(c, v.trail, true); });
  }
  async function renderAudit() {
    const el = $('t-audit'), a = (await api('/api/admin/audit')).audit;
    const N = { register: 'הרשמה', login: 'כניסה', login_fail: 'כניסה נכשלה', user_approve: 'אישור', user_reject: 'דחייה', user_suspend: 'השעיה', user_remove: 'הסרה', user_purge: 'מחיקה לצמיתות', 'user_make-admin': 'מינוי למדריך', 'user_make-pilot': 'ביטול מדריך', review: 'הערכת טיסה', user_note: 'הערה' };
    el.innerHTML = `<table><tr><th>זמן</th><th>מבצע</th><th>פעולה</th><th>על</th><th class="hide-sm">כתובת</th></tr>${a.map(r => `<tr><td>${fmtDate(r.ts)}</td><td>${esc(r.actor_name || '—')}</td><td>${N[r.action] || esc(r.action)}</td><td>${esc(r.target_name || r.detail || '')}</td><td class="hide-sm ltr muted">${esc(r.ip)}</td></tr>`).join('')}</table>`;
  }
  // first run on this computer: no instructor yet → show the setup form instead of the login
  fetch(API + '/api/setup-status').then(r => r.json()).then(j => { if (j.needsAdmin && !tok) { $('login').classList.add('hidden'); $('setup').classList.remove('hidden'); $('s-code-wrap').classList.toggle('hidden', !j.needsCode); } }).catch(() => {});
  $('s-go').onclick = async () => {
    const v = id => $(id).value.trim(); $('s-err').textContent = '';
    if ($('s-pw').value !== $('s-pw2').value) { $('s-err').textContent = 'אימות הסיסמה אינו תואם'; return; }
    try {
      const r = await fetch(API + '/api/setup-admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: v('s-name'), num: v('s-num'), email: v('s-email'), password: $('s-pw').value, code: v('s-code') }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'שגיאה');
      $('l-id').value = v('s-num'); $('l-pw').value = $('s-pw').value; $('setup').classList.add('hidden'); $('login').classList.remove('hidden'); login();
    } catch (e) { $('s-err').textContent = e.message; }
  };
  if (tok) start();
})();
