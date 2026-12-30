-- The Investigator: when an alert fires (or someone asks), Tracewise compares the bad
-- calls with the week before and saves what it found. A fix is suggested only on request.

-- Suggesting a fix sends this project's saved prompts to Groq or Google, so the owner
-- has to allow it first. The report itself never leaves the database.
ALTER TABLE projects ADD COLUMN ai_fixes boolean NOT NULL DEFAULT false;

CREATE TABLE investigations (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id      bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  event_id        bigint REFERENCES alert_events(id) ON DELETE SET NULL,  -- the alert that started it
  created_by      bigint REFERENCES users(id) ON DELETE SET NULL,         -- or the person who did
  metric          text   NOT NULL CHECK (metric IN ('error_rate', 'fallback_rate', 'p95_ms', 'calls', 'cost_usd')),
  from_at         timestamptz NOT NULL,
  to_at           timestamptz NOT NULL,
  verdict         jsonb  NOT NULL,           -- the answer in words, with its evidence
  facts           jsonb  NOT NULL,           -- the numbers behind it
  fix             jsonb,                     -- suggested prompt and how both prompts did
  fix_tries       int    NOT NULL DEFAULT 0,
  fix_started_at  timestamptz,
  approved_by     bigint REFERENCES users(id) ON DELETE SET NULL,
  approved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX investigations_project_idx ON investigations (project_id, created_at DESC);
CREATE INDEX investigations_event_idx ON investigations (event_id) WHERE event_id IS NOT NULL;

-- Investigations can hold prompts, so they are deleted on the same schedule as traces.
CREATE OR REPLACE FUNCTION delete_expired_history()
RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  a int;
  b int;
  c int;
BEGIN
  DELETE FROM lab_runs l USING projects p
  WHERE p.id = l.project_id AND l.created_at < now() - make_interval(days => p.retention_days);
  GET DIAGNOSTICS a = ROW_COUNT;
  DELETE FROM eval_runs r USING projects p
  WHERE p.id = r.project_id AND r.created_at < now() - make_interval(days => p.retention_days);
  GET DIAGNOSTICS b = ROW_COUNT;
  DELETE FROM investigations i USING projects p
  WHERE p.id = i.project_id AND i.created_at < now() - make_interval(days => p.retention_days);
  GET DIAGNOSTICS c = ROW_COUNT;
  RETURN a + b + c;
END;
$$;
