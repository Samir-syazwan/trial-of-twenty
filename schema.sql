-- Trial of Twenty: PostgreSQL schema (developers).
-- The backend runs this automatically on start. You can also run it yourself,
-- for example in pgAdmin's Query Tool on an empty database named "twenty".
-- Statements are separated by lines that contain only "-- next".

CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    player_id TEXT NOT NULL UNIQUE,              -- the Game ID shown to players, e.g. TQ-7K2M9Q
    email TEXT NOT NULL,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,                 -- pbkdf2$iterations$salt$digest
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- next
-- email and username are unique ignoring upper and lower case
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower ON users (lower(email));
-- next
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username));
-- next
-- a Game ID can never be changed
CREATE OR REPLACE FUNCTION keep_player_id() RETURNS trigger AS $$
BEGIN
    IF NEW.player_id IS DISTINCT FROM OLD.player_id THEN
        RAISE EXCEPTION 'player_id cannot be changed';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
-- next
DROP TRIGGER IF EXISTS users_keep_player_id ON users;
-- next
CREATE TRIGGER users_keep_player_id BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION keep_player_id();
-- next
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,                 -- sha256 of the login token; the token itself is never stored
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- next
CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at DOUBLE PRECISION NOT NULL         -- unix time
);
-- next
CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,                         -- also the LangGraph thread_id
    user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
    secret_id TEXT NOT NULL,                     -- see twenty/rules.py
    status TEXT NOT NULL DEFAULT 'playing',      -- playing | won | lost
    used INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);
-- next
CREATE INDEX IF NOT EXISTS games_user_created ON games (user_id, created_at DESC);
