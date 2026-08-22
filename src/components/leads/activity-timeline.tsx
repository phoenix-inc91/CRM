import {
  CalendarClock,
  FileUp,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  StickyNote,
} from "lucide-react";
import type { Activity, ActivityType, EmailRecord } from "@/lib/types";
import { Time } from "@/components/ui/time";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

const ICONS: Record<ActivityType, React.ComponentType<{ className?: string }>> = {
  note: StickyNote,
  call: Phone,
  email: Mail,
  meeting: MessageSquare,
  status_change: RefreshCw,
  task: CalendarClock,
  attachment: FileUp,
};

type TimelineEntry = {
  id: string;
  type: ActivityType;
  title: string;
  detail?: string | null;
  at: string;
  badge?: string;
};

/** Merges activities and emails into one chronological feed. */
export function buildTimeline(activities: Activity[], emails: EmailRecord[]): TimelineEntry[] {
  const fromActivities: TimelineEntry[] = activities.map((activity) => ({
    id: `activity-${activity.id}`,
    type: activity.type,
    title: labelFor(activity.type),
    detail: activity.content,
    at: activity.created_at,
  }));

  // Emails already logged as an activity would show twice, so the email row
  // itself is the one that carries delivery status.
  const fromEmails: TimelineEntry[] = emails.map((email) => ({
    id: `email-${email.id}`,
    type: "email",
    title: email.direction === "sent" ? `Email sent · ${email.subject ?? ""}` : `Email received · ${email.subject ?? ""}`,
    detail: email.body,
    at: email.sent_at ?? email.created_at,
    badge: email.status,
  }));

  return [...fromActivities.filter((entry) => entry.type !== "email"), ...fromEmails].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}

function labelFor(type: ActivityType) {
  switch (type) {
    case "note":
      return "Note";
    case "call":
      return "Call logged";
    case "meeting":
      return "Meeting";
    case "status_change":
      return "Status change";
    case "task":
      return "Follow-up";
    case "attachment":
      return "Attachment";
    default:
      return "Activity";
  }
}

export function ActivityTimeline({
  activities,
  emails,
}: {
  activities: Activity[];
  emails: EmailRecord[];
}) {
  const entries = buildTimeline(activities, emails);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<StickyNote />}
        title="Nothing logged yet"
        description="Add a note, log a call or send an email — it all lands here."
      />
    );
  }

  return (
    <ol className="relative space-y-4 border-l border-border pl-6" data-testid="timeline">
      {entries.map((entry) => {
        const Icon = ICONS[entry.type] ?? StickyNote;
        return (
          <li key={entry.id} className="relative">
            <span className="absolute -left-[31px] flex size-6 items-center justify-center rounded-full border border-border bg-card">
              <Icon className="size-3 text-muted-foreground" />
            </span>
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{entry.title}</p>
                {entry.badge ? (
                  <Badge
                    variant={
                      entry.badge === "failed" || entry.badge === "bounced"
                        ? "destructive"
                        : entry.badge === "delivered" || entry.badge === "sent"
                          ? "success"
                          : "secondary"
                    }
                  >
                    {entry.badge}
                  </Badge>
                ) : null}
                <span className="ml-auto text-xs text-muted-foreground">
                  <Time value={entry.at} mode="datetime" />
                </span>
              </div>
              {entry.detail ? (
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-muted-foreground">
                  {entry.detail}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
