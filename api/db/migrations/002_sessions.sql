-- 002: login sessions.
-- When someone signs in we make a random token, put it in their cookie,
-- and store only its SHA-256 hash here. Signing out deletes the row.

CREATE TABLE sessions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text   NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- Our first stored function: removes expired sessions.
-- A nightly job (or anyone) can run:  SELECT delete_expired_sessions();
CREATE OR REPLACE FUNCTION delete_expired_sessions()
RETURNS integer
LANGUAGE sql AS $$
  WITH gone AS (
    DELETE FROM sessions WHERE expires_at < now() RETURNING 1
  )
  SELECT count(*)::int FROM gone;
$$;
