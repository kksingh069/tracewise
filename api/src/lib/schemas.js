// What valid input looks like, for every route that accepts data.
import { z } from "zod";

export const idParam = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const projectBody = z.object({
  name: z.string().trim().min(1, "is required").max(60, "must be 60 characters or fewer"),
});

export const keyBody = z.object({
  name: z.string().trim().min(1, "is required").max(40, "must be 40 characters or fewer"),
});

export const traceListQuery = z.object({
  status: z.enum(["all", "success", "error", "fallback"]).default("all"),
  q: z.string().trim().max(100).optional(),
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
