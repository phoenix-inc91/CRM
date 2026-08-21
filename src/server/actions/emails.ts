"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { sendEmail } from "@/lib/mailer";
import { fieldErrors, sendEmailSchema } from "@/lib/validation";
import { renderTemplate, varsForLead } from "@/lib/templates";
import { fail, ok, type ActionResult } from "./result";

export async function sendLeadEmail(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ id: string; simulated: boolean }>> {
  const session = await requireSession();
  const parsed = sendEmailSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Check the email", fieldErrors(parsed.error));

  const { lead_id, to, subject, body } = parsed.data;
  const supabase = await createClient();

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select("id, full_name, company, job_title, email")
    .eq("id", lead_id)
    .single();
  if (leadError || !lead) return fail("Lead not found");

  // Substitute again server-side: the composer may have been edited after the
  // template was picked, and we never want raw {{vars}} going out.
  const vars = varsForLead(lead, session.fullName ?? session.email);
  const finalSubject = renderTemplate(subject, vars);
  const finalBody = renderTemplate(body, vars);
  const from = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";

  const { data: draft, error: draftError } = await supabase
    .from("emails")
    .insert({
      org_id: session.orgId,
      lead_id,
      direction: "sent",
      subject: finalSubject,
      body: finalBody,
      to_address: to,
      from_address: from,
      status: "queued",
      created_by: session.userId,
    })
    .select("id")
    .single();
  if (draftError || !draft) return fail(draftError?.message ?? "Could not save the email");

  const result = await sendEmail({
    to,
    subject: finalSubject,
    text: finalBody,
    from,
    replyTo: session.email ?? undefined,
  });

  if (!result.ok) {
    await supabase
      .from("emails")
      .update({ status: "failed", error: result.error })
      .eq("id", draft.id);
    revalidatePath(`/leads/${lead_id}`);
    return fail(`Send failed: ${result.error}`);
  }

  const sentAt = new Date().toISOString();
  await supabase
    .from("emails")
    .update({ status: "sent", provider_id: result.providerId, sent_at: sentAt })
    .eq("id", draft.id);

  await supabase.from("activities").insert({
    org_id: session.orgId,
    lead_id,
    type: "email",
    content: `Email sent: ${finalSubject}`,
    metadata: { email_id: draft.id, to, simulated: result.simulated },
    created_by: session.userId,
  });

  await supabase.from("leads").update({ last_contacted_at: sentAt }).eq("id", lead_id);

  revalidatePath(`/leads/${lead_id}`);
  revalidatePath("/leads");
  return ok({ id: draft.id, simulated: result.simulated });
}

export async function saveTemplate(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession();
  const name = String(formData.get("name") ?? "").trim();
  const subject = String(formData.get("subject") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();

  if (!name || !subject || !body) return fail("Name, subject and body are all required");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("email_templates")
    .insert({ org_id: session.orgId, name, subject, body })
    .select("id")
    .single();
  if (error) return fail(error.message);

  revalidatePath("/templates");
  return ok({ id: data.id });
}

export async function deleteTemplate(id: string): Promise<ActionResult<undefined>> {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("email_templates").delete().eq("id", id);
  if (error) return fail(error.message);

  revalidatePath("/templates");
  return ok(undefined);
}
