import { createClient } from "@supabase/supabase-js";
import { requiredEnv, SUPABASE_URL } from "@/lib/env";

/**
 * Service-role client. Bypasses RLS — only ever use it in trusted server
 * paths that authenticate the caller some other way (the inbound webhook,
 * the Resend delivery webhook, the seed script).
 */
export function createAdminClient() {
  const key = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");

  return createClient(SUPABASE_URL(), key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
