import { Resend } from "resend";

export type SendResult =
  | { ok: true; providerId: string | null; simulated: boolean }
  | { ok: false; error: string };

/**
 * Thin wrapper over Resend so route handlers and server actions have one
 * seam to mock in tests. With no RESEND_API_KEY set the send is simulated,
 * which keeps local development and e2e runs from needing a real provider.
 */
export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
  from?: string;
  replyTo?: string;
}): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = params.from ?? process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";

  if (!apiKey) {
    console.warn("[mailer] RESEND_API_KEY not set — simulating send to", params.to);
    return { ok: true, providerId: null, simulated: true };
  }

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      replyTo: params.replyTo,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, providerId: data?.id ?? null, simulated: false };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Unknown send error" };
  }
}
