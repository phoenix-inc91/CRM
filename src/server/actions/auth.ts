"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { emailSchema } from "@/lib/validation";
import { signupsEnabled } from "@/lib/auth-config";
import { fail, ok, type ActionResult } from "./result";

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

export async function signInWithPassword(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ redirectTo: string }>> {
  const email = emailSchema.safeParse(formData.get("email"));
  const password = String(formData.get("password") ?? "");

  if (!email.success) return fail("Enter a valid email address");
  if (password.length < 6) return fail("Password must be at least 6 characters");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.data,
    password,
  });
  if (error) return fail(error.message);

  revalidatePath("/", "layout");
  return ok({ redirectTo: String(formData.get("next") || "/dashboard") });
}

export async function signUpWithPassword(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const email = emailSchema.safeParse(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();

  if (!signupsEnabled()) return fail("Signups are disabled on this instance");
  if (!email.success) return fail("Enter a valid email address");
  if (password.length < 6) return fail("Password must be at least 6 characters");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: email.data,
    password,
    options: {
      data: { full_name: fullName || null },
      emailRedirectTo: `${siteUrl()}/auth/callback`,
    },
  });
  if (error) return fail(error.message);

  revalidatePath("/", "layout");
  return ok({ needsConfirmation: !data.session });
}

export async function sendMagicLink(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<undefined>> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return fail("Enter a valid email address");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: {
      emailRedirectTo: `${siteUrl()}/auth/callback`,
      // Magic links sign existing users in; they must never be a back door
      // for creating an account. This defaults to true, which would let
      // anyone register themselves even with the signup form hidden.
      shouldCreateUser: false,
    },
  });
  if (error) return fail(error.message);

  return ok(undefined);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
