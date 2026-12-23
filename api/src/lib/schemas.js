// What valid input looks like, for every route that accepts data.
import { z } from "zod";

export const idParam = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const projectBody = z.object({
  name: z.string().trim().min(1, "is required").max(60, "must be 60 characters or fewer"),
});

export const keyBody = z.object({
  name: z.string().trim().min(1, "is required").max(40, "must be 40 characters or fewer"),
});
