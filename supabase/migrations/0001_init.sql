-- Lead CRM — initial schema
-- Multi-user / multi-org ready from day one: every row carries owner_id + org_id.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- enums
do $$ begin
  create type lead_source as enum ('manual','csv_import','referral','inbound_form','inbound_webhook','other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type lead_status as enum ('new','contacted','qualified','proposal_sent','negotiating','won','lost');
exception when duplicate_object then null; end $$;

do $$ begin
  create type lead_priority as enum ('low','medium','high');
exception when duplicate_object then null; end $$;

do $$ begin
  create type activity_type as enum ('note','call','email','meeting','status_change','task','attachment');
exception when duplicate_object then null; end $$;

do $$ begin
  create type email_direction as enum ('sent','received');
exception when duplicate_object then null; end $$;

do $$ begin
  create type email_status as enum ('draft','queued','sent','delivered','bounced','failed');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- orgs
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  email text,
  full_name text,
  created_at timestamptz not null default now()
);

-- Every new auth user gets their own org + profile. Invite flows can later
-- point a profile at an existing org instead.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_org_id uuid;
begin
  insert into public.organizations (name)
  values (coalesce(new.raw_user_meta_data->>'full_name', new.email, 'My workspace'))
  returning id into new_org_id;

  insert into public.profiles (id, org_id, email, full_name)
  values (new.id, new_org_id, new.email, new.raw_user_meta_data->>'full_name');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helper used by every RLS policy. STABLE + security definer so policies
-- do not recurse into profiles' own RLS.
create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select org_id from public.profiles where id = auth.uid();
$$;

-- ---------------------------------------------------------------- import batches
create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_filename text,
  row_count integer not null default 0,
  inserted_count integer not null default 0,
  skipped_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- leads
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null,
  company text,
  job_title text,
  email text,
  phone text,
  website text,
  location text,
  source lead_source not null default 'manual',
  status lead_status not null default 'new',
  priority lead_priority not null default 'medium',
  tags text[] not null default '{}',
  notes text,
  import_batch_id uuid references public.import_batches(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_contacted_at timestamptz
);

-- Emails are normalised on the way in so a plain unique constraint is enough
-- to dedupe case-insensitively. A plain constraint (rather than an expression
-- index) is what lets bulk imports use ON CONFLICT DO NOTHING.
create or replace function public.normalize_lead_email()
returns trigger language plpgsql as $$
begin
  new.email = nullif(lower(trim(new.email)), '');
  return new;
end;
$$;

drop trigger if exists leads_normalize_email on public.leads;
create trigger leads_normalize_email
  before insert or update on public.leads
  for each row execute function public.normalize_lead_email();

-- Dedup guard: one lead per email per org. NULL emails stay distinct, so
-- leads without an email address are never blocked.
do $$ begin
  alter table public.leads
    add constraint leads_org_email_unique unique (org_id, email);
exception when duplicate_object then null; end $$;

create index if not exists leads_org_status_idx on public.leads (org_id, status);
create index if not exists leads_org_created_idx on public.leads (org_id, created_at desc);
create index if not exists leads_tags_idx on public.leads using gin (tags);

-- ---------------------------------------------------------------- activities
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  type activity_type not null default 'note',
  content text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists activities_lead_idx on public.activities (lead_id, created_at desc);

-- ---------------------------------------------------------------- emails
create table if not exists public.emails (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  direction email_direction not null default 'sent',
  subject text,
  body text,
  to_address text,
  from_address text,
  status email_status not null default 'draft',
  provider_id text,
  error text,
  sent_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists emails_lead_idx on public.emails (lead_id, created_at desc);
create index if not exists emails_provider_idx on public.emails (provider_id);

-- ---------------------------------------------------------------- email templates
create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  due_date date,
  is_done boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tasks_org_due_idx on public.tasks (org_id, is_done, due_date);

-- ---------------------------------------------------------------- attachments
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists attachments_lead_idx on public.attachments (lead_id, created_at desc);

-- ---------------------------------------------------------------- updated_at
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists leads_touch_updated_at on public.leads;
create trigger leads_touch_updated_at
  before update on public.leads
  for each row execute function public.touch_updated_at();

-- Status changes are logged into the timeline automatically, so nothing can
-- move a lead through the pipeline without leaving a trace.
create or replace function public.log_lead_status_change()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status then
    insert into public.activities (org_id, lead_id, type, content, metadata, created_by)
    values (
      new.org_id, new.id, 'status_change',
      format('Status changed from %s to %s', old.status, new.status),
      jsonb_build_object('from', old.status, 'to', new.status),
      auth.uid()
    );
  end if;
  return new;
end;
$$;

drop trigger if exists leads_log_status_change on public.leads;
create trigger leads_log_status_change
  after update of status on public.leads
  for each row execute function public.log_lead_status_change();

-- ---------------------------------------------------------------- RLS
alter table public.organizations enable row level security;
alter table public.profiles      enable row level security;
alter table public.leads         enable row level security;
alter table public.activities    enable row level security;
alter table public.emails        enable row level security;
alter table public.email_templates enable row level security;
alter table public.tasks         enable row level security;
alter table public.import_batches enable row level security;
alter table public.attachments   enable row level security;

drop policy if exists "own org" on public.organizations;
create policy "own org" on public.organizations
  for select using (id = public.current_org_id());

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for select using (org_id = public.current_org_id());

drop policy if exists "profile self update" on public.profiles;
create policy "profile self update" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Same org-scoped policy shape for every content table.
do $$
declare t text;
begin
  foreach t in array array[
    'leads','activities','emails','email_templates','tasks','import_batches','attachments'
  ] loop
    execute format('drop policy if exists "org read" on public.%I', t);
    execute format(
      'create policy "org read" on public.%I for select using (org_id = public.current_org_id())', t);

    execute format('drop policy if exists "org insert" on public.%I', t);
    execute format(
      'create policy "org insert" on public.%I for insert with check (org_id = public.current_org_id())', t);

    execute format('drop policy if exists "org update" on public.%I', t);
    execute format(
      'create policy "org update" on public.%I for update using (org_id = public.current_org_id()) with check (org_id = public.current_org_id())', t);

    execute format('drop policy if exists "org delete" on public.%I', t);
    execute format(
      'create policy "org delete" on public.%I for delete using (org_id = public.current_org_id())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public)
values ('lead-attachments', 'lead-attachments', false)
on conflict (id) do nothing;

-- Attachments live under <org_id>/<lead_id>/<filename>, so the first path
-- segment is what the policies check.
drop policy if exists "org attachments read" on storage.objects;
create policy "org attachments read" on storage.objects
  for select using (
    bucket_id = 'lead-attachments'
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );

drop policy if exists "org attachments write" on storage.objects;
create policy "org attachments write" on storage.objects
  for insert with check (
    bucket_id = 'lead-attachments'
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );

drop policy if exists "org attachments delete" on storage.objects;
create policy "org attachments delete" on storage.objects
  for delete using (
    bucket_id = 'lead-attachments'
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );
