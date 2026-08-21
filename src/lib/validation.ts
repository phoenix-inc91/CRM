import { z } from "zod";
import { LEAD_PRIORITIES, LEAD_SOURCES, LEAD_STATUSES, ACTIVITY_TYPES } from "@/lib/types";

/** Empty form fields arrive as "" — treat them as absent rather than invalid. */
const emptyToNull = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable();

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address");

export const optionalEmail = z
  .union([z.literal(""), emailSchema])
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const tagsSchema = z
  .union([z.array(z.string()), z.string()])
  .transform((value) =>
    (Array.isArray(value) ? value : value.split(","))
      .map((t) => t.trim())
      .filter(Boolean),
  )
  .default([]);

export const leadCreateSchema = z.object({
  full_name: z.string().trim().min(1, "Name is required").max(200),
  email: optionalEmail,
  company: emptyToNull.optional(),
  job_title: emptyToNull.optional(),
  phone: emptyToNull.optional(),
  website: emptyToNull.optional(),
  location: emptyToNull.optional(),
  source: z.enum(LEAD_SOURCES).default("manual"),
  status: z.enum(LEAD_STATUSES).default("new"),
  priority: z.enum(LEAD_PRIORITIES).default("medium"),
  tags: tagsSchema,
  notes: emptyToNull.optional(),
});
export type LeadCreateInput = z.infer<typeof leadCreateSchema>;

export const leadUpdateSchema = leadCreateSchema.partial().extend({
  id: z.string().uuid(),
});

/** Body accepted by POST /api/leads/inbound (n8n, forms, Zapier…). */
export const inboundLeadSchema = z.object({
  full_name: z.string().trim().min(1).max(200).optional(),
  name: z.string().trim().min(1).max(200).optional(),
  email: optionalEmail,
  company: emptyToNull.optional(),
  job_title: emptyToNull.optional(),
  phone: emptyToNull.optional(),
  website: emptyToNull.optional(),
  location: emptyToNull.optional(),
  source: z.enum(LEAD_SOURCES).default("inbound_webhook"),
  status: z.enum(LEAD_STATUSES).default("new"),
  priority: z.enum(LEAD_PRIORITIES).default("medium"),
  tags: tagsSchema.optional(),
  notes: emptyToNull.optional(),
  /** Optional target org; defaults to the only org when just one exists. */
  org_id: z.string().uuid().optional(),
})
  .refine((data) => Boolean(data.full_name || data.name || data.email), {
    message: "Provide at least a name or an email",
    path: ["full_name"],
  });
export type InboundLeadInput = z.infer<typeof inboundLeadSchema>;

export const activitySchema = z.object({
  lead_id: z.string().uuid(),
  type: z.enum(ACTIVITY_TYPES).default("note"),
  content: z.string().trim().min(1, "Write something first").max(5000),
});

export const taskSchema = z.object({
  lead_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1, "Title is required").max(300),
  due_date: z
    .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")])
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
});

export const sendEmailSchema = z.object({
  lead_id: z.string().uuid(),
  to: emailSchema,
  subject: z.string().trim().min(1, "Subject is required").max(300),
  body: z.string().trim().min(1, "Body is required").max(50_000),
});

export const bulkActionSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "Select at least one lead"),
  action: z.enum(["status", "tag", "delete", "priority"]),
  status: z.enum(LEAD_STATUSES).optional(),
  priority: z.enum(LEAD_PRIORITIES).optional(),
  tag: z.string().trim().max(50).optional(),
});

export const importCommitSchema = z.object({
  source_filename: z.string().max(300).nullable().optional(),
  status: z.enum(LEAD_STATUSES).default("new"),
  priority: z.enum(LEAD_PRIORITIES).default("medium"),
  extra_tags: tagsSchema,
  leads: z
    .array(
      z.object({
        full_name: z.string().trim().min(1),
        email: optionalEmail,
        company: emptyToNull.optional(),
        job_title: emptyToNull.optional(),
        phone: emptyToNull.optional(),
        website: emptyToNull.optional(),
        location: emptyToNull.optional(),
        tags: tagsSchema,
        notes: emptyToNull.optional(),
      }),
    )
    .min(1, "Nothing to import")
    .max(5000, "Import at most 5000 leads at a time"),
});

/** Flattens a ZodError into { field: firstMessage } for form rendering. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
