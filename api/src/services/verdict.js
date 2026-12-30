// Turns the Investigator's numbers into an answer a person can act on.
// Plain rules, no AI: the same numbers always give the same answer, and it costs nothing.
//
//   decide(metric, facts) → { kind, side, title, evidence: [], next: [], promptCanHelp }
//
// `side` says who has to act: "provider" (the AI company), "yours" (your prompt or app),
// "usage" (more or bigger calls) or "unclear".

const pct = (part, all) => (all ? Math.round((part / all) * 100) : 0);
const rate = (g) => (g.calls ? g.bad / g.calls : 0);
const s = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const NAMES = { gemini: "Google Gemini", google: "Google Gemini", openai: "OpenAI", groq: "Groq", anthropic: "Anthropic", azure: "Azure" };
const company = (p) => NAMES[String(p).toLowerCase()] || p;

const CODES = {
  rate_limit: { kind: "limit", side: "provider", words: "were over the rate limit" },
  server_error: { kind: "provider", side: "provider", words: "got a server error" },
  timeout: { kind: "timeout", side: "provider", words: "ran out of time" },
  auth_error: { kind: "key", side: "yours", words: "had their API key refused" },
  bad_request: { kind: "request", side: "yours", words: "were refused as a bad request" },
  error: { kind: "answer", side: "yours", words: "got an answer your app couldn't use" },
};

// A prompt version that is new in this period and fails much more than the rest.
function guiltyVersion(facts) {
  const { bad } = facts.totals;
  return facts.groups.version.find((v) => {
    const others = { calls: facts.totals.calls - v.calls, bad: bad - v.bad };
    const before = { calls: facts.totals.calls_before, bad: facts.totals.bad_before };
    const usual = others.calls ? rate(others) : rate(before);
    return v.calls_before === 0 && (others.calls || before.calls) && v.bad >= 3 && v.bad >= bad * 0.7 && rate(v) >= 2 * usual;
  });
}

function commonEvidence(facts, word) {
  const t = facts.totals;
  const out = [`${t.bad} of ${s(t.calls, "call")} ${word} (${pct(t.bad, t.calls)}%). In the 7 days before it was ${t.calls_before ? `${pct(t.bad_before, t.calls_before)}%` : "not known, because there were no calls"}.`];
  const f = facts.groups.feature[0];
  if (f && facts.groups.feature.length > 1 && f.bad >= t.bad * 0.7) out.push(`${f.bad} of them are in one feature: ${f.value}.`);
  if (t.users > 0) out.push(`${s(t.users, "user")} affected.`);
  return out;
}

function failing(metric, facts) {
  const t = facts.totals;
  const word = metric === "error_rate" ? "failed" : "needed a backup model";
  const evidence = commonEvidence(facts, word);
  const version = guiltyVersion(facts);
  const top = facts.failures[0];

  // Reasons are counted per code, over every model.
  const byCode = {};
  for (const f of facts.failures) byCode[f.code] = (byCode[f.code] || 0) + f.calls;
  const code = Object.keys(byCode).sort((a, b) => byCode[b] - byCode[a])[0];
  const why = CODES[code] || CODES.error;

  // Say "your app failed" only when these calls really show an answer from a model.
  if (!top && t.bad_answered < t.bad / 2) {
    return {
      kind: "not_told",
      side: "unclear",
      title: "These calls don't say why they failed",
      evidence: [...evidence, "Your app didn't send which models it tried, so Tracewise can't tell who failed."],
      next: ["Open an example below and read its error message.", "Wrap each model call in span.attempt(), so the next report can name the cause."],
      promptCanHelp: true,
    };
  }
  if (!top) {
    return {
      kind: "app",
      side: "yours",
      title: "The AI answered, then your app failed",
      evidence: [...evidence, "No model call failed inside these calls, and a model did answer, so the problem came after that."],
      next: ["Open an example below and read its error message.", "Check the code that reads the AI's answer."],
      promptCanHelp: true,
    };
  }

  const who = `${company(top.provider)} (${top.model})`;
  const worst = facts.failures.find((f) => f.code === code);
  const where = `${worst.calls} of ${t.bad} ${why.words}${worst.http_status ? ` (HTTP ${worst.http_status})` : ""}. Model: ${worst.model}.`;

  // Errors that come from the request or the answer, and started with a new prompt version.
  if (version && why.side === "yours" && why.kind !== "key") {
    return {
      kind: "version",
      side: "yours",
      title: `It started with a new prompt version: ${version.value.split(" / ").pop()}`,
      evidence: [...evidence, `${version.bad} of ${s(version.calls, "call")} with this version ${word}. It wasn't used in the 7 days before.`, where],
      next: ["Go back to the version before it if users are affected now.", "Then test a better prompt before you ship it again."],
      promptCanHelp: true,
    };
  }

  const texts = {
    limit: {
      title: `You hit ${company(worst.provider)}'s rate limit`,
      next: ["Send fewer calls at once, or wait and try again after a 429.", "Raise the limit in the provider's console, or put a second provider behind this one."],
    },
    provider: {
      title: `${company(worst.provider)} was having problems`,
      next: ["Nothing to change in your prompt.", "Keep a backup model from a different company, so your users don't notice next time."],
    },
    timeout: {
      title: `${company(worst.provider)} took too long to answer`,
      next: ["Check the provider's status page first.", "If it keeps happening, ask for shorter answers or allow more time."],
    },
    key: { title: `${company(worst.provider)} refused your API key`, next: ["Check that the key in your app's settings is right, active and allowed to use this model."] },
    request: {
      title: "The AI refused your request",
      next: ["Open an example and read the error: a wrong model name, a setting it doesn't support, or a prompt that is too long are the usual reasons."],
    },
    answer: { title: "The AI answered, but not in a way your app could use", next: ["Open an example below and compare the error with what your prompt asks for.", "Say the exact answer format in the prompt."] },
  }[why.kind];

  return {
    kind: why.kind,
    side: why.side,
    title: texts.title,
    evidence: [...evidence, where, ...(facts.failures.length > 1 && worst !== top ? [`The most common single failure was on ${who}.`] : [])],
    next: texts.next,
    promptCanHelp: why.kind === "answer",
  };
}

