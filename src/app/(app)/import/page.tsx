import { requireSession } from "@/lib/supabase/session";
import { ImportWizard } from "@/components/leads/import-wizard";

export const metadata = { title: "Import leads · Lead CRM" };

export default async function ImportPage() {
  await requireSession();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Import leads</h1>
        <p className="text-sm text-muted-foreground">
          Paste a messy list or drop in a CSV. Columns are auto-detected and duplicates are flagged
          before anything is written.
        </p>
      </div>

      <ImportWizard />
    </div>
  );
}
