// Police UAV Simulator API on Cloudflare Workers + D1.
// Port of the Lovable server (src/lib/uav-api.server.ts): same routes, same JSON, same password and encryption
// formats, plus the shared-course routes. No external services.
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";

const SESSION_DAYS = 7;
// Workers' native PBKDF2 stops at 100,000 iterations. The count is stored in each hash, so older hashes still verify.
const ITER = 100000;
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RTC_KINDS = ["offer", "answer", "ice", "bye", "deny"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "600",
};
const SEC = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};
const send = (code, obj) =>
  new Response(JSON.stringify(obj), {
    status: code,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...SEC },
  });

const te = new TextEncoder();
const td = new TextDecoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const b64 = (b) => btoa(String.fromCharCode(...b));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (b) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const now = () => Date.now();
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const parse = (s) => {
  if (s == null) return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" });
const israelDay = (time = now()) => dayFormat.format(time);
const sha = async (v) => hex(await crypto.subtle.digest("SHA-256", te.encode(v)));

// Desktop install license (v2): the server holds the Ed25519 private key and signs "license|v2|<machineId>".
// The desktop app embeds only the public key and verifies offline, so nobody can forge a license from a copy of the app.
// LICENSE_SK: base64 PKCS8 Ed25519 private key (wrangler secret). INSTALLER_TOKEN: shared token the installer presents.
async function signLicense(skPkcs8B64, msg) {
  const key = await crypto.subtle.importKey("pkcs8", unb64(skPkcs8B64), { name: "Ed25519" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key, te.encode(msg)));
}
const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

function sameText(a, b) {
  let mismatch = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) mismatch |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return mismatch === 0;
}

async function derivePassword(pw, salt, iterations) {
  if (iterations <= 100000) {
    const k = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
    return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, k, 256);
  }
  return (await pbkdf2Async(sha256, te.encode(pw), salt, { c: iterations, dkLen: 32 })).buffer;
}
async function pwHash(pw) {
  const salt = randomBytes(16);
  return `p1$${ITER}$${hex(salt)}$${hex(await derivePassword(pw, salt, ITER))}`;
}
async function pwCheck(pw, stored) {
  const [tag, it, s, h] = String(stored).split("$");
  if (tag !== "p1" || !s || !h) return false;
  return sameText(hex(await derivePassword(pw, unhex(s), Number(it))), h);
}

let keyCache = null;
async function keys(dataKey) {
  if (keyCache && keyCache.dataKey === dataKey) return keyCache;
  if (!/^[0-9a-fA-F]{64}$/.test(dataKey || "")) throw new Error("DATA_KEY secret must be 64 hex characters");
  const hmac = (raw) => crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const master = await hmac(unhex(dataKey));
  const sub = async (label) => new Uint8Array(await crypto.subtle.sign("HMAC", master, te.encode(label)));
  keyCache = {
    dataKey,
    enc: await crypto.subtle.importKey("raw", await sub("enc"), "AES-GCM", false, ["encrypt", "decrypt"]),
    idx: await hmac(await sub("idx")),
    pin: await hmac(await sub("daily-pin")),
    reset: await hmac(await sub("pw-reset")),
  };
  return keyCache;
}

function validReg(b, minPw = 8) {
  const name = str(b.name, 60).replace(/\s+/g, " "),
    unit = str(b.unit, 60),
    num = str(b.num, 12),
    email = str(b.email, 120),
    phone = str(b.phone, 20),
    pw = typeof b.password === "string" ? b.password : "";
  if (name.length < 4 || !name.includes(" ")) return { err: "הזן שם מלא (פרטי ומשפחה)" };
  // Unit and personal number are no longer asked; an old client may still send them.
  if (num && !/^\d{4,10}$/.test(num)) return { err: "מספר אישי — ספרות בלבד (4–10)" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { err: "כתובת מייל לא תקינה" };
  if (phone && !/^[\d+\-\s]{9,15}$/.test(phone)) return { err: "מספר טלפון לא תקין" };
  if (pw.length < minPw || !/[A-Za-zא-ת]/.test(pw) || !/\d/.test(pw))
    return { err: `סיסמה: ${minPw} תווים לפחות, כולל אות וספרה` };
  return { name, unit, num, email, phone, pw };
}
// Only the password rules of validReg matter here; the other fields are fillers.
const resetPasswordError = (password) =>
  validReg({ name: "Reset User", num: "1234", email: "x@invalid.test", password }).err;

async function body(req, limit) {
  const t = await req.text();
  if (te.encode(t).length > limit) throw Object.assign(new Error("too large"), { code: 413 });
  let b;
  try {
    b = t ? JSON.parse(t) : {};
  } catch {
    throw Object.assign(new Error("bad json"), { code: 400 });
  }
  return b && typeof b === "object" ? b : {};
}

// ---------- routes ----------
const routes = [];
const route = (method, re, fn, opt = {}) => routes.push({ method, re, fn, ...opt });

// Everything that needs the database or the key, built per request.
async function context(env) {
  const K = await keys(env.DATA_KEY);
  const stmt = (sql, p) => env.DB.prepare(sql).bind(...p);
  const all = async (sql, ...p) => (await stmt(sql, p).all()).results;
  const one = async (sql, ...p) => (await stmt(sql, p).first()) ?? null;
  const run = async (sql, ...p) => (await stmt(sql, p).run()).meta;

  async function enc(v) {
    if (!v) return null;
    const iv = randomBytes(12);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, K.enc, te.encode(v)));
    const out = new Uint8Array(12 + ct.length);
    out.set(iv);
    out.set(ct, 12);
    return b64(out);
  }
  async function dec(v) {
    if (!v) return "";
    try {
      const b = unb64(v);
      return td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, K.enc, b.subarray(12)));
    } catch {
      return "?";
    }
  }
  const idx = async (v) =>
    hex(await crypto.subtle.sign("HMAC", K.idx, te.encode(String(v).trim().toLowerCase())));
  async function dailyCode(date) {
    const raw = new Uint8Array(await crypto.subtle.sign("HMAC", K.pin, te.encode(date)));
    return [...raw.subarray(0, 5)].map((b) => ALPHA[b & 31]).join("");
  }
  async function resetCode(u, bucket) {
    const raw = new Uint8Array(await crypto.subtle.sign("HMAC", K.reset, te.encode(`${u.id}|${u.pw}|${bucket}`)));
    let bits = 0,
      value = 0,
      code = "";
    for (const byte of raw.subarray(0, 5)) {
      value = (value << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        code += ALPHA[(value >>> bits) & 31];
      }
    }
    return code;
  }
  async function resetCodeMatches(u, code, bucket) {
    const entered = String(code ?? "").trim().toUpperCase();
    let match = false;
    for (let offset = 0; offset < 24; offset++)
      match = sameText(entered, await resetCode(u, bucket - offset)) || match;
    return match;
  }
  const userById = (id) => one("SELECT * FROM sim_users WHERE id = ?", id);
  const findBy = async (id) => {
    const i = await idx(id);
    return one("SELECT * FROM sim_users WHERE num_idx = ? OR email_idx = ? LIMIT 1", i, i);
  };
  const noAdmin = async () => !(await one("SELECT 1 AS x FROM sim_users WHERE role = 'admin' LIMIT 1"));
  // The system owner is named by the OWNER_EMAIL secret. Without it nobody is owner.
  const ownerAddress = String(env.OWNER_EMAIL || "").trim().toLowerCase();
  const isOwnerAccount = async (u) => !!ownerAddress && (await dec(u.email_enc)).trim().toLowerCase() === ownerAddress;
  const isOwner = async (u) => u.role === "admin" && (await isOwnerAccount(u));
  const isGhost = async (id) => !!(await one("SELECT 1 AS x FROM sim_ghosts WHERE uid = ?", id));
  async function hiddenFor(viewer) {
    if (await isOwner(viewer)) return new Set();
    const rows = await all("SELECT uid FROM sim_ghosts");
    return new Set(rows.map((r) => Number(r.uid)).filter((id) => Number.isFinite(id) && id !== viewer.id));
  }
  const audit = (actor, action, target, ip, detail) =>
    run(
      "INSERT INTO sim_audit (ts, actor, action, target, ip, detail) VALUES (?,?,?,?,?,?)",
      now(), actor, action, target, ip, detail ? String(detail).slice(0, 500) : null,
    );
  async function userOut(u, full = false) {
    const o = {
      id: u.id,
      name: u.name,
      unit: u.unit,
      num: await dec(u.num_enc),
      role: u.role,
      status: u.status,
      created: u.created,
      approved: u.approved,
      last_login: u.last_login,
    };
    if (full) {
      o.email = await dec(u.email_enc);
      o.phone = await dec(u.phone_enc);
      o.note = u.note;
    }
    return o;
  }
  async function limited(key, max, windowMs) {
    const r = await one("SELECT COUNT(*) AS n FROM sim_rate WHERE k = ? AND ts >= ?", key, now() - windowMs);
    await run("INSERT INTO sim_rate (k, ts) VALUES (?, ?)", key, now());
    if (Math.random() < 0.02) await run("DELETE FROM sim_rate WHERE ts < ?", now() - 2 * 3600e3);
    return (r?.n || 0) >= max;
  }
  const dropSessions = async (uid) => {
    await run("DELETE FROM sim_sessions WHERE uid = ?", uid);
    await run("DELETE FROM sim_live WHERE uid = ?", uid);
  };
  return {
    env, all, one, run, enc, dec, idx, dailyCode, resetCode, resetCodeMatches, userById, findBy, noAdmin,
    isOwnerAccount, isOwner, isGhost, hiddenFor, audit, userOut, limited, dropSessions,
  };
}

async function auth(S, req) {
  const m = /^Bearer ([A-Za-z0-9_-]{40,})$/.exec(req.headers.get("authorization") || "");
  if (!m) return null;
  const h = await sha(m[1]);
  const s = await S.one("SELECT uid, expires FROM sim_sessions WHERE h = ?", h);
  if (!s || s.expires < now()) return null;
  const u = await S.userById(s.uid);
  if (!u || u.status !== "approved") return null;
  return { u, h };
}

// ---------- public ----------
// Health reads the database, so the simulator drops to local mode when the database is down.
route("GET", /^\/api\/health$/, async ({ S }) => {
  try {
    await S.one("SELECT 1 AS x FROM sim_users LIMIT 1");
  } catch (e) {
    console.error(e);
    return send(503, { ok: false, name: "uav-sim-server", time: now() });
  }
  return send(200, { ok: true, name: "uav-sim-server", time: now() });
});
route("GET", /^\/api\/setup-status$/, async ({ S }) => send(200, { needsAdmin: await S.noAdmin(), needsCode: true }));

route("POST", /^\/api\/setup-admin$/, async ({ S, req, ip }) => {
  if (await S.limited("setup:" + ip, 5, 3600e3)) return send(429, { error: "יותר מדי ניסיונות" });
  const b = await body(req, 4e3),
    code = S.env.ADMIN_SETUP_CODE || "";
  if (!(await S.noAdmin())) return send(403, { error: "כבר קיים חשבון מדריך" });
  if (!code || !sameText(str(b.code, 100), code)) return send(403, { error: "קוד ההגדרה שגוי" });
  const v = validReg({ ...b, phone: "" }, 10);
  if (v.err) return send(400, { error: v.err });
  const ex = await S.findBy(v.num || v.email);
  if (ex)
    await S.run(
      "UPDATE sim_users SET role = 'admin', status = 'approved', pw = ?, approved = ? WHERE id = ?",
      await pwHash(v.pw), now(), ex.id,
    );
  else
    await S.run(
      `INSERT INTO sim_users (name, unit, num_enc, num_idx, email_enc, email_idx, pw, role, status, created, approved)
       VALUES (?,?,?,?,?,?,?,'admin','approved',?,?)`,
      v.name, str(b.unit, 60) || 'מדור כטב"מ', await S.enc(v.num), v.num ? await S.idx(v.num) : null,
      await S.enc(v.email), await S.idx(v.email), await pwHash(v.pw), now(), now(),
    );
  await S.audit(null, "setup_admin", null, ip, v.name);
  return send(201, { ok: true });
});

route("POST", /^\/api\/register$/, async ({ S, req, ip }) => {
  if (await S.limited("reg:" + ip, 6, 3600e3))
    return send(429, { error: "יותר מדי ניסיונות הרשמה מכתובת זו. נסה שוב מאוחר יותר." });
  const b = await body(req, 8e3),
    v = validReg(b);
  if (v.err) return send(400, { error: v.err });
  const ni = v.num ? await S.idx(v.num) : null,
    ei = await S.idx(v.email);
  if (await S.one("SELECT id FROM sim_users WHERE email_idx = ?" + (ni ? " OR num_idx = ?" : "") + " LIMIT 1", ...(ni ? [ei, ni] : [ei])))
    return send(409, { error: "המייל הזה כבר רשום. אם נרשמת — המתן לאישור המדריך." });
  const r = await S.run(
    `INSERT INTO sim_users (name, unit, num_enc, num_idx, email_enc, email_idx, phone_enc, pw, role, status, created)
     VALUES (?,?,?,?,?,?,?,?,'pilot','pending',?)`,
    v.name, v.unit || null, await S.enc(v.num), ni, await S.enc(v.email), ei, await S.enc(v.phone), await pwHash(v.pw), now(),
  );
  await S.audit(null, "register", r.last_row_id, ip, v.name);
  return send(201, {
    ok: true,
    status: "pending",
    message: "ההרשמה התקבלה. החשבון ממתין לאישור המדריך — תוכל להיכנס לאחר האישור.",
  });
});

