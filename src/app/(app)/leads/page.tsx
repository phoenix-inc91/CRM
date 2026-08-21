import Link from "next/link";
import { Download, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { Button } from "@/components/ui/button";
import { LeadsFilters } from "@/components/leads/leads-filters";
import { LeadsTable } from "@/components/leads/leads-table";
import { NewLeadDialog } from "@/components/leads/new-lead-dialog";
import type { Lead } from "@/lib/types";

export const metadata = { title: "Leads · Lead CRM" };

const SORT_COLUMNS = new Set([
  "full_name",
  "company",
  "status",
  "priority",
  "last_contacted_at",
  "created_at",
]);

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireSession();
  const params = await searchParams;
  const supabase = await createClient();

  const q = single(params.q)?.trim() ?? "";
  const status = single(params.status);
  const source = single(params.source);
  const tag = single(params.tag);
  const sortParam = single(params.sort) ?? "created_at";
  const sort = SORT_COLUMNS.has(sortParam) ? sortParam : "created_at";
  const ascending = single(params.dir) === "asc";

  let query = supabase.from("leads").select("*").order(sort, { ascending, nullsFirst: false });

  if (q) {
    // PostgREST `or` takes a comma-joined filter string; strip the characters
    // that would break out of it.
    const safe = q.replace(/[%,()]/g, "");
    query = query.or(`full_name.ilike.%${safe}%,company.ilike.%${safe}%,email.ilike.%${safe}%`);
  }
  if (status) query = query.eq("status", status);
  if (source) query = query.eq("source", source);
  if (tag) query = query.contains("tags", [tag]);

  const { data, error } = await query.limit(500);
  if (error) throw new Error(error.message);

  const leads = (data ?? []) as Lead[];

  // Tag filter options come from the whole org, not the filtered page, so the
  // dropdown does not shrink as you filter.
  const { data: tagRows } = await supabase.from("leads").select("tags").limit(1000);
  const allTags = Array.from(
    new Set((tagRows ?? []).flatMap((row: { tags: string[] | null }) => row.tags ?? [])),
  ).sort();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Leads</h1>
          <p className="text-sm text-muted-foreground">
            {leads.length} lead{leads.length === 1 ? "" : "s"} shown
            {leads.length === 500 ? " (first 500)" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <a href="/api/leads/export">
              <Download /> Export CSV
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/import">
              <Upload /> Import
            </Link>
          </Button>
          <NewLeadDialog defaultOpen={single(params.new) === "1"} />
        </div>
      </div>

      <LeadsFilters tags={allTags} />
      <LeadsTable leads={leads} />
    </div>
  );
}
