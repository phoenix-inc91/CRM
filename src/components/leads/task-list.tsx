"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { cn, todayISO } from "@/lib/utils";
import { Time } from "@/components/ui/time";
import { deleteTask, snoozeTask, toggleTask } from "@/server/actions/tasks";

export type TaskRow = {
  id: string;
  title: string;
  due_date: string | null;
  is_done: boolean;
  lead_id: string | null;
  lead?: { full_name: string } | null;
};

export function TaskList({
  tasks,
  showLead = true,
  emptyTitle = "Nothing to follow up",
  emptyDescription = "Schedule a follow-up from any lead page so nothing goes cold.",
}: {
  tasks: TaskRow[];
  showLead?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const today = todayISO();

  if (tasks.length === 0) {
    return <EmptyState icon={<CalendarClock />} title={emptyTitle} description={emptyDescription} />;
  }

  function run(work: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    startTransition(async () => {
      const result = await work();
      if (result.ok) {
        toast.success(success);
        router.refresh();
      } else {
        toast.error(result.error ?? "Something went wrong");
      }
    });
  }

  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card" data-testid="task-list">
      {tasks.map((task) => {
        const overdue = !task.is_done && task.due_date !== null && task.due_date < today;
        const dueToday = !task.is_done && task.due_date === today;

        return (
          <li key={task.id} className="flex items-center gap-3 px-4 py-3">
            <Checkbox
              checked={task.is_done}
              disabled={pending}
              aria-label={`Mark "${task.title}" ${task.is_done ? "not done" : "done"}`}
              onCheckedChange={(checked) =>
                run(() => toggleTask(task.id, checked === true), checked ? "Done" : "Reopened")
              }
            />

            <div className="min-w-0 flex-1">
              <p className={cn("text-sm", task.is_done && "text-muted-foreground line-through")}>
                {task.title}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className={cn(overdue && "text-destructive", dueToday && "text-amber-600")}>
                  <Time value={task.due_date} mode="relative-day" />
                </span>
                {showLead && task.lead_id ? (
                  <Link href={`/leads/${task.lead_id}`} className="hover:underline">
                    {task.lead?.full_name ?? "View lead"}
                  </Link>
                ) : null}
              </div>
            </div>

            {overdue ? <Badge variant="destructive">Overdue</Badge> : null}
            {dueToday ? <Badge variant="warning">Today</Badge> : null}

            {!task.is_done ? (
              <select
                aria-label="Snooze"
                defaultValue=""
                disabled={pending}
                onChange={(event) => {
                  const days = Number(event.target.value);
                  if (!days) return;
                  run(() => snoozeTask(task.id, days), `Snoozed ${days} day(s)`);
                  event.target.value = "";
                }}
                className="h-8 rounded-md border border-input bg-card px-2 text-xs"
              >
                <option value="">Snooze…</option>
                <option value="1">Tomorrow</option>
                <option value="3">In 3 days</option>
                <option value="7">Next week</option>
              </select>
            ) : null}

            <Button
              size="icon"
              variant="ghost"
              disabled={pending}
              aria-label={`Delete "${task.title}"`}
              onClick={() => run(() => deleteTask(task.id), "Task deleted")}
            >
              <Trash2 className="text-destructive" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
