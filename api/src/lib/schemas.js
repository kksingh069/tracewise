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
