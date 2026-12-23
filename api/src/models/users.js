// SQL for the users table.
import { sql } from "../db.js";

// Creates the user on first sign-in; updates name/avatar/email on later ones.
// ON CONFLICT = "if a row with this github_id already exists, update it instead".
export async function upsertFromGithub({ githubId, login, name, avatarUrl, email }) {
  const [user] = await sql`
    INSERT INTO users (github_id, login, name, avatar_url, email)
    VALUES (${githubId}, ${login}, ${name}, ${avatarUrl}, ${email})
    ON CONFLICT (github_id) DO UPDATE
      SET login = EXCLUDED.login,
          name = EXCLUDED.name,
          avatar_url = EXCLUDED.avatar_url,
          email = COALESCE(EXCLUDED.email, users.email)
    RETURNING id, login, name, avatar_url, email
  `;
  return user;
}

export async function findByLogin(login) {
  const [user] = await sql`SELECT * FROM users WHERE lower(login) = lower(${login})`;
  return user || null;
}
