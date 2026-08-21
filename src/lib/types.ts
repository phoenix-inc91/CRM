export const LEAD_STATUSES = [
  "new",
  "contacted",
  "qualified",
  "proposal_sent",
  "negotiating",
  "won",
  "lost",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_PRIORITIES = ["low", "medium", "high"] as const;
export type LeadPriority = (typeof LEAD_PRIORITIES)[number];

export const LEAD_SOURCES = [
  "manual",
  "csv_import",
  "referral",
  "inbound_form",
  "inbound_webhook",
  "other",
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const ACTIVITY_TYPES = [
  "note",
  "call",
  "email",
  "meeting",
  "status_change",
  "task",
  "attachment",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal_sent: "Proposal sent",
  negotiating: "Negotiating",
  won: "Won",
  lost: "Lost",
};

export const SOURCE_LABELS: Record<LeadSource, string> = {
  manual: "Manual",
  csv_import: "CSV import",
  referral: "Referral",
  inbound_form: "Inbound form",
  inbound_webhook: "Webhook",
  other: "Other",
};

/** Ordered pipeline stages for the kanban board. `lost` is shown last. */
export const PIPELINE_STAGES: LeadStatus[] = [
  "new",
  "contacted",
  "qualified",
  "proposal_sent",
  "negotiating",
  "won",
  "lost",
];

export type Lead = {
  id: string;
  org_id: string;
  owner_id: string;
  full_name: string;
  company: string | null;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  location: string | null;
  source: LeadSource;
  status: LeadStatus;
  priority: LeadPriority;
  tags: string[];
  notes: string | null;
  import_batch_id: string | null;
  created_at: string;
  updated_at: string;
  last_contacted_at: string | null;
};

export type Activity = {
  id: string;
  lead_id: string;
  type: ActivityType;
  content: string | null;
  metadata: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
};

export type EmailRecord = {
  id: string;
  lead_id: string;
  direction: "sent" | "received";
  subject: string | null;
  body: string | null;
  to_address: string | null;
  from_address: string | null;
  status: "draft" | "queued" | "sent" | "delivered" | "bounced" | "failed";
  provider_id: string | null;
  error: string | null;
  sent_at: string | null;
  created_at: string;
};

export type Task = {
  id: string;
  lead_id: string | null;
  title: string;
  due_date: string | null;
  is_done: boolean;
  completed_at: string | null;
  created_at: string;
};

export type EmailTemplate = {
  id: string;
  name: string;
  subject: string;
  body: string;
};

export type Attachment = {
  id: string;
  lead_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
};
