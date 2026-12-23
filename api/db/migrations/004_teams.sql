-- Phase 5: name addresses, teams and roles, audit log.

-- 1. Project addresses -------------------------------------------------------
-- A "slug" is the project's name made safe for an address: "Career OS" → "career-os",
-- so pages live at /career-os/traces. Every slug is unique.
ALTER TABLE projects ADD COLUMN slug text;

-- Give existing projects a slug. Two projects called "Test" become "test" and "test-2".
WITH base AS (
  SELECT id,
         coalesce(nullif(trim(BOTH '-' FROM lower(regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g'))), ''), 'project') AS s
  FROM projects
),
numbered AS (
  SELECT id, s, row_number() OVER (PARTITION BY s ORDER BY id) AS n FROM base
)
UPDATE projects p
SET slug = left(numbered.s, 40) || CASE WHEN numbered.n > 1 THEN '-' || numbered.n ELSE '' END
FROM numbered
WHERE numbered.id = p.id;

ALTER TABLE projects ALTER COLUMN slug SET NOT NULL;
ALTER TABLE projects ADD CONSTRAINT projects_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 48);
CREATE UNIQUE INDEX projects_slug_idx ON projects (slug);

-- 2. Members and roles --------------------------------------------------------
--   owner  → everything, including members, rename and delete
--   member → also creates/revokes API keys and adds demo data
--   viewer → can look at everything, change nothing
CREATE TABLE project_members (
  project_id  bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        text   NOT NULL CHECK (role IN ('owner', 'member', 'viewer')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX project_members_user_idx ON project_members (user_id);

-- Everyone who created a project becomes its owner.
INSERT INTO project_members (project_id, user_id, role)
SELECT id, owner_id, 'owner' FROM projects;

-- 3. Invite links --------------------------------------------------------------
-- Like an API key: the link's secret part is shown once, only its hash is stored.
CREATE TABLE invites (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id  bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  role        text   NOT NULL CHECK (role IN ('member', 'viewer')),
  token_hash  text   NOT NULL UNIQUE,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  used_by     bigint REFERENCES users(id) ON DELETE SET NULL,
  revoked_at  timestamptz
);
CREATE INDEX invites_project_idx ON invites (project_id);

-- 4. Audit log -----------------------------------------------------------------
-- One row per important change: "Krishna revoked key Production".
CREATE TABLE audit_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id  bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     bigint REFERENCES users(id) ON DELETE SET NULL,
  action      text   NOT NULL,              -- e.g. "key.revoked"
  details     jsonb  NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_project_idx ON audit_log (project_id, created_at DESC);
