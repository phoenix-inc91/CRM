import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const LEAD_ID = "44444444-4444-4444-8444-444444444444";

type TableState = {
  orgs: { id: string }[];
  profile: { id: string } | null;
  insertError: { code?: string; message: string } | null;
};

const state: TableState = { orgs: [{ id: ORG_ID }], profile: { id: USER_ID }, insertError: null };
const inserted: Record<string, unknown>[] = [];

/** Minimal chainable stand-in for the PostgREST query builder. */
function makeClient() {
  return {
    from(table: string) {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;

      Object.assign(builder, {
        select: chain,
        eq: chain,
        in: chain,
        order: chain,
        limit: () => {
          if (table === "organizations") return Promise.resolve({ data: state.orgs, error: null });
          return builder;
        },
        maybeSingle: () => Promise.resolve({ data: state.profile, error: null }),
        single: () =>
          state.insertError
            ? Promise.resolve({ data: null, error: state.insertError })
            : Promise.resolve({
                data: { id: LEAD_ID, full_name: "Ada", email: "ada@x.io", status: "new" },
                error: null,
              }),
        insert: (payload: Record<string, unknown>) => {
          inserted.push(payload);
          return {
            select: () => ({
              single: () =>
                state.insertError
                  ? Promise.resolve({ data: null, error: state.insertError })
                  : Promise.resolve({
                      data: { id: LEAD_ID, full_name: "Ada", email: "ada@x.io", status: "new" },
                      error: null,
                    }),
            }),
            then: (resolve: (value: { error: null }) => unknown) => resolve({ error: null }),
          };
        },
      });

      // `profiles` resolves through limit().maybeSingle(); make limit chainable there.
      if (table === "profiles") builder.limit = chain;
      return builder;
    },
  };
}

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => makeClient() }));

const { POST } = await import("@/app/api/leads/inbound/route");

function post(body: unknown, secret?: string) {
  return new Request("http://localhost/api/leads/inbound", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(secret ? { "x-webhook-secret": secret } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  }) as any;
}

describe("POST /api/leads/inbound", () => {
  beforeEach(() => {
    process.env.WEBHOOK_SECRET = "top-secret";
    state.orgs = [{ id: ORG_ID }];
    state.profile = { id: USER_ID };
    state.insertError = null;
    inserted.length = 0;
  });

  it("returns 401 when the secret is missing", async () => {
    const response = await POST(post({ full_name: "Ada" }));
    expect(response.status).toBe(401);
  });

  it("returns 401 when the secret is wrong", async () => {
    const response = await POST(post({ full_name: "Ada" }, "wrong-secret"));
    expect(response.status).toBe(401);
  });

  it("returns 503 when no secret is configured", async () => {
    delete process.env.WEBHOOK_SECRET;
    const response = await POST(post({ full_name: "Ada" }, "top-secret"));
    expect(response.status).toBe(503);
  });

  it("returns 400 for a non-JSON body", async () => {
    const response = await POST(post("not json at all", "top-secret"));
    expect(response.status).toBe(400);
  });

  it("returns 400 when neither a name nor an email is given", async () => {
    const response = await POST(post({ company: "Acme" }, "top-secret"));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "Validation failed" });
  });

  it("returns 201 and the new lead id on success", async () => {
    const response = await POST(
      post({ full_name: "Ada", email: "ada@x.io", company: "Analytical" }, "top-secret"),
    );
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ id: LEAD_ID });

    const leadRow = inserted[0];
    expect(leadRow).toMatchObject({ org_id: ORG_ID, owner_id: USER_ID, full_name: "Ada" });
  });

  it("defaults the source to inbound_webhook", async () => {
    await POST(post({ full_name: "Ada", email: "ada@x.io" }, "top-secret"));
    expect(inserted[0]).toMatchObject({ source: "inbound_webhook" });
  });

  it("honours an explicit source", async () => {
    await POST(post({ full_name: "Ada", email: "a@x.io", source: "inbound_form" }, "top-secret"));
    expect(inserted[0]).toMatchObject({ source: "inbound_form" });
  });

  it("returns 409 when more than one org exists and none was named", async () => {
    state.orgs = [{ id: ORG_ID }, { id: "55555555-5555-4555-8555-555555555555" }];
    const response = await POST(post({ full_name: "Ada", email: "a@x.io" }, "top-secret"));
    expect(response.status).toBe(409);
  });

  it("returns 409 with duplicate:true on a unique-constraint hit", async () => {
    state.insertError = { code: "23505", message: "duplicate key" };
    const response = await POST(post({ full_name: "Ada", email: "ada@x.io" }, "top-secret"));
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ duplicate: true });
  });
});
