"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { activitySchema, fieldErrors } from "@/lib/validation";
import { fail, ok, type ActionResult } from "./result";

export async function addActivity(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession();
  const parsed = activitySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Check the note", fieldErrors(parsed.error));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("activities")
    .insert({
      org_id: session.orgId,
      lead_id: parsed.data.lead_id,
      type: parsed.data.type,
      content: parsed.data.content,
      created_by: session.userId,
    })
    .select("id")
    .single();

  if (error) return fail(error.message);

  // Logging a call, meeting or email is also a touch — keep the "last
  // contacted" column honest so stale leads surface on the dashboard.
  if (["call", "meeting", "email"].includes(parsed.data.type)) {
    await supabase
      .from("leads")
      .update({ last_contacted_at: new Date().toISOString() })
      .eq("id", parsed.data.lead_id);
  }

  revalidatePath(`/leads/${parsed.data.lead_id}`);
  revalidatePath("/leads");
  return ok({ id: data.id });
}

export async function deleteActivity(
  id: string,
  leadId: string,
): Promise<ActionResult<undefined>> {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("activities").delete().eq("id", id);
  if (error) return fail(error.message);

  revalidatePath(`/leads/${leadId}`);
  return ok(undefined);
}