route("POST", /^\/api\/login$/, async ({ S, req, ip }) => {
  if (await S.limited("login:" + ip, 12, 60e3))
    return send(429, { error: "יותר מדי ניסיונות. המתן דקה ונסה שוב." });
  const b = await body(req, 4e3),
    id = str(b.id, 120),
    pw = typeof b.password === "string" ? b.password : "";
  const u = id ? await S.findBy(id) : null,
    fail = () => send(401, { error: "פרטי הכניסה שגויים" });
  if (!u) {
    await pwHash("timing-equaliser");
    return fail();
  }
  if (u.locked_until > now())
    return send(423, { error: "החשבון ננעל זמנית עקב ניסיונות כושלים. נסה שוב בעוד 15 דקות." });
  if (!(await pwCheck(pw, u.pw))) {
    const f = (u.fails || 0) + 1;
    await S.run(
      "UPDATE sim_users SET fails = ?, locked_until = ? WHERE id = ?",
      f >= 8 ? 0 : f, f >= 8 ? now() + 15 * 60e3 : 0, u.id,
    );
    await S.audit(u.id, "login_fail", u.id, ip);
    return fail();
  }
  await S.run("UPDATE sim_users SET fails = 0 WHERE id = ?", u.id);
  if (u.status === "pending") return send(403, { error: "החשבון עדיין ממתין לאישור המדריך.", status: "pending" });
  if (u.status === "rejected") return send(403, { error: "בקשת ההרשמה נדחתה. פנה למדריך.", status: "rejected" });
  if (u.status !== "approved") return send(403, { error: "החשבון אינו פעיל. פנה למדריך.", status: u.status });
  const tok = b64url(randomBytes(32));
  await S.run(
    "INSERT INTO sim_sessions (h, uid, created, expires, ip, agent) VALUES (?,?,?,?,?,?)",
    await sha(tok), u.id, now(), now() + SESSION_DAYS * 86400e3, ip, str(req.headers.get("user-agent"), 200),
  );
  await S.run("UPDATE sim_users SET last_login = ? WHERE id = ?", now(), u.id);
  await S.audit(u.id, "login", u.id, ip);
  if (Math.random() < 0.05) await S.run("DELETE FROM sim_sessions WHERE expires < ?", now());
  const user = await S.userOut(u);
  if (await S.isGhost(u.id)) user.private = true;
  return send(200, { token: tok, user });
});

route("POST", /^\/api\/reset-password$/, async ({ S, req, ip }) => {
  if (await S.limited("reset:" + ip, 8, 600e3))
    return send(429, { error: "יותר מדי ניסיונות. נסה שוב בעוד 10 דקות." });
  const b = await body(req, 4e3),
    id = str(b.id, 120),
    u = id ? await S.findBy(id) : null,
    fail = () => send(400, { error: "פרטי האיפוס שגויים או שהקוד פג תוקף" }),
    bucket = Math.floor(now() / 3600e3);
  if (!u) {
    await pwHash("timing-equaliser");
    await S.resetCodeMatches({ id: 0, pw: "timing-equaliser" }, b.code, bucket);
    return fail();
  }
  if (await S.limited("resetu:" + u.id, 10, 3600e3))
    return send(429, { error: "יותר מדי ניסיונות. נסה שוב בעוד 10 דקות." });
  if (!(await S.resetCodeMatches(u, b.code, bucket))) {
    await pwHash("timing-equaliser");
    return fail();
  }
  const error = resetPasswordError(b.password);
  if (error) return send(400, { error });
  const changed = await S.run(
    "UPDATE sim_users SET pw = ?, fails = 0, locked_until = 0 WHERE id = ? AND pw = ?",
    await pwHash(b.password), u.id, u.pw,
  );
  if (!changed.changes) return fail();
  await S.run("DELETE FROM sim_sessions WHERE uid = ?", u.id);
  await S.audit(u.id, "pw_reset_self", u.id, ip);
  return send(200, { ok: true });
});

route("POST", /^\/api\/daily-code\/verify$/, async ({ S, req, ip }) => {
  if (await S.limited("pin:" + ip, 10, 600e3))
    return send(429, { error: "יותר מדי ניסיונות. נסה שוב בעוד 10 דקות." });
  const b = await body(req, 1e3),
    date = israelDay();
  const ok = sameText(String(b.code).trim().toUpperCase(), await S.dailyCode(date));
  await S.audit(null, ok ? "daily_code_ok" : "daily_code_fail", null, ip);
  return send(200, { ok, date });
});

// Desktop installer asks for a signed license for this computer. Gated by INSTALLER_TOKEN (held by the installer, not by the
// app at rest) and rate-limited; the private key never leaves the server, so a stolen copy of the app cannot mint licenses.
route("POST", /^\/api\/license\/sign$/, async ({ S, req, ip, env }) => {
  if (!env.LICENSE_SK || !env.INSTALLER_TOKEN) return send(503, { error: "licensing not configured" });
  if (await S.limited("lic:" + ip, 200, 3600e3)) // a whole unit may install behind one address
     return send(429, { error: "יותר מדי ניסיונות. נסה שוב מאוחר יותר." });
  const b = await body(req, 500);
  const mid = String(b.machineId || "").trim().toLowerCase();
  if (!/^[0-9a-f-]{16,64}$/.test(mid)) return send(400, { error: "bad machineId" });
  if (!sameText(String(b.token || ""), env.INSTALLER_TOKEN)) {
    await S.audit(null, "license_bad_token", null, ip, mid);
    return send(403, { error: "הפעלה נדחתה" });
  }
  const sig = await signLicense(env.LICENSE_SK, "license|v2|" + mid);
  await S.audit(null, "license_sign", null, ip, mid);
  return send(200, { v: 2, alg: "ed25519", sig: hex(sig) });
});

// ---------- signed in ----------
const AUTH = { auth: true };
const ADMIN = { admin: true };

route("GET", /^\/api\/me$/, async ({ S, A }) => {
  const user = await S.userOut(A.u);
  if (await S.isGhost(A.u.id)) user.private = true;
  return send(200, { user });
}, AUTH);

route("POST", /^\/api\/me\/password$/, async ({ S, req, A, ip }) => {
  const { u, h } = A;
  if (await S.limited("pwchg:" + u.id, 10, 600e3)) return send(429, { error: "rate" });
  const b = await body(req, 4e3);
  if (!(await pwCheck(typeof b.old === "string" ? b.old : "", u.pw)))
    return send(403, { error: "הסיסמה הנוכחית שגויה" });
  const error = resetPasswordError(b.password);
  if (error) return send(400, { error });
  await S.run("UPDATE sim_users SET pw = ? WHERE id = ?", await pwHash(b.password), u.id);
  await S.run("DELETE FROM sim_sessions WHERE uid = ? AND h <> ?", u.id, h);
  await S.audit(u.id, "pw_change", u.id, ip);
  return send(200, { ok: true });
}, AUTH);

route("GET", /^\/api\/owner\/check$/, async ({ S, A, ip }) => {
  if (await S.limited("owner:" + A.u.id, 60, 600e3)) return send(429, { error: "rate" });
  const owner = await S.isOwner(A.u);
  if (owner) await S.audit(A.u.id, "owner_check", null, ip);
  return send(200, { owner });
}, AUTH);

