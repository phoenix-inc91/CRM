/** Variables an email template can reference with {{handlebars}} syntax. */
export type TemplateVars = {
  first_name?: string | null;
  last_name?: string | null;
  full_name?: string | null;
  company?: string | null;
  job_title?: string | null;
  email?: string | null;
  sender_name?: string | null;
};

export function splitName(fullName: string | null | undefined) {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    first_name: parts[0] ?? "",
    last_name: parts.length > 1 ? parts.slice(1).join(" ") : "",
  };
}

/**
 * Substitutes {{var}} placeholders. Unknown or empty variables collapse to a
 * neutral fallback so an email never goes out reading "Hi {{first_name}},".
 */
export function renderTemplate(
  template: string,
  vars: TemplateVars,
  fallbacks: Partial<Record<keyof TemplateVars, string>> = {},
): string {
  const defaults: Record<string, string> = {
    first_name: "there",
    last_name: "",
    full_name: "there",
    company: "your team",
    job_title: "",
    email: "",
    sender_name: "",
    ...fallbacks,
  };

  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const value = vars[key as keyof TemplateVars];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value);
    }
    return defaults[key] ?? "";
  });
}

export function varsForLead(
  lead: { full_name: string; company: string | null; job_title: string | null; email: string | null },
  senderName?: string | null,
): TemplateVars {
  const { first_name, last_name } = splitName(lead.full_name);
  return {
    first_name,
    last_name,
    full_name: lead.full_name,
    company: lead.company,
    job_title: lead.job_title,
    email: lead.email,
    sender_name: senderName ?? null,
  };
}
