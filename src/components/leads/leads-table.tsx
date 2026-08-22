"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { PriorityDot, StatusBadge, TagList } from "@/components/leads/status-badge";
import { LEAD_STATUSES, STATUS_LABELS, type Lead, type LeadStatus } from "@/lib/types";
import { Time } from "@/components/ui/time";
import { bulkLeadAction } from "@/server/actions/leads";

const SORTABLE = [
  { key: "full_name", label: "Name" },
  { key: "company", label: "Company" },
  { key: "status", label: "Status" },
  { key: "priority", label: "Priority" },
  { key: "last_contacted_at", label: "Last contact" },
  { key: "created_at", label: "Added" },
] as const;

export function LeadsTable({ leads }: { leads: Lead[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tagValue, setTagValue] = useState("");
  const [pending, startTransition] = useTransition();

  const sort = params.get("sort") ?? "created_at";
  const dir = params.get("dir") === "asc" ? "asc" : "desc";
  const ids = useMemo(() => leads.map((lead) => lead.id), [leads]);
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(ids));
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function applySort(key: string) {
    const next = new URLSearchParams(params.toString());
    const nextDir = sort === key && dir === "desc" ? "asc" : "desc";
    next.set("sort", key);
    next.set("dir", nextDir);
    router.replace(`/leads?${next.toString()}`, { scroll: false });
  }

  function runBulk(input: Parameters<typeof bulkLeadAction>[0]) {
    startTransition(async () => {
      const result = await bulkLeadAction(input);
      if (result.ok) {
        toast.success(`Updated ${result.data.affected} lead${result.data.affected === 1 ? "" : "s"}`);
        setSelected(new Set());
        setTagValue("");
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  if (leads.length === 0) {
    return (
      <EmptyState
        title="No leads match those filters"
        description="Clear the filters, or import a list to get started."
        action={
          <Button asChild size="sm" variant="outline">
            <Link href="/import">Import leads</Link>
          </Button>
        }
      />
    );
  }

  const selectedIds = Array.from(selected);

  return (
    <div className="space-y-3">
      {selectedIds.length > 0 ? (
        <div
          className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-accent/40 px-3 py-2"
          data-testid="bulk-bar"
        >
          <span className="text-sm font-medium">{selectedIds.length} selected</span>

          <select
            aria-label="Set status"
            defaultValue=""
            disabled={pending}
            onChange={(event) => {
              const status = event.target.value as LeadStatus;
              if (!status) return;
              runBulk({ ids: selectedIds, action: "status", status });
              event.target.value = "";
            }}
            className="h-8 rounded-md border border-input bg-card px-2 text-sm"
          >
            <option value="">Set status…</option>
            {LEAD_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <Input
              value={tagValue}
              onChange={(event) => setTagValue(event.target.value)}
              placeholder="Add tag"
              className="h-8 w-32"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={pending || !tagValue.trim()}
              onClick={() => runBulk({ ids: selectedIds, action: "tag", tag: tagValue.trim() })}
            >
              <Tag /> Tag
            </Button>
          </div>

          <Button size="sm" variant="outline" asChild>
            <a href={`/api/leads/export?ids=${selectedIds.join(",")}`}>
              <Download /> Export
            </a>
          </Button>

          <Button
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() => {
              if (!confirm(`Delete ${selectedIds.length} lead(s)? This cannot be undone.`)) return;
              runBulk({ ids: selectedIds, action: "delete" });
            }}
          >
            <Trash2 /> Delete
          </Button>
        </div>
      ) : null}

      <div className="rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10 pl-4">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={toggleAll}
                  aria-label="Select all leads"
                />
              </TableHead>
              {SORTABLE.map(({ key, label }) => (
                <TableHead key={key}>
                  <button
                    type="button"
                    onClick={() => applySort(key)}
                    className="inline-flex items-center gap-1 uppercase transition hover:text-foreground"
                  >
                    {label}
                    {sort === key ? (
                      dir === "asc" ? (
                        <ArrowUp className="size-3" />
                      ) : (
                        <ArrowDown className="size-3" />
                      )
                    ) : (
                      <ArrowUpDown className="size-3 opacity-40" />
                    )}
                  </button>
                </TableHead>
              ))}
              <TableHead>Tags</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.map((lead) => (
              <TableRow key={lead.id} data-testid="lead-row">
                <TableCell className="pl-4">
                  <Checkbox
                    checked={selected.has(lead.id)}
                    onCheckedChange={() => toggleOne(lead.id)}
                    aria-label={`Select ${lead.full_name}`}
                  />
                </TableCell>
                <TableCell>
                  <Link href={`/leads/${lead.id}`} className="font-medium hover:underline">
                    {lead.full_name}
                  </Link>
                  <div className="text-xs text-muted-foreground">{lead.email ?? "No email"}</div>
                </TableCell>
                <TableCell>
                  <div>{lead.company ?? "—"}</div>
                  <div className="text-xs text-muted-foreground">{lead.job_title ?? ""}</div>
                </TableCell>
                <TableCell>
                  <StatusBadge status={lead.status} />
                </TableCell>
                <TableCell>
                  <PriorityDot priority={lead.priority} />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  <Time value={lead.last_contacted_at} />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  <Time value={lead.created_at} />
                </TableCell>
                <TableCell>
                  <TagList tags={lead.tags} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
