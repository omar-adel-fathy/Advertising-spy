-- Full-fidelity activity log for the admin console: every API call, page view,
-- client event, error and auth outcome lands here (admin-only, never exposed to users).
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL DEFAULT (datetime('now')),
  kind TEXT NOT NULL,              -- hit | pageview | api | event | error | auth | admin
  name TEXT NOT NULL DEFAULT '',   -- semantic name: search.ads, agent.run, signup ...
  path TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT '',
  status INTEGER,
  ms INTEGER,
  user_id TEXT,
  email TEXT,
  visitor_id TEXT,
  session_id TEXT,
  ip TEXT,
  country TEXT,
  city TEXT,
  region TEXT,
  device TEXT,                     -- mobile | tablet | desktop | bot
  browser TEXT,
  os TEXT,
  ua TEXT,
  referrer TEXT,
  lang TEXT,
  detail TEXT                      -- JSON / short text (query, filters, sanitized body, error)
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts DESC);
CREATE INDEX IF NOT EXISTS idx_events_kind_ts ON events(kind, ts DESC);
CREATE INDEX IF NOT EXISTS idx_events_name_ts ON events(name, ts DESC);
CREATE INDEX IF NOT EXISTS idx_events_user_ts ON events(user_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_events_visitor ON events(visitor_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id);
