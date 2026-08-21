import type { Page } from "@playwright/test";

/**
 * These e2e tests run against a real Supabase project. Provide an existing
 * account through the environment:
 *
 *   E2E_EMAIL=you@example.com E2E_PASSWORD=... npm run test:e2e
 */
export const E2E_EMAIL = process.env.E2E_EMAIL ?? "";
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "";
export const hasCredentials = Boolean(E2E_EMAIL && E2E_PASSWORD);

export async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByTestId("signin-form").getByLabel("Email").fill(E2E_EMAIL);
  await page.getByTestId("signin-form").getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByTestId("signin-form").getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(dashboard|leads)/);
}

/** Unique-per-run so repeated e2e runs never collide on the email dedup index. */
export function uniqueLead(prefix: string) {
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  return {
    name: `${prefix} ${stamp}`,
    email: `${prefix.toLowerCase()}.${stamp}@e2e.example.com`,
    company: `${prefix} Industries`,
  };
}
