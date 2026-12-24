-- Phase 6: alerts and budgets.
--
-- An alert rule says: "tell me when <metric> over the last <window> goes above <threshold>".
--   e.g. error rate over the last 1 hour above 5%
-- Each rule remembers whether it is "ok" or "firing", so we notify once when it
-- starts and once when it recovers — not on every check.

-- Where notifications go (one Slack or Discord webhook per project), and the budget.
ALTER TABLE projects
  ADD COLUMN webhook_url   text,
  ADD COLUMN budget_usd    numeric(10, 2) CHECK (budget_usd > 0),
  ADD COLUMN budget_month  text,                                   -- "2026-12": the month budget_level is about
  ADD COLUMN budget_level  int NOT NULL DEFAULT 0 CHECK (budget_level IN (0, 80, 100)); -- warnings already sent

CREATE TABLE alert_rules (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id       bigint  NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name             text    NOT NULL,
  metric           text    NOT NULL CHECK (metric IN ('error_rate', 'fallback_rate', 'p95_ms', 'calls', 'cost_usd')),
  threshold        numeric NOT NULL CHECK (threshold >= 0),  -- % for rates, ms for p95, count, or dollars
  window_minutes   int     NOT NULL CHECK (window_minutes IN (15, 60, 1440)),
  min_calls        int     NOT NULL DEFAULT 5 CHECK (min_calls >= 0), -- don't judge on too few calls
  enabled          boolean NOT NULL DEFAULT true,
  status           text    NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'firing')),
  last_value       numeric,
  last_checked_at  timestamptz,
  last_fired_at    timestamptz,
  created_by       bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX alert_rules_project_idx ON alert_rules (project_id);

-- History: one row each time a rule starts firing, recovers, or a budget warning goes out.
CREATE TABLE alert_events (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id      bigint  NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  rule_id         bigint  REFERENCES alert_rules(id) ON DELETE SET NULL,  -- null for budget warnings
  kind            text    NOT NULL CHECK (kind IN ('fired', 'resolved', 'budget_80', 'budget_100', 'test')),
  title           text    NOT NULL,     -- the sentence we sent, e.g. "Error rate is 12% (limit 5%)"
  value           numeric,
  threshold       numeric,
  delivered       boolean NOT NULL DEFAULT false,  -- did the webhook accept it?
  delivery_error  text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX alert_events_project_idx ON alert_events (project_id, created_at DESC);

-- Claims the rules of one project that are due for a check, and stamps them, in one step.
-- "Due" = not checked in the last minute. Two requests arriving together can't both
-- claim the same rule, so nobody gets the same notification twice.
CREATE OR REPLACE FUNCTION claim_due_alert_rules(p_project bigint, p_force boolean DEFAULT false)
RETURNS SETOF alert_rules
LANGUAGE sql AS $$
  UPDATE alert_rules
  SET last_checked_at = now()
  WHERE project_id = p_project
    AND enabled
    AND (p_force OR last_checked_at IS NULL OR last_checked_at < now() - interval '1 minute')
  RETURNING *;
$$;
