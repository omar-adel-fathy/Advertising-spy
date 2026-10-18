-- AdSpyer minimal schema (relations kept small; JSON blobs for nested payloads)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,            -- nanoid/hex
  email TEXT UNIQUE NOT NULL,     -- normalized lowercase
  name TEXT NOT NULL DEFAULT '',
  picture TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'email',   -- 'google' | 'email'
  password_hash TEXT,                       -- null for google-only accounts
  consent_at TEXT,                          -- when the terms checkbox was accepted
  locale TEXT NOT NULL DEFAULT 'ar',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS saved_hooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload TEXT NOT NULL,          -- SavedHook JSON
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_hooks(user_id);

CREATE TABLE IF NOT EXISTS brands (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Harvested ad listings; admin approves/rejects/features before they hit the feed
CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,           -- 'tiktok' | 'instagram' | 'youtube' | 'meta'
  type TEXT NOT NULL DEFAULT 'video',
  content_type TEXT NOT NULL DEFAULT 'sales',
  thumbnail TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  hook TEXT NOT NULL DEFAULT '',
  niche TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  metrics TEXT NOT NULL DEFAULT '{}',
  published_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | featured | rejected
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status, created_at DESC);

-- one row per user for the product tour state
CREATE TABLE IF NOT EXISTS onboarding (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  done INTEGER NOT NULL DEFAULT 0,
  step INTEGER NOT NULL DEFAULT 0
);
