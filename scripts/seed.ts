/**
 * Seeds ~15 realistic leads (plus activities, tasks and one sent email) so the
 * UI is never empty on first run.
 *
 *   npm run seed
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY. Set SEED_USER_EMAIL to target a specific
 * account; otherwise the oldest user in the project is used.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });
config({ path: ".env" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const LEADS = [
  { full_name: "Ada Lovelace", company: "Analytical Engines", job_title: "CTO", email: "ada@analytical.io", phone: "+1 555 0100", location: "London, UK", status: "qualified", priority: "high", tags: ["inbound", "enterprise"], source: "inbound_form", notes: "Downloaded the pricing PDF twice." },
  { full_name: "Grace Hopper", company: "Harbour Systems", job_title: "VP Engineering", email: "grace@harboursys.com", phone: "+1 555 0111", location: "Arlington, VA", status: "contacted", priority: "high", tags: ["referral"], source: "referral", notes: "Introduced by Kaye at Northwind." },
  { full_name: "Alan Turing", company: "Bletchley Analytics", job_title: "Head of Data", email: "alan@bletchley.co", phone: "+44 20 7946 0102", location: "Manchester, UK", status: "proposal_sent", priority: "high", tags: ["enterprise", "q3"], source: "manual", notes: "Wants SSO before signing." },
  { full_name: "Katherine Johnson", company: "Orbit Logistics", job_title: "COO", email: "katherine@orbitlog.com", phone: "+1 555 0133", location: "Hampton, VA", status: "negotiating", priority: "high", tags: ["enterprise"], source: "referral", notes: "Legal review in progress." },
  { full_name: "Margaret Hamilton", company: "Apollo Retail", job_title: "Director of Ops", email: "margaret@apolloretail.com", phone: "+1 555 0144", location: "Boston, MA", status: "won", priority: "medium", tags: ["closed-won"], source: "inbound_form", notes: "Annual plan, 12 seats." },
  { full_name: "Jean Bartik", company: "ENIAC Labs", job_title: "Founder", email: "jean@eniaclabs.dev", phone: "+1 555 0155", location: "Philadelphia, PA", status: "new", priority: "medium", tags: ["startup"], source: "csv_import", notes: null },
  { full_name: "Barbara Liskov", company: "Substitution Software", job_title: "Chief Architect", email: "barbara@substitution.dev", phone: "+1 555 0166", location: "Cambridge, MA", status: "contacted", priority: "medium", tags: ["startup", "warm"], source: "csv_import", notes: "Asked for a technical deep dive." },
  { full_name: "Radia Perlman", company: "Spanning Tree Networks", job_title: "Principal Engineer", email: "radia@spanningtree.net", phone: "+1 555 0177", location: "Seattle, WA", status: "new", priority: "low", tags: ["cold"], source: "csv_import", notes: null },
  { full_name: "Shafi Goldwasser", company: "Zero Knowledge Ltd", job_title: "CEO", email: "shafi@zeroknowledge.io", phone: "+972 3 555 0188", location: "Tel Aviv, IL", status: "qualified", priority: "high", tags: ["security", "enterprise"], source: "referral", notes: "Security review scheduled." },
  { full_name: "Frances Allen", company: "Optimising Compilers Inc", job_title: "VP Product", email: "frances@optcomp.com", phone: "+1 555 0199", location: "Yorktown, NY", status: "contacted", priority: "medium", tags: ["q3"], source: "manual", notes: null },
  { full_name: "Anita Borg", company: "Systers Collective", job_title: "Community Lead", email: "anita@systers.org", phone: "+1 555 0211", location: "Palo Alto, CA", status: "new", priority: "low", tags: ["nonprofit"], source: "inbound_form", notes: "Asked about nonprofit pricing." },
  { full_name: "Sophie Wilson", company: "Acorn Devices", job_title: "Hardware Lead", email: "sophie@acorndevices.uk", phone: "+44 122 555 0222", location: "Cambridge, UK", status: "lost", priority: "low", tags: ["closed-lost"], source: "csv_import", notes: "Went with an incumbent vendor." },
  { full_name: "Carol Shaw", company: "River Raid Games", job_title: "Studio Head", email: "carol@riverraid.gg", phone: "+1 555 0233", location: "Palo Alto, CA", status: "contacted", priority: "medium", tags: ["gaming"], source: "manual", notes: null },
  { full_name: "Adele Goldberg", company: "Smalltalk Systems", job_title: "Head of Learning", email: "adele@smalltalksys.com", phone: "+1 555 0244", location: "Palo Alto, CA", status: "qualified", priority: "medium", tags: ["education"], source: "referral", notes: "Pilot with 3 teams." },
  { full_name: "Evelyn Boyd Granville", company: "Trajectory Consulting", job_title: "Managing Partner", email: "evelyn@trajectory.consulting", phone: "+1 555 0255", location: "Los Angeles, CA", status: "new", priority: "medium", tags: ["consulting"], source: "inbound_webhook", notes: null },
] as const;

function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function inDays(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

async function main() {
  const targetEmail = process.env.SEED_USER_EMAIL;
  const { data: userList, error: userError } = await supabase.auth.admin.listUsers();
  if (userError) throw userError;

  const user = targetEmail
    ? userList.users.find((candidate) => candidate.email === targetEmail)
    : userList.users.sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      )[0];

  if (!user) {
    console.error(
      targetEmail
        ? `No user found with email ${targetEmail}. Sign up in the app first.`
        : "No users exist yet. Sign up in the app first, then re-run the seed.",
    );
    process.exit(1);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("org_id")
    .eq("id", user.id)
    .single();
  if (profileError || !profile) {
    console.error("That user has no profile row — check the handle_new_user trigger.");
    process.exit(1);
  }

  const orgId = profile.org_id;
  console.log(`Seeding org ${orgId} for ${user.email}…`);

  const { data: batch } = await supabase
    .from("import_batches")
    .insert({
      org_id: orgId,
      owner_id: user.id,
      source_filename: "seed.ts",
      row_count: LEADS.length,
      inserted_count: LEADS.length,
    })
    .select("id")
    .single();

  const rows = LEADS.map((lead, index) => ({
    ...lead,
    org_id: orgId,
    owner_id: user.id,
    import_batch_id: batch?.id ?? null,
    created_at: daysAgo(30 - index),
    last_contacted_at: lead.status === "new" ? null : daysAgo(index + 1),
  }));

  const { data: insertedLeads, error: insertError } = await supabase
    .from("leads")
    .upsert(rows, { onConflict: "org_id,email", ignoreDuplicates: true })
    .select("id, full_name, email, status");
  if (insertError) throw insertError;

  const leads = insertedLeads ?? [];
  console.log(`  ${leads.length} leads inserted`);

  if (leads.length === 0) {
    console.log("Nothing new to seed — the sample leads already exist.");
    return;
  }

  const activities = leads.slice(0, 8).flatMap((lead, index) => [
    {
      org_id: orgId,
      lead_id: lead.id,
      type: "note" as const,
      content: `First touch with ${lead.full_name.split(" ")[0]} — asked about pricing and rollout timeline.`,
      created_by: user.id,
      created_at: daysAgo(10 - index),
    },
    {
      org_id: orgId,
      lead_id: lead.id,
      type: "call" as const,
      content: "20 minute intro call. Good fit, wants a follow-up next week.",
      created_by: user.id,
      created_at: daysAgo(6 - (index % 5)),
    },
  ]);
  await supabase.from("activities").insert(activities);
  console.log(`  ${activities.length} activities inserted`);

  const tasks = [
    { title: "Send the proposal", offset: -2 },
    { title: "Follow up on the security review", offset: 0 },
    { title: "Check in after the pilot", offset: 3 },
    { title: "Share the case study", offset: 7 },
  ].map((task, index) => ({
    org_id: orgId,
    owner_id: user.id,
    lead_id: leads[index % leads.length].id,
    title: task.title,
    due_date: inDays(task.offset),
    is_done: false,
  }));
  await supabase.from("tasks").insert(tasks);
  console.log(`  ${tasks.length} follow-ups inserted`);

  const emailLead = leads.find((lead) => lead.status === "proposal_sent") ?? leads[0];
  await supabase.from("emails").insert({
    org_id: orgId,
    lead_id: emailLead.id,
    direction: "sent",
    subject: `Proposal for ${emailLead.full_name}`,
    body: "Hi there,\n\nAttached is the proposal we discussed.\n\nSpeak soon.",
    to_address: emailLead.email,
    from_address: process.env.RESEND_FROM_EMAIL ?? "crm@example.com",
    status: "delivered",
    sent_at: daysAgo(2),
    created_by: user.id,
  });
  console.log("  1 email inserted");

  console.log("Done. Open http://localhost:3000/dashboard");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
