// Masks private data before it leaves your app.

const RULES = [
  // API keys and tokens with well-known shapes
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}\b/g, "[secret]"],          // OpenAI-style
  [/\btw_live_[A-Za-z0-9_-]{16,}\b/g, "[secret]"],               // Tracewise
  [/\bAIza[0-9A-Za-z_-]{30,}\b/g, "[secret]"],                   // Google / Gemini
  [/\bgsk_[A-Za-z0-9]{20,}\b/g, "[secret]"],                     // Groq
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/g, "[secret]"],               // GitHub
  [/\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/g, "Bearer [secret]"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[secret]"], // JWTs
  // People
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
];

// Phone numbers: 10–15 digits with optional spaces, dots, dashes or brackets.
// Dates like 2024-12-23 or 2024-12-23T10:00 have too few digits and are left alone.
const PHONE = /(?<![\w-])\+?\(?\d[\d\s().-]{8,18}\d(?![\w-])/g;
function maskPhones(text) {
  return text.replace(PHONE, (m) => {
    const digits = m.replace(/\D/g, "").length;
    return digits >= 10 && digits <= 15 && !/^\d{4}-\d{2}-\d{2}/.test(m) ? "[phone]" : m;
  });
}

export function redactText(text) {
  let out = text;
  for (const [pattern, replacement] of RULES) out = out.replace(pattern, replacement);
  return maskPhones(out);
}

// Walks any value (objects, arrays, strings) and masks every string inside.
export function redact(value, depth = 0) {
  if (depth > 20) return "[too deep]";
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = /^(api[_-]?key|authorization|password|secret|token)$/i.test(k) ? "[secret]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}
