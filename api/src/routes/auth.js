// Sign in with GitHub, and sign out.
//
//   GET  /auth/github           → sends you to GitHub
//   GET  /auth/github/callback  → GitHub sends you back here; we sign you in
//   POST /auth/logout           → signs you out
//
// Local-only shortcut: if DEV_LOGIN_AS is set in api/.env (and this is not production),
// /auth/github signs you in as that existing user straight away, without GitHub.
import { Router } from "express";
import { config } from "../config.js";
import { randomToken, safeEqual } from "../lib/crypto.js";
import { readCookie, route } from "../lib/http.js";
import * as github from "../services/github.js";
import * as users from "../models/users.js";
import * as sessions from "../models/sessions.js";
import { sameOrigin } from "../middleware/auth.js";

export const authRouter = Router();

const STATE_COOKIE = "tw_oauth_state";
const NEXT_COOKIE = "tw_next";

// Where to go after signing in, e.g. "/invite/twinv_…". Only paths on our own site,
// never "//evil.com" or "https://…", so the link can't send people elsewhere.
function safeNext(value) {
  return typeof value === "string" && /^\/(?!\/)[A-Za-z0-9_\-/]{0,200}$/.test(value) ? value : "/app";
}

function cookieOptions(maxAgeMs) {
  return {
    httpOnly: true,                 // page JavaScript can't read it
    secure: config.isProduction,    // only sent over HTTPS when live
    sameSite: "lax",                // not sent on requests started by other sites (except top-level links)
    path: "/",
    maxAge: maxAgeMs,
  };
}

function backToWeb(res, path) {
  res.redirect(302, `${config.webUrl}${path}`);
}

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

async function devLogin(req, res) {
  // Extra guard: only for requests coming from this same computer.
  if (!LOOPBACK.has(req.socket.remoteAddress)) return backToWeb(res, "/?error=login_failed");
  const user = await users.findByLogin(config.devLoginAs);
  if (!user) {
    console.error(`DEV_LOGIN_AS="${config.devLoginAs}" — no such user. Sign in once on the live site first.`);
    return backToWeb(res, "/?error=login_failed");
  }
  const sessionToken = await sessions.create(user.id, config.session.days);
  res.cookie(config.session.cookieName, sessionToken, cookieOptions(config.session.days * 24 * 60 * 60 * 1000));
  console.log(`Local sign-in as ${user.login} (DEV_LOGIN_AS)`);
  backToWeb(res, safeNext(req.query.next));
}

authRouter.get("/github", (req, res, next) => {
  if (config.devLoginAs) return devLogin(req, res).catch(next);
  res.cookie(NEXT_COOKIE, safeNext(req.query.next), cookieOptions(10 * 60 * 1000));
  if (!config.github.clientId || !config.github.clientSecret) {
    return backToWeb(res, "/?error=login_not_configured");
  }
  // `state` is a random value we also keep in a cookie. When GitHub sends the person
  // back, both must match — proof the sign-in was started here, not by another site.
  const state = randomToken(16);
  res.cookie(STATE_COOKIE, state, cookieOptions(10 * 60 * 1000));
  res.redirect(302, github.authorizeUrl(state));
});

authRouter.get(
  "/github/callback",
  route(async (req, res) => {
    const { code, state, error } = req.query;
    const expected = readCookie(req, STATE_COOKIE);
    res.clearCookie(STATE_COOKIE, { path: "/" });

    if (error) return backToWeb(res, "/?error=github_denied");            // they clicked "Cancel"
    if (typeof code !== "string" || typeof state !== "string" || !expected || !safeEqual(state, expected)) {
      return backToWeb(res, "/?error=login_expired");
    }

    try {
      const token = await github.exchangeCode(code);
      const profile = await github.fetchProfile(token);
      const user = await users.upsertFromGithub(profile);
      const sessionToken = await sessions.create(user.id, config.session.days);
      res.cookie(config.session.cookieName, sessionToken, cookieOptions(config.session.days * 24 * 60 * 60 * 1000));
      const next = safeNext(readCookie(req, NEXT_COOKIE));
      res.clearCookie(NEXT_COOKIE, { path: "/" });
      backToWeb(res, next);
    } catch (err) {
      // "fetch failed" alone says nothing; the real reason (timeout, DNS, certificate…) is in err.cause.
      const why = err.cause ? ` (${err.cause.code || ""} ${err.cause.message || ""})`.replace("( ", "(") : "";
      console.error(`GitHub sign-in failed: ${err.message}${why}`);
      backToWeb(res, "/?error=login_failed");
    }
  }),
);

authRouter.post(
  "/logout",
  sameOrigin,
  route(async (req, res) => {
    await sessions.remove(readCookie(req, config.session.cookieName));
    res.clearCookie(config.session.cookieName, { path: "/" });
    res.status(204).end();
  }),
);
