-- Trial of Twenty: SQLite schema (the installed game's embedded database).
-- Created automatically in the player's data folder on first start.
-- Statements are separated by lines that contain only "-- next".

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- next
-- a Game ID can never be changed
CREATE TRIGGER IF NOT EXISTS users_keep_player_id BEFORE UPDATE OF player_id ON users
WHEN NEW.player_id IS NOT OLD.player_id
BEGIN
    SELECT RAISE(ABORT, 'player_id cannot be changed');
END;
-- next
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- next
CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at REAL NOT NULL
);
-- next
CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    secret_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'playing',
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
    finished_at TEXT
);
-- next
CREATE INDEX IF NOT EXISTS games_user_created ON games (user_id, created_at DESC);
