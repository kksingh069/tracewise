// What a model costs, in US dollars per 1 million tokens.
//
// These are EXAMPLE rates for estimates only — providers change prices often,
// so check their pricing pages and edit this list. Models not listed cost $0
// in the estimate and the dashboard marks them "no price".
//
// Matching is by the start of the model name, so "gemini-3.8-flash-001"
// uses the "gemini-3.8-flash" row. Longest match wins.
export const PRICES = {
  "gemini-3.8-flash": { input: 0.3, output: 2.5 },
  "gemini-3.5-flash-lite": { input: 0.1, output: 0.4 },
  "gemini-3.7-flash": { input: 0.3, output: 2.5 },
  "gemini-2.5-flash": { input: 0.3, output: 2.5 },
  "gpt-oss-120b": { input: 0.15, output: 0.6 },
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "llama-3.3-70b": { input: 0.59, output: 0.79 },
};

export function priceFor(model) {
  if (!model) return null;
  const name = model.toLowerCase().replace(/^.*\//, ""); // "groq/llama-3.3-70b" → "llama-3.3-70b"
  const match = Object.keys(PRICES)
    .filter((k) => name.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  return match ? PRICES[match] : null;
}

// Cost of some tokens on one model, or null if we don't know its price.
export function costUsd(model, tokensIn, tokensOut) {
  const p = priceFor(model);
  if (!p) return null;
  return (Number(tokensIn) * p.input + Number(tokensOut) * p.output) / 1_000_000;
}
