import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TaskList } from "@/components/leads/task-list";
import { NewTaskForm } from "@/components/leads/new-task-form";
import { todayISO } from "@/lib/utils";

export const metadata = { title: "Follow-ups · Lead CRM" };

type Row = {
  id: string;
  title: string;
  due_date: string | null;
  is_done: boolean;
  lead_id: string | null;
  lead: { full_name: string } | { full_name: string }[] | null;
};

function flatten(rows: Row[]) {
  return rows.map((row) => ({
    ...row,
    lead: Array.isArray(row.lead) ? (row.lead[0] ?? null) : row.lead,
  }));
}

export default async function TasksPage() {
  await requireSession();
  const supabase = await createClient();
  const today = todayISO();

  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, due_date, is_done, lead_id, lead:leads(full_name)")
    .order("is_done", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .limit(300);
  if (error) throw new Error(error.message);

  const tasks = flatten((data ?? []) as Row[]);
  const overdue = tasks.filter((t) => !t.is_done && t.due_date !== null && t.due_date < today);
  const dueToday = tasks.filter((t) => !t.is_done && t.due_date === today);
  const upcoming = tasks.filter(
    (t) => !t.is_done && (t.due_date === null || t.due_date > today),
  );
  const done = tasks.filter((t) => t.is_done);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Follow-ups</h1>
        <p className="text-sm text-muted-foreground">
          {overdue.length} overdue · {dueToday.length} due today · {upcoming.length} upcoming
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add a follow-up</CardTitle>
        </CardHeader>
        <CardContent>
          <NewTaskForm />
        </CardContent>
      </Card>

      <Section title="Overdue" tasks={overdue} empty="Nothing overdue." />
      <Section title="Due today" tasks={dueToday} empty="Nothing due today." />
      <Section title="Upcoming" tasks={upcoming} empty="No upcoming follow-ups." />
      <Section title="Completed" tasks={done} empty="Nothing completed yet." />
    </div>
  );
}

function Section({
  title,
  tasks,
  empty,
}: {
  title: string;
  tasks: React.ComponentProps<typeof TaskList>["tasks"];
  empty: string;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">{title}</h2>
      <TaskList tasks={tasks} emptyTitle={empty} emptyDescription="" />
    </section>
  );
}
