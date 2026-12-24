// What valid input looks like, for every route that accepts data.
import { z } from "zod";

export const idParam = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const projectBody = z.object({
  name: z.string().trim().min(1, "is required").max(60, "must be 60 characters or fewer"),
});

export const keyBody = z.object({
  name: z.string().trim().min(1, "is required").max(40, "must be 40 characters or fewer"),
});

// Filters for the Traces list and the CSV export (all optional).
const isoDate = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "is not a date"));
export const traceFilters = z.object({
  status: z.enum(["all", "success", "error", "fallback"]).default("all"),
  q: z.string().trim().max(100).optional(),
  model: z.string().trim().max(100).optional(),
  user: z.string().trim().max(200).optional(),
  version: z.string().trim().max(100).optional(),
  name: z.string().trim().max(120).optional(),
  tag: z.string().trim().regex(/^[^=]{1,50}=.{0,100}$/, "should look like key=value").optional(),
  minMs: z.coerce.number().int().min(0).max(3_600_000).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const traceListQuery = traceFilters.extend({
  before: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T[^|]+\|[0-9a-f-]{36}$/i, "is not a valid cursor")
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const uuidParam = z.uuid();

// Overview: which period, and the viewer's time zone (so "a day" is their day).
export const RANGES = {
  "24h": { ms: 24 * 3600_000, step: "hour" },
  "7d": { ms: 7 * 86400_000, step: "day" },
  "30d": { ms: 30 * 86400_000, step: "day" },
};

const isTimeZone = (tz) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const overviewQuery = z.object({
  range: z.enum(Object.keys(RANGES)).default("7d"),
  tz: z.string().max(64).refine(isTimeZone, "is not a time zone").default("UTC"),
});

// A project in an address: its number (12) or its slug ("career-os").
export const projectRef = z.string().regex(/^(\d{1,15}|[a-z0-9]+(-[a-z0-9]+)*)$/, "is not a project").max(48);

export const roleBody = z.object({ role: z.enum(["member", "viewer"]) });

export const inviteToken = z.string().regex(/^twinv_[A-Za-z0-9_-]{20,64}$/, "is not an invite link");

// An alert rule as the website sends it. Thresholds: % for rates, ms for p95, a count, or dollars.
export const alertRuleBody = z.object({
  name: z.string().trim().min(1).max(60),
  metric: z.enum(["error_rate", "fallback_rate", "p95_ms", "calls", "cost_usd"]),
  threshold: z.number().min(0).max(10_000_000),
  windowMinutes: z.union([z.literal(15), z.literal(60), z.literal(1440)]),
  minCalls: z.number().int().min(0).max(10_000).default(5),
});

export const enabledBody = z.object({ enabled: z.boolean() });

// null clears the budget / webhook.
export const budgetBody = z.object({ budgetUsd: z.number().positive().max(100_000).nullable() });
export const webhookBody = z.object({ url: z.string().trim().max(500).nullable() });

// Users view: which period, and an optional search.
export const usersQuery = z.object({
  range: z.enum(["24h", "7d", "30d", "90d"]).default("30d"),
  q: z.string().trim().max(100).optional(),
});

// Your app's user id, as sent in user_ref.
export const userRefParam = z.string().min(1).max(200);
