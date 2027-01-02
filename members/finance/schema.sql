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