route("POST", /^\/api\/logout$/, async ({ S, A }) => {
  await S.run("DELETE FROM sim_sessions WHERE h = ?", A.h);
  await S.run("DELETE FROM sim_live WHERE uid = ?", A.u.id);
  return send(200, { ok: true });
}, AUTH);

route("POST", /^\/api\/flights$/, async ({ S, req, A }) => {
  if (await S.limited("fl:" + A.u.id, 120, 3600e3)) return send(429, { error: "rate" });
  const b = await body(req, 600e3),
    kind = ["flight", "screen", "mission"].includes(b.kind) ? b.kind : "flight",
    s = b.summary && typeof b.summary === "object" && JSON.stringify(b.summary).length <= 30000 ? b.summary : {};
  const num = (v, d = null) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : d);
  const r = await S.run(
    `INSERT INTO sim_flights (uid, kind, ts, drone, mission, map, dur, score, pass, crash, summary, track)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    A.u.id, kind, num(b.ts, now()), str(s.drone, 40), str(s.mission, 40), str(s.map, 40),
    Math.round(num(s.dur, 0)), num(s.score), s.pass == null ? null : s.pass ? 1 : 0, s.crash ? 1 : 0,
    JSON.stringify(s), Array.isArray(b.track) ? JSON.stringify(b.track.slice(0, 5400)) : null,
  );
  return send(201, { ok: true, id: r.last_row_id });
}, AUTH);

// Best result per approved pilot on a mission, plus the #1 flight track for the "ghost" replay. Exams are never listed.
route("GET", /^\/api\/leaderboard$/, async ({ S, url, A }) => {
  const viewer = A.u,
    hidden = await S.hiddenFor(viewer),
    mission = str(url.searchParams.get("mission"), 40),
    map = str(url.searchParams.get("map"), 40);
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(mission) || ["screen", "orient", "exam"].includes(mission))
    return send(400, { error: "bad mission" });
  const rows = await S.all(
    `SELECT f.id, f.uid, f.ts, f.drone, f.map, f.dur, f.score, f.pass, u.name, u.unit
     FROM sim_flights f JOIN sim_users u ON u.id = f.uid AND u.status = 'approved'
     WHERE f.kind = 'mission' AND f.mission = ? AND f.score IS NOT NULL AND (? = '' OR f.map = ?)
     ORDER BY f.score DESC, f.dur ASC LIMIT 400`,
    mission, map, map,
  );
  const best = new Map();
  for (const r of rows) if (!hidden.has(r.uid) && !best.has(r.uid)) best.set(r.uid, r);
  const top = [...best.values()].slice(0, 10);
  let ghost = null;
  const t0 = top[0];
  if (t0) {
    const fl = await S.all(
      "SELECT ts, map, track FROM sim_flights WHERE uid = ? AND kind = 'flight' AND mission = ? AND ts >= ? AND ts <= ? LIMIT 10",
      t0.uid, mission, t0.ts - 600e3, t0.ts + 3600e3,
    );
    let f = null,
      track = null,
      dmin = Infinity;
    for (const x of fl) {
      const t = parse(x.track),
        d = Math.abs(x.ts - t0.ts);
      if (Array.isArray(t) && t.length > 1 && d < dmin) {
        dmin = d;
        f = x;
        track = t;
      }
    }
    if (f) ghost = { name: t0.name || "", score: t0.score, dur: t0.dur, drone: t0.drone, map: f.map, track };
  }
  return send(200, {
    mission,
    rows: top.map((r, i) => ({
      rank: i + 1,
      name: r.name || "",
      unit: r.unit || "",
      score: r.score,
      dur: r.dur,
      drone: r.drone,
      map: r.map,
      ts: r.ts,
      me: r.uid === viewer.id,
    })),
    ghost,
  });
}, AUTH);

route("POST", /^\/api\/live$/, async ({ S, req, A }) => {
  const b = await body(req, 4e3),
    t = {};
  for (const k of ["drone", "mission", "map", "phase", "view"]) t[k] = str(b[k], 40);
  for (const k of ["alt", "spd", "bat", "x", "z", "hdg", "dist"])
    t[k] = Number.isFinite(+b[k]) ? Math.round(+b[k] * 10) / 10 : null;
  t.emg = Array.isArray(b.emg) ? b.emg.slice(0, 10).map((e) => str(e, 30)) : [];
  t.armed = !!b.armed;
  t.share = !!b.share;
  t.crashed = !!b.crashed;
  const prev = parse((await S.one("SELECT data FROM sim_live WHERE uid = ?", A.u.id))?.data);
  const trail = t.armed && prev?.trail ? prev.trail : [];
  if (t.armed && t.x != null && t.z != null) {
    trail.push([t.x, t.z, t.alt]);
    if (trail.length > 300) trail.shift();
  }
  await S.run(
    "INSERT INTO sim_live (uid, data, ts) VALUES (?,?,?) ON CONFLICT(uid) DO UPDATE SET data = excluded.data, ts = excluded.ts",
    A.u.id, JSON.stringify({ ...t, trail, name: A.u.name, unit: A.u.unit }), now(),
  );
  return send(200, { ok: true });
}, AUTH);

// Offline copies of the daily code for the next 7 days. Each day is hashed once and kept, and a request hashes
// at most one missing day, so the free plan's CPU limit holds without weakening the hash.
route("GET", /^\/api\/daily-code\/offline$/, async ({ S }) => {
  const dates = Array.from({ length: 7 }, (_, i) => israelDay(now() + i * 86400e3));
  const days = await S.all(
    "SELECT date, salt, iter, h FROM sim_pin_days WHERE date >= ? AND date <= ? ORDER BY date",
    dates[0], dates[6],
  );
  const missing = dates.find((d) => !days.some((x) => x.date === d));
  if (missing) {
    const salt = randomBytes(16),
      h = hex(await derivePassword(await S.dailyCode(missing), salt, ITER)),
      day = { date: missing, salt: hex(salt), iter: ITER, h };
    await S.run("INSERT OR IGNORE INTO sim_pin_days (date, salt, iter, h) VALUES (?,?,?,?)", day.date, day.salt, day.iter, day.h);
    days.push(day);
    days.sort((a, b) => a.date.localeCompare(b.date));
  }
  return send(200, { days });
}, ADMIN);

route("GET", /^\/api\/scenarios$/, async ({ S, A }) => {
  const rows = await S.all(
    "SELECT data FROM sim_scenarios WHERE (? = 1 OR published = 1) ORDER BY updated DESC",
    A.u.role === "admin" ? 1 : 0,
  );
  return send(200, { scenarios: rows.map((r) => parse(r.data)).filter(Boolean) });
}, AUTH);

// ---------- WebRTC signalling (instructor watches a trainee) ----------
route("POST", /^\/api\/rtc\/send$/, async ({ S, req, ip, A }) => {
  const me = A.u;
  if (await S.limited("rtc:" + me.id, 3000, 3600e3)) return send(429, { error: "rate" });
  const b = await body(req, 40000);
  const to = Number(b.to),
    kind = str(b.kind, 12);
  if (!Number.isInteger(to) || !RTC_KINDS.includes(kind)) return send(400, { error: "bad request" });
  if ((await S.hiddenFor(me)).has(to)) return send(404, { error: "not found" });
  const t = await S.one("SELECT id, role, status FROM sim_users WHERE id = ?", to);
  if (!t || t.status !== "approved") return send(404, { error: "not found" });
  if (me.role !== "admin" && t.role !== "admin") return send(403, { error: "forbidden" });
  if (kind === "offer") {
    if (me.role !== "admin") return send(403, { error: "forbidden" });
    const lv = await S.one("SELECT data, ts FROM sim_live WHERE uid = ?", to);
    if (!lv || lv.ts < now() - 15e3 || !parse(lv.data)?.share) return send(409, { error: "המטיס לא משתף כרגע" });
  }
  await S.run(
    "INSERT INTO sim_rtc (to_uid, from_uid, kind, data, ts) VALUES (?,?,?,?,?)",
    to, me.id, kind, b.data == null ? null : JSON.stringify(b.data), now(),
  );
  if (kind === "offer") await S.audit(me.id, "rtc_offer", to, ip, str(b.data?.level, 12));
  if (Math.random() < 0.05) await S.run("DELETE FROM sim_rtc WHERE ts < ?", now() - 120e3);
  return send(200, { ok: true });
}, AUTH);

route("GET", /^\/api\/rtc\/poll$/, async ({ S, url, A }) => {
  const after = Math.max(0, Number(url.searchParams.get("after")) || 0);
  const rows = await S.all(
    "SELECT id, from_uid, kind, data, ts FROM sim_rtc WHERE to_uid = ? AND id > ? AND ts > ? ORDER BY id ASC LIMIT 60",
    A.u.id, after, now() - 120e3,
  );
  return send(200, {
    now: now(),
    msgs: rows.map((r) => ({ id: r.id, from: r.from_uid, kind: r.kind, data: parse(r.data), ts: r.ts })),
  });
}, AUTH);

route("GET", /^\/api\/rtc\/config$/, async ({ S }) => {
  const ice = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
  const tu = S.env.TURN_URL;
  if (tu) ice.push({ urls: tu.split(","), username: S.env.TURN_USER || "", credential: S.env.TURN_PASS || "" });
  return send(200, { iceServers: ice });
}, AUTH);

// ---------- instructor ----------
const OWNER_ONLY_MSG = "רק בעל המערכת יכול לאפס סיסמה של מדריך";
const OWNER_ONLY_ACT = "רק בעל המערכת יכול לשנות מדריך או למנות מדריך";
const SELF_MSG = "לא ניתן לבצע פעולה זו על החשבון שלך";

// Shared checks for the two password routes. Returns [user] or [null, response].
async function resetTarget(S, caller, id) {
  const u = await S.userById(id);
  if (!u || (await S.hiddenFor(caller)).has(id)) return [null, send(404, { error: "not found" })];
  if (id === caller.id) return [null, send(400, { error: SELF_MSG })];
  if (!(await S.isOwner(caller)) && (u.role === "admin" || (await S.isOwnerAccount(u))))
    return [null, send(403, { error: OWNER_ONLY_MSG })];
  return [u];
}

route("POST", /^\/api\/admin\/users\/(\d+)\/reset-code$/, async ({ S, A, ip, m }) => {
  const id = Number(m[1]);
  const [u, no] = await resetTarget(S, A.u, id);
  if (no) return no;
  const bucket = Math.floor(now() / 3600e3),
    code = await S.resetCode(u, bucket);
  await S.audit(A.u.id, `${(await S.isGhost(id)) ? "ghost_" : ""}pw_reset_code`, id, ip);
  return send(200, { code, expires: (bucket + 24) * 3600e3 });
}, ADMIN);

route("POST", /^\/api\/admin\/users\/(\d+)\/set-password$/, async ({ S, req, A, ip, m }) => {
  const id = Number(m[1]);
  const [, no] = await resetTarget(S, A.u, id);
  if (no) return no;
  const b = await body(req, 4e3),
    generated = b.password === undefined;
  let password = b.password;
  if (generated) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    do {
      password = [...randomBytes(10)].map((byte) => alphabet[byte % alphabet.length]).join("");
    } while (resetPasswordError(password));
  }
  const error = resetPasswordError(password);
  if (error) return send(400, { error });
  await S.run("UPDATE sim_users SET pw = ?, fails = 0, locked_until = 0 WHERE id = ?", await pwHash(password), id);
  await S.dropSessions(id);
  await S.audit(A.u.id, `${(await S.isGhost(id)) ? "ghost_" : ""}pw_set_by_admin`, id, ip);
  return send(200, { ok: true, ...(generated ? { password } : {}) });
}, ADMIN);

route("GET", /^\/api\/admin\/users$/, async ({ S, url, A }) => {
  const owner = await S.isOwner(A.u),
    hidden = await S.hiddenFor(A.u),
    st = url.searchParams.get("status") || "";
  const rows = (
    await S.all("SELECT * FROM sim_users WHERE (? = '' OR status = ?) ORDER BY created DESC", st, st)
  ).filter((u) => !hidden.has(u.id));
  const agg = new Map(
    (await S.all("SELECT uid, COUNT(*) AS n, SUM(dur) AS t, MAX(ts) AS last FROM sim_flights GROUP BY uid")).map((r) => [r.uid, r]),
  );
  const on = new Set((await S.all("SELECT uid FROM sim_live WHERE ts >= ?", now() - 15e3)).map((x) => x.uid));
  const ghosts = owner ? new Set((await S.all("SELECT uid FROM sim_ghosts")).map((r) => r.uid)) : null;
  const users = [];
  for (const u of rows)
    users.push({
      ...(await S.userOut(u, true)),
      flights: agg.get(u.id)?.n || 0,
      flightTime: agg.get(u.id)?.t || 0,
      lastFlight: agg.get(u.id)?.last || null,
      online: on.has(u.id),
      ...(owner ? { ghost: ghosts.has(u.id) } : {}),
    });
  return send(200, { users, ...(owner ? { owner: true } : {}) });
}, ADMIN);

route("POST", /^\/api\/admin\/users\/(\d+)\/ghost$/, async ({ S, req, A, ip, m }) => {
  if (!(await S.isOwner(A.u))) return send(404, { error: "not found" });
  const id = Number(m[1]),
    u = await S.userById(id);
  if (!u) return send(404, { error: "not found" });
  if (id === A.u.id || (await S.isOwnerAccount(u))) return send(400, { error: SELF_MSG });
  const on = (await body(req, 4e3)).on === true;
  if (on)
    await S.run("INSERT INTO sim_ghosts (uid, ts) VALUES (?,?) ON CONFLICT(uid) DO UPDATE SET ts = excluded.ts", id, now());
  else await S.run("DELETE FROM sim_ghosts WHERE uid = ?", id);
  await S.audit(A.u.id, on ? "ghost_on" : "ghost_off", id, ip);
  return send(200, { ok: true, ghost: on });
}, ADMIN);

route("POST", /^\/api\/admin\/users\/(\d+)\/(approve|reject|suspend|remove|purge|make-admin|make-pilot|note)$/, async ({ S, req, ip, A, m }) => {
  const id = Number(m[1]),
    act = m[2],
    viewer = A.u,
    u = await S.userById(id);
  if (!u || (await S.hiddenFor(viewer)).has(id)) return send(404, { error: "not found" });
  if (id === viewer.id && act !== "note") return send(400, { error: SELF_MSG });
  // The owner account and other instructors can only be changed by the owner; making someone an instructor is the owner's call too.
  if (!(await S.isOwner(viewer)) && (act === "make-admin" || u.role === "admin" || (await S.isOwnerAccount(u))))
    return send(403, { error: OWNER_ONLY_ACT });
  const ghost = await S.isGhost(id),
    b = await body(req, 4e3);
  if (act === "approve")
    await S.run(
      "UPDATE sim_users SET status = 'approved', approved = ?, approved_by = ?, locked_until = 0, fails = 0 WHERE id = ?",
      now(), viewer.id, id,
    );
  else if (act === "reject" || act === "suspend" || act === "remove")
    await S.run(
      "UPDATE sim_users SET status = ? WHERE id = ?",
      { reject: "rejected", suspend: "suspended", remove: "removed" }[act], id,
    );
  else if (act === "purge") await S.run("DELETE FROM sim_users WHERE id = ?", id);
  else if (act === "make-admin" || act === "make-pilot")
    await S.run("UPDATE sim_users SET role = ? WHERE id = ?", act === "make-admin" ? "admin" : "pilot", id);
  else if (act === "note") await S.run("UPDATE sim_users SET note = ? WHERE id = ?", str(b.note, 1000), id);
  if (["reject", "suspend", "remove", "make-pilot"].includes(act)) await S.dropSessions(id);
  await S.audit(viewer.id, (ghost ? "ghost_" : "") + "user_" + act, act === "purge" ? null : id, ip, u.name);
  return send(200, { ok: true });
}, ADMIN);

const FL_COLS =
  "f.id, f.uid, f.kind, f.ts, f.drone, f.mission, f.map, f.dur, f.score, f.pass, f.crash, f.summary, f.grade, f.review";

route("GET", /^\/api\/admin\/flights$/, async ({ S, url, A }) => {
  const uid = Number(url.searchParams.get("uid")) || 0,
    lim = Math.max(1, Math.min(500, Math.floor(+(url.searchParams.get("limit") || 200)) || 200)),
    hidden = await S.hiddenFor(A.u);
  const rows = await S.all(
    `SELECT ${FL_COLS}, u.name FROM sim_flights f LEFT JOIN sim_users u ON u.id = f.uid
     WHERE (? = 0 OR f.uid = ?) AND f.uid NOT IN (SELECT value FROM json_each(?))
     ORDER BY f.ts DESC LIMIT ?`,
    uid, uid, JSON.stringify([...hidden]), lim,
  );
  return send(200, { flights: rows.map((r) => ({ ...r, summary: parse(r.summary), name: r.name || "" })) });
}, ADMIN);

route("GET", /^\/api\/admin\/flights\/(\d+)$/, async ({ S, m, A }) => {
  const r = await S.one(
    "SELECT f.*, u.name FROM sim_flights f LEFT JOIN sim_users u ON u.id = f.uid WHERE f.id = ?",
    Number(m[1]),
  );
  if (!r || (await S.hiddenFor(A.u)).has(r.uid)) return send(404, { error: "not found" });
  return send(200, { flight: { ...r, summary: parse(r.summary), track: parse(r.track), name: r.name || "" } });
}, ADMIN);

route("POST", /^\/api\/admin\/flights\/(\d+)\/review$/, async ({ S, req, ip, A, m }) => {
  const id = Number(m[1]),
    flight = await S.one("SELECT uid FROM sim_flights WHERE id = ?", id);
  if (flight && (await S.hiddenFor(A.u)).has(flight.uid)) return send(404, { error: "not found" });
  const b = await body(req, 8e3),
    g = ["", "עבר", "נכשל", "מצוין", "טוב", "דרוש שיפור"].includes(b.grade) ? b.grade : "";
  await S.run(
    "UPDATE sim_flights SET grade = ?, review = ?, reviewed_by = ?, reviewed = ? WHERE id = ?",
    g, str(b.review, 2000), A.u.id, now(), id,
  );
  await S.audit(
    A.u.id, flight && (await S.isGhost(flight.uid)) ? "ghost_review" : "review", null, ip, `טיסה #${id}: ${g || "—"}`,
  );
  return send(200, { ok: true });
}, ADMIN);

