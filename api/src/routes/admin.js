// The admin page (Phase 12): how many people use Tracewise.
//
//   GET /v1/admin/overview?days=30   → totals, signups per day, every account
//
// Only for the ids in ADMIN_USER_IDS. Everyone else gets 404, so the page
// doesn't even admit it exists. It shows accounts and counts, never anyone's
// prompts, answers or traces.
import { Router } from "express";
import { z } from "zod";
import { route, validate } from "../lib/http.js";
import { requireAdmin } from "../middleware/auth.js";
import * as users from "../models/users.js";

export const adminRouter = Router();

const query = z.object({
  days: z.coerce.number().int().refine((d) => [7, 30, 90].includes(d), "must be 7, 30 or 90").default(30),
});

adminRouter.get(
  "/admin/overview",
  requireAdmin,
  route(async (req, res) => {
    const { days } = validate(query, req.query);
    const data = await users.adminOverview(days);
    res.set("cache-control", "no-store");
    res.json({ days, ...data });
  }),
);