function slow(facts) {
  const t = facts.totals;
  const evidence = commonEvidence(facts, `took ${(facts.slowMs / 1000).toFixed(1)} seconds or more`);
  if (t.bad_fallbacks >= t.bad / 2) {
    const f = facts.failures[0];
    return {
      kind: "retries",
      side: "provider",
      title: "Time was lost on models that failed first",
      evidence: [...evidence, `${t.bad_fallbacks} of the ${t.bad} slow calls had to try another model.`, ...(f ? [`${f.model} spent ${(f.avg_ms / 1000).toFixed(1)} seconds on average before it failed.`] : [])],
      next: ["Give up on the first model sooner (a shorter time limit).", "Or put the model that usually answers first."],
      promptCanHelp: false,
    };
  }
  if (t.avg_out_before && t.avg_out >= 1.5 * t.avg_out_before) {
    return {
      kind: "long_answers",
      side: "yours",
      title: "The answers got longer",
      evidence: [...evidence, `Slow calls wrote ${t.avg_out} tokens on average. The usual is ${t.avg_out_before}.`],
      next: ["Say how long the answer should be in the prompt."],
      promptCanHelp: true,
    };
  }
  const m = facts.groups.model[0];
  return {
    kind: "slow_model",
    side: m && m.bad >= t.bad * 0.7 ? "provider" : "unclear",
    title: m && m.bad >= t.bad * 0.7 ? `${m.value} was slow` : "No single reason stands out",
    evidence: [...evidence, ...(m ? [`${m.bad} of the ${t.bad} slow calls were answered by ${m.value}.`] : []), "The answers were about as long as usual."],
    next: ["Compare models in Prompts → Lab. A smaller one is often fast enough."],
    promptCanHelp: false,
  };
}

function usage(metric, facts) {
  const t = facts.totals;
  const perWindow = facts.windowsBefore ? t.calls_before / facts.windowsBefore : 0; // calls in a usual period this long
  const tokens = (t.avg_in || 0) + (t.avg_out || 0);
  const tokensBefore = (t.avg_in_before || 0) + (t.avg_out_before || 0);
  const evidence = [`${s(t.calls, "call")} in this period. The usual is about ${perWindow < 10 ? Math.round(perWindow * 10) / 10 : Math.round(perWindow)}.`, `${tokens.toLocaleString("en-US")} tokens per call${tokensBefore ? `. The usual is ${tokensBefore.toLocaleString("en-US")}` : ""}.`];
  const user = facts.groups.user[0];
  if (user && user.calls >= 10 && user.calls >= t.calls / 2 && facts.groups.user.length > 1) {
    return {
      kind: "one_user",
      side: "usage",
      title: "One user made most of the calls",
      evidence: [...evidence, `${user.value} made ${user.calls} of ${t.calls} calls (${pct(user.calls, t.calls)}%).`],
      next: ["Open Users and look at what they are doing.", "Add a daily limit per user in your app."],
      promptCanHelp: false,
    };
  }
  if (metric === "cost_usd" && tokensBefore && tokens >= 1.5 * tokensBefore) {
    return { kind: "bigger_calls", side: "yours", title: "Each call uses more tokens than before", evidence, next: ["Compare your prompt versions in Prompts → Versions.", "Shorten the prompt in the Lab."], promptCanHelp: false };
  }
  const f = facts.groups.feature[0];
  if (perWindow && t.calls >= 1.5 * perWindow) {
    return { kind: "more_calls", side: "usage", title: "Your app is making more calls than usual", evidence: [...evidence, ...(f ? [`Most of them come from ${f.value} (${f.calls}).`] : [])], next: ["If you expected this, raise the limit of the alert.", "If not, look for a loop or a retry that never stops."], promptCanHelp: false };
  }
  return { kind: "unclear", side: "unclear", title: "No single reason stands out", evidence, next: ["Check that the alert's limit fits your normal use."], promptCanHelp: false };
}

export function decide(metric, facts) {
  const t = facts.totals;
  if (!t.calls) return { kind: "none", side: "unclear", title: "There were no calls in this period", evidence: ["Nothing to compare yet."], next: ["Pick a longer period."], promptCanHelp: false };
  if (!t.bad) return { kind: "none", side: "unclear", title: "Nothing went wrong in this period", evidence: [`${s(t.calls, "call")} checked, and none was a problem.`], next: [], promptCanHelp: false };
  if (metric === "error_rate" || metric === "fallback_rate") return failing(metric, facts);
  if (metric === "p95_ms") return slow(facts);
  return usage(metric, facts);
}
