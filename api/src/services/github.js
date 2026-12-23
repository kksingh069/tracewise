// Talks to GitHub during sign-in (OAuth).
import { config } from "../config.js";
import { HttpError } from "../lib/http.js";

// Step 1: the address we send people to, where GitHub asks "allow Tracewise?".
export function authorizeUrl(state) {
  const params = new URLSearchParams({
    client_id: config.github.clientId,
    redirect_uri: config.github.callbackUrl,
    scope: "read:user user:email",
    state,
    allow_signup: "true",
  });
  return `https://github.com/login/oauth/authorize?${params}`;
}

// Step 2: GitHub sends back a one-time `code`. We swap it for an access token.
// This happens server-to-server, using the client secret, which never reaches the browser.
export async function exchangeCode(code) {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: config.github.clientId,
      client_secret: config.github.clientSecret,
      code,
      redirect_uri: config.github.callbackUrl,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new HttpError(401, "github_login_failed", "GitHub did not accept the sign-in. Please try again.");
  }
  return body.access_token;
}

// Step 3: use the token once to read who the person is. We don't store the token.
export async function fetchProfile(token) {
  const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "tracewise" };
  const [userRes, emailsRes] = await Promise.all([
    fetch("https://api.github.com/user", { headers }),
    fetch("https://api.github.com/user/emails", { headers }),
  ]);
  if (!userRes.ok) {
    throw new HttpError(401, "github_login_failed", "Could not read your GitHub profile. Please try again.");
  }
  const user = await userRes.json();
  const emails = emailsRes.ok ? await emailsRes.json() : [];
  const primary = Array.isArray(emails) ? emails.find((e) => e.primary && e.verified) : null;

  return {
    githubId: user.id,
    login: user.login,
    name: user.name || null,
    avatarUrl: user.avatar_url || null,
    email: primary?.email || null,
  };
}
