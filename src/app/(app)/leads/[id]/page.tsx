import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, Globe, Mail, MapPin, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/supabase/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge, TagList } from "@/components/leads/status-badge";
import { LeadProfile } from "@/components/leads/lead-profile";
import { ActivityTimeline } from "@/components/leads/activity-timeline";
import { QuickActions } from "@/components/leads/quick-actions";
import { EmailPanel } from "@/components/leads/email-panel";
import { AttachmentsPanel } from "@/components/leads/attachments-panel";
import { TaskList } from "@/components/leads/task-list";
import { DeleteLeadButton } from "@/components/leads/delete-lead-button";
import { SOURCE_LABELS, type Activity, type Attachment, type EmailRecord, type EmailTemplate, type Lead } from "@/lib/types";
import { Time } from "@/components/ui/time";

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const supabase = await createClient();

  const { data: lead } = await supabase.from("leads").select("*").eq("id", id).maybeSingle();
  if (!lead) notFound();

  const [activities, emails, tasks, attachments, templates] = await Promise.all([
    supabase.from("activities").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
    supabase.from("emails").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
    supabase.from("tasks").select("id, title, due_date, is_done, lead_id").eq("lead_id", id).order("due_date", { ascending: true }),
    supabase.from("attachments").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
    supabase.from("email_templates").select("id, name, subject, body").order("name"),
  ]);

  const typedLead = lead as Lead;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
            <Link href="/leads">
              <ArrowLeft /> All leads
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{typedLead.full_name}</h1>
            <StatusBadge status={typedLead.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {[typedLead.job_title, typedLead.company].filter(Boolean).join(" at ") || "No company on file"}
            {" · "}
            {SOURCE_LABELS[typedLead.source]} · added <Time value={typedLead.created_at} />
          </p>
        </div>
        <DeleteLeadButton id={typedLead.id} name={typedLead.full_name} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Log activity</CardTitle>
            </CardHeader>
            <CardContent>
              <QuickActions leadId={typedLead.id} />
            </CardContent>
          </Card>

          <Tabs defaultValue="timeline">
            <TabsList>
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
              <TabsTrigger value="email">Send email</TabsTrigger>
              <TabsTrigger value="files">Files</TabsTrigger>
              <TabsTrigger value="tasks">Follow-ups</TabsTrigger>
            </TabsList>

            <TabsContent value="timeline">
              <ActivityTimeline
                activities={(activities.data ?? []) as Activity[]}
                emails={(emails.data ?? []) as EmailRecord[]}
              />
            </TabsContent>

            <TabsContent value="email">
              <Card>
                <CardContent className="pt-5">
                  <EmailPanel
                    lead={typedLead}
                    templates={(templates.data ?? []) as EmailTemplate[]}
                    senderName={session.fullName ?? session.email}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="files">
              <Card>
                <CardContent className="pt-5">
                  <AttachmentsPanel
                    leadId={typedLead.id}
                    attachments={(attachments.data ?? []) as Attachment[]}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="tasks">
              <TaskList
                tasks={tasks.data ?? []}
                showLead={false}
                emptyTitle="No follow-ups for this lead"
                emptyDescription="Use the Follow-up tab above to schedule one."
              />
            </TabsContent>
          </Tabs>
        </div>

        <aside className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Contact</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <ContactRow icon={<Mail className="size-4" />} value={typedLead.email} href={typedLead.email ? `mailto:${typedLead.email}` : undefined} />
              <ContactRow icon={<Phone className="size-4" />} value={typedLead.phone} href={typedLead.phone ? `tel:${typedLead.phone}` : undefined} />
              <ContactRow icon={<Building2 className="size-4" />} value={typedLead.company} />
              <ContactRow icon={<Globe className="size-4" />} value={typedLead.website} href={typedLead.website ?? undefined} />
              <ContactRow icon={<MapPin className="size-4" />} value={typedLead.location} />
              <div className="pt-2">
                <TagList tags={typedLead.tags} max={8} />
              </div>
              <p className="pt-2 text-xs text-muted-foreground">
                Last contacted <Time value={typedLead.last_contacted_at} />
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Details</CardTitle>
            </CardHeader>
            <CardContent>
              <LeadProfile lead={typedLead} />
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function ContactRow({
  icon,
  value,
  href,
}: {
  icon: React.ReactNode;
  value: string | null;
  href?: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-muted-foreground">{icon}</span>
      {value ? (
        href ? (
          <a href={href} className="truncate hover:underline" target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
            {value}
          </a>
        ) : (
          <span className="truncate">{value}</span>
        )
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </div>
  );
}
