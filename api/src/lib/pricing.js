// What a call costs, from its tokens and the model's price.
//
// The prices are in prices.js. To refresh them, run "npm run prices".
// They are the companies' normal list prices, so the result is an estimate:
// discounts (cached or batch calls) and free plans are not taken off.
import { PRICES } from "./prices.js";

// Endings that don't change the price: a date, a build number, "latest"…
const ENDING = /(-\d{4}-\d{2}-\d{2}|-\d{8}|-\d{3,4}|-latest|-preview|-versatile|-instruct|[:@][^:@]*)$/;

export function priceFor(model) {
  if (!model) return null;
  // "groq/llama-3.3-70b" → "llama-3.3-70b", "GPT-5.4 mini" → "gpt-5.4-mini"
  let name = model.trim().toLowerCase().split("/").pop().replace(/\s+/g, "-");
  while (name) {
    if (Object.hasOwn(PRICES, name)) return { input: PRICES[name][0], output: PRICES[name][1] };
    // Only known endings come off. "gpt-5.4-mini" must never get the price of "gpt-5.4".
    const shorter = name.replace(ENDING, "");
    if (shorter === name) return null;
    name = shorter;
  }
  return null;
}

// Cost of some tokens on one model, or null if we don't know its price.
export function costUsd(model, tokensIn, tokensOut) {
  const p = priceFor(model);
  if (!p) return null;
  return (Number(tokensIn) * p.input + Number(tokensOut) * p.output) / 1_000_000;
}
