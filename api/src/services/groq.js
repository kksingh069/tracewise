// Talks to Groq (OpenAI-compatible API) with plain fetch. Used through
// services/gemini.js, which picks the provider from the model's name.
import { config } from "../config.js";

export const groqEnabled = () => Boolean(config.lab.groq.apiKey);
export const isGroq = (model) => model === config.lab.groq.model;

// Our schemas are written in Gemini's style ("OBJECT", "STRING"). Groq wants
// standard JSON Schema, and its strict mode needs every object closed.
export function toJsonSchema(s) {
  const out = { ...s, type: s.type.toLowerCase() };
  if (s.items) out.items = toJsonSchema(s.items);
  if (s.properties) {
    out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toJsonSchema(v)]));
    out.required = Object.keys(s.properties);
    out.additionalProperties = false;
  }
  return out;
}

function readableError(status, data) {
  if (status === 401) return "Groq refused the API key";
  if (status === 413) return "Too long for Groq's free tier";
  if (status === 429) return "Rate limited by Groq (free tier). Try again in a minute.";
  if (status === 404) return "Groq doesn't know this model name.";
  if (status === 400 || status === 403) return (data?.error?.message || `Groq said ${status}`).slice(0, 200);
  if (status >= 500) return `Groq was busy, error ${status}`;
  return `Groq returned ${status}`;
}

// → { text, tokensIn, tokensOut }. Throws an Error with .status when Groq says no.
export async function askGroq(model, text, { maxOutputTokens, json }) {
  const res = await fetch(`${config.lab.groq.endpoint}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.lab.groq.apiKey}` },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: text }],
      max_completion_tokens: maxOutputTokens,
      ...(json ? { response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: toJsonSchema(json) } } } : {}),
    }),
    signal: AbortSignal.timeout(config.lab.timeoutMs),
    redirect: "error",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(readableError(res.status, data)), { status: res.status });
  return {
    text: data?.choices?.[0]?.message?.content || "",
    tokensIn: data?.usage?.prompt_tokens ?? null,
    // Includes the model's "thinking" tokens, which are billed as output.
    tokensOut: data?.usage?.completion_tokens ?? 0,
  };
}
