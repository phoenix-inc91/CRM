"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { notifyStatusChange } from "@/lib/outbound";
import {
  bulkActionSchema,
  fieldErrors,
  leadCreateSchema,
  leadUpdateSchema,
} from "@/lib/validation";
import type { LeadStatus } from "@/lib/types";
import { fail, ok, type ActionResult } from "./result";

/** Postgres unique-violation — our (org_id, lower(email)) dedup index. */
const UNIQUE_VIOLATION = "23505";

export async function createLead(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession();
  const parsed = leadCreateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Check the highlighted fields", fieldErrors(parsed.error));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .insert({ ...parsed.data, org_id: session.orgId, owner_id: session.userId })
    .select("id")
    .single();

  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      return fail("A lead with that email already exists", { email: "Already in your CRM" });
    }
    return fail(error.message);
  }

  revalidatePath("/leads");
  revalidatePath("/dashboard");
  return ok({ id: data.id });
}

export async function updateLead(input: Record<string, unknown>): Promise<ActionResult<undefined>> {
  await requireSession();
  const parsed = leadUpdateSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid update", fieldErrors(parsed.error));

  const { id, ...patch } = parsed.data;
  if (Object.keys(patch).length === 0) return ok(undefined);

  const supabase = await createClient();

  // Read the old status first so the outbound automation payload can report
  // both sides of the transition.
  let previousStatus: LeadStatus | null = null;
  let leadName = "";
  if (patch.status) {
    const { data: existing } = await supabase
      .from("leads")
      .select("status, full_name")
      .eq("id", id)
      .single();
    previousStatus = (existing?.status as LeadStatus) ?? null;
    leadName = existing?.full_name ?? "";
  }

  const { error } = await supabase.from("leads").update(patch).eq("id", id);
  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      return fail("Another lead already uses that email", { email: "Already in your CRM" });
    }
    return fail(error.message);
  }

  if (patch.status && previousStatus && patch.status !== previousStatus) {
    await notifyStatusChange({
      lead_id: id,
      lead_name: leadName,
      old_status: previousStatus,
      new_status: patch.status,
    });
  }

  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
  revalidatePath("/pipeline");
  revalidatePath("/dashboard");
  return ok(undefined);
}

export async function updateLeadStatus(
  id: string,
  status: LeadStatus,
): Promise<ActionResult<undefined>> {
  return updateLead({ id, status });
}

export async function deleteLead(id: string): Promise<ActionResult<undefined>> {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("leads").delete().eq("id", id);
  if (error) return fail(error.message);

  revalidatePath("/leads");
  revalidatePath("/dashboard");
  return ok(undefined);
}

export async function bulkLeadAction(input: unknown): Promise<ActionResult<{ affected: number }>> {
  await requireSession();
  const parsed = bulkActionSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid bulk action", fieldErrors(parsed.error));

  const { ids, action, status, priority, tag } = parsed.data;
  const supabase = await createClient();

  if (action === "delete") {
    const { error } = await supabase.from("leads").delete().in("id", ids);
    if (error) return fail(error.message);
  } else if (action === "status") {
    if (!status) return fail("Pick a status");
    // Updated one at a time so each row fires the status-change automation.
    for (const id of ids) {
      const result = await updateLead({ id, status });
      if (!result.ok) return result;
    }
  } else if (action === "priority") {
    if (!priority) return fail("Pick a priority");
    const { error } = await supabase.from("leads").update({ priority }).in("id", ids);
    if (error) return fail(error.message);
  } else if (action === "tag") {
    if (!tag) return fail("Type a tag first");
    const { data: rows, error: readError } = await supabase
      .from("leads")
      .select("id, tags")
      .in("id", ids);
    if (readError) return fail(readError.message);

    for (const row of rows ?? []) {
      const tags: string[] = row.tags ?? [];
      if (tags.includes(tag)) continue;
      const { error } = await supabase
        .from("leads")
        .update({ tags: [...tags, tag] })
        .eq("id", row.id);
      if (error) return fail(error.message);
    }
  }

  revalidatePath("/leads");
  revalidatePath("/pipeline");
  revalidatePath("/dashboard");
  return ok({ affected: ids.length });
}
