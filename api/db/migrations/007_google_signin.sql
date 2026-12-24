-- Open to everyone: sign in with Google as well as GitHub.
--
-- A user can now have a GitHub id, a Google id, or both (one account, two ways in).
-- When someone signs in with a provider we haven't seen, and its VERIFIED email matches
-- an existing user, that provider is added to the existing account instead of making a new one.
ALTER TABLE users ALTER COLUMN github_id DROP NOT NULL;
ALTER TABLE users ADD COLUMN google_id text UNIQUE;
ALTER TABLE users ADD CONSTRAINT users_has_a_login CHECK (github_id IS NOT NULL OR google_id IS NOT NULL);

-- Finding a user by email quickly (for linking accounts).
CREATE INDEX users_email_idx ON users (lower(email));
