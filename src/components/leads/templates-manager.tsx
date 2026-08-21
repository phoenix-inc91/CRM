"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import type { EmailTemplate } from "@/lib/types";
import { deleteTemplate, saveTemplate } from "@/server/actions/emails";

export function TemplatesManager({ templates }: { templates: EmailTemplate[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [state, action, saving] = useActionState(saveTemplate, null);

  useEffect(() => {
    if (state?.ok) {
      toast.success("Template saved");
      formRef.current?.reset();
      router.refresh();
    } else if (state && !state.ok) {
      toast.error(state.error);
    }
  }, [state, router]);

  return (
    <div className="space-y-6">
      <ul className="space-y-3">
        {templates.map((template) => (
          <li key={template.id} className="rounded-lg border border-border p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{template.name}</p>
                <p className="text-sm text-muted-foreground">{template.subject}</p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                disabled={pending}
                aria-label={`Delete ${template.name}`}
                onClick={() => {
                  if (!confirm(`Delete the "${template.name}" template?`)) return;
                  startTransition(async () => {
                    const result = await deleteTemplate(template.id);
                    if (result.ok) {
                      toast.success("Deleted");
                      router.refresh();
                    } else {
                      toast.error(result.error);
                    }
                  });
                }}
              >
                <Trash2 className="text-destructive" />
              </Button>
            </div>
            <pre className="mt-3 whitespace-pre-wrap rounded-md bg-muted p-3 text-xs text-muted-foreground">
              {template.body}
            </pre>
          </li>
        ))}
        {templates.length === 0 ? (
          <li className="text-sm text-muted-foreground">No templates yet — add one below.</li>
        ) : null}
      </ul>

      <Separator />

      <form ref={formRef} action={action} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="template-name">Name</Label>
            <Input id="template-name" name="name" required placeholder="Re-engage cold lead" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="template-subject">Subject</Label>
            <Input
              id="template-subject"
              name="subject"
              required
              placeholder="Still worth a chat, {{first_name}}?"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="template-body">Body</Label>
          <Textarea
            id="template-body"
            name="body"
            required
            rows={6}
            placeholder={"Hi {{first_name}},\n\n…\n\n{{sender_name}}"}
          />
        </div>
        <Button type="submit" disabled={saving}>
          <Plus /> {saving ? "Saving…" : "Add template"}
        </Button>
      </form>
    </div>
  );
}
