import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TemplatesManager } from "@/components/leads/templates-manager";
import type { EmailTemplate } from "@/lib/types";

export const metadata = { title: "Email templates · Lead CRM" };

export default async function TemplatesPage() {
  await requireSession();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("email_templates")
    .select("id, name, subject, body")
    .order("name");
  if (error) throw new Error(error.message);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Email templates</h1>
        <p className="text-sm text-muted-foreground">
          Reusable emails with {"{{first_name}}"} style variables, available from every lead page.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Your templates</CardTitle>
        </CardHeader>
        <CardContent>
          <TemplatesManager templates={(data ?? []) as EmailTemplate[]} />
        </CardContent>
      </Card>
    </div>
  );
}
