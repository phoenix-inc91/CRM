import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Resend delivery event -> our `emails.status` value. */
const STATUS_BY_EVENT: Record<string, string> = {
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.delivery_delayed": "queued",
  "email.bounced": "bounced",
  "email.complained": "bounced",
  "email.failed": "failed",
};

/**
 * POST /api/webhooks/resend — keeps delivery status on the timeline current.
 * Point a Resend webhook at this URL and set RESEND_WEBHOOK_SECRET to the
 * signing secret shown in the Resend dashboard.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (secret) {
    const provided =
      request.headers.get("x-resend-secret") ?? request.headers.get("svix-signature") ?? "";
    if (!provided.includes(secret)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  let payload: { type?: string; data?: { email_id?: string } };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Body must be valid JSON" }, { status: 400 });
  }

  const status = STATUS_BY_EVENT[payload.type ?? ""];
  const providerId = payload.data?.email_id;
  if (!status || !providerId) {
    return NextResponse.json({ ignored: true }, { status: 202 });
  }

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("emails")
    .update({ status })
    .eq("provider_id", providerId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ updated: true, status }, { status: 200 });
}
