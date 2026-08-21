"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { LEAD_PRIORITIES, LEAD_STATUSES, STATUS_LABELS, type Lead } from "@/lib/types";
import { updateLead } from "@/server/actions/leads";

const TEXT_FIELDS = [
  { key: "full_name", label: "Full name" },
  { key: "email", label: "Email" },
  { key: "company", label: "Company" },
  { key: "job_title", label: "Job title" },
  { key: "phone", label: "Phone" },
  { key: "website", label: "Website" },
  { key: "location", label: "Location" },
] as const;

/** Inline-editable profile. Each field commits on blur or Enter. */
export function LeadProfile({ lead }: { lead: Lead }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function save(patch: Record<string, unknown>) {
    startTransition(async () => {
      const result = await updateLead({ id: lead.id, ...patch });
      if (!result.ok) toast.error(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {TEXT_FIELDS.map(({ key, label }) => (
          <InlineField
            key={key}
            label={label}
            value={(lead[key] as string | null) ?? ""}
            onSave={(value) => save({ [key]: value })}
            disabled={pending}
          />
        ))}

        <div className="space-y-1.5">
          <Label htmlFor="lead-status">Status</Label>
          <select
            id="lead-status"
            value={lead.status}
            disabled={pending}
            onChange={(event) => save({ status: event.target.value })}
            className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm"
            data-testid="lead-status-select"
          >
            {LEAD_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-priority">Priority</Label>
          <select
            id="lead-priority"
            value={lead.priority}
            disabled={pending}
            onChange={(event) => save({ priority: event.target.value })}
            className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm capitalize shadow-sm"
          >
            {LEAD_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {priority}
              </option>
            ))}
          </select>
        </div>
      </div>

      <InlineField
        label="Tags (comma separated)"
        value={lead.tags.join(", ")}
        onSave={(value) => save({ tags: value })}
        disabled={pending}
      />

      <InlineField
        label="Notes"
        value={lead.notes ?? ""}
        onSave={(value) => save({ notes: value })}
        disabled={pending}
        multiline
      />
    </div>
  );
}

function InlineField({
  label,
  value,
  onSave,
  disabled,
  multiline = false,
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  disabled?: boolean;
  multiline?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  function commit() {
    setEditing(false);
    if (draft !== value) onSave(draft);
  }

  if (!editing) {
    return (
      <div className={multiline ? "space-y-1.5" : "space-y-1.5"}>
        <Label>{label}</Label>
        <button
          type="button"
          onClick={() => {
            setDraft(value);
            setEditing(true);
          }}
          className="group flex min-h-9 w-full items-start justify-between gap-2 rounded-md border border-transparent px-3 py-1.5 text-left text-sm transition hover:border-border hover:bg-accent/40"
        >
          <span className={value ? "whitespace-pre-wrap" : "text-muted-foreground"}>
            {value || "Not set"}
          </span>
          <Pencil className="mt-0.5 size-3.5 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-start gap-1.5">
        {multiline ? (
          <Textarea
            autoFocus
            rows={4}
            value={draft}
            disabled={disabled}
            onChange={(event) => setDraft(event.target.value)}
          />
        ) : (
          <Input
            autoFocus
            value={draft}
            disabled={disabled}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit();
              if (event.key === "Escape") setEditing(false);
            }}
          />
        )}
        <Button size="icon" variant="ghost" onClick={commit} aria-label={`Save ${label}`}>
          <Check />
        </Button>
        <Button size="icon" variant="ghost" onClick={() => setEditing(false)} aria-label="Cancel">
          <X />
        </Button>
      </div>
    </div>
  );
}
