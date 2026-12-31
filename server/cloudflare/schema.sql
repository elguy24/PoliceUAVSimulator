-- Police UAV Simulator server: Cloudflare D1 (SQLite) schema. Same tables as the Lovable/Supabase version, plus sim_courses.
-- JSON columns are TEXT (JSON.stringify). Times are epoch milliseconds.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS sim_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, unit TEXT,
  num_enc TEXT, num_idx TEXT UNIQUE,
  email_enc TEXT, email_idx TEXT UNIQUE,
  phone_enc TEXT,
  pw TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'pilot',
  status TEXT NOT NULL DEFAULT 'pending',
  created INTEGER, approved INTEGER, approved_by INTEGER, note TEXT,
  fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, last_login INTEGER
);
CREATE TABLE IF NOT EXISTS sim_sessions (
  h TEXT PRIMARY KEY,
  uid INTEGER NOT NULL REFERENCES sim_users(id) ON DELETE CASCADE,
  created INTEGER, expires INTEGER, ip TEXT, agent TEXT
);
CREATE TABLE IF NOT EXISTS sim_flights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid INTEGER NOT NULL REFERENCES sim_users(id) ON DELETE CASCADE,
  kind TEXT, ts INTEGER, drone TEXT, mission TEXT, map TEXT, dur INTEGER, score REAL, pass INTEGER, crash INTEGER,
  summary TEXT, track TEXT, grade TEXT, review TEXT, reviewed_by INTEGER, reviewed INTEGER
);
CREATE INDEX IF NOT EXISTS sim_flights_uid ON sim_flights(uid, ts DESC);
CREATE TABLE IF NOT EXISTS sim_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER, actor INTEGER, action TEXT, target INTEGER, ip TEXT, detail TEXT
);
CREATE TABLE IF NOT EXISTS sim_live (
  uid INTEGER PRIMARY KEY REFERENCES sim_users(id) ON DELETE CASCADE,
  data TEXT, ts INTEGER
);
CREATE TABLE IF NOT EXISTS sim_rate (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  k TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sim_rate_k ON sim_rate(k, ts);
CREATE TABLE IF NOT EXISTS sim_scenarios (id TEXT PRIMARY KEY, data TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, updated INTEGER, by INTEGER);
CREATE TABLE IF NOT EXISTS sim_rtc (id INTEGER PRIMARY KEY AUTOINCREMENT, to_uid INTEGER NOT NULL, from_uid INTEGER NOT NULL, kind TEXT NOT NULL, data TEXT, ts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sim_rtc_to ON sim_rtc(to_uid, id);
CREATE TABLE IF NOT EXISTS sim_ghosts (uid INTEGER PRIMARY KEY, ts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sim_courses (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, by INTEGER);
CREATE TABLE IF NOT EXISTS sim_pin_days (date TEXT PRIMARY KEY, salt TEXT NOT NULL, iter INTEGER NOT NULL, h TEXT NOT NULL);
-- New accounts and flights start high, so they never collide with ids the simulator still remembers from the old server.
INSERT INTO sqlite_sequence (name, seq) SELECT 'sim_users', 1000 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'sim_users');
INSERT INTO sqlite_sequence (name, seq) SELECT 'sim_flights', 100000 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'sim_flights');
CREATE TABLE IF NOT EXISTS sim_access (uid INTEGER PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL, by INTEGER);
CREATE TABLE IF NOT EXISTS sim_hidden (id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL, by INTEGER);