route("GET", /^\/api\/admin\/live$/, async ({ S, A }) => {
  const t = now(),
    hidden = await S.hiddenFor(A.u),
    rows = await S.all("SELECT uid, data, ts FROM sim_live WHERE ts >= ?", t - 15e3);
  return send(200, {
    live: rows.filter((r) => !hidden.has(r.uid)).map((r) => ({ uid: r.uid, ...parse(r.data), ts: r.ts, age: t - r.ts })),
  });
}, ADMIN);

route("GET", /^\/api\/admin\/audit$/, async ({ S, A }) => {
  const owner = await S.isOwner(A.u),
    hidden = await S.hiddenFor(A.u),
    a = await S.all(
      `SELECT a.*, x.name AS actor_name, y.name AS target_name FROM sim_audit a
       LEFT JOIN sim_users x ON x.id = a.actor LEFT JOIN sim_users y ON y.id = a.target
       ORDER BY a.id DESC LIMIT 300`,
    );
  const visible = owner
    ? a
    : a.filter((r) => !String(r.action || "").startsWith("ghost_") && !hidden.has(r.actor) && !hidden.has(r.target));
  return send(200, { audit: visible });
}, ADMIN);

route("GET", /^\/api\/admin\/daily-code$/, async ({ S, ip, A }) => {
  const date = israelDay();
  await S.audit(A.u.id, "daily_code_view", null, ip);
  return send(200, { code: await S.dailyCode(date), date, tz: "Asia/Jerusalem" });
}, ADMIN);

