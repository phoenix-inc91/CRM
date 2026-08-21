import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { PipelineBoard } from "@/components/leads/pipeline-board";
import { NewLeadDialog } from "@/components/leads/new-lead-dialog";
import type { Lead } from "@/lib/types";

export const metadata = { title: "Pipeline · Lead CRM" };

export default async function PipelinePage() {
  await requireSession();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("leads")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pipeline</h1>
          <p className="text-sm text-muted-foreground">
            Drag a card to move a lead through the stages.
          </p>
        </div>
        <NewLeadDialog />
      </div>

      <PipelineBoard leads={(data ?? []) as Lead[]} />
    </div>
  );
}
