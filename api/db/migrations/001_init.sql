-- 001: the core tables. Read docs/DATABASE.md for what each one is for.

-- People who sign in with GitHub.
CREATE TABLE users (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  github_id   bigint NOT NULL UNIQUE,
  login       text   NOT NULL,
  name        text,
  avatar_url  text,
  email       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- An app you are tracing, e.g. "Career OS".
CREATE TABLE projects (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id    bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        text   NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  retention_days int NOT NULL DEFAULT 30 CHECK (retention_days IN (7, 30, 90)),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX projects_owner_idx ON projects (owner_id);

-- Keys the SDK uses. We store only a SHA-256 hash, never the key itself.
CREATE TABLE api_keys (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id  bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name        text   NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  key_hash    text   NOT NULL UNIQUE,
  key_last4   text   NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at  timestamptz
);
CREATE INDEX api_keys_project_idx ON api_keys (project_id);

-- One row per AI call (a "trace").
CREATE TABLE traces (
  id             uuid PRIMARY KEY,
  project_id     bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name           text   NOT NULL,                 -- e.g. "roadmap_draft"
  status         text   NOT NULL CHECK (status IN ('success', 'error', 'fallback')),
  final_model    text,                            -- the model that finally answered
  prompt_version text,                            -- e.g. "planner v2"
  input          jsonb,                           -- already redacted by the SDK
  output         jsonb,
  error_message  text,
  tokens_in      int,
  tokens_out     int,
  latency_ms     int    NOT NULL CHECK (latency_ms >= 0),
  user_ref       text,                            -- your app's user id, optional
  tags           jsonb  NOT NULL DEFAULT '{}'::jsonb,
  started_at     timestamptz NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX traces_project_time_idx ON traces (project_id, started_at DESC);
CREATE INDEX traces_project_status_idx ON traces (project_id, status, started_at DESC);

-- Each model tried inside one trace. A fallback = more than one attempt.
CREATE TABLE attempts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trace_id    uuid   NOT NULL REFERENCES traces(id) ON DELETE CASCADE,
  position    smallint NOT NULL,                  -- 1 = first model tried
  provider    text   NOT NULL,                    -- e.g. "gemini", "groq"
  model       text   NOT NULL,
  ok          boolean NOT NULL,
  http_status smallint,
  error_code  text,                               -- e.g. "rate_limit"
  latency_ms  int    NOT NULL CHECK (latency_ms >= 0),
  tokens_in   int,
  tokens_out  int,
  UNIQUE (trace_id, position)
);
