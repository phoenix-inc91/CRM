# CLAUDE.md

Guidance for Claude Code (and any other agent) working in this repository.

## What this is

A lead CRM: bulk lead import → pipeline management → per-lead timeline → outbound email → follow-up reminders. Single user today, multi-org capable by schema.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · shadcn-style UI (hand-written, no `shadcn` CLI) · Supabase (Postgres + Auth + Storage) · Resend · Vitest · Playwright · Vercel.

## Commands

```bash
npm run dev         # dev server on :3000
npm run build       # production build
npm run typecheck   # tsc --noEmit
npm test            # Vitest unit + route-handler tests
npm run test:e2e    # Playwright (needs E2E_EMAIL / E2E_PASSWORD)
npm run seed        # ~15 sample leads into the oldest account
```

Run `npm run typecheck && npm test && npm run build` before calling any change done.

## Architecture rules

These are the invariants. Breaking one is a bug even if the build passes.

1. **No client-side writes.** Every mutation goes through a server action in `src/server/actions/` or a route handler in `src/app/api/`. Client components may read (only the ⌘K palette in `src/components/layout/search-command.tsx` does), never write.
2. **Validate at the boundary with Zod.** Every schema lives in `src/lib/validation.ts`. Server actions parse `FormData` through a schema before touching the database; route handlers parse the JSON body.
3. **RLS is the security boundary, not app code.** Request-scoped queries use `createClient()` from `src/lib/supabase/server.ts`, which runs as the logged-in user. Org isolation is enforced by the `org_id = public.current_org_id()` policies in the migration.
4. **`createAdminClient()` bypasses RLS.** Only three call sites are legitimate: the inbound webhook (authenticated by shared secret), the Resend webhook, and the seed script. Adding a fourth needs a real reason and its own authentication.
5. **Every content table carries `org_id` and (where owned) `owner_id`.** New tables must too, plus the four org-scoped RLS policies — the `do $$ ... foreach t in array` block at the bottom of `0001_init.sql` is where they are generated.
6. **Actions return `ActionResult<T>`, they do not throw.** See `src/server/actions/result.ts`. Client components surface `error` through `sonner` toasts and `fieldErrors` next to the inputs.
7. **Migrations are append-only.** Add `supabase/migrations/000N_description.sql`; never edit an applied file. Every statement should be idempotent (`if not exists`, `create or replace`, `drop policy if exists` before `create policy`).

## Things that will bite you

- **Emails are normalised in the database.** The `leads_normalize_email` trigger lowercases and trims on insert and update, and `leads_org_email_unique` is a plain `unique (org_id, email)` constraint — deliberately *not* an expression index, because `ON CONFLICT` (used by bulk import via `upsert(..., { ignoreDuplicates: true })`) cannot infer an expression index. If you change one, change both.
- **Status changes are logged by a database trigger**, `log_lead_status_change`. Do not also insert a `status_change` activity from application code — it will double up on the timeline.
- **The timeline drops `type: 'email'` activities** in `buildTimeline` and renders the `emails` row instead, because that row is what carries delivery status. Emails would appear twice otherwise.
- **`updateLead` reads the old status before writing** so the outbound automation payload can report both sides. Bulk status changes loop one row at a time for the same reason — a single `.in()` update would skip the webhook.
- **Sends are simulated when `RESEND_API_KEY` is unset** (`src/lib/mailer.ts`). The email row is still written and still lands on the timeline. Tests and local dev rely on this.
- **Template variables are substituted twice** — once in the browser for preview, once on the server in `sendLeadEmail`. The server pass is the one that matters; a raw `{{first_name}}` must never go out.
- **Middleware refreshes the auth cookie.** `src/middleware.ts` calls `supabase.auth.getUser()` on every matched request as a side effect. `PUBLIC_PATHS` there is the list of routes that skip the redirect-to-login — the inbound and Resend webhooks are on it deliberately.
- **TypeScript is pinned to `^5.9`.** TypeScript 7 breaks Next 15's `next.config.ts` loader (`Cannot read properties of undefined (reading 'fileExists')`). Do not bump it without checking that `next build` still works.
- **`src/types/css.d.ts` exists only so `tsc --noEmit` accepts `import "./globals.css"`.** Leave it.

## Conventions

- **Path alias:** `@/*` → `src/*`.
- **UI primitives** live in `src/components/ui/` and follow the shadcn shape (`forwardRef`, `cn()` merging a `className` prop, `cva` for variants). Add new ones by hand, matching the existing files.
- **Theming** is CSS custom properties in `src/app/globals.css` mapped into Tailwind through `@theme inline`. Light values on `:root`, dark under both `.dark` and `prefers-color-scheme`. Never hard-code a hex colour in a component.
- **Test hooks** are `data-testid` attributes, used only where a Playwright selector would otherwise be brittle. Keep the existing ones stable — the e2e specs depend on them.
- **Enums are defined twice on purpose:** as Postgres enums in the migration and as `as const` arrays in `src/lib/types.ts`. Adding a value means editing both plus a new migration.
- **Dates:** `due_date` is a `date` (`YYYY-MM-DD` string, compared as a string against `todayISO()`); everything else is `timestamptz` (ISO string).

## Where things are

| Need | Look in |
|---|---|
| Schema, RLS, triggers, storage bucket | `supabase/migrations/0001_init.sql` |
| CSV parsing, column detection, dedup, export | `src/lib/csv.ts` |
| All Zod schemas | `src/lib/validation.ts` |
| Supabase clients + `requireSession()` | `src/lib/supabase/` |
| Mutations | `src/server/actions/` |
| Inbound lead webhook | `src/app/api/leads/inbound/route.ts` |
| Import wizard UI | `src/components/leads/import-wizard.tsx` |
| Timeline merge logic (unit-tested) | `src/components/leads/activity-timeline.tsx` |

## Adding a feature — the usual shape

1. Migration in `supabase/migrations/` if the schema changes (table + `org_id` + four RLS policies).
2. Types in `src/lib/types.ts`.
3. Zod schema in `src/lib/validation.ts` + unit tests in `tests/unit/validation.test.ts`.
4. Server action in `src/server/actions/`, returning `ActionResult`, calling `revalidatePath` for every affected route.
5. UI: server component fetches, client component mutates via `useActionState` / `useTransition`, errors to `toast`.
6. Tests, then `npm run typecheck && npm test && npm run build`.
