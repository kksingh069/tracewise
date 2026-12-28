-- An invite link no longer lets people in by itself. Whoever opens it asks to join,
-- and the project's owner approves or declines each person.
CREATE TABLE join_requests (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id  bigint NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invite_id   bigint NOT NULL REFERENCES invites(id) ON DELETE CASCADE,
  role        text   NOT NULL CHECK (role IN ('member', 'viewer')),
  status      text   NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'declined')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  decided_at  timestamptz,
  UNIQUE (invite_id, user_id)  -- one try per link: a declined person needs a new link
);
-- One open request per person, even if they have two links.
CREATE UNIQUE INDEX join_requests_waiting_idx ON join_requests (project_id, user_id) WHERE status = 'waiting';
