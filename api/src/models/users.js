// SQL for the users table.
// A user signs in with GitHub, Google, or both (linked by the same verified email).
import { sql } from "../db.js";

async function findByEmail(email) {
  if (!email) return null;
  const [user] = await sql`SELECT * FROM users WHERE lower(email) = lower(${email}) ORDER BY id LIMIT 1`;
  return user || null;
}

// GitHub sign-in. Order of checks:
//   1. seen this GitHub account before → update name/avatar/email
//   2. its verified email belongs to an existing user (e.g. signed up with Google) → link GitHub to that user
//   3. otherwise → new user
// `is_new` is true only for a row that was just added (xmax is 0 then).
// `email` is GitHub's *primary verified* email, or null.
export async function upsertFromGithub({ githubId, login, name, avatarUrl, email }) {
  const [known] = await sql`SELECT id FROM users WHERE github_id = ${githubId}`;
  if (!known) {
    const sameEmail = await findByEmail(email);
    if (sameEmail && sameEmail.github_id == null) {
      const [linked] = await sql`
        UPDATE users SET github_id = ${githubId}, login = ${login},
               name = COALESCE(users.name, ${name}), avatar_url = COALESCE(users.avatar_url, ${avatarUrl})
        WHERE id = ${sameEmail.id}
        RETURNING id, login, name, avatar_url, email`;
      return linked;
    }
  }
  // ON CONFLICT = "if a row with this github_id already exists, update it instead".
  const [user] = await sql`
    INSERT INTO users (github_id, login, name, avatar_url, email)
    VALUES (${githubId}, ${login}, ${name}, ${avatarUrl}, ${email})
    ON CONFLICT (github_id) DO UPDATE
      SET login = EXCLUDED.login,
          name = EXCLUDED.name,
          avatar_url = EXCLUDED.avatar_url,
          email = COALESCE(EXCLUDED.email, users.email)
    RETURNING id, login, name, avatar_url, email, (xmax = 0) AS is_new
  `;
  return user;
}

// "krishna.singh+work@gmail.com" → "krishna-singh-work": a readable name for Google users.
export function loginFromEmail(email) {
  return (
    String(email || "")
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 39) || "user"
  );
}

// Google sign-in. Same order as GitHub. Only a VERIFIED Google email may link to an
// existing account — otherwise someone could claim your email and get into your projects.
export async function upsertFromGoogle({ googleId, email, emailVerified, name, avatarUrl }) {
  const [known] = await sql`
    UPDATE users SET name = COALESCE(${name}, users.name), avatar_url = COALESCE(${avatarUrl}, users.avatar_url)
    WHERE google_id = ${googleId}
    RETURNING id, login, name, avatar_url, email`;
  if (known) return known;

  if (emailVerified) {
    const sameEmail = await findByEmail(email);
    if (sameEmail && sameEmail.google_id == null) {
      const [linked] = await sql`
        UPDATE users SET google_id = ${googleId}, avatar_url = COALESCE(users.avatar_url, ${avatarUrl})
        WHERE id = ${sameEmail.id}
        RETURNING id, login, name, avatar_url, email`;
      return linked;
    }
  }

  const [user] = await sql`
    INSERT INTO users (google_id, login, name, avatar_url, email)
    VALUES (${googleId}, ${loginFromEmail(email)}, ${name}, ${avatarUrl}, ${emailVerified ? email : null})
    ON CONFLICT (google_id) DO UPDATE SET name = EXCLUDED.name
    RETURNING id, login, name, avatar_url, email, (xmax = 0) AS is_new`;
  return user;
}

export async function findByLogin(login) {
  const [user] = await sql`SELECT * FROM users WHERE lower(login) = lower(${login}) ORDER BY id LIMIT 1`;
  return user || null;
}

// Which ways in this account has (for the account menu).
export async function providers(userId) {
  const [row] = await sql`SELECT github_id IS NOT NULL AS github, google_id IS NOT NULL AS google FROM users WHERE id = ${userId}`;
  return row;
}


// "Last seen" for the admin page. Written at most every 10 minutes per person,
// so a busy dashboard doesn't write to the database on every click.
export async function touchLastSeen(userId) {
  await sql`
    UPDATE users SET last_seen_at = now()
    WHERE id = ${userId} AND (last_seen_at IS NULL OR last_seen_at < now() - interval '10 minutes')`;
}

// Everything the admin page shows (see admin_overview in migration 009).
export async function adminOverview(days) {
  const [row] = await sql`SELECT admin_overview(${days}) AS data`;
  return row.data;
}
