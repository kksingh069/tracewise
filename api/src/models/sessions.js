// SQL for the sessions table.
import { sql } from "../db.js";
import { randomToken, sha256 } from "../lib/crypto.js";

// Starts a session. Returns the token for the cookie; only its hash is stored.
export async function create(userId, days) {
  const token = randomToken();
  await sql`
    INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES (${userId}, ${sha256(token)}, now() + make_interval(days => ${days}))
  `;
  return token;
}

// Finds the signed-in user for a cookie token, if the session is still valid.
export async function findUser(token) {
  if (!token) return null;
  const [user] = await sql`
    SELECT u.id, u.login, u.name, u.avatar_url, u.email
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${sha256(token)} AND s.expires_at > now()
  `;
  return user || null;
}

// Ends a session (sign out).
export async function remove(token) {
  if (!token) return;
  await sql`DELETE FROM sessions WHERE token_hash = ${sha256(token)}`;
}
