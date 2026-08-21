"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { fail, ok, type ActionResult } from "./result";

const BUCKET = "lead-attachments";
const MAX_BYTES = 10 * 1024 * 1024;

export async function uploadAttachment(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession();
  const leadId = String(formData.get("lead_id") ?? "");
  const file = formData.get("file");

  if (!leadId) return fail("Missing lead");
  if (!(file instanceof File) || file.size === 0) return fail("Pick a file first");
  if (file.size > MAX_BYTES) return fail("Files must be 10MB or smaller");

  const supabase = await createClient();
  // Path starts with the org id — that first segment is what the storage
  // RLS policies match on.
  const safeName = file.name.replace(/[^\w.\-]+/g, "_");
  const path = `${session.orgId}/${leadId}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (uploadError) return fail(uploadError.message);

  const { data, error } = await supabase
    .from("attachments")
    .insert({
      org_id: session.orgId,
      lead_id: leadId,
      storage_path: path,
      file_name: file.name,
      mime_type: file.type || null,
      size_bytes: file.size,
      uploaded_by: session.userId,
    })
    .select("id")
    .single();
  if (error) return fail(error.message);

  await supabase.from("activities").insert({
    org_id: session.orgId,
    lead_id: leadId,
    type: "attachment",
    content: `Uploaded ${file.name}`,
    metadata: { attachment_id: data.id },
    created_by: session.userId,
  });

  revalidatePath(`/leads/${leadId}`);
  return ok({ id: data.id });
}

/** Signed URLs expire quickly — the bucket itself stays private. */
export async function getAttachmentUrl(path: string): Promise<ActionResult<string>> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  if (error || !data) return fail(error?.message ?? "Could not sign that file");
  return ok(data.signedUrl);
}

export async function deleteAttachment(
  id: string,
  path: string,
  leadId: string,
): Promise<ActionResult<undefined>> {
  await requireSession();
  const supabase = await createClient();

  const { error: storageError } = await supabase.storage.from(BUCKET).remove([path]);
  if (storageError) return fail(storageError.message);

  const { error } = await supabase.from("attachments").delete().eq("id", id);
  if (error) return fail(error.message);

  revalidatePath(`/leads/${leadId}`);
  return ok(undefined);
}
