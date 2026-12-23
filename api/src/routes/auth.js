// Sign in with GitHub, and sign out.
//
//   GET  /auth/github           → sends you to GitHub
//   GET  /auth/github/callback  → GitHub sends you back here; we sign you in
//   POST /auth/logout           → signs you out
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

authRouter.get("/github", (req, res) => {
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
      backToWeb(res, "/app");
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