route("POST", /^\/api\/admin\/scenarios$/, async ({ S, req, ip, A }) => {
  const b = await body(req, 120000),
    id = str(b.id, 60),
    data = b.data;
  if (!/^[a-z0-9]{3,60}$/i.test(id) || !data || typeof data !== "object" || !Array.isArray(data.steps) || data.steps.length > 60)
    return send(400, { error: "תרחיש לא תקין" });
  data.id = id;
  delete data.srv;
  await S.run(
    `INSERT INTO sim_scenarios (id, data, published, updated, by) VALUES (?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, published = excluded.published, updated = excluded.updated, by = excluded.by`,
    id, JSON.stringify(data), data.published ? 1 : 0, now(), A.u.id,
  );
  await S.audit(A.u.id, "scenario", null, ip, str(data.name, 120));
  return send(200, { ok: true });
}, ADMIN);

route("POST", /^\/api\/admin\/scenarios\/([A-Za-z0-9]{3,60})\/delete$/, async ({ S, ip, A, m }) => {
  await S.run("DELETE FROM sim_scenarios WHERE id = ?", m[1]);
  await S.audit(A.u.id, "scenario_delete", null, ip, m[1]);
  return send(200, { ok: true });
}, ADMIN);

// ---------- shared courses ----------
// A row is {id, data, updated, deleted}. data.members holds user ids, data.school.users is keyed "n<id>".
// Ghost accounts stay invisible to everyone but the owner, and survive a save by someone who can't see them.
const courseRow = (r) => ({ id: r.id, data: parse(r.data) || {}, updated: r.updated, deleted: r.deleted });
function courseFor(row, hidden) {
  if (!hidden.size) return row;
  const data = structuredClone(row.data);
  if (Array.isArray(data.members)) data.members = data.members.filter((id) => !hidden.has(id));
  if (data.school?.users) for (const id of hidden) delete data.school.users["n" + id];
  return { ...row, data };
}
const courseAction = async (S, action, data) => {
  const ghosts = await S.all("SELECT uid FROM sim_ghosts");
  return ghosts.some((g) => data?.members?.includes(g.uid)) ? "ghost_" + action : action;
};

