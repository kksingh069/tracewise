// Talks to Google during sign-in (OAuth 2.0 + OpenID Connect, with PKCE).
//
// Same three steps as GitHub:
//   1. send the person to Google's "Choose an account" page
//   2. Google sends back a one-time `code`; we swap it for an access token (server to server)
//   3. use the token once to read their id, email and name; we don't keep the token
//
// PKCE ("pixie"): before step 1 we make a random `verifier` and send Google only its hash
// (the `challenge`). In step 2 we must show the original verifier. So a `code` stolen on
// the way back is useless without the verifier, which never leaves our server and cookie.
import { createHash } from "node:crypto";
import { config } from "../config.js";
import { HttpError } from "../lib/http.js";

export const challengeFor = (verifier) => createHash("sha256").update(verifier).digest("base64url");

export function authorizeUrl(state, verifier) {
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.callbackUrl,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challengeFor(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${config.google.endpoints.authorize}?${params}`;
}

export async function exchangeCode(code, verifier) {
  const res = await fetch(config.google.endpoints.token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({
      code,
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      redirect_uri: config.google.callbackUrl,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new HttpError(401, "google_login_failed", "Google did not accept the sign-in. Please try again.");
  }
  return body.access_token;
}

export async function fetchProfile(token) {
  const res = await fetch(config.google.endpoints.userinfo, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new HttpError(401, "google_login_failed", "Could not read your Google profile. Please try again.");
  const p = await res.json();
  if (!p.sub) throw new HttpError(401, "google_login_failed", "Google sent an incomplete profile.");
  return {
    googleId: String(p.sub),
    email: p.email || null,
    emailVerified: p.email_verified === true || p.email_verified === "true",
    name: p.name || null,
    avatarUrl: p.picture || null,
  };
}
