// Helpers for the Prompts pages (versions, Lab, evals).

// Rough token count while typing: about 4 characters per token in English.
// The Lab asks Google for the exact number when you press Analyse.
export const estimateTokens = (text) => (text.trim() ? Math.max(1, Math.round(text.length / 4)) : 0);

// One call costs fractions of a cent, so costs are shown per 1,000 calls.
export function per1k(usd) {
  if (usd == null) return "no price";
  const v = usd * 1000;
  if (v === 0) return "$0";
  if (v < 0.01) return "< $0.01";
  return `$${v < 10 ? v.toFixed(2) : Math.round(v).toLocaleString()}`;
}

export const pct = (x) => `${Math.round(x * 100)}%`;

// "gemini-3.5-flash-lite" → "3.5 Flash-Lite" (keeps unknown names as they are).
export function shortModel(name) {
  if (/gpt-oss-/.test(name || "")) return name.replace(/^.*gpt-oss-/, "GPT-OSS ").toUpperCase();
  const m = /^gemini-([\d.]+)-(.+)$/.exec(name || "");
  if (!m) return name;
  const rest = m[2].replace(/(^|-)(\w)/g, (_, dash, c) => `${dash}${c.toUpperCase()}`);
  return `${m[1]} ${rest}`;
}

// Cheapest first in the server's list, so the position gives a simple label.
export function modelTier(models, name) {
  const i = models.indexOf(name);
  if (i === 0) return "cheapest";
  if (i === models.length - 1) return "strongest";
  return "balanced";
}

// Instant tips while typing. The same rules run on the server (api/src/services/lab.js),
// so the saved result shows the same tips.
const FILLER = /\b(please|kindly|could you|can you|would you|i would like you to|i want you to|thank you|thanks)\b/gi;
export function quickTips(prompt) {
  const tips = [];
  if (!prompt.trim()) return tips;
  const words = prompt.trim().split(/\s+/).filter(Boolean);
  const filler = prompt.match(FILLER) || [];
  if (filler.length >= 2) tips.push({ id: "filler", text: `Polite filler (“${filler[0].toLowerCase()}”…) costs tokens and doesn't change the answer.` });
  if (!/\b(\d+\s*(words?|sentences?|bullets?|points?|lines?|items?|steps?)|short|brief|concise|one line|tl;?dr)\b/i.test(prompt))
    tips.push({ id: "length", text: "Say how long the answer should be (e.g. “under 100 words”). Answer tokens usually cost more than prompt tokens." });
  if (!/\b(json|table|bullet|list|markdown|csv|format|heading|numbered)\b/i.test(prompt))
    tips.push({ id: "format", text: "Name the format you want (bullets, JSON, a table). The model wastes less text guessing." });
  const counts = {};
  for (const w of words.map((w) => w.toLowerCase().replace(/[^a-z]/g, "")).filter((w) => w.length > 5)) counts[w] = (counts[w] || 0) + 1;
  const repeated = Object.entries(counts).filter(([, n]) => n >= 4).map(([w]) => w);
  if (repeated.length) tips.push({ id: "repeat", text: `“${repeated[0]}” appears ${counts[repeated[0]]} times. Say it once.` });
  if (words.length > 350) tips.push({ id: "long", text: "Long prompt: move fixed background into a reusable system prompt, or send only the part the task needs." });
  return tips;
}
