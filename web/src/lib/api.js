// Calls the backend through this website's /api/... forwarding (see next.config.mjs).
// Same address as the page, so the session cookie is sent automatically.
export const API_BASE = "/api";

export async function api(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = body?.error?.message || `Request failed (${res.status})`;
    throw Object.assign(new Error(message), { status: res.status, code: body?.error?.code });
  }
  return body;
}

// Where "Sign in with GitHub" goes. A normal link, not fetch: the browser must
// actually travel to GitHub and back.
export const SIGN_IN_URL = `${API_BASE}/auth/github`;

// Sign-in link that brings you back to `next` (e.g. an invite page) afterwards.
export const signInUrl = (next) =>
  next && next.startsWith("/") && !next.startsWith("//") ? `${SIGN_IN_URL}?next=${encodeURIComponent(next)}` : SIGN_IN_URL;
