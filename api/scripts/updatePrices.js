// Refreshes src/lib/prices.js, the price of every model we know.
//   npm run prices
// The list comes from LiteLLM (open source, MIT), which collects the prices the AI companies publish.
import { writeFile } from "node:fs/promises";

const SOURCE = "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json";
const FILE = new URL("../src/lib/prices.js", import.meta.url);

// Several companies can sell the same open model. The first one in this list wins,
// so a model's own maker comes before the companies that only host it.
const COMPANIES = [
  "openai", "gemini", "anthropic", "mistral", "deepseek", "xai", "cohere", "cohere_chat",
  "moonshot", "zai", "minimax", "dashscope", "groq", "cerebras", "perplexity", "together_ai", "fireworks_ai", "deepinfra",
];
const TEXT = new Set(["chat", "responses", "completion", "embedding"]);
const perMillion = (usd) => Number((usd * 1_000_000).toFixed(6));

const res = await fetch(SOURCE);
if (!res.ok) throw new Error(`The price list answered ${res.status}`);
const list = Object.entries(await res.json());

const prices = {};
for (const company of COMPANIES) {
  for (const [key, m] of list) {
    if (m.litellm_provider !== company || !TEXT.has(m.mode)) continue;
    const input = perMillion(m.input_cost_per_token || 0);
    const output = perMillion(m.output_cost_per_token || 0);
    if (!input && !output) continue; // 0 and 0 usually means "nobody filled it in", not "free"
    const name = key.toLowerCase().split("/").pop();
    prices[name] ??= [input, output];
  }
}

// A broken download must never wipe the list.
const before = Object.keys((await import(FILE).catch(() => ({ PRICES: {} }))).PRICES).length;
const names = Object.keys(prices).sort();
if (names.length < 300 || names.length < before * 0.8) throw new Error(`Only ${names.length} prices (had ${before}); nothing was changed`);

const rows = names.map((n) => `  ${JSON.stringify(n)}: [${prices[n].join(", ")}],`);
await writeFile(
  FILE,
  `// Made by "npm run prices". Don't edit by hand.
// US dollars per 1 million tokens: [input, output].
export const PRICES_UPDATED = "${new Date().toISOString().slice(0, 10)}";

export const PRICES = {
${rows.join("\n")}
};
`,
);
console.log(`${names.length} models priced`);
