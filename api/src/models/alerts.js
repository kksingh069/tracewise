// SQL for alert rules, alert history, budgets and the notification webhook.
import { sql } from "../db.js";
import { RECOMMENDED_RULES } from "../lib/recommendedRules.js";

export const listRules = (projectId) => sql`
  SELECT id, name, metric, threshold::float8 AS threshold, window_minutes, min_calls, enabled, status,
         last_value::float8 AS last_value, last_checked_at, last_fired_at, created_at
  FROM alert_rules WHERE project_id = ${projectId} ORDER BY created_at`;

export async function countRules(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM alert_rules WHERE project_id = ${projectId}`;
  return row.n;
}

export async function countFiring(projectId) {
  const [row] = await sql`SELECT count(*)::int AS n FROM alert_rules WHERE project_id = ${projectId} AND enabled AND status = 'firing'`;
  return row.n;
}

export async function createRule(projectId, userId, r) {
  const [rule] = await sql`
    INSERT INTO alert_rules (project_id, name, metric, threshold, window_minutes, min_calls, created_by)
    VALUES (${projectId}, ${r.name}, ${r.metric}, ${r.threshold}, ${r.windowMinutes}, ${r.minCalls}, ${userId})
    RETURNING id, name, metric, threshold::float8 AS threshold, window_minutes, min_calls, enabled, status,
              last_value::float8 AS last_value, last_checked_at, last_fired_at, created_at`;
  return rule;
}

// Adds the recommended rules, skipping what this project already watches. Returns the new names.
export async function addRecommended(projectId, userId) {
  const watched = new Set((await listRules(projectId)).map((r) => r.metric));
  const missing = RECOMMENDED_RULES.filter((r) => !watched.has(r.metric));
  for (const rule of missing) await createRule(projectId, userId, rule);
  return missing.map((r) => r.name);
}

// Turning a rule off also puts it back to "ok", so turning it on again starts fresh.
export async function setEnabled(projectId, ruleId, enabled) {
  const [rule] = await sql`
    UPDATE alert_rules
    SET enabled = ${enabled}, status = CASE WHEN ${enabled} THEN status ELSE 'ok' END
    WHERE id = ${ruleId} AND project_id = ${projectId}
    RETURNING id, name, enabled, status`;
  return rule || null;
}

export async function deleteRule(projectId, ruleId) {
  const [rule] = await sql`DELETE FROM alert_rules WHERE id = ${ruleId} AND project_id = ${projectId} RETURNING id, name`;
  return rule || null;
}

export const claimDueRules = (projectId, force = false) => sql`
  SELECT id, name, metric, threshold::float8 AS threshold, window_minutes, min_calls, status
  FROM claim_due_alert_rules(${projectId}, ${force})`;

export async function saveResult(ruleId, status, value, fired) {
  await sql`
    UPDATE alert_rules
    SET status = ${status}, last_value = ${value},
        last_fired_at = CASE WHEN ${fired} THEN now() ELSE last_fired_at END
    WHERE id = ${ruleId}`;
}

export async function addEvent(projectId, e) {
  const [event] = await sql`
    INSERT INTO alert_events (project_id, rule_id, kind, title, value, threshold, delivered, delivery_error)
    VALUES (${projectId}, ${e.ruleId ?? null}, ${e.kind}, ${e.title}, ${e.value ?? null}, ${e.threshold ?? null},
            ${e.delivered}, ${e.deliveryError ?? null})
    RETURNING id, kind, title, delivered, created_at`;
  return event;
}

export const listEvents = (projectId, limit = 50) => sql`
  SELECT e.id, e.kind, e.title, e.value::float8 AS value, e.threshold::float8 AS threshold, e.delivered, e.delivery_error,
         e.created_at, r.name AS rule_name
  FROM alert_events e LEFT JOIN alert_rules r ON r.id = e.rule_id
  WHERE e.project_id = ${projectId}
  ORDER BY e.created_at DESC, e.id DESC
  LIMIT ${limit}`;

// ---- Project-level settings: webhook and budget ----

export async function settings(projectId) {
  const [row] = await sql`
    SELECT p.webhook_url, p.alert_email, u.email AS owner_email,
           p.budget_usd::float8 AS budget_usd, p.budget_month, p.budget_level
    FROM projects p JOIN users u ON u.id = p.owner_id WHERE p.id = ${projectId}`;
  return row;
}

export async function setWebhook(projectId, url) {
  await sql`UPDATE projects SET webhook_url = ${url} WHERE id = ${projectId}`;
}

export async function setAlertEmail(projectId, on) {
  await sql`UPDATE projects SET alert_email = ${on} WHERE id = ${projectId}`;
}

// A new budget starts with no warnings sent, so the 80% / 100% messages can go out again.
export async function setBudget(projectId, usd) {
  await sql`UPDATE projects SET budget_usd = ${usd}, budget_level = 0, budget_month = NULL WHERE id = ${projectId}`;
}

// Records which warnings went out this month. Only moves up (0 → 80 → 100), in one
// statement, so two checks at once can't both send the same warning.
export async function raiseBudgetLevel(projectId, month, level) {
  const rows = await sql`
    UPDATE projects
    SET budget_month = ${month}, budget_level = ${level}
    WHERE id = ${projectId}
      AND (budget_month IS DISTINCT FROM ${month} OR budget_level < ${level})
    RETURNING id`;
  return rows.length > 0;
}

export async function resetBudgetMonth(projectId, month) {
  await sql`UPDATE projects SET budget_month = ${month}, budget_level = 0 WHERE id = ${projectId} AND budget_month IS DISTINCT FROM ${month}`;
}

export const projectsWithAlerts = () => sql`
  SELECT DISTINCT p.id FROM projects p
  LEFT JOIN alert_rules r ON r.project_id = p.id AND r.enabled
  WHERE r.id IS NOT NULL OR p.budget_usd IS NOT NULL`;


// The few project fields a check needs (used by the daily check and ingest).
export async function projectForCheck(projectId) {
  const [row] = await sql`SELECT id, slug, name FROM projects WHERE id = ${projectId}`;
  return row || null;
}
