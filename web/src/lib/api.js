// Where the backend lives. Set NEXT_PUBLIC_API_URL in .env.local (and in Vercel).
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

// Small fetch helper: JSON in, JSON out, a clear error when something fails.
export async function api(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    credentials: "include",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = body?.error?.message || `Request failed (${res.status})`;
    throw Object.assign(new Error(message), { status: res.status, body });
  }
  return body;
}
