import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS, type LeadPriority, type LeadStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_CLASSES: Record<LeadStatus, string> = {
  new: "bg-slate-500/12 text-slate-600 dark:text-slate-300",
  contacted: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  qualified: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
  proposal_sent: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
  negotiating: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  won: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  lost: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
};

export function StatusBadge({ status, className }: { status: LeadStatus; className?: string }) {
  return (
    <Badge className={cn("border-transparent", STATUS_CLASSES[status], className)}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

const PRIORITY_CLASSES: Record<LeadPriority, string> = {
  low: "text-muted-foreground",
  medium: "text-sky-600 dark:text-sky-400",
  high: "text-rose-600 dark:text-rose-400",
};

export function PriorityDot({ priority }: { priority: LeadPriority }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs", PRIORITY_CLASSES[priority])}>
      <span className="size-1.5 rounded-full bg-current" />
      {priority}
    </span>
  );
}

export function TagList({ tags, max = 3 }: { tags: string[]; max?: number }) {
  if (!tags?.length) return <span className="text-xs text-muted-foreground">—</span>;
  const shown = tags.slice(0, max);
  const rest = tags.length - shown.length;

  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((tag) => (
        <Badge key={tag} variant="secondary" className="text-[11px]">
          {tag}
        </Badge>
      ))}
      {rest > 0 ? (
        <Badge variant="outline" className="text-[11px]">
          +{rest}
        </Badge>
      ) : null}
    </div>
  );
}
