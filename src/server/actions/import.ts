"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { fieldErrors, importCommitSchema } from "@/lib/validation";
import { normalizeEmail } from "@/lib/csv";
import { fail, ok, type ActionResult } from "./result";

/**
 * Looks up which of the supplied emails already exist in the caller's org.
 * Used by the import wizard to flag duplicates before anything is written.
 */
export async function findExistingEmails(emails: string[]): Promise<ActionResult<string[]>> {
  await requireSession();
  const normalized = Array.from(
    new Set(emails.map((e) => normalizeEmail(e)).filter((e): e is string => Boolean(e))),
  );
  if (normalized.length === 0) return ok([]);

  const supabase = await createClient();
  const found: string[] = [];

  // Chunked so a large paste does not blow past the URL length limit.
  for (let i = 0; i < normalized.length; i += 200) {
    const chunk = normalized.slice(i, i + 200);
    const { data, error } = await supabase.from("leads").select("email").in("email", chunk);
    if (error) return fail(error.message);
    for (const row of data ?? []) {
      const email = normalizeEmail(row.email);
      if (email) found.push(email);
    }
  }

  return ok(found);
}

export async function commitImport(
  input: unknown,
): Promise<ActionResult<{ batchId: string; inserted: number; skipped: number }>> {
  const session = await requireSession();
  const parsed = importCommitSchema.safeParse(input);
  if (!parsed.success) return fail("Import payload rejected", fieldErrors(parsed.error));

  const { leads, status, priority, extra_tags, source_filename } = parsed.data;
  const supabase = await createClient();

  const { data: batch, error: batchError } = await supabase
    .from("import_batches")
    .insert({
      org_id: session.orgId,
      owner_id: session.userId,
      source_filename: source_filename ?? "pasted-text",
      row_count: leads.length,
    })
    .select("id")
    .single();
  if (batchError || !batch) return fail(batchError?.message ?? "Could not open an import batch");

  const rows = leads.map((lead) => ({
    org_id: session.orgId,
    owner_id: session.userId,
    full_name: lead.full_name,
    email: lead.email ?? null,
    company: lead.company ?? null,
    job_title: lead.job_title ?? null,
    phone: lead.phone ?? null,
    website: lead.website ?? null,
    location: lead.location ?? null,
    notes: lead.notes ?? null,
    tags: Array.from(new Set([...(lead.tags ?? []), ...extra_tags])),
    status,
    priority,
    source: "csv_import" as const,
    import_batch_id: batch.id,
  }));

  let inserted = 0;
  // Chunked inserts with ignoreDuplicates so one colliding email cannot
  // abort the whole batch.
  for (let i = 0; i < rows.length; i += 250) {
    const chunk = rows.slice(i, i + 250);
    const { data, error } = await supabase
      .from("leads")
      .upsert(chunk, { onConflict: "org_id,email", ignoreDuplicates: true })
      .select("id");
    if (error) return fail(error.message);
    inserted += data?.length ?? 0;
  }

  const skipped = rows.length - inserted;
  await supabase
    .from("import_batches")
    .update({ inserted_count: inserted, skipped_count: skipped })
    .eq("id", batch.id);

  revalidatePath("/leads");
  revalidatePath("/dashboard");
  return ok({ batchId: batch.id, inserted, skipped });
}
