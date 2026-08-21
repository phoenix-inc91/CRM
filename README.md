# Lead CRM

A single-tenant-ready (multi-org capable) lead CRM: bulk import messy lead lists, work the pipeline on a kanban board, log every touch on a timeline, send email from the lead page, and never let a follow-up go cold.

Built with **Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · shadcn-style UI · Supabase (Postgres + Auth + Storage) · Resend**.

---

## Features

| Area | What it does |
|---|---|
| **Bulk intake** | Paste raw text or upload a `.csv`. Delimiter and columns are auto-detected, you confirm the mapping, duplicates are flagged against existing leads *and* within the file, then everything is inserted as one tracked `import_batch`. |
| **Lead list** | Sortable, filterable table (status, source, tag), full-text-ish search across name/company/email, bulk status/tag/priority/delete, CSV export of everything or just the selection. |
| **Pipeline** | Kanban board across the seven stages with drag-and-drop and optimistic updates. |
| **Lead detail** | Inline-editable profile, chronological activity timeline (notes, calls, meetings, status changes, emails, files), quick-log tabs, follow-up scheduling, attachments via Supabase Storage. |
| **Email** | Compose and send through Resend from the lead page, reusable templates with `{{first_name}}`-style variables, every send stored in `emails` and shown on the timeline with delivery status. |
| **Follow-ups** | Overdue / due today / upcoming buckets, snooze, reassign due date, mark done. Dashboard widget for what is due now. |
| **Analytics** | Total leads, added this week, won, conversion rate, and a funnel bar per stage. |
| **Automation** | Inbound webhook for n8n/forms, plus an outbound status-change webhook. |
| **Auth + RLS** | Supabase Auth (password or magic link). Every table carries `org_id` and is protected by row-level security from day one. |

---

## Getting started

### 1. Create a Supabase project

<https://supabase.com/dashboard> → **New project**. Note the project URL and API keys under **Project Settings → API**.

### 2. Configure the environment

```bash
cp .env.example .env.local
```

| Variable | Required | What it is |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Service role key — server-only, bypasses RLS |
| `NEXT_PUBLIC_SITE_URL` | yes | e.g. `http://localhost:3000`, used for auth redirects |
| `RESEND_API_KEY` | no | Without it, sends are simulated and still logged |
| `RESEND_FROM_EMAIL` | no | Verified sender address |
| `RESEND_WEBHOOK_SECRET` | no | Verifies the delivery-status webhook |
| `WEBHOOK_SECRET` | yes for automation | Shared secret for the inbound lead webhook |
| `AUTOMATION_WEBHOOK_URL` | no | POSTed on every lead status change |
| `SEED_USER_EMAIL` | no | Which account the seed script fills |

> `SUPABASE_SERVICE_ROLE_KEY` bypasses row-level security. Keep it server-side only — never expose it to the browser or commit it.

### 3. Run the migrations

Either paste `supabase/migrations/0001_init.sql` then `0002_default_templates.sql` into the Supabase SQL editor and run them in order, or use the CLI:

```bash
npm i -g supabase
supabase link --project-ref <your-project-ref>
supabase db push          # applies everything in supabase/migrations
```

This creates the enums, the nine tables, the `updated_at`/status-change/email-normalisation triggers, the RLS policies, and the private `lead-attachments` storage bucket.

### 4. Install and run

```bash
npm install
npm run dev     # http://localhost:3000
```

Sign up at `/login`. The `on_auth_user_created` trigger gives the new user their own organization, a profile row, and three starter email templates.

### 5. Seed sample data

```bash
npm run seed
```

Inserts ~15 leads with activities, follow-ups and one sent email into the oldest account (or `SEED_USER_EMAIL`). Safe to re-run — existing emails are skipped.

---

## Automation

### Inbound: push leads into the CRM

```
POST https://<your-app>/api/leads/inbound
```

**Headers**

```
content-type: application/json
x-webhook-secret: <WEBHOOK_SECRET>
```

**Body** — one of `full_name` / `name` / `email` is required; everything else is optional.

```json
{
  "full_name": "Ada Lovelace",
  "email": "ada@analytical.io",
  "company": "Analytical Engines",
  "job_title": "CTO",
  "phone": "+1 555 0100",
  "website": "https://analytical.io",
  "location": "London, UK",
  "source": "inbound_form",
  "status": "new",
  "priority": "medium",
  "tags": ["inbound", "pricing-page"],
  "notes": "Downloaded the pricing PDF",
  "org_id": "optional-when-more-than-one-org-exists"
}
```

**Responses**

| Status | Meaning |
|---|---|
| `201` | Created — body is `{ "id": "...", "lead": { … } }` |
| `400` | Body was not JSON, or validation failed — body includes a `fields` map |
| `401` | Missing or wrong `x-webhook-secret` |
| `409` | Duplicate email (`{ "duplicate": true, "id": "..." }`), or multiple orgs exist and none was named |
| `503` | `WEBHOOK_SECRET` is not set on the server |

`GET` the same URL to get this shape back as self-documentation.

