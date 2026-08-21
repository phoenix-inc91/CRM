import { describe, expect, it } from "vitest";
import { buildTimeline } from "@/components/leads/activity-timeline";
import type { Activity, EmailRecord } from "@/lib/types";

const activity = (over: Partial<Activity>): Activity => ({
  id: "a1",
  lead_id: "l1",
  type: "note",
  content: "hello",
  metadata: {},
  created_by: null,
  created_at: "2026-01-01T10:00:00.000Z",
  ...over,
});

const email = (over: Partial<EmailRecord>): EmailRecord => ({
  id: "e1",
  lead_id: "l1",
  direction: "sent",
  subject: "Hi",
  body: "Body",
  to_address: "ada@x.io",
  from_address: "me@x.io",
  status: "sent",
  provider_id: null,
  error: null,
  sent_at: "2026-01-02T10:00:00.000Z",
  created_at: "2026-01-02T09:00:00.000Z",
  ...over,
});

describe("buildTimeline", () => {
  it("sorts newest first across both sources", () => {
    const entries = buildTimeline([activity({})], [email({})]);
    expect(entries[0].id).toBe("email-e1");
    expect(entries[1].id).toBe("activity-a1");
  });

  it("drops email activities so a sent email is not listed twice", () => {
    const entries = buildTimeline(
      [activity({ id: "a2", type: "email", content: "Email sent: Hi" })],
      [email({})],
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].id).toBe("email-e1");
  });

  it("carries delivery status through as a badge", () => {
    const entries = buildTimeline([], [email({ status: "bounced" })]);
    expect(entries[0].badge).toBe("bounced");
  });

  it("prefers sent_at over created_at for ordering", () => {
    const entries = buildTimeline(
      [activity({ created_at: "2026-01-02T09:30:00.000Z" })],
      [email({})],
    );
    expect(entries[0].id).toBe("email-e1");
  });

  it("returns an empty list when there is nothing to show", () => {
    expect(buildTimeline([], [])).toEqual([]);
  });
});
