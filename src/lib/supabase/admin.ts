import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client. Bypasses RLS — only ever use it in trusted server
 * paths that authenticate the caller some other way (the inbound webhook,
 * the Resend delivery webhook, the seed script).
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
