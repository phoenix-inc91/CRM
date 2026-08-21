import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { toCsv } from "@/lib/csv";

export const dynamic = "force-dynamic";

const COLUMNS = [
  "full_name",
  "email",
  "company",
  "job_title",
  "phone",
  "website",
  "location",
  "status",
  "priority",
  "source",
  "tags",
  "notes",
  "created_at",
  "last_contacted_at",
];

/** GET /api/leads/export?ids=a,b,c — omit `ids` to export everything visible. */
export async function GET(request: NextRequest) {
  await requireSession();
  const supabase = await createClient();

  const idsParam = request.nextUrl.searchParams.get("ids");
  let query = supabase.from("leads").select(COLUMNS.join(",")).order("created_at", { ascending: false });

  if (idsParam) {
    const ids = idsParam.split(",").map((id) => id.trim()).filter(Boolean);
    if (ids.length === 0) return NextResponse.json({ error: "No ids given" }, { status: 400 });
    query = query.in("id", ids);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const csv = toCsv((data ?? []) as unknown as Record<string, unknown>[], COLUMNS);
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="leads-${stamp}.csv"`,
    },
  });
}
