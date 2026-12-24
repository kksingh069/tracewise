"use client";

// The filter panel on the Traces page, and the chips that show which filters are on.
// Filters live in the address (?user=usr_1&minMs=3000), so a filtered view can be
// bookmarked or sent to a teammate.
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";

export const FILTER_KEYS = ["model", "version", "name", "user", "tag", "minMs", "from", "to"];

const SLOW = [
  { value: "", label: "Any speed" },
  { value: "1000", label: "Slower than 1s" },
  { value: "3000", label: "Slower than 3s" },
  { value: "5000", label: "Slower than 5s" },
  { value: "10000", label: "Slower than 10s" },
];

const LABELS = {
  model: (v) => `Model: ${v}`,
  version: (v) => `Prompt: ${v}`,
  name: (v) => `Feature: ${v}`,
  user: (v) => `User: ${v}`,
  tag: (v) => `Tag: ${v}`,
  minMs: (v) => `Slower than ${Number(v) / 1000}s`,
  from: (v) => `From ${v}`,
  to: (v) => `Until ${v}`,
};

const selectClass = "h-11 w-full rounded-full border border-line bg-card-2 px-4 text-sm outline-none focus-visible:border-accent";

function Select({ id, label, value, onChange, options, placeholder }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <select id={id} value={value || ""} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}

// Chips for the active filters; click × to remove one.
export function FilterChips({ filters, onChange }) {
  const active = FILTER_KEYS.filter((k) => filters[k]);
  if (!active.length) return null;
  return (
    <div className="tw-fade-in flex flex-wrap items-center gap-2">
      {active.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange({ ...filters, [k]: "" })}
          className="tw-edge inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-card-2 pr-2 pl-3 font-mono text-xs transition hover:border-muted"
          aria-label={`Remove filter ${LABELS[k](filters[k])}`}
        >
          {LABELS[k](filters[k])}
          <X className="size-3.5 text-muted" aria-hidden="true" />
        </button>
      ))}
      <button type="button" className="text-xs text-muted underline-offset-4 hover:text-text hover:underline" onClick={() => onChange(Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])))}>
        Clear all
      </button>
    </div>
  );
}

export default function TraceFilters({ project, filters, onChange, onClose }) {
  const [facets, setFacets] = useState({ models: [], versions: [], names: [] });
  const [draft, setDraft] = useState(filters);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  useEffect(() => {
    let cancelled = false;
    api(`/v1/projects/${project.id}/trace-facets`)
      .then((f) => !cancelled && setFacets(f))
      .catch(() => {}); // the menus just stay empty
    return () => {
      cancelled = true;
    };
  }, [project]);

  const tagOk = !draft.tag || /^[^=]{1,50}=.{0,100}$/.test(draft.tag);

  return (
    <form
      className="tw-fade-in tw-edge tw-sheen grid gap-4 rounded-3xl border border-line bg-card p-5 md:grid-cols-2 xl:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!tagOk) return;
        onChange(draft);
        onClose();
      }}
    >
      <Select id="f-model" label="Model" value={draft.model} onChange={(v) => set("model", v)} options={facets.models} placeholder="Any model" />
      <Select id="f-version" label="Prompt version" value={draft.version} onChange={(v) => set("version", v)} options={facets.versions} placeholder="Any version" />
      <Select id="f-name" label="Feature (trace name)" value={draft.name} onChange={(v) => set("name", v)} options={facets.names} placeholder="Any feature" />
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-slow">Speed</Label>
        <select id="f-slow" value={draft.minMs || ""} onChange={(e) => set("minMs", e.target.value)} className={selectClass}>
          {SLOW.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-user">User</Label>
        <Input id="f-user" placeholder="e.g. usr_170" value={draft.user || ""} onChange={(e) => set("user", e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-tag">Tag</Label>
        <Input id="f-tag" placeholder="key=value, e.g. plan=pro" value={draft.tag || ""} onChange={(e) => set("tag", e.target.value)} aria-invalid={!tagOk} className={cn(!tagOk && "border-bad")} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-from">From</Label>
        <Input id="f-from" type="date" value={draft.from || ""} max={draft.to || undefined} onChange={(e) => set("from", e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-to">Until (not including)</Label>
        <Input id="f-to" type="date" value={draft.to || ""} min={draft.from || undefined} onChange={(e) => set("to", e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-2 md:col-span-2 xl:col-span-4">
        <Button type="submit" disabled={!tagOk}>
          Apply filters
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        {!tagOk && <span className="text-xs text-bad-text">Tags look like key=value</span>}
      </div>
    </form>
  );
}
