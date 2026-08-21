"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LEAD_PRIORITIES, LEAD_SOURCES, LEAD_STATUSES, SOURCE_LABELS, STATUS_LABELS } from "@/lib/types";
import { createLead } from "@/server/actions/leads";

export function NewLeadDialog({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [state, action, pending] = useActionState(createLead, null);

  useEffect(() => {
    if (state?.ok) {
      toast.success("Lead created");
      setOpen(false);
      router.push(`/leads/${state.data.id}`);
    } else if (state && !state.ok) {
      toast.error(state.error);
    }
  }, [state, router]);

  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid="new-lead-button">
          <Plus /> New lead
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add a lead</DialogTitle>
          <DialogDescription>Only a name is required — fill in the rest later.</DialogDescription>
        </DialogHeader>

        <form action={action} className="grid gap-4 sm:grid-cols-2" data-testid="new-lead-form">
          <Field label="Full name" name="full_name" required error={errors.full_name} autoFocus />
          <Field label="Email" name="email" type="email" error={errors.email} />
          <Field label="Company" name="company" error={errors.company} />
          <Field label="Job title" name="job_title" error={errors.job_title} />
          <Field label="Phone" name="phone" error={errors.phone} />
          <Field label="Website" name="website" error={errors.website} />
          <Field label="Location" name="location" error={errors.location} />
          <Field label="Tags (comma separated)" name="tags" error={errors.tags} />

          <div className="space-y-1.5">
            <Label htmlFor="status">Status</Label>
            <select
              id="status"
              name="status"
              defaultValue="new"
              className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm"
            >
              {LEAD_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="priority">Priority</Label>
            <select
              id="priority"
              name="priority"
              defaultValue="medium"
              className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm capitalize"
            >
              {LEAD_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="source">Source</Label>
            <select
              id="source"
              name="source"
              defaultValue="manual"
              className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm"
            >
              {LEAD_SOURCES.map((source) => (
                <option key={source} value={source}>
                  {SOURCE_LABELS[source]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" name="notes" rows={3} placeholder="Where did this lead come from?" />
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Create lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  name,
  error,
  ...props
}: React.ComponentProps<"input"> & { label: string; name: string; error?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...props} />
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
