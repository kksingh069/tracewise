// SQL for the api_keys table.
// The full key is shown once, when created. We store only its SHA-256 hash.
import { sql } from "../db.js";
import { randomToken, sha256 } from "../lib/crypto.js";

const PREFIX = "tw_live_";

export async function listForProject(projectId) {
  return sql`
    SELECT id, name, key_last4, created_at, last_used_at, revoked_at
    FROM api_keys
    WHERE project_id = ${projectId}
    ORDER BY revoked_at IS NOT NULL, created_at DESC
  `;
}

export async function countActive(projectId) {
  const [row] = await sql`
    SELECT count(*)::int AS n FROM api_keys
    WHERE project_id = ${projectId} AND revoked_at IS NULL
  `;
  return row.n;
}

// Returns { key, record }: `key` is the full secret, for the user to copy now.
export async function create(projectId, name) {
  const key = PREFIX + randomToken(32);
  const [record] = await sql`
    INSERT INTO api_keys (project_id, name, key_hash, key_last4)
    VALUES (${projectId}, ${name}, ${sha256(key)}, ${key.slice(-4)})
    RETURNING id, name, key_last4, created_at, last_used_at, revoked_at
  `;
  return { key, record };
}

// Revoking keeps the row (for history) but the key stops working.
export async function revoke(projectId, keyId) {
  const [record] = await sql`
    UPDATE api_keys SET revoked_at = now()
    WHERE id = ${keyId} AND project_id = ${projectId} AND revoked_at IS NULL
    RETURNING id, name, key_last4, created_at, last_used_at, revoked_at
  `;
  return record || null;
}

// Used in Phase 2 by the SDK's requests: which project does this key belong to?
export async function findProjectByKey(key) {
  if (!key || !key.startsWith(PREFIX)) return null;
  const [row] = await sql`
    UPDATE api_keys SET last_used_at = now()
    WHERE key_hash = ${sha256(key)} AND revoked_at IS NULL
    RETURNING project_id
  `;
  return row ? row.project_id : null;
}
