// Makes realistic sample traces, so a new project has something to look at.
// Shaped like Career OS's AI planner: Gemini first, falling back to other models.
import { randomUUID } from "node:crypto";

const NAMES = ["roadmap_draft", "roadmap_draft", "roadmap_draft", "code_audit", "weekly_review", "task_split"];
const GOALS = ["Get job-ready in React", "Run a 10K in 8 weeks", "Learn SQL joins", "Ship a portfolio site", "Prepare for system design interviews"];

function pick(list, i) {
  return list[i % list.length];
}

// A small, repeatable "random" so demo data looks the same every time.
function rand(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function makeDemoTraces(count = 24, now = Date.now()) {
  return Array.from({ length: count }, (_, i) => {
    const r = rand(i + 1);
    const name = pick(NAMES, i * 7 + 3);
    const goal = pick(GOALS, i);
    const startedAt = new Date(now - Math.floor(r * 7 * 24 * 3600 * 1000) - i * 60_000);
    const kind = r < 0.62 ? "success" : r < 0.88 ? "fallback" : "error";

    const attempts = [];
    if (kind === "success") {
      attempts.push({ provider: "gemini", model: "gemini-3.8-flash", ok: true, httpStatus: 200, latencyMs: 900 + Math.floor(r * 2600), tokensIn: 1100, tokensOut: 650 });
    } else if (kind === "fallback") {
      attempts.push({ provider: "gemini", model: "gemini-3.8-flash", ok: false, httpStatus: 429, errorCode: "rate_limit", latencyMs: 180 + Math.floor(r * 300) });
      if (r > 0.8) {
        attempts.push({ provider: "gemini", model: "gemini-3.7-flash", ok: false, httpStatus: 503, errorCode: "server_error", latencyMs: 400 + Math.floor(r * 400) });
        attempts.push({ provider: "groq", model: "llama-3.3-70b-versatile", ok: true, httpStatus: 200, latencyMs: 700 + Math.floor(r * 600), tokensIn: 1150, tokensOut: 700 });
      } else {
        attempts.push({ provider: "gemini", model: "gemini-3.7-flash", ok: true, httpStatus: 200, latencyMs: 1400 + Math.floor(r * 1800), tokensIn: 1180, tokensOut: 690 });
      }
    } else {
      attempts.push({ provider: "gemini", model: "gemini-3.8-flash", ok: false, httpStatus: 429, errorCode: "rate_limit", latencyMs: 210 });
      attempts.push({ provider: "gemini", model: "gemini-3.7-flash", ok: false, errorCode: "timeout", latencyMs: 30_000 });
    }

    const okAttempt = attempts.find((a) => a.ok);
    const latencyMs = attempts.reduce((sum, a) => sum + a.latencyMs, 0) + 15;
    return {
      id: randomUUID(),
      name,
      status: kind,
      startedAt: startedAt.toISOString(),
      latencyMs,
      finalModel: okAttempt?.model ?? null,
      promptVersion: i % 3 === 0 ? "planner v1" : "planner v2",
      input: {
        system: "You are the planning engine of Career OS. Write a plan with exactly 2 sprints. Tasks must be concrete actions.",
        user: `Plan type: Learn a skill\nDesired outcome: ${goal}\nLength: 14 days\nTime available: 6 hours per week`,
      },
      output: okAttempt
        ? { summary: `Two focused weeks toward: ${goal}.`, sprints: [{ title: "Foundations", tasks: 4 }, { title: "Ship something small", tasks: 3 }] }
        : null,
      error: okAttempt ? null : "All models failed: gemini-3.8-flash rate limited, gemini-3.7-flash timed out after 30s.",
      tokensIn: okAttempt?.tokensIn ?? null,
      tokensOut: okAttempt?.tokensOut ?? null,
      userRef: `usr_${(1000 + (i % 9) * 137).toString(36)}`,
      tags: { app: "career-os", env: "production", demo: true },
      attempts,
    };
  });
}
