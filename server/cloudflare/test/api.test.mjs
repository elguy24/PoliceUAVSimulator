// End-to-end test of the API against a local Worker + D1:  npm test
import { spawn, execFileSync } from "node:child_process";
import { rmSync, writeFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("..", import.meta.url));
const port = 8799, base = `http://127.0.0.1:${port}`, state = ".state/test";
const vars = ["--var", `DATA_KEY:${"ab".repeat(32)}`, "--var", "ADMIN_SETUP_CODE:setup-test", "--var", "OWNER_EMAIL:owner@invalid.test"];
const lic = generateKeyPairSync("ed25519");
vars.push("--var", `LICENSE_SK:${lic.privateKey.export({ format: "der", type: "pkcs8" }).toString("base64")}`, "--var", "INSTALLER_TOKEN:inst-test");
rmSync(dir + state, { recursive: true, force: true });
execFileSync("npx", ["wrangler", "d1", "execute", "police-uav-sim", "--local", "--persist-to", state, "--file=schema.sql"], { cwd: dir, stdio: "ignore" });
const srv = spawn("npx", ["wrangler", "dev", "--local", "--port", String(port), "--persist-to", state, ...vars], { cwd: dir, detached: true, stdio: ["ignore", "pipe", "pipe"] });
let log = "";
srv.stdout.on("data", (d) => (log += d));
srv.stderr.on("data", (d) => (log += d));

