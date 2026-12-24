"use client";

// Shown only while a project still has example traces from the old "add demo
// traces" button (they're tagged demo=true). One click removes them, so every
// number, user and chart after that comes from real calls.
import { useState } from "react";
import { Eraser, Info } from "lucide-react";
import { api } from "@/lib/api";
import ConfirmButton from "./ConfirmButton";
import { Button } from "./ui/button";

export default function ExampleDataNotice({ project, canRemove, onRemoved }) {
  const [error, setError] = useState("");
  if (!project?.demo_count) return null;
  const n = project.demo_count;
  const remove = async () => {
    setError("");
    try {
      await api(`/v1/projects/${project.id}/demo-traces`, { method: "DELETE" });
      await onRemoved();
      window.location.reload(); // every chart and list on the page refetches without the examples
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <div className="tw-rise flex flex-wrap items-center gap-3 rounded-3xl border border-accent/40 bg-accent/5 px-5 py-4 text-sm" role="status">
      <Info className="size-5 flex-none text-accent" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <strong className="font-medium">{n} example traces</strong> <span className="text-muted">are mixed in with this project (users like usr_ze are made up). Remove them so every number here is real.</span>
        {error && <span className="block text-bad-text">{error}</span>}
      </p>
      {canRemove && (
        <ConfirmButton
          title={`Remove ${n} example traces?`}
          description="Only traces marked as example data are deleted. Your app's real traces stay."
          confirmLabel="Remove examples"
          onConfirm={remove}
        >
          <Button size="sm" variant="outline">
            <Eraser aria-hidden="true" /> Remove examples
          </Button>
        </ConfirmButton>
      )}
    </div>
  );
}
