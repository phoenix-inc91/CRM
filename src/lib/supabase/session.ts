import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SessionContext = {
  userId: string;
  orgId: string;
  email: string | null;
  fullName: string | null;
};

/** Returns the session context, or null when signed out. */
export async function getSession(): Promise<SessionContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("org_id, full_name, email")
    .eq("id", user.id)
    .single();

  if (!profile) return null;

  return {
    userId: user.id,
    orgId: profile.org_id,
    email: profile.email ?? user.email ?? null,
    fullName: profile.full_name ?? null,
  };
}

/** Same as getSession but redirects to /login instead of returning null. */
export async function requireSession(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}
