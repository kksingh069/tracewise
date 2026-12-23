// What a trace sent by the SDK must look like.
import { z } from "zod";

const MAX_JSON_CHARS = 32_000;

// Prompts and responses can be huge. Anything over 32,000 characters is cut,
// and the stored value says so, so the dashboard can show "truncated".
function capJson(value) {
  if (value === undefined || value === null) return null;
  const text = JSON.stringify(value);
  if (text === undefined) return null;
  if (text.length <= MAX_JSON_CHARS) return value;
  return { truncated: true, originalChars: text.length, preview: text.slice(0, MAX_JSON_CHARS) };
}

const smallText = (max) => z.string().trim().min(1).max(max);
const count = z.number().int().min(0).max(10_000_000);

export const attemptSchema = z.object({
  provider: smallText(40),
  model: smallText(100),
  ok: z.boolean(),
  httpStatus: z.number().int().min(100).max(599).nullish(),
  errorCode: smallText(60).nullish(),
  latencyMs: z.number().int().min(0).max(3_600_000),
  tokensIn: count.nullish(),
  tokensOut: count.nullish(),
});

export const traceSchema = z
  .object({
    id: z.uuid(),
    name: smallText(120),
    status: z.enum(["success", "error", "fallback"]),
    startedAt: z.iso.datetime({ offset: true }),
    latencyMs: z.number().int().min(0).max(3_600_000),
    finalModel: smallText(100).nullish(),
    promptVersion: smallText(60).nullish(),
    input: z.unknown().optional(),
    output: z.unknown().optional(),
    error: z.string().max(2000).nullish(),
    tokensIn: count.nullish(),
    tokensOut: count.nullish(),
    userRef: smallText(120).nullish(),
    tags: z
      .record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean()]))
      .refine((t) => Object.keys(t).length <= 20, "at most 20 tags")
      .optional(),
    attempts: z.array(attemptSchema).max(10).optional(),
  })
  .transform((t) => ({ ...t, input: capJson(t.input), output: capJson(t.output) }));

export const batchSchema = z.object({
  traces: z.array(traceSchema).min(1).max(100),
});
