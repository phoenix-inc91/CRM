import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fieldErrors, inboundLeadSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Length-independent comparison so the secret cannot be probed by timing. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * POST /api/leads/inbound
 * Ingest point for n8n, website forms and anything else that can send JSON.
 * Authenticated by a shared secret in the `x-webhook-secret` header.
 */
export async function POST(request: NextRequest) {
  const expected = process.env.WEBHOOK_SECRET;
  if (!expected) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  const provided = request.headers.get("x-webhook-secret") ?? "";
  if (!safeEqual(provided, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Body must be valid JSON" }, { status: 400 });
  }

  const parsed = inboundLeadSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fields: fieldErrors(parsed.error) },
      { status: 400 },
    );
  }

  const { name, full_name, org_id, ...rest } = parsed.data;
  const supabase = createAdminClient();

  // Resolve the destination org. A single-workspace install needs no org_id
  // in the payload; multi-org installs must say which one.
  let targetOrg = org_id ?? null;
  if (!targetOrg) {
    const { data: orgs, error: orgError } = await supabase
      .from("organizations")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(2);
    if (orgError) {
      return NextResponse.json({ error: orgError.message }, { status: 500 });
    }
    if (!orgs || orgs.length === 0) {
      return NextResponse.json({ error: "No organization exists yet" }, { status: 409 });
    }
    if (orgs.length > 1) {
      return NextResponse.json(
        { error: "Multiple organizations exist — include org_id in the payload" },
        { status: 409 },
      );
    }
    targetOrg = orgs[0].id;
  }

  const { data: owner, error: ownerError } = await supabase
    .from("profiles")
    .select("id")
    .eq("org_id", targetOrg)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (ownerError) return NextResponse.json({ error: ownerError.message }, { status: 500 });
  if (!owner) return NextResponse.json({ error: "That organization has no users" }, { status: 409 });

  const resolvedName = full_name ?? name ?? rest.email?.split("@")[0] ?? "Unknown";

  const { data, error } = await supabase
    .from("leads")
    .insert({
      ...rest,
      tags: rest.tags ?? [],
      full_name: resolvedName,
      org_id: targetOrg,
      owner_id: owner.id,
    })
    .select("id, full_name, email, status")
    .single();

  if (error) {
    // 23505 = our (org_id, email) dedup constraint. Report the existing lead
    // rather than failing the automation outright.
    if (error.code === "23505") {
      const { data: existing } = await supabase
        .from("leads")
        .select("id")
        .eq("org_id", targetOrg)
        .eq("email", rest.email ?? "")
        .maybeSingle();
      return NextResponse.json(
        { error: "Lead already exists", duplicate: true, id: existing?.id ?? null },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await supabase.from("activities").insert({
    org_id: targetOrg,
    lead_id: data.id,
    type: "note",
    content: `Lead captured via ${rest.source}`,
    metadata: { source: rest.source },
  });

  return NextResponse.json({ id: data.id, lead: data }, { status: 201 });
}

export async function GET() {
  return NextResponse.json(
    {
      endpoint: "/api/leads/inbound",
      method: "POST",
      headers: { "x-webhook-secret": "<WEBHOOK_SECRET>", "content-type": "application/json" },
      body: {
        full_name: "Ada Lovelace",
        email: "ada@example.com",
        company: "Analytical Engines",
        phone: "+1 555 0100",
        source: "inbound_form",
        notes: "Downloaded the pricing PDF",
      },
    },
    { status: 200 },
  );
}
