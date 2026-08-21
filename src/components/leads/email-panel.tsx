"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { renderTemplate, varsForLead } from "@/lib/templates";
import type { EmailTemplate, Lead } from "@/lib/types";
import { sendLeadEmail } from "@/server/actions/emails";

export function EmailPanel({
  lead,
  templates,
  senderName,
}: {
  lead: Lead;
  templates: EmailTemplate[];
  senderName: string | null;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [state, action, pending] = useActionState(sendLeadEmail, null);

  const vars = useMemo(() => varsForLead(lead, senderName), [lead, senderName]);

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.data.simulated ? "Email logged (no RESEND_API_KEY set)" : "Email sent");
      setSubject("");
      setBody("");
      router.refresh();
    } else if (state && !state.ok) {
      toast.error(state.error);
    }
  }, [state, router]);

  function applyTemplate(id: string) {
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    // Preview the substitution immediately; the server renders again on send.
    setSubject(renderTemplate(template.subject, vars));
    setBody(renderTemplate(template.body, vars));
  }

  if (!lead.email) {
    return (
      <p className="text-sm text-muted-foreground">
        Add an email address to this lead before sending anything.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-3" data-testid="email-form">
      <input type="hidden" name="lead_id" value={lead.id} />
      <input type="hidden" name="to" value={lead.email} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>To</Label>
          <Input value={lead.email} readOnly className="bg-muted" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="template">Template</Label>
          <select
            id="template"
            defaultValue=""
            onChange={(event) => applyTemplate(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm"
            data-testid="template-select"
          >
            <option value="">Start from blank</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="subject">Subject</Label>
        <Input
          id="subject"
          name="subject"
          required
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          placeholder="Quick question about {{company}}"
          data-testid="email-subject"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="body">Message</Label>
        <Textarea
          id="body"
          name="body"
          required
          rows={8}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={"Hi {{first_name}},\n\n…"}
          data-testid="email-body"
        />
        <p className="text-xs text-muted-foreground">
          Variables: {"{{first_name}} {{last_name}} {{full_name}} {{company}} {{job_title}} {{sender_name}}"}
        </p>
      </div>

      <Button type="submit" disabled={pending} data-testid="email-send">
        <Send /> {pending ? "Sending…" : "Send email"}
      </Button>
    </form>
  );
}
