// SQL for projects.
// Access goes through project_members: you see a project only if you are a member,
// and your role (owner / member / viewer) comes back with it.
import { sql } from "../db.js";

const RESERVED = new Set(["app", "api", "auth", "docs", "invite", "login", "logout", "new", "p", "settings", "status", "v1"]);

// "Career OS!" → "career-os"
export function slugify(name) {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return s || "project";
}

// Finds a free slug: "career-os", else "career-os-2", "career-os-3", …
async function freeSlug(name) {
  const base = slugify(name);
  const taken = new Set(
    (await sql`SELECT slug FROM projects WHERE slug = ${base} OR slug LIKE ${base + "-%"}`).map((r) => r.slug),
  );
  if (!taken.has(base) && !RESERVED.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

export async function listForUser(userId) {
  return sql`
    SELECT p.id, p.slug, p.name, p.retention_days, p.created_at, m.role,
           (SELECT count(*)::int FROM api_keys k
             WHERE k.project_id = p.id AND k.revoked_at IS NULL) AS active_keys,
           (SELECT count(*)::int FROM traces t WHERE t.project_id = p.id) AS trace_count,
           (SELECT count(*)::int FROM project_members pm WHERE pm.project_id = p.id) AS member_count
    FROM project_members m
    JOIN projects p ON p.id = m.project_id
    WHERE m.user_id = ${userId}
    ORDER BY p.created_at ASC
  `;
}

// The free-plan limit counts projects you created, not ones you were invited to.
export async function countOwnedBy(userId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM projects WHERE owner_id = ${userId}`;
  return row.n;
}

// `ref` is the project's number (12) or its slug ("career-os").
// Returns the project with your role, or null if it doesn't exist or you're not a member.
export async function findForUser(userId, ref) {
  const text = String(ref);
  const id = /^\d{1,15}$/.test(text) ? Number(text) : 0; // 0 never matches a real id
  const [project] = await sql`
    SELECT p.id, p.slug, p.name, p.retention_days, p.created_at, m.role
    FROM projects p
    JOIN project_members m ON m.project_id = p.id AND m.user_id = ${userId}
    WHERE p.slug = ${text} OR p.id = ${id}
    ORDER BY (p.slug = ${text}) DESC  -- a slug that looks like a number wins
    LIMIT 1
  `;
  return project || null;
}

// Creates the project and makes you its owner, in one statement.
export async function create(userId, name) {
  const slug = await freeSlug(name);
  const [project] = await sql`
    WITH p AS (
      INSERT INTO projects (owner_id, name, slug)
      VALUES (${userId}, ${name}, ${slug})
      RETURNING id, slug, name, retention_days, created_at
    ), m AS (
      INSERT INTO project_members (project_id, user_id, role)
      SELECT id, ${userId}, 'owner' FROM p
    )
    SELECT * FROM p
  `;
  return { ...project, role: "owner", active_keys: 0, trace_count: 0, member_count: 1 };
}

// Renaming keeps the slug, so links people already have keep working.
export async function rename(projectId, name) {
  const [project] = await sql`
    UPDATE projects SET name = ${name} WHERE id = ${projectId}
    RETURNING id, slug, name, retention_days, created_at
  `;
  return project || null;
}

// Deletes the project and (by ON DELETE CASCADE) its keys, traces, members and log.
export async function remove(projectId) {
  await sql`DELETE FROM projects WHERE id = ${projectId}`;
}
