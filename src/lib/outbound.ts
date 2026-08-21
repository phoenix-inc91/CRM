/**
 * Optional outbound automation hook. Fires a POST at AUTOMATION_WEBHOOK_URL
 * whenever a lead changes status, so n8n can react to CRM events (Slack ping,
 * spreadsheet row, etc.). Failures are logged and swallowed — automation must
 * never break a CRM write.
 */
export type StatusChangeEvent = {
  event: "lead.status_changed";
  lead_id: string;
  lead_name: string;
  old_status: string;
  new_status: string;
  changed_at: string;
};

export async function notifyStatusChange(event: Omit<StatusChangeEvent, "event" | "changed_at">) {
  const url = process.env.AUTOMATION_WEBHOOK_URL;
  if (!url) return { delivered: false, reason: "not_configured" as const };

  const payload: StatusChangeEvent = {
    event: "lead.status_changed",
    changed_at: new Date().toISOString(),
    ...event,
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    return { delivered: res.ok, reason: res.ok ? ("ok" as const) : (`http_${res.status}` as const) };
  } catch (error) {
    console.error("[automation] status webhook failed", error);
    return { delivered: false, reason: "error" as const };
  }
}
