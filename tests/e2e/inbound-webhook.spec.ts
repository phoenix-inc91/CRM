import { expect, test } from "@playwright/test";

const secret = process.env.WEBHOOK_SECRET ?? "";

test.describe("POST /api/leads/inbound", () => {
  test("rejects a request with no secret", async ({ request }) => {
    const response = await request.post("/api/leads/inbound", {
      data: { full_name: "No Secret" },
    });
    // 401 when the endpoint is configured, 503 when WEBHOOK_SECRET is unset.
    expect([401, 503]).toContain(response.status());
  });

  test("rejects a validation failure with 400", async ({ request }) => {
    test.skip(!secret, "Set WEBHOOK_SECRET to exercise the authenticated paths");

    const response = await request.post("/api/leads/inbound", {
      headers: { "x-webhook-secret": secret },
      data: { company: "Nameless Co" },
    });
    expect(response.status()).toBe(400);
  });

  test("creates a lead and returns 201", async ({ request }) => {
    test.skip(!secret, "Set WEBHOOK_SECRET to exercise the authenticated paths");

    const stamp = Date.now();
    const response = await request.post("/api/leads/inbound", {
      headers: { "x-webhook-secret": secret },
      data: {
        full_name: `Webhook Lead ${stamp}`,
        email: `webhook.${stamp}@e2e.example.com`,
        company: "n8n Test Co",
        source: "inbound_form",
      },
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.id).toBeTruthy();
  });

  test("documents itself on GET", async ({ request }) => {
    const response = await request.get("/api/leads/inbound");
    expect(response.status()).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ method: "POST" });
  });
});
