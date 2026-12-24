-- Admin page (Phase 12): who signed up, who comes back, how much they use Tracewise.
--
-- Only counts and account details. Nobody's prompts, answers or traces are shown.

-- When this person last used the website. Updated at most every 10 minutes
-- (see models/users.js touchLastSeen), so it costs almost nothing.
ALTER TABLE users ADD COLUMN last_seen_at timestamptz;

-- Best guess for people who signed up before this column existed:
-- their newest sign-in, or else when they joined.
UPDATE users u
SET last_seen_at = COALESCE((SELECT max(s.created_at) FROM sessions s WHERE s.user_id = u.id), u.created_at);

CREATE INDEX users_last_seen_idx ON users (last_seen_at);
CREATE INDEX users_created_idx ON users (created_at);

-- Everything the admin page shows, in one call.
--   p_days: how many days the signups chart covers (7, 30 or 90).
CREATE OR REPLACE FUNCTION admin_overview(p_days int)
RETURNS jsonb
LANGUAGE sql STABLE AS $$
  WITH
  per_user AS (
    SELECT
      u.id,
      u.login,
      u.name,
      u.avatar_url,
      u.email,
      u.github_id IS NOT NULL AS github,
      u.google_id IS NOT NULL AS google,
      u.created_at,
      u.last_seen_at,
      -- projects they own, and projects they were invited to
      (SELECT count(*) FROM projects p WHERE p.owner_id = u.id)::int AS projects_owned,
      (SELECT count(*) FROM project_members m WHERE m.user_id = u.id AND m.role <> 'owner')::int AS projects_joined,
      -- traces in the projects they own, last 30 days
      (SELECT count(*) FROM traces t JOIN projects p ON p.id = t.project_id
        WHERE p.owner_id = u.id AND t.started_at > now() - interval '30 days')::int AS traces_30d,
      (SELECT max(t.started_at) FROM traces t JOIN projects p ON p.id = t.project_id
        WHERE p.owner_id = u.id) AS last_trace_at
    FROM users u
  ),
  days AS (
    SELECT d::date AS day
    FROM generate_series((now() - make_interval(days => p_days - 1))::date, now()::date, interval '1 day') d
  )
  SELECT jsonb_build_object(
    'totals', (
      SELECT jsonb_build_object(
        'users', count(*),
        'new_7d', count(*) FILTER (WHERE created_at > now() - interval '7 days'),
        'new_30d', count(*) FILTER (WHERE created_at > now() - interval '30 days'),
        'active_1d', count(*) FILTER (WHERE last_seen_at > now() - interval '1 day'),
        'active_7d', count(*) FILTER (WHERE last_seen_at > now() - interval '7 days'),
        'active_30d', count(*) FILTER (WHERE last_seen_at > now() - interval '30 days'),
        'github_only', count(*) FILTER (WHERE github AND NOT google),
        'google_only', count(*) FILTER (WHERE google AND NOT github),
        'both', count(*) FILTER (WHERE github AND google),
        'with_project', count(*) FILTER (WHERE projects_owned > 0),
        'sending_traces', count(*) FILTER (WHERE traces_30d > 0)
      )
      FROM per_user
    ),
    'projects', (SELECT count(*) FROM projects),
    'traces_30d', (SELECT count(*) FROM traces WHERE started_at > now() - interval '30 days'),
    'signups', (
      SELECT jsonb_agg(jsonb_build_object(
               'day', days.day,
               'count', (SELECT count(*) FROM users u WHERE u.created_at::date = days.day)
             ) ORDER BY days.day)
      FROM days
    ),
    'users', (
      SELECT COALESCE(jsonb_agg(to_jsonb(per_user) ORDER BY created_at DESC), '[]'::jsonb)
      FROM per_user
    )
  );
$$;
