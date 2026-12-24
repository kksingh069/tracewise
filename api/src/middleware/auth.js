// Who is making this request? And are they allowed to make changes?
import { config } from "../config.js";
import { HttpError, readCookie } from "../lib/http.js";
import * as sessions from "../models/sessions.js";
import * as users from "../models/users.js";

// Reads the session cookie and puts the signed-in user on req.user (or null).
export async function loadUser(req, _res, next) {
  try {
    req.sessionToken = readCookie(req, config.session.cookieName);
    req.user = req.sessionToken ? await sessions.findUser(req.sessionToken) : null;
    if (req.user && shouldTouch(req.user.id)) {
      // Never let "last seen" break a request (e.g. before migration 009 has run).
      await users.touchLastSeen(req.user.id).catch(() => {});
    }
    next();
  } catch (err) {
    next(err);
  }
}

// The database only writes "last seen" if it's over 10 minutes old. This small
// memory (per server instance) also skips asking it more than once a minute.
const lastAsked = new Map();
function shouldTouch(userId) {
  const now = Date.now();
  if (now - (lastAsked.get(userId) || 0) < 60_000) return false;
  if (lastAsked.size > 5000) lastAsked.clear();
  lastAsked.set(userId, now);
  return true;
}

export function isAdmin(user) {
  return Boolean(user) && config.adminUserIds.includes(String(user.id));
}

// The admin page. Anyone else gets "not found", as if it didn't exist.
export function requireAdmin(req, _res, next) {
  if (!req.user) return next(new HttpError(401, "not_signed_in", "Please sign in first."));
  if (!isAdmin(req.user)) return next(new HttpError(404, "not_found", "Not found."));
  next();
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
