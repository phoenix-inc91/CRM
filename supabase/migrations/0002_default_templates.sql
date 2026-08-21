-- Every new org starts with a usable set of email templates.
create or replace function public.seed_default_templates()
returns trigger language plpgsql as $$
begin
  insert into public.email_templates (org_id, name, subject, body) values
    (new.id, 'Intro',
     'Quick hello from {{sender_name}}',
     E'Hi {{first_name}},\n\nI came across {{company}} and wanted to reach out. We help teams like yours move faster on the things that actually drive revenue.\n\nWorth a short call this week?\n\n{{sender_name}}'),
    (new.id, 'Follow-up',
     'Following up — {{company}}',
     E'Hi {{first_name}},\n\nJust floating this back to the top of your inbox. Happy to send over a short summary if that is easier than a call.\n\n{{sender_name}}'),
    (new.id, 'Proposal',
     'Proposal for {{company}}',
     E'Hi {{first_name}},\n\nAttached is the proposal we discussed. It covers scope, timeline and pricing.\n\nLet me know what you would like to change and I will turn it around quickly.\n\n{{sender_name}}');
  return new;
end;
$$;

drop trigger if exists on_org_created_seed_templates on public.organizations;
create trigger on_org_created_seed_templates
  after insert on public.organizations
  for each row execute function public.seed_default_templates();