**n8n wiring:** `Google Sheets / Typeform / Webhook trigger` → *(optional)* `Set` node to rename fields → `HTTP Request` node: method `POST`, URL as above, header `x-webhook-secret`, body JSON. A `409` means the lead is already there — branch on it with an `IF` node rather than treating it as a failure.

### Outbound: react to CRM events

Set `AUTOMATION_WEBHOOK_URL` and every lead status change POSTs:

```json
{
  "event": "lead.status_changed",
  "lead_id": "…",
  "lead_name": "Ada Lovelace",
  "old_status": "contacted",
  "new_status": "qualified",
  "changed_at": "2026-08-21T18:00:00.000Z"
}
```

Point it at an n8n Webhook node to post to Slack, append to a sheet, or start a sequence. Delivery failures are logged and swallowed — automation never blocks a CRM write.

### Resend delivery status

Add a webhook in the Resend dashboard pointing at `https://<your-app>/api/webhooks/resend` and set `RESEND_WEBHOOK_SECRET`. `email.sent`, `email.delivered`, `email.bounced`, `email.complained` and `email.failed` update the matching row in `emails`, which is what the timeline badge shows.

---

## Testing

```bash
npm test           # Vitest unit + route-handler tests
npm run test:e2e   # Playwright end-to-end
npm run typecheck
npm run build
```

- **Unit (79 tests)** — CSV delimiter detection, quoted-field parsing, column auto-mapping, dedup, CSV export escaping, every Zod schema, template variable substitution, timeline merging, the mailer wrapper, and the `/api/leads/inbound` handler against a mocked Supabase client.
- **E2E** — import a CSV → leads appear in the list; create a lead → add a note → see it on the timeline; send an email → it shows as sent; change status → it is logged. Plus unauthenticated checks on the inbound webhook.

E2E tests need a real Supabase project and an existing account:

```bash
E2E_EMAIL=you@example.com E2E_PASSWORD=... WEBHOOK_SECRET=... npm run test:e2e
```

Without `E2E_EMAIL`/`E2E_PASSWORD` the authenticated specs skip rather than fail.

---

## Deploy to Vercel

1. Push the repo to GitHub.
2. In Vercel, **Add New → Project** and import the repo. The framework preset is detected automatically; no build settings to change.
3. Add the environment variables under **Settings → Environment Variables**:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` (your production URL), `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `WEBHOOK_SECRET`, and optionally `RESEND_WEBHOOK_SECRET` and `AUTOMATION_WEBHOOK_URL`.
4. Deploy.
5. In Supabase → **Authentication → URL Configuration**, set the site URL and add `https://<your-app>.vercel.app/auth/callback` as a redirect URL.

---

## Project layout

```
src/
  app/
    (app)/            dashboard, leads, leads/[id], pipeline, import, tasks, templates
    api/              leads/inbound, leads/export, webhooks/resend
    auth/callback/    magic-link + confirmation code exchange
    login/
  components/
    ui/               shadcn-style primitives (button, dialog, table, …)
    layout/           sidebar, ⌘K search palette, user menu
    leads/            table, filters, pipeline board, timeline, email panel, import wizard
  lib/
    supabase/         browser / server / admin clients + session helper
    csv.ts            parsing, column detection, dedup, CSV export
    validation.ts     every Zod schema
    templates.ts      {{variable}} substitution
    mailer.ts         Resend wrapper (mock seam for tests)
    outbound.ts       status-change automation webhook
  server/actions/     leads, activities, tasks, emails, import, attachments, auth
supabase/migrations/  0001_init.sql, 0002_default_templates.sql
scripts/seed.ts
tests/unit/ tests/e2e/
```

**Data flow:** every mutation is a server action or route handler. The browser never writes to Supabase directly — client components read only (the ⌘K search), and everything else goes through Zod validation on the server, then through RLS in the database.

---

## What would make this more useful next

- **Lead scoring** — weight recency, seniority, engagement, and sort the list by "who to call now" instead of by date added.
- **Duplicate merge UI** — today duplicates are skipped on import; a merge screen that reconciles two records field-by-field (and moves the timeline across) is the natural follow-on.
- **Calendar/meeting booking** — a Cal.com or Google Calendar link per lead, with the booked meeting landing on the timeline automatically.
- **Slack notifications** — the outbound webhook already fires on status change; a first-party Slack integration would remove the n8n hop for the most common case.
- **Chrome extension / bookmarklet** — capture a LinkedIn or company profile into a lead in one click, posting to the existing inbound webhook.
- **Email sequences** — multi-step drip campaigns with automatic stop-on-reply, which needs inbound email parsing (Resend inbound or an IMAP poller) to close the loop on the `received` direction the schema already supports.
- **Saved views** — persist a filter combination ("high priority, contacted, no touch in 14 days") as a named tab.
- **Team mode** — the schema is already org-scoped; what is missing is an invite flow, an owner filter on the list, and per-user assignment.
- **Audit trail on field edits** — status changes are logged by a trigger; extending that to every column would make the timeline complete.
