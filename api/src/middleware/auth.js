// Who is making this request? And are they allowed to make changes?
import { config } from "../config.js";
import { HttpError, readCookie } from "../lib/http.js";
import * as sessions from "../models/sessions.js";

// Reads the session cookie and puts the signed-in user on req.user (or null).
export async function loadUser(req, _res, next) {
  try {
    req.sessionToken = readCookie(req, config.session.cookieName);
    req.user = req.sessionToken ? await sessions.findUser(req.sessionToken) : null;
    next();
  } catch (err) {
    next(err);
  }
}

// Routes that need someone signed in.
export function requireUser(req, _res, next) {
  if (!req.user) return next(new HttpError(401, "not_signed_in", "Please sign in first."));
  next();
}

// CSRF protection. A change (POST/PATCH/DELETE) made with the session cookie must come
// from our own website. Browsers always send an Origin header on these requests,
// so a page on another site can't use your cookie to change your data.
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
export function sameOrigin(req, _res, next) {
  if (SAFE.has(req.method)) return next();
  const origin = (req.headers.origin || "").replace(/\/$/, "");
  if (!config.webOrigins.includes(origin)) {
    return next(new HttpError(403, "bad_origin", "This request must come from the Tracewise website."));
  }
  next();
}