route("GET", /^\/api\/admin\/courses$/, async ({ S, A }) => {
  const hidden = await S.hiddenFor(A.u),
    rows = await S.all("SELECT id, data, updated, deleted FROM sim_courses ORDER BY updated DESC");
  return send(200, { courses: rows.map((r) => courseFor(courseRow(r), hidden)) });
}, ADMIN);

route("POST", /^\/api\/admin\/courses$/, async ({ S, req, ip, A }) => {
  const b = await body(req, 200000),
    id = typeof b.id === "string" ? b.id : "",
    data = b.data,
    updated = b.updated;
  if (
    !/^[A-Za-z0-9_-]{2,60}$/.test(id) || !data || typeof data !== "object" || typeof data.name !== "string" ||
    !data.name.trim() || !Array.isArray(data.members) || data.members.length > 500 ||
    !data.members.every((x) => Number.isInteger(x) && x > 0) || !Number.isFinite(updated) || updated <= 0
  )
    return send(400, { error: "קורס לא תקין" });
  const hidden = await S.hiddenFor(A.u),
    found = await S.one("SELECT id, data, updated, deleted FROM sim_courses WHERE id = ?", id),
    stored = found ? courseRow(found) : null;
  const conflict = (row) => send(409, { error: "conflict", course: courseFor(row, hidden) });
  if (stored && stored.updated >= updated) return conflict(stored);
  if (hidden.size) {
    const kept = (stored?.data.members || []).filter((x) => hidden.has(x));
    data.members = [...data.members.filter((x) => !hidden.has(x)), ...kept];
    if (data.school && typeof data.school === "object") {
      const users = { ...(data.school.users || {}) };
      for (const h of hidden) {
        delete users["n" + h];
        const old = stored?.data.school?.users?.["n" + h];
        if (old !== undefined) users["n" + h] = old;
      }
      data.school = { ...data.school, users };
    }
  }
  // The WHERE keeps a newer save that arrived in the meantime.
  const r = await S.run(
    `INSERT INTO sim_courses (id, data, updated, deleted, by) VALUES (?,?,?,0,?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated = excluded.updated, deleted = 0, by = excluded.by
     WHERE sim_courses.updated < excluded.updated`,
    id, JSON.stringify(data), updated, A.u.id,
  );
  if (!r.changes)
    return conflict(courseRow(await S.one("SELECT id, data, updated, deleted FROM sim_courses WHERE id = ?", id)));
  await S.audit(A.u.id, await courseAction(S, "course", data), null, ip, str(data.name, 120));
  return send(200, { ok: true, course: courseFor({ id, data, updated, deleted: 0 }, hidden) });
}, ADMIN);

route("POST", /^\/api\/admin\/courses\/([A-Za-z0-9_-]{2,60})\/delete$/, async ({ S, req, ip, A, m }) => {
  const b = await body(req, 4e3),
    found = await S.one("SELECT data, updated FROM sim_courses WHERE id = ?", m[1]);
  if (found) {
    const updated = Math.max(Number(b.updated) || 0, found.updated + 1);
    await S.run("UPDATE sim_courses SET deleted = 1, updated = ?, by = ? WHERE id = ?", updated, A.u.id, m[1]);
    await S.audit(A.u.id, await courseAction(S, "course_delete", parse(found.data)), null, ip, m[1]);
  }
  return send(200, { ok: true });
}, ADMIN);

route("GET", /^\/api\/courses\/mine$/, async ({ S, A }) => {
  const me = A.u.id,
    rows = await S.all("SELECT id, data FROM sim_courses WHERE deleted = 0 ORDER BY updated DESC");
  const courses = [];
  for (const r of rows) {
    const d = parse(r.data);
    if (!d?.members?.includes(me)) continue;
    const c = { id: r.id };
    for (const k of ["name", "start", "end", "desc", "req", "closed", "created", "school"])
      if (d[k] !== undefined) c[k] = d[k];
    if (c.school?.users) {
      const own = c.school.users["n" + me];
      c.school = { ...c.school, users: own === undefined ? {} : { ["n" + me]: own } };
    }
    courses.push(c);
  }
  return send(200, { courses });
}, AUTH);

// ---------- aircraft hidden from the drone select screen, for every simulator ----------
// One row, created on first use. updated = 0 means no instructor has set it yet.
const hideTable = (S) => S.run("CREATE TABLE IF NOT EXISTS sim_hidden (id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL, by INTEGER)");
const hideList = (v) => [...new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && /^[a-z0-9_-]{1,20}$/.test(x)))].slice(0, 60);

// Public: only aircraft ids, and a simulator needs them before anyone signs in.
route("GET", /^\/api\/hidden-drones$/, async ({ S }) => {
  await hideTable(S);
  const r = await S.one("SELECT data, updated FROM sim_hidden WHERE id = 1");
  return send(200, { hidden: r ? hideList(parse(r.data)) : [], updated: r ? r.updated : 0 });
});

route("POST", /^\/api\/admin\/hidden-drones$/, async ({ S, req, ip, A }) => {
  const b = await body(req, 4000);
  if (!Array.isArray(b.hidden)) return send(400, { error: "bad request" });
  const list = hideList(b.hidden), t = now();
  await hideTable(S);
  await S.run(
    "INSERT INTO sim_hidden (id, data, updated, by) VALUES (1,?,?,?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated = excluded.updated, by = excluded.by",
    JSON.stringify(list), t, A.u.id,
  );
  await S.audit(A.u.id, "hidden_drones", null, ip, list.join(","));
  return send(200, { ok: true, hidden: list, updated: t });
}, { admin: true });

