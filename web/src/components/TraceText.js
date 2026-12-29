// A saved prompt or answer, shown so a person can read it:
//   text                          → as it is
//   { system: "…", user: "…" }    → one block per part
//   [{ role, content }, …]        → one block per chat message
//   anything else                 → formatted JSON
//   nothing                       → why it's empty
import Link from "next/link";
import { FileQuestion } from "lucide-react";

const isText = (v) => typeof v === "string";
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const json = (v) => JSON.stringify(v, null, 2);

export const isEmpty = (v) => v == null || (isText(v) ? !v.trim() : typeof v === "object" && Object.keys(v).length === 0);

// The parts to show, as [label, text]. The API cuts very long values into { truncated, preview }.
function parts(value) {
  if (isText(value)) return [["", value]];
  if (isObject(value) && value.truncated && isText(value.preview)) {
    return [[`first part only, ${Number(value.originalChars).toLocaleString("en-US")} characters in total`, value.preview]];
  }
  if (Array.isArray(value) && value.every((m) => isObject(m) && isText(m.role) && "content" in m)) {
    return value.map((m) => [m.role, isText(m.content) ? m.content : json(m.content)]);
  }
  if (isObject(value) && Object.values(value).every(isText)) {
    // The system prompt comes first, like the model reads it.
    return Object.entries(value).sort(([a], [b]) => (b === "system") - (a === "system"));
  }
  return [["", json(value)]];
}

export default function TraceText({ value, missing, showHelp }) {
  if (isEmpty(value)) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
        <FileQuestion className="mt-0.5 size-4 flex-none" aria-hidden="true" />
        <p className="[&_code]:font-mono [&_code]:text-text">
          {missing}{" "}
          {showHelp && (
            <Link href="/docs#http" className="text-accent underline-offset-4 hover:underline">
              See how
            </Link>
          )}
        </p>
      </div>
    );
  }
  return (
    <div className="flex max-h-[420px] flex-col gap-4 overflow-auto rounded-2xl bg-card-2 p-4" tabIndex={0}>
      {parts(value).map(([label, text], i) => (
        <div key={i} className="flex flex-col gap-1.5">
          {label && <span className="text-xs text-accent">{label}</span>}
          <pre className="font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap">{text}</pre>
        </div>
      ))}
    </div>
  );
}
