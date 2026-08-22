/**
 * Reads a required environment variable, failing with a message that names it.
 *
 * Without this, a missing NEXT_PUBLIC_SUPABASE_URL surfaces as Supabase's
 * "supabaseUrl is required" thrown from inside middleware — which Vercel
 * reports only as MIDDLEWARE_INVOCATION_FAILED, a 500 on every route with no
 * indication of the cause.
 */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. ` +
        `Set it in your .env.local for local development, or in Vercel under ` +
        `Settings → Environment Variables, then redeploy.`,
    );
  }
  return value;
}

export const SUPABASE_URL = () => requiredEnv("NEXT_PUBLIC_SUPABASE_URL");
export const SUPABASE_ANON_KEY = () => requiredEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
