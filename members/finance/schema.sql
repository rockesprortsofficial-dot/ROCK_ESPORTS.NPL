-- Dedicated finance database. No legacy database tables touched.
CREATE TABLE IF NOT EXISTS finance_state (
 id INTEGER PRIMARY KEY CHECK(id = 1), rev INTEGER NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS finance_receipts (
 id TEXT PRIMARY KEY, mime TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS finance_publications (
 rev INTEGER PRIMARY KEY, published_at TEXT NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS finance_treasurer_auth (
 id INTEGER PRIMARY KEY CHECK(id=1), proof TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS finance_sessions (
 token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS finance_login_attempts (
 bucket TEXT PRIMARY KEY, tries INTEGER NOT NULL, until_ms INTEGER NOT NULL
);
