-- PokéReplay v3 · esquema D1 (compartido por Pages Functions y el Worker programado)
-- Aplicar: npx wrangler d1 execute pokereplay --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS progress (
  email      TEXT NOT NULL,
  video_id   TEXT NOT NULL,
  position   REAL NOT NULL DEFAULT 0,   -- segundos
  duration   REAL NOT NULL DEFAULT 0,   -- segundos
  watched    INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,          -- ms epoch (gana la escritura más reciente)
  PRIMARY KEY (email, video_id)
);
CREATE TABLE IF NOT EXISTS lists (
  email      TEXT NOT NULL,
  list       TEXT NOT NULL CHECK (list IN ('watchlist','favorites')),
  video_id   TEXT NOT NULL,
  active     INTEGER NOT NULL DEFAULT 1, -- 0 = quitado (lápida para sincronizar borrados)
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (email, list, video_id)
);
CREATE TABLE IF NOT EXISTS user_state (
  email      TEXT PRIMARY KEY,
  last_video TEXT,
  updated_at INTEGER NOT NULL
);
-- Episodios nuevos que añade el Worker mensual (la web los muestra sin redeploy)
CREATE TABLE IF NOT EXISTS extra_episodes (
  video_id     TEXT PRIMARY KEY,
  season       INTEGER NOT NULL,
  ep           INTEGER NOT NULL,
  title        TEXT NOT NULL,
  duration     TEXT NOT NULL DEFAULT '',
  published_at TEXT,
  added_at     INTEGER NOT NULL
);
