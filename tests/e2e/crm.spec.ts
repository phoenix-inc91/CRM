import { expect, test } from "@playwright/test";
import { hasCredentials, signIn, uniqueLead } from "./helpers";

test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD to run the end-to-end suite");

test.describe("core CRM flows", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test("import a CSV, then see the leads in the list", async ({ page }) => {
    const a = uniqueLead("Importa");
    const b = uniqueLead("Importb");

    await page.goto("/import");
    await page
      .getByTestId("import-textarea")
      .fill(
        `name,email,company\n${a.name},${a.email},${a.company}\n${b.name},${b.email},${b.company}`,
      );
    await page.getByTestId("import-parse").click();
    await page.getByTestId("import-review").click();
    await page.getByTestId("import-commit").click();

    await expect(page.getByText(/Imported \d+ leads/)).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("import-view-leads").click();

    await page.getByTestId("leads-search").fill(a.name);
    await expect(page.getByRole("link", { name: a.name })).toBeVisible({ timeout: 15_000 });
  });

  test("open a lead, add a note, and see it on the timeline", async ({ page }) => {
    const lead = uniqueLead("Noted");

    await page.goto("/leads");
    await page.getByTestId("new-lead-button").click();
    await page.getByTestId("new-lead-form").getByLabel("Full name").fill(lead.name);
    await page.getByTestId("new-lead-form").getByLabel("Email").fill(lead.email);
    await page.getByRole("button", { name: "Create lead" }).click();

    await page.waitForURL(/\/leads\/[0-9a-f-]{36}/);
    const note = `Talked pricing at ${new Date().toISOString()}`;
    await page.getByTestId("note-input").fill(note);
    await page.getByTestId("note-submit").click();

    await expect(page.getByTestId("timeline").getByText(note)).toBeVisible({ timeout: 15_000 });
  });

  test("send an email from a lead page and see it as sent in the feed", async ({ page }) => {
    const lead = uniqueLead("Mailer");

    await page.goto("/leads");
    await page.getByTestId("new-lead-button").click();
    await page.getByTestId("new-lead-form").getByLabel("Full name").fill(lead.name);
    await page.getByTestId("new-lead-form").getByLabel("Email").fill(lead.email);
    await page.getByRole("button", { name: "Create lead" }).click();
    await page.waitForURL(/\/leads\/[0-9a-f-]{36}/);

    await page.getByRole("tab", { name: "Send email" }).click();
    const subject = `E2E hello ${Date.now()}`;
    await page.getByTestId("email-subject").fill(subject);
    await page.getByTestId("email-body").fill("Hi {{first_name}}, testing the composer.");
    await page.getByTestId("email-send").click();

    await page.getByRole("tab", { name: "Timeline" }).click();
    await expect(page.getByTestId("timeline").getByText(subject)).toBeVisible({ timeout: 20_000 });
  });

  test("signing out clears the session", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByTestId("sign-out").click();
    await page.waitForURL(/\/login/);

    // A protected route must bounce back to login, not render from a stale cookie.
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("changing status on the lead page logs it on the timeline", async ({ page }) => {
    const lead = uniqueLead("Status");

    await page.goto("/leads");
    await page.getByTestId("new-lead-button").click();
    await page.getByTestId("new-lead-form").getByLabel("Full name").fill(lead.name);
    await page.getByRole("button", { name: "Create lead" }).click();
    await page.waitForURL(/\/leads\/[0-9a-f-]{36}/);

    await page.getByTestId("lead-status-select").selectOption("qualified");
    // The entry renders a "Status change" title and a "Status changed from X
    // to Y" detail line; match the detail so the assertion stays unambiguous.
    await expect(
      page.getByTestId("timeline").getByText("Status changed from new to qualified"),
    ).toBeVisible({ timeout: 15_000 });
  });
});
