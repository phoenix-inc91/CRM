import { describe, expect, it } from "vitest";
import {
  bulkActionSchema,
  fieldErrors,
  importCommitSchema,
  inboundLeadSchema,
  leadCreateSchema,
  sendEmailSchema,
  taskSchema,
} from "@/lib/validation";

const UUID = "11111111-1111-4111-8111-111111111111";

describe("leadCreateSchema", () => {
  it("requires a name", () => {
    const result = leadCreateSchema.safeParse({ full_name: "  " });
    expect(result.success).toBe(false);
  });

  it("applies sensible defaults", () => {
    const result = leadCreateSchema.parse({ full_name: "Ada" });
    expect(result.status).toBe("new");
    expect(result.priority).toBe("medium");
    expect(result.source).toBe("manual");
    expect(result.tags).toEqual([]);
  });

  it("lowercases emails and turns blanks into null", () => {
    expect(leadCreateSchema.parse({ full_name: "Ada", email: "ADA@X.IO" }).email).toBe("ada@x.io");
    expect(leadCreateSchema.parse({ full_name: "Ada", email: "" }).email).toBeNull();
  });

  it("rejects malformed emails", () => {
    expect(leadCreateSchema.safeParse({ full_name: "Ada", email: "not-an-email" }).success).toBe(false);
  });

  it("splits a comma-separated tag string", () => {
    expect(leadCreateSchema.parse({ full_name: "Ada", tags: "vip, warm ,, b" }).tags).toEqual([
      "vip",
      "warm",
      "b",
    ]);
  });

  it("rejects unknown statuses", () => {
    expect(leadCreateSchema.safeParse({ full_name: "Ada", status: "archived" }).success).toBe(false);
  });
});

describe("inboundLeadSchema", () => {
  it("defaults the source to inbound_webhook", () => {
    expect(inboundLeadSchema.parse({ full_name: "Ada" }).source).toBe("inbound_webhook");
  });

  it("accepts `name` as an alias for full_name", () => {
    const result = inboundLeadSchema.parse({ name: "Ada" });
    expect(result.name).toBe("Ada");
  });

  it("accepts an email-only payload", () => {
    expect(inboundLeadSchema.safeParse({ email: "ada@x.io" }).success).toBe(true);
  });

  it("rejects a payload with neither a name nor an email", () => {
    expect(inboundLeadSchema.safeParse({ company: "Acme" }).success).toBe(false);
  });

  it("rejects a non-uuid org_id", () => {
    expect(inboundLeadSchema.safeParse({ full_name: "Ada", org_id: "nope" }).success).toBe(false);
  });
});

describe("taskSchema", () => {
  it("accepts an ISO date", () => {
    expect(taskSchema.parse({ title: "Call", due_date: "2026-01-31" }).due_date).toBe("2026-01-31");
  });

  it("turns an empty due date into null", () => {
    expect(taskSchema.parse({ title: "Call", due_date: "" }).due_date).toBeNull();
  });

  it("rejects a non-ISO due date", () => {
    expect(taskSchema.safeParse({ title: "Call", due_date: "31/01/2026" }).success).toBe(false);
  });
});

describe("sendEmailSchema", () => {
  it("requires a subject and a body", () => {
    expect(
      sendEmailSchema.safeParse({ lead_id: UUID, to: "a@b.io", subject: "", body: "hi" }).success,
    ).toBe(false);
  });

  it("accepts a complete payload", () => {
    expect(
      sendEmailSchema.safeParse({ lead_id: UUID, to: "A@B.io", subject: "Hi", body: "Hello" })
        .success,
    ).toBe(true);
  });
});

describe("bulkActionSchema", () => {
  it("requires at least one id", () => {
    expect(bulkActionSchema.safeParse({ ids: [], action: "delete" }).success).toBe(false);
  });

  it("accepts a status change", () => {
    expect(bulkActionSchema.safeParse({ ids: [UUID], action: "status", status: "won" }).success).toBe(
      true,
    );
  });
});

describe("importCommitSchema", () => {
  it("rejects an empty batch", () => {
    expect(importCommitSchema.safeParse({ leads: [] }).success).toBe(false);
  });

  it("normalizes rows and applies batch defaults", () => {
    const result = importCommitSchema.parse({
      leads: [{ full_name: "Ada", email: "ADA@X.IO", company: "" }],
      extra_tags: "import, q3",
    });
    expect(result.leads[0].email).toBe("ada@x.io");
    expect(result.leads[0].company).toBeNull();
    expect(result.extra_tags).toEqual(["import", "q3"]);
    expect(result.status).toBe("new");
  });
});

describe("fieldErrors", () => {
  it("keeps the first message per field", () => {
    const result = leadCreateSchema.safeParse({ full_name: "", email: "bad" });
    expect(result.success).toBe(false);
    if (result.success) return;
    const errors = fieldErrors(result.error);
    expect(errors.full_name).toBeTruthy();
    expect(errors.email).toBeTruthy();
  });
});
