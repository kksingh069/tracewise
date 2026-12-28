// The alert rules every new project starts with. Older projects can add them on the Alerts page.
// Thresholds: % for rates, milliseconds for p95, dollars for cost.
export const RECOMMENDED_RULES = [
  { name: "High error rate", metric: "error_rate", threshold: 5, windowMinutes: 60, minCalls: 10 },
  { name: "Slow responses", metric: "p95_ms", threshold: 5000, windowMinutes: 60, minCalls: 10 },
  { name: "Many fallbacks", metric: "fallback_rate", threshold: 20, windowMinutes: 60, minCalls: 10 },
  { name: "Daily cost", metric: "cost_usd", threshold: 1, windowMinutes: 1440, minCalls: 0 },
];
