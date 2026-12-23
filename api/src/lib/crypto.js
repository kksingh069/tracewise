// Small helpers for random tokens and hashing.
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";

// A long random string that can't be guessed. 32 bytes = 256 bits.
export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

// One-way scramble. Same input → same output, but you can't go back.
// We store hashes of session tokens and API keys, never the real values.
export function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

// Compares two strings in constant time, so an attacker can't learn
// how many characters matched by measuring how long the check took.
export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}
