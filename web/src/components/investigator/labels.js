// Words and colours shared by the Investigator's two pages.
import { CircleHelp, CloudOff, Gauge, Wrench } from "lucide-react";

export const METRICS = [
  { value: "error_rate", label: "Failed calls", noun: "failed calls" },
  { value: "fallback_rate", label: "Calls that needed a backup model", noun: "calls on a backup model" },
  { value: "p95_ms", label: "Slow calls (5 seconds or more)", noun: "slow calls" },
  { value: "cost_usd", label: "Cost", noun: "cost" },
  { value: "calls", label: "Number of calls", noun: "number of calls" },
];
export const metricNoun = (m) => METRICS.find((x) => x.value === m)?.noun ?? m;

export const PERIODS = [
  { value: 60, label: "1 hour" },
  { value: 1440, label: "24 hours" },
  { value: 10_080, label: "7 days" },
];

// Who has to act.
export const SIDES = {
  provider: { label: "The AI company", hint: "Your prompt is fine", Icon: CloudOff, cls: "bg-yellow/15 text-yellow" },
  yours: { label: "Your prompt or app", hint: "You can fix this", Icon: Wrench, cls: "bg-accent/15 text-accent" },
  usage: { label: "How much it's used", hint: "Nothing is broken", Icon: Gauge, cls: "bg-ok/15 text-ok-text" },
  unclear: { label: "No clear cause", hint: "Look at the examples", Icon: CircleHelp, cls: "bg-card-2 text-muted" },
};

export const FIX_RESULTS = {
  better: { label: "Fix ready", variant: "success" },
  not_better: { label: "Fix didn't help", variant: "default" },
  not_reproduced: { label: "Couldn't repeat it", variant: "default" },
  failed: { label: "Test didn't finish", variant: "default" },
};
