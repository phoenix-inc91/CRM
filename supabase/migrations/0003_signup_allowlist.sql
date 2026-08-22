-- Restricts who can ever hold an account, at the database level.
--
-- Turning off "Allow new users to sign up" in the dashboard is a setting that
-- can be flipped back by accident. This is the durable version: an insert into
-- auth.users is rejected outright unless the address is on the list, so it
-- holds no matter which path the signup came through — the app's form, a magic
-- link, an OAuth provider, or the dashboard's own "Add user" button.

create table if not exists public.allowed_signups (
  email text primary key,
  note text,
  created_at timestamptz not null default now()
);

alter table public.allowed_signups enable row level security;

-- Readable by signed-in users so the team can see who is permitted; changes
-- go through the SQL editor or the service role only.
drop policy if exists "authenticated read allowlist" on public.allowed_signups;
create policy "authenticated read allowlist" on public.allowed_signups
  for select to authenticated using (true);

create or replace function public.enforce_signup_allowlist()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- An empty table means "not configured yet" and stays permissive, so this
  -- migration cannot lock a project out of its own first account.
  if not exists (select 1 from public.allowed_signups) then
    return new;
  end if;

  if not exists (
    select 1 from public.allowed_signups
    where lower(email) = lower(new.email)
  ) then
    raise exception 'Signups are restricted. % is not on the allowlist.', new.email
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

-- Runs before handle_new_user, so a rejected address never gets an org.
drop trigger if exists on_auth_user_created_allowlist on auth.users;
create trigger on_auth_user_created_allowlist
  before insert on auth.users
  for each row execute function public.enforce_signup_allowlist();
