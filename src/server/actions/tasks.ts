"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { fieldErrors, taskSchema } from "@/lib/validation";
import { fail, ok, type ActionResult } from "./result";

export async function createTask(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession();
  const raw = Object.fromEntries(formData);
  const parsed = taskSchema.safeParse({
    ...raw,
    lead_id: raw.lead_id ? String(raw.lead_id) : null,
  });
  if (!parsed.success) return fail("Check the task", fieldErrors(parsed.error));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      org_id: session.orgId,
      owner_id: session.userId,
      lead_id: parsed.data.lead_id ?? null,
      title: parsed.data.title,
      due_date: parsed.data.due_date ?? null,
    })
    .select("id")
    .single();

  if (error) return fail(error.message);

  if (parsed.data.lead_id) {
    await supabase.from("activities").insert({
      org_id: session.orgId,
      lead_id: parsed.data.lead_id,
      type: "task",
      content: `Follow-up scheduled: ${parsed.data.title}`,
      metadata: { due_date: parsed.data.due_date ?? null },
      created_by: session.userId,
    });
    revalidatePath(`/leads/${parsed.data.lead_id}`);
  }

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  return ok({ id: data.id });
}

export async function toggleTask(id: string, isDone: boolean): Promise<ActionResult<undefined>> {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({ is_done: isDone, completed_at: isDone ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return fail(error.message);

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  return ok(undefined);
}

/** Moves a task's due date by a number of days from today. */
export async function snoozeTask(id: string, days: number): Promise<ActionResult<undefined>> {
  await requireSession();
  const due = new Date();
  due.setDate(due.getDate() + days);

  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({ due_date: due.toISOString().slice(0, 10) })
    .eq("id", id);
  if (error) return fail(error.message);

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  return ok(undefined);
}

export async function setTaskDueDate(id: string, dueDate: string | null): Promise<ActionResult<undefined>> {
  await requireSession();
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return fail("Use YYYY-MM-DD");

  const supabase = await createClient();
  const { error } = await supabase.from("tasks").update({ due_date: dueDate }).eq("id", id);
  if (error) return fail(error.message);

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  return ok(undefined);
}

export async function deleteTask(id: string): Promise<ActionResult<undefined>> {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) return fail(error.message);

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  return ok(undefined);
}
