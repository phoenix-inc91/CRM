import Link from "next/link";
import { ArrowRight, Flame, TrendingUp, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TaskList } from "@/components/leads/task-list";
import { StatusBadge } from "@/components/leads/status-badge";
import { NewLeadDialog } from "@/components/leads/new-lead-dialog";
import { PIPELINE_STAGES, STATUS_LABELS, type Lead, type LeadStatus } from "@/lib/types";
import { todayISO } from "@/lib/utils";
import { Time } from "@/components/ui/time";

export const metadata = { title: "Dashboard · Lead CRM" };

export default async function DashboardPage() {
  const session = await requireSession();
  const supabase = await createClient();

  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const today = todayISO();

  const [statusRows, recentRows, weekCount, dueTasks] = await Promise.all([
    supabase.from("leads").select("status"),
    supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(6),
    supabase.from("leads").select("id", { count: "exact", head: true }).gte("created_at", weekAgo),
    supabase
      .from("tasks")
      .select("id, title, due_date, is_done, lead_id, lead:leads(full_name)")
      .eq("is_done", false)
      .lte("due_date", today)
      .order("due_date", { ascending: true })
      .limit(10),
  ]);

  const statuses = (statusRows.data ?? []) as { status: LeadStatus }[];
  const total = statuses.length;
  const byStatus = PIPELINE_STAGES.reduce<Record<LeadStatus, number>>(
    (acc, stage) => {
      acc[stage] = statuses.filter((row) => row.status === stage).length;
      return acc;
    },
    {} as Record<LeadStatus, number>,
  );

  const won = byStatus.won ?? 0;
  const conversion = total > 0 ? Math.round((won / total) * 1000) / 10 : 0;
  const addedThisWeek = weekCount.count ?? 0;
  const openTasks = (dueTasks.data ?? []).map((task) => ({
    ...task,
    lead: Array.isArray(task.lead) ? (task.lead[0] ?? null) : task.lead,
  }));
  const maxStage = Math.max(1, ...PIPELINE_STAGES.map((stage) => byStatus[stage] ?? 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {session.fullName ? `Hi ${session.fullName.split(" ")[0]}` : "Dashboard"}
          </h1>
          <p className="text-sm text-muted-foreground">Where the pipeline stands right now.</p>
        </div>
        <NewLeadDialog />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total leads" value={total} icon={<Users className="size-4" />} />
        <Stat label="Added this week" value={addedThisWeek} icon={<TrendingUp className="size-4" />} />
        <Stat label="Won" value={won} icon={<Flame className="size-4" />} />
        <Stat label="Conversion rate" value={`${conversion}%`} hint="won ÷ total" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Funnel</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {PIPELINE_STAGES.map((stage) => {
              const count = byStatus[stage] ?? 0;
              return (
                <Link
                  key={stage}
                  href={`/leads?status=${stage}`}
                  className="block space-y-1 rounded-md px-1 py-0.5 transition hover:bg-accent/40"
                >
                  <div className="flex items-center justify-between text-sm">
                    <span>{STATUS_LABELS[stage]}</span>
                    <span className="tabular-nums text-muted-foreground">{count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary/70"
                      style={{ width: `${Math.round((count / maxStage) * 100)}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Due today &amp; overdue</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/tasks">
                All follow-ups <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <TaskList
              tasks={openTasks}
              emptyTitle="Nothing due"
              emptyDescription="No follow-ups are due today or overdue. Nice."
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base">Recently added</CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link href="/leads">
              All leads <ArrowRight />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {((recentRows.data ?? []) as Lead[]).map((lead) => (
            <Link
              key={lead.id}
              href={`/leads/${lead.id}`}
              className="flex items-center gap-3 py-2.5 transition hover:bg-accent/30"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{lead.full_name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {lead.company ?? lead.email ?? "No details"}
                </p>
              </div>
              <StatusBadge status={lead.status} />
              <span className="hidden text-xs text-muted-foreground sm:block">
                <Time value={lead.created_at} />
              </span>
            </Link>
          ))}
          {(recentRows.data ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No leads yet —{" "}
              <Link href="/import" className="underline">
                import a list
              </Link>{" "}
              to get going.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({
  label,
  value,
  icon,
  hint,
}: {
  label: string;
  value: number | string;
  icon?: React.ReactNode;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center justify-between text-muted-foreground">
          <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
          {icon}
        </div>
        <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}
