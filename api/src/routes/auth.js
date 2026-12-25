// Sign in with GitHub or Google, and sign out.
//
//   GET  /auth/providers        → which sign-in buttons to show ({ github: true, google: true })
//   GET  /auth/github           → sends you to GitHub
//   GET  /auth/github/callback  → GitHub sends you back here; we sign you in
//   GET  /auth/google           → sends you to Google
//   GET  /auth/google/callback  → Google sends you back here; we sign you in
//   POST /auth/logout           → signs you out
//
// Local-only shortcut: if DEV_LOGIN_AS is set in api/.env (and this is not production),
// /auth/github signs you in as that existing user straight away, without GitHub.
import { Router } from "express";
import { config } from "../config.js";
import { randomToken, safeEqual } from "../lib/crypto.js";
import * as emails from "../lib/emails.js";
import { sendLater } from "../lib/mail.js";
import { readCookie, route } from "../lib/http.js";
import * as github from "../services/github.js";
import * as google from "../services/google.js";
import * as users from "../models/users.js";
import * as sessions from "../models/sessions.js";
import { sameOrigin } from "../middleware/auth.js";

export const authRouter = Router();

const STATE_COOKIE = "tw_oauth_state";
const NEXT_COOKIE = "tw_next";
const VERIFIER_COOKIE = "tw_pkce"; // Google PKCE verifier, for 10 minutes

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

// The last step of every sign-in: start a session and go back to where you were heading.
async function finishSignIn(req, res, user, provider) {
  const sessionToken = await sessions.create(user.id, config.session.days);
  res.cookie(config.session.cookieName, sessionToken, cookieOptions(config.session.days * 24 * 60 * 60 * 1000));
  sendLater(user.is_new ? emails.welcome(user) : emails.signedIn(user, { provider, userAgent: req.headers["user-agent"] }));
  const next = safeNext(readCookie(req, NEXT_COOKIE));
  res.clearCookie(NEXT_COOKIE, { path: "/" });
  backToWeb(res, next);
}

// Checks the `state` that came back against the one in our cookie (proof the sign-in
// was started on our site, not by another site) and clears the cookie.
function stateMatches(req, res) {
  const expected = readCookie(req, STATE_COOKIE);
  res.clearCookie(STATE_COOKIE, { path: "/" });
  const { state } = req.query;
  return typeof state === "string" && Boolean(expected) && safeEqual(state, expected);
}

function logFailure(provider, err) {
  // "fetch failed" alone says nothing; the real reason (timeout, DNS, certificate…) is in err.cause.
  const why = err.cause ? ` (${err.cause.code || ""} ${err.cause.message || ""})`.replace("( ", "(") : "";
  console.error(`${provider} sign-in failed: ${err.message}${why}`);
}

authRouter.get("/providers", (_req, res) => {
  res.json({
    github: Boolean(config.github.clientId && config.github.clientSecret),
    google: Boolean(config.google.clientId && config.google.clientSecret),
    dev: Boolean(config.devLoginAs),
  });
});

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
    const { code, error } = req.query;
    const ok = stateMatches(req, res);
    if (error) return backToWeb(res, "/?error=github_denied"); // they clicked "Cancel"
    if (typeof code !== "string" || !ok) return backToWeb(res, "/?error=login_expired");
    try {
      const token = await github.exchangeCode(code);
      const user = await users.upsertFromGithub(await github.fetchProfile(token));
      await finishSignIn(req, res, user, "GitHub");
    } catch (err) {
      logFailure("GitHub", err);
      backToWeb(res, "/?error=login_failed");
    }
  }),
);

authRouter.get("/google", (req, res, next) => {
  if (config.devLoginAs) return devLogin(req, res).catch(next);
  res.cookie(NEXT_COOKIE, safeNext(req.query.next), cookieOptions(10 * 60 * 1000));
  if (!config.google.clientId || !config.google.clientSecret) return backToWeb(res, "/?error=login_not_configured");
  const state = randomToken(16);
  const verifier = randomToken(32); // PKCE: kept in a cookie only, never sent to Google until the swap
  res.cookie(STATE_COOKIE, state, cookieOptions(10 * 60 * 1000));
  res.cookie(VERIFIER_COOKIE, verifier, cookieOptions(10 * 60 * 1000));
  res.redirect(302, google.authorizeUrl(state, verifier));
});

authRouter.get(
  "/google/callback",
  route(async (req, res) => {
    const { code, error } = req.query;
    const ok = stateMatches(req, res);
    const verifier = readCookie(req, VERIFIER_COOKIE);
    res.clearCookie(VERIFIER_COOKIE, { path: "/" });
    if (error) return backToWeb(res, "/?error=google_denied");
    if (typeof code !== "string" || !ok || !verifier) return backToWeb(res, "/?error=login_expired");
    try {
      const token = await google.exchangeCode(code, verifier);
      const user = await users.upsertFromGoogle(await google.fetchProfile(token));
      await finishSignIn(req, res, user, "Google");
    } catch (err) {
      logFailure("Google", err);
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