let ipN = 0;
async function api(path, { body, token, raw } = {}) {
  const r = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "cf-connecting-ip": "10.0.0." + (++ipN % 250), ...(token ? { authorization: "Bearer " + token } : {}) },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  return { s: r.status, j: await r.json() };
}
const ok = async (path, opt) => {
  const r = await api(path, opt);
  assert.ok(r.s < 300, `${path} -> ${r.s} ${JSON.stringify(r.j)}\n${log.slice(-1500)}`);
  return r.j;
};

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
    assert.ok(i < 120, "server did not start\n" + log.slice(-3000));
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.equal((await ok("/api/setup-status")).needsAdmin, true);
  assert.match(await (await fetch(base + "/setup")).text(), /setup-admin/);
  for (const [path, mark] of [["/admin", "admin-panel.js"], ["/admin-panel.js", "/api/login"], ["/api-base.js", "API_BASE"]]) {
    const r = await fetch(base + path);
    assert.equal(r.status, 200, path);
    assert.ok((await r.text()).includes(mark), path);
  }
  await ok("/api/setup-admin", { body: { code: "setup-test", name: "Owner Person", num: "10001", email: "owner@invalid.test", password: "abcdefgh12" } });
  const owner = (await ok("/api/login", { body: { id: "10001", password: "abcdefgh12" } })).token;
  assert.equal((await ok("/api/owner/check", { token: owner })).owner, true);
  const mk = async (name, num) => {
    await ok("/api/register", { body: { name, num, email: `u${num}@invalid.test`, unit: "unit", password: "abcdefg1" } });
    const u = (await ok("/api/admin/users?status=pending", { token: owner })).users.find((x) => x.num === num);
    await ok(`/api/admin/users/${u.id}/approve`, { token: owner, body: {} });
    const l = await ok("/api/login", { body: { id: num, password: "abcdefg1" } });
    return { id: u.id, num, token: l.token };
  };
  assert.ok((await ok("/api/me", { token: owner })).user.id > 1000);
  const a = await mk("Pilot Alpha", "20002"), g = await mk("Pilot Ghost", "30003"), t = await mk("Second Teacher", "40004");
  await ok(`/api/admin/users/${t.id}/make-admin`, { token: owner, body: {} });
  await ok(`/api/admin/users/${g.id}/ghost`, { token: owner, body: { on: true } });
  // security: a pilot never gets the offline code hashes; an ordinary instructor cannot touch the owner, other instructors or make new ones
  assert.equal((await api("/api/daily-code/offline", { token: a.token })).s, 403);
  const ownerId = (await ok("/api/me", { token: owner })).user.id;
  for (const act of ["suspend", "make-pilot", "purge", "reject", "remove"])
    assert.equal((await api(`/api/admin/users/${ownerId}/${act}`, { token: t.token, body: {} })).s, 403, act);
  assert.equal((await api(`/api/admin/users/${a.id}/make-admin`, { token: t.token, body: {} })).s, 403);
  assert.equal((await api("/api/me", { token: owner })).s, 200);
  const list = await ok("/api/admin/users", { token: t.token });
  assert.ok(!list.users.some((u) => u.id === g.id) && !list.owner);
  assert.equal((await api("/api/admin/users", { token: a.token })).s, 403);
  assert.equal((await api(`/api/admin/users/${(await ok("/api/me", { token: owner })).user.id}/set-password`, { token: t.token, body: {} })).s, 403);

  // flights, leaderboard, review
  const f = await ok("/api/flights", { token: a.token, body: { kind: "mission", ts: Date.now(), summary: { drone: "mavic3t", mission: "dr1", map: "range", dur: 60, score: 90, pass: true } } });
  await ok("/api/flights", { token: a.token, body: { kind: "flight", ts: Date.now(), track: [[0, 0, 1], [1, 1, 2]], summary: { mission: "dr1", map: "range" } } });
  const lb = await ok("/api/leaderboard?mission=dr1", { token: a.token });
  assert.equal(lb.rows[0].score, 90);
  assert.equal(lb.ghost.track.length, 2);
  await ok(`/api/admin/flights/${f.id}/review`, { token: owner, body: { grade: "עבר", review: "good" } });
  assert.equal((await ok("/api/admin/flights", { token: owner })).flights.length, 2);
  assert.equal((await ok(`/api/admin/flights?uid=${a.id}`, { token: owner })).flights.length, 2);
  assert.equal((await ok(`/api/admin/flights/${f.id}`, { token: owner })).flight.grade, "עבר");

  // live + rtc
  await ok("/api/live", { token: a.token, body: { armed: true, share: true, x: 1, z: 2, alt: 3 } });
  assert.equal((await ok("/api/admin/live", { token: owner })).live[0].trail.length, 1);
  await ok("/api/rtc/send", { token: owner, body: { to: a.id, kind: "offer", data: { sdp: "x" } } });
  assert.equal((await ok("/api/rtc/poll", { token: a.token })).msgs[0].kind, "offer");

  // daily code, online and offline
  const code = (await ok("/api/admin/daily-code", { token: owner })).code;
  assert.equal((await ok("/api/daily-code/verify", { body: { code } })).ok, true);
  let days;
  for (let i = 0; i < 7; i++) days = (await ok("/api/daily-code/offline", { token: owner })).days;
  assert.equal(days.length, 7);
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: Buffer.from(days[0].salt, "hex"), iterations: days[0].iter }, k, 256);
  assert.equal(Buffer.from(bits).toString("hex"), days[0].h);

  // scenarios
  await ok("/api/admin/scenarios", { token: owner, body: { id: "abc123", data: { name: "s", steps: [], published: false } } });
  assert.equal((await ok("/api/scenarios", { token: a.token })).scenarios.length, 0);
  assert.equal((await ok("/api/scenarios", { token: owner })).scenarios.length, 1);

  // courses
  const course = { id: "c-1", updated: 100, data: { name: "Course", members: [a.id, g.id], extra: 7, school: { on: true, users: { ["n" + a.id]: { x: 1 }, ["n" + g.id]: { x: 2 } } } } };
  await ok("/api/admin/courses", { token: owner, body: course });
  assert.equal((await api("/api/admin/courses", { token: owner, body: course })).s, 409);
  const seen = (await ok("/api/admin/courses", { token: t.token })).courses[0];
  assert.deepEqual(seen.data.members, [a.id]);
  assert.equal(seen.data.extra, 7);
  assert.deepEqual(Object.keys(seen.data.school.users), ["n" + a.id]);
  await ok("/api/admin/courses", { token: t.token, body: { id: "c-1", updated: 200, data: seen.data } });
  const full = (await ok("/api/admin/courses", { token: owner })).courses[0];
  assert.deepEqual(full.data.members.sort(), [a.id, g.id].sort());
  assert.deepEqual(full.data.school.users["n" + g.id], { x: 2 });
  const mine = (await ok("/api/courses/mine", { token: a.token })).courses[0];
  assert.equal(mine.members, undefined);
  assert.deepEqual(Object.keys(mine.school.users), ["n" + a.id]);
  await ok("/api/admin/courses/c-1/delete", { token: owner, body: { updated: 150 } });
  assert.equal((await ok("/api/courses/mine", { token: a.token })).courses.length, 0);
  assert.equal((await ok("/api/admin/courses", { token: owner })).courses[0].updated, 201);

  // per-pilot access grants
  assert.deepEqual((await ok("/api/access/mine", { token: a.token })).grants, []);
  await ok(`/api/admin/access/${a.id}`, { token: owner, body: { grants: [{ k: "map", i: "judea" }, { k: "mis", i: "night" }, { k: "bad", i: "x" }, { k: "map", i: "a b" }] } });
  await ok(`/api/admin/access/${g.id}`, { token: owner, body: { grants: [{ k: "map", i: "eilat" }] } });
  assert.deepEqual((await ok("/api/access/mine", { token: a.token })).grants, [{ k: "map", i: "judea" }, { k: "mis", i: "night" }]);
  assert.equal((await api(`/api/admin/access/${a.id}`, { token: a.token, body: { grants: [] } })).s, 403);
  const acc = (await ok("/api/admin/access", { token: t.token })).access;
  assert.deepEqual(Object.keys(acc), [String(a.id)]);
  assert.equal((await api(`/api/admin/access/${g.id}`, { token: t.token, body: { grants: [] } })).s, 404);
  assert.equal(Object.keys((await ok("/api/admin/access", { token: owner })).access).length, 2);
  await ok(`/api/admin/access/${a.id}`, { token: owner, body: { grants: [] } });
  assert.deepEqual((await ok("/api/access/mine", { token: a.token })).grants, []);

  // aircraft hidden for every simulator
  assert.deepEqual(await ok("/api/hidden-drones"), { hidden: [], updated: 0 });
  assert.equal((await api("/api/admin/hidden-drones", { token: a.token, body: { hidden: ["m30"] } })).s, 403);
  await ok("/api/admin/hidden-drones", { token: owner, body: { hidden: ["tbvtol", "tbvtol", "bad id", 5] } });
  assert.deepEqual((await ok("/api/hidden-drones")).hidden, ["tbvtol"]);

  // the shared list: open to all pilots, or to a course
  assert.equal((await ok("/api/access/mine", { token: a.token })).all, null);
  assert.equal((await ok("/api/admin/access", { token: t.token })).shared, null);
  await ok("/api/admin/courses", { token: owner, body: { id: "c-acc", updated: 300, data: { name: "Acc", members: [a.id] } } });
  await ok("/api/admin/access/shared", { token: t.token, body: { grants: [{ k: "mis", i: "plh", s: "all" }, { k: "map", i: "judea", s: "course", t: "c-acc" }, { k: "map", i: "eilat", s: "course", t: "c-other" }, { k: "map", i: "x", s: "user", t: "n1" }] } });
  assert.deepEqual(await ok("/api/access/mine", { token: a.token }), { grants: [{ k: "map", i: "judea" }], all: [{ k: "mis", i: "plh" }] });
  assert.equal((await ok("/api/admin/access", { token: owner })).shared.length, 3);
  assert.equal((await ok("/api/admin/access", { token: owner })).access[0], undefined);
  assert.equal((await api("/api/admin/access/shared", { token: a.token, body: { grants: [] } })).s, 403);

  // desktop install license: signed only for the installer's token, for one computer only
  const mid = "0f8fad5b-d9cb-469f-a165-70867728950e", L = await ok("/api/license/sign", { body: { machineId: mid, token: "inst-test" } });
  const good = (id) => verify(null, Buffer.from("license|v2|" + id), lic.publicKey, Buffer.from(L.sig, "hex"));
  assert.ok(good(mid) && !good(mid.replace("0f", "1f")));
  assert.equal((await api("/api/license/sign", { body: { machineId: mid, token: "wrong" } })).s, 403);
  assert.equal((await api("/api/license/sign", { body: { machineId: mid } })).s, 403);
  assert.equal((await api("/api/license/sign", { body: { machineId: "x|y", token: "inst-test" } })).s, 400);

  // passwords
  const rc = await ok(`/api/admin/users/${a.id}/reset-code`, { token: owner, body: {} });
  await ok("/api/reset-password", { body: { id: a.num, code: rc.code, password: "newpass12" } });
  assert.equal((await api("/api/me", { token: a.token })).s, 401);
  const a2 = (await ok("/api/login", { body: { id: a.num, password: "newpass12" } })).token;
  await ok("/api/me/password", { token: a2, body: { old: "newpass12", password: "another12" } });
  const sp = await ok(`/api/admin/users/${a.id}/set-password`, { token: owner, body: {} });
  await ok("/api/login", { body: { id: a.num, password: sp.password } });

  assert.ok((await ok("/api/admin/audit", { token: owner })).audit.length > 10);
  await ok(`/api/admin/users/${a.id}/purge`, { token: owner, body: {} });
  assert.equal((await ok("/api/admin/flights", { token: owner })).flights.length, 0);
  await ok("/api/logout", { token: owner, body: {} });
  console.log("all API tests passed");
} finally {
  process.kill(-srv.pid);
}
