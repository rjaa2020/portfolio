CREATE TABLE IF NOT EXISTS geo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  city TEXT,
  region TEXT,
  country TEXT
);

-- SQLite treats NULLs as distinct in standard UNIQUE constraints, so use
-- COALESCE in a unique index to deduplicate nullable geo tuples cleanly.
CREATE UNIQUE INDEX IF NOT EXISTS idx_geo_unique
  ON geo(COALESCE(city, ''), COALESCE(region, ''), COALESCE(country, ''));

CREATE TABLE IF NOT EXISTS user_agents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_agent TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  path TEXT NOT NULL,
  referrer TEXT,
  session_id TEXT NOT NULL,
  geo_id INTEGER REFERENCES geo(id),
  user_agent_id INTEGER REFERENCES user_agents(id)
);

CREATE TABLE IF NOT EXISTS clicks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  session_id TEXT NOT NULL,
  path TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('link', 'image')),
  href TEXT,
  src TEXT,
  alt TEXT,
  link_text TEXT
);

CREATE INDEX IF NOT EXISTS idx_page_views_created_at ON page_views(created_at);
CREATE INDEX IF NOT EXISTS idx_page_views_path ON page_views(path);
CREATE INDEX IF NOT EXISTS idx_clicks_created_at ON clicks(created_at);
CREATE INDEX IF NOT EXISTS idx_clicks_session_id ON clicks(session_id);
