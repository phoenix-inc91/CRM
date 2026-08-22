"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PIPELINE_STAGES, STATUS_LABELS, type Lead, type LeadStatus } from "@/lib/types";
import { PriorityDot } from "@/components/leads/status-badge";
import { cn } from "@/lib/utils";
import { Time } from "@/components/ui/time";
import { updateLeadStatus } from "@/server/actions/leads";

/**
 * Kanban pipeline. Uses native HTML5 drag-and-drop plus an optimistic
 * status update so a card lands in its new column before the round trip.
 */
export function PipelineBoard({ leads }: { leads: Lead[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [dragOver, setDragOver] = useState<LeadStatus | null>(null);

  const [optimisticLeads, moveLead] = useOptimistic(
    leads,
    (current: Lead[], move: { id: string; status: LeadStatus }) =>
      current.map((lead) => (lead.id === move.id ? { ...lead, status: move.status } : lead)),
  );

  function handleDrop(status: LeadStatus, event: React.DragEvent) {
    event.preventDefault();
    setDragOver(null);
    const id = event.dataTransfer.getData("text/plain");
    if (!id) return;

    const lead = optimisticLeads.find((item) => item.id === id);
    if (!lead || lead.status === status) return;

    startTransition(async () => {
      moveLead({ id, status });
      const result = await updateLeadStatus(id, status);
      if (!result.ok) toast.error(result.error);
      else toast.success(`${lead.full_name} → ${STATUS_LABELS[status]}`);
      router.refresh();
    });
  }

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {PIPELINE_STAGES.map((stage) => {
        const stageLeads = optimisticLeads.filter((lead) => lead.status === stage);
        return (
          <section
            key={stage}
            data-testid={`stage-${stage}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(stage);
            }}
            onDragLeave={() => setDragOver((current) => (current === stage ? null : current))}
            onDrop={(event) => handleDrop(stage, event)}
            className={cn(
              "flex w-72 shrink-0 flex-col rounded-xl border border-border bg-card/60 transition-colors",
              dragOver === stage && "border-primary bg-primary/5",
            )}
          >
            <header className="flex items-center justify-between border-b border-border px-3 py-2.5">
              <h2 className="text-sm font-medium">{STATUS_LABELS[stage]}</h2>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {stageLeads.length}
              </span>
            </header>

            <div className="flex min-h-24 flex-col gap-2 p-2">
              {stageLeads.map((lead) => (
                <article
                  key={lead.id}
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData("text/plain", lead.id)}
                  className="cursor-grab rounded-lg border border-border bg-card p-3 shadow-sm transition hover:shadow-md active:cursor-grabbing"
                >
                  <Link href={`/leads/${lead.id}`} className="text-sm font-medium hover:underline">
                    {lead.full_name}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {lead.company ?? "No company"}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <PriorityDot priority={lead.priority} />
                    <span className="text-[11px] text-muted-foreground">
                      <Time value={lead.last_contacted_at} />
                    </span>
                  </div>
                </article>
              ))}

              {stageLeads.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                  Drag a lead here
                </p>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
