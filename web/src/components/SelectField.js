"use client";

// A ready-made dropdown: give it options like [{ value: "gpt-4o", label: "gpt-4o" }].
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

// The shadcn Select doesn't allow an empty value, so "" ("any") gets a stand-in name inside.
const ANY = "__any__";

export default function SelectField({ value, onChange, options, ...props }) {
  return (
    <Select value={value || ANY} onValueChange={(v) => onChange(v === ANY ? "" : v)}>
      <SelectTrigger {...props}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value || ANY}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