// ---------- per-pilot access grants (maps, missions, scenarios, drones opened for one pilot, no course needed) ----------
// sim_access holds one row per pilot: data = [{k, i}]. Row 0 is the shared list, open to all pilots or to a course: data = [{k, i, s: "all"} | {k, i, s: "course", t}].
// Created on first use, so an old database needs no migration.
const ACC_KINDS = ["map", "mis", "scn", "drone"];
const accTable = (S) =>
  S.run("CREATE TABLE IF NOT EXISTS sim_access (uid INTEGER PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL, by INTEGER)");
const accList = (v) => (Array.isArray(v) ? v : []).filter((g) => g && ACC_KINDS.includes(g.k) && /^[A-Za-z0-9_-]{1,60}$/.test(g.i));
const accShared = (v) =>
  (Array.isArray(v) ? v : [])
    .filter((g) => accList([g]).length && (g.s === "all" || (g.s === "course" && /^[A-Za-z0-9_-]{2,60}$/.test(g.t))))
    .map((g) => (g.s === "all" ? { k: g.k, i: g.i, s: "all" } : { k: g.k, i: g.i, s: "course", t: g.t }));

route("GET", /^\/api\/admin\/access$/, async ({ S, A }) => {
  await accTable(S);
  const hidden = await S.hiddenFor(A.u), access = {};
  let shared = null;
  for (const r of await S.all("SELECT uid, data FROM sim_access"))
    if (r.uid === 0) shared = accShared(parse(r.data));
    else if (!hidden.has(r.uid)) access[r.uid] = accList(parse(r.data));
  return send(200, { access, shared });
}, ADMIN);

const accStore = (S, uid, list, by) =>
  S.run(
    "INSERT INTO sim_access (uid, data, updated, by) VALUES (?,?,?,?) ON CONFLICT(uid) DO UPDATE SET data = excluded.data, updated = excluded.updated, by = excluded.by",
    uid, JSON.stringify(list), Date.now(), by,
  );

route("POST", /^\/api\/admin\/access\/shared$/, async ({ S, req, ip, A }) => {
  const b = await body(req, 300000);
  if (!Array.isArray(b.grants) || b.grants.length > 3000) return send(400, { error: "הרשאות לא תקינות" });
  await accTable(S);
  const list = accShared(b.grants);
  await accStore(S, 0, list, A.u.id);
  await S.audit(A.u.id, "access", null, ip, "shared " + list.length);
  return send(200, { ok: true, count: list.length });
}, ADMIN);

route("POST", /^\/api\/admin\/access\/(\d+)$/, async ({ S, req, ip, A, m }) => {
  const uid = Number(m[1]), b = await body(req, 60000);
  if (!Array.isArray(b.grants) || b.grants.length > 400) return send(400, { error: "הרשאות לא תקינות" });
  if ((await S.hiddenFor(A.u)).has(uid)) return send(404, { error: "not found" });
  if (!(await S.one("SELECT id FROM sim_users WHERE id = ?", uid))) return send(404, { error: "not found" });
  await accTable(S);
  const list = accList(b.grants);
  await accStore(S, uid, list, A.u.id);
  await S.audit(A.u.id, (await S.isGhost(uid)) ? "ghost_access" : "access", uid, ip, String(list.length));
  return send(200, { ok: true, count: list.length });
}, ADMIN);

route("GET", /^\/api\/access\/mine$/, async ({ S, A }) => {
  await accTable(S);
  const me = A.u.id, rows = await S.all("SELECT uid, data FROM sim_access WHERE uid IN (0, ?)", me);
  const own = rows.find((r) => r.uid === me), sh = rows.find((r) => r.uid === 0), shared = sh ? accShared(parse(sh.data)) : [];
  const grants = own ? accList(parse(own.data)) : [], byCourse = shared.filter((g) => g.s === "course");
  if (byCourse.length) {
    const mine = new Set();
    for (const c of await S.all("SELECT id, data FROM sim_courses WHERE deleted = 0")) if (parse(c.data)?.members?.includes(me)) mine.add(c.id);
    for (const g of byCourse) if (mine.has(g.t)) grants.push({ k: g.k, i: g.i });
  }
  // all: null until an instructor's simulator has sent the shared list
  return send(200, { grants, all: sh ? shared.filter((g) => g.s === "all").map((g) => ({ k: g.k, i: g.i })) : null });
}, AUTH);

// ---------- first instructor account ----------
// A small form for the one-time setup: it calls /api/setup-admin, which refuses once an instructor exists.
const SETUP_PAGE = `<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>חשבון מדריך ראשון</title>
<style>body{font:16px system-ui,Arial;background:#0b0f17;color:#e6edf7;max-width:360px;margin:30px auto;padding:0 16px}input,button{width:100%;box-sizing:border-box;padding:10px;margin:6px 0;border-radius:8px;border:1px solid #334155;background:#111827;color:inherit;font:inherit}button{background:#1d4ed8;cursor:pointer}</style>
<h2>יצירת חשבון המדריך הראשון</h2><form id="f">
<input name="code" placeholder="קוד הגדרה" autocomplete="off" required>
<input name="name" placeholder="שם פרטי ומשפחה" required>
<input name="num" placeholder="מספר אישי" inputmode="numeric" required>
<input name="email" type="email" placeholder="מייל" required>
<input name="password" type="password" placeholder="סיסמה: 10 תווים לפחות, אות וספרה" required>
<button>יצירת חשבון</button></form><p id="m"></p>
<script>f.onsubmit=async e=>{e.preventDefault();m.textContent='שולח…';try{const r=await fetch('/api/setup-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});const j=await r.json();m.textContent=r.ok?'החשבון נוצר. אפשר להיכנס מהסימולטור.':j.error}catch(x){m.textContent='אין חיבור לשרת'}}</script></html>`;

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url),
      path = url.pathname;
    if (req.method === "GET" && path === "/setup")
      {
      const { "Content-Security-Policy": _csp, ...pageSec } = SEC; // the form needs its inline script and style
      return new Response(SETUP_PAGE, { headers: { "Content-Type": "text/html; charset=utf-8", ...pageSec } });
    }
    const ip = req.headers.get("cf-connecting-ip") || "?";
    const r = routes.find((x) => x.method === req.method && x.re.test(path));
    if (!r) return send(404, { error: "not found" });
    try {
      const S = await context(env);
      let A = null;
      if (r.auth || r.admin) {
        A = await auth(S, req);
        if (!A) return send(401, { error: "נדרשת התחברות מחדש" });
        if (r.admin && A.u.role !== "admin") return send(403, { error: "נדרשת הרשאת מדריך" });
      }
      return await r.fn({ S, req, ip, url, env, m: path.match(r.re), A });
    } catch (e) {
      const c = e.code;
      if (!c) console.error(e);
      return send(c === 413 ? 413 : c === 400 ? 400 : 500, { error: c ? e.message : "שגיאת שרת" });
    }
  },
};
