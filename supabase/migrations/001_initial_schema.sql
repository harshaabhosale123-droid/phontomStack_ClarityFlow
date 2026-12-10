-- ClarityFlow Supabase Schema & Row Level Security (RLS) Policies
-- Run this migration in the Supabase SQL Editor or via `supabase db push`.

-- 1. Security Helper Functions
create or replace function public.is_verified_user()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select auth.uid() is not null and exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and (u.email_confirmed_at is not null or u.confirmed_at is not null)
  );
$$;

create or replace function public.current_user_email()
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select lower(coalesce(
    (select u.email from auth.users u where u.id = auth.uid()),
    auth.jwt() ->> 'email',
    ''
  ));
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Tables
create table if not exists public.users (
  uid uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200),
  profile_image text not null default '' check (char_length(profile_image) <= 500),
  account_type text not null default 'freelancer' check (account_type in ('freelancer', 'agency', 'consultant')),
  portal_role text not null default 'freelancer' check (portal_role in ('freelancer', 'client')),
  headline text not null default '' check (char_length(headline) <= 160),
  bio text not null default '' check (char_length(bio) <= 2000),
  specialty text not null default '' check (char_length(specialty) <= 120),
  skills jsonb not null default '[]'::jsonb check (jsonb_typeof(skills) = 'array' and jsonb_array_length(skills) <= 20),
  location text not null default '' check (char_length(location) <= 120),
  hourly_rate text not null default '' check (char_length(hourly_rate) <= 60),
  portfolio_url text not null default '' check (char_length(portfolio_url) <= 500),
  availability text not null default 'available' check (availability in ('available', 'limited', 'booked')),
  company_name text not null default '' check (char_length(company_name) <= 120),
  plan text not null default 'starter' check (plan in ('starter', 'professional', 'agency')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clients (
  client_id text primary key check (client_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  owner_uid uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  company text not null default '' check (char_length(company) <= 120),
  email text not null default '' check (char_length(email) <= 200),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_clients_owner_uid on public.clients (owner_uid);

create table if not exists public.projects (
  project_id text primary key check (project_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  owner_uid uuid not null references auth.users(id) on delete cascade,
  project_name text not null check (char_length(project_name) between 1 and 160),
  client_id text not null default '' check (char_length(client_id) <= 128),
  client_name text not null check (char_length(client_name) between 1 and 120),
  client_email text not null default '' check (char_length(client_email) <= 200),
  project_description text not null default '' check (char_length(project_description) <= 15000),
  project_status text not null default 'draft' check (project_status in ('draft', 'analyzing', 'clarifying', 'approved', 'archived')),
  latest_scope_version_number integer not null default 0 check (latest_scope_version_number between 0 and 10000),
  active_scope_version_id text not null default '' check (char_length(active_scope_version_id) <= 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_projects_owner_uid on public.projects (owner_uid);

create table if not exists public.analyses (
  analysis_id text primary key check (analysis_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  owner_uid uuid not null references auth.users(id) on delete cascade,
  project_id text not null references public.projects(project_id) on delete cascade,
  original_client_request text not null check (char_length(original_client_request) between 1 and 35000),
  structured_analysis jsonb not null check (jsonb_typeof(structured_analysis) = 'object'),
  internal_notes text not null default '' check (char_length(internal_notes) <= 10000),
  resolved_question_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(resolved_question_ids) = 'array' and jsonb_array_length(resolved_question_ids) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_analyses_owner_project on public.analyses (owner_uid, project_id);

create table if not exists public.scope_versions (
  version_id text primary key check (version_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  owner_uid uuid not null references auth.users(id) on delete cascade,
  project_id text not null references public.projects(project_id) on delete cascade,
  version_number integer not null check (version_number between 1 and 10000),
  approved_scope jsonb not null check (jsonb_typeof(approved_scope) = 'array' and jsonb_array_length(approved_scope) between 1 and 100),
  approval_status text not null check (approval_status in ('approved', 'superseded')),
  notes text not null default '' check (char_length(notes) <= 3000),
  approved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, version_number)
);
create index if not exists idx_scope_versions_owner_project on public.scope_versions (owner_uid, project_id);

create table if not exists public.change_requests (
  change_request_id text primary key check (change_request_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  owner_uid uuid not null references auth.users(id) on delete cascade,
  project_id text not null references public.projects(project_id) on delete cascade,
  scope_version_id text not null check (scope_version_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  original_request text not null check (char_length(original_request) between 1 and 20000),
  detected_changes jsonb not null default '[]'::jsonb check (jsonb_typeof(detected_changes) = 'array' and jsonb_array_length(detected_changes) <= 50),
  status text not null default 'pending_review' check (status in ('pending_review', 'reviewed', 'resolved')),
  freelancer_decision text not null default 'pending' check (freelancer_decision in ('pending', 'approved_new_version', 'declined', 'clarification_requested')),
  decision_notes text not null default '' check (char_length(decision_notes) <= 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_change_requests_owner_project on public.change_requests (owner_uid, project_id);

create table if not exists public.proposals (
  proposal_id text primary key check (proposal_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  owner_uid uuid not null references auth.users(id) on delete cascade,
  project_id text not null references public.projects(project_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  overview text not null default '' check (char_length(overview) <= 8000),
  confirmed_scope jsonb not null default '[]'::jsonb check (jsonb_typeof(confirmed_scope) = 'array' and jsonb_array_length(confirmed_scope) <= 100),
  deliverables jsonb not null default '[]'::jsonb check (jsonb_typeof(deliverables) = 'array' and jsonb_array_length(deliverables) <= 100),
  exclusions jsonb not null default '[]'::jsonb check (jsonb_typeof(exclusions) = 'array' and jsonb_array_length(exclusions) <= 50),
  assumptions jsonb not null default '[]'::jsonb check (jsonb_typeof(assumptions) = 'array' and jsonb_array_length(assumptions) <= 50),
  milestones jsonb not null default '[]'::jsonb check (jsonb_typeof(milestones) = 'array' and jsonb_array_length(milestones) <= 30),
  revision_policy text not null default '' check (char_length(revision_policy) <= 2000),
  price text not null default '' check (char_length(price) <= 200),
  payment_terms text not null default '' check (char_length(payment_terms) <= 1000),
  timeline text not null default '' check (char_length(timeline) <= 1000),
  acceptance_terms text not null default '' check (char_length(acceptance_terms) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'ready')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_proposals_owner_uid on public.proposals (owner_uid);

create table if not exists public.intake_links (
  link_id text primary key check (link_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  owner_uid uuid not null references auth.users(id) on delete cascade,
  project_id text not null references public.projects(project_id) on delete cascade,
  token_hash text not null check (char_length(token_hash) between 64 and 128),
  label text not null check (char_length(label) between 1 and 120),
  revoked boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_intake_links_owner_project on public.intake_links (owner_uid, project_id);

create table if not exists public.shared_client_briefs (
  share_id text primary key check (share_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  freelancer_uid uuid not null references auth.users(id) on delete cascade,
  freelancer_name text not null check (char_length(freelancer_name) between 1 and 120),
  freelancer_headline text not null default '' check (char_length(freelancer_headline) <= 160),
  freelancer_specialty text not null default '' check (char_length(freelancer_specialty) <= 120),
  project_id text not null references public.projects(project_id) on delete cascade,
  project_name text not null check (char_length(project_name) between 1 and 160),
  client_name text not null check (char_length(client_name) between 1 and 120),
  client_email text not null check (char_length(client_email) between 3 and 200),
  overview_summary text not null default '' check (char_length(overview_summary) <= 8000),
  confirmed_scope jsonb not null default '[]'::jsonb check (jsonb_typeof(confirmed_scope) = 'array' and jsonb_array_length(confirmed_scope) <= 100),
  deliverables jsonb not null default '[]'::jsonb check (jsonb_typeof(deliverables) = 'array' and jsonb_array_length(deliverables) <= 100),
  clarification_questions jsonb not null default '[]'::jsonb check (jsonb_typeof(clarification_questions) = 'array' and jsonb_array_length(clarification_questions) <= 40),
  client_answers jsonb not null default '{}'::jsonb check (jsonb_typeof(client_answers) = 'object'),
  client_feedback text not null default '' check (char_length(client_feedback) <= 4000),
  proposal_summary jsonb,
  status text not null default 'sent' check (status in ('sent', 'clarified', 'approved', 'change_requested')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_shared_briefs_freelancer on public.shared_client_briefs (freelancer_uid);
create index if not exists idx_shared_briefs_client_email on public.shared_client_briefs (lower(client_email));

create table if not exists public.mail_dispatches (
  mail_id text primary key check (mail_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  freelancer_uid uuid not null references auth.users(id) on delete cascade,
  project_id text not null references public.projects(project_id) on delete cascade,
  share_id text not null default '' check (char_length(share_id) <= 128),
  sender_uid uuid not null references auth.users(id) on delete cascade,
  sender_name text not null check (char_length(sender_name) between 1 and 120),
  sender_role text not null check (sender_role in ('freelancer', 'client')),
  recipient_email text not null check (char_length(recipient_email) between 3 and 200),
  recipient_name text not null check (char_length(recipient_name) between 1 and 120),
  client_email text not null check (char_length(client_email) between 3 and 200),
  subject text not null check (char_length(subject) between 1 and 200),
  body text not null check (char_length(body) between 1 and 8000),
  category text not null check (category in ('clarification', 'proposal', 'scope_notice', 'client_reply', 'general')),
  delivery_channel text not null check (delivery_channel in ('portal_and_mailto', 'resend_api')),
  status text not null default 'sent' check (status in ('sent', 'read')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_mail_dispatches_freelancer on public.mail_dispatches (freelancer_uid);
create index if not exists idx_mail_dispatches_client_email on public.mail_dispatches (lower(client_email));

-- 3. Ownership Helper (after projects exists)
create or replace function public.owns_project(p_project_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.projects p
    where p.project_id = p_project_id
      and p.owner_uid = auth.uid()
  );
$$;

-- 4. Immutability & Field-Level Guard Triggers
create or replace function public.guard_users_update()
returns trigger
language plpgsql
as $$
begin
  if new.uid is distinct from old.uid
    or new.email is distinct from old.email
    or new.plan is distinct from old.plan
    or new.created_at is distinct from old.created_at then
    raise exception 'Immutable user profile fields (uid, email, plan, created_at) cannot be changed.';
  end if;
  return new;
end;
$$;

create or replace function public.guard_shared_brief_update()
returns trigger
language plpgsql
as $$
begin
  if new.share_id is distinct from old.share_id
    or new.freelancer_uid is distinct from old.freelancer_uid
    or new.project_id is distinct from old.project_id
    or lower(new.client_email) is distinct from lower(old.client_email)
    or new.created_at is distinct from old.created_at then
    raise exception 'Immutable shared brief fields cannot be modified.';
  end if;

  if auth.uid() is not null and auth.uid() <> old.freelancer_uid then
    -- Client update: restrict to client_answers, client_feedback, status
    if new.freelancer_name is distinct from old.freelancer_name
      or new.freelancer_headline is distinct from old.freelancer_headline
      or new.freelancer_specialty is distinct from old.freelancer_specialty
      or new.project_name is distinct from old.project_name
      or new.client_name is distinct from old.client_name
      or new.overview_summary is distinct from old.overview_summary
      or new.confirmed_scope is distinct from old.confirmed_scope
      or new.deliverables is distinct from old.deliverables
      or new.clarification_questions is distinct from old.clarification_questions
      or new.proposal_summary is distinct from old.proposal_summary then
      raise exception 'Clients can only update answers, feedback, and review status.';
    end if;
    if new.status not in ('clarified', 'approved', 'change_requested') then
      raise exception 'Invalid client review status.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.guard_mail_dispatch_update()
returns trigger
language plpgsql
as $$
begin
  if new.mail_id is distinct from old.mail_id
    or new.freelancer_uid is distinct from old.freelancer_uid
    or new.project_id is distinct from old.project_id
    or new.share_id is distinct from old.share_id
    or new.sender_uid is distinct from old.sender_uid
    or new.sender_name is distinct from old.sender_name
    or new.sender_role is distinct from old.sender_role
    or new.recipient_email is distinct from old.recipient_email
    or new.recipient_name is distinct from old.recipient_name
    or new.client_email is distinct from old.client_email
    or new.subject is distinct from old.subject
    or new.body is distinct from old.body
    or new.category is distinct from old.category
    or new.delivery_channel is distinct from old.delivery_channel
    or new.created_at is distinct from old.created_at
    or new.status <> 'read' then
    raise exception 'Mail dispatches can only be marked as read.';
  end if;
  return new;
end;
$$;

create or replace function public.guard_immutable_ownership()
returns trigger
language plpgsql
as $$
begin
  if new.owner_uid is distinct from old.owner_uid
    or new.created_at is distinct from old.created_at then
    raise exception 'owner_uid and created_at are immutable.';
  end if;
  return new;
end;
$$;

-- Updated_at triggers
drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at before update on public.users for each row execute function public.set_updated_at();

drop trigger if exists trg_users_guard on public.users;
create trigger trg_users_guard before update on public.users for each row execute function public.guard_users_update();

drop trigger if exists trg_clients_updated_at on public.clients;
create trigger trg_clients_updated_at before update on public.clients for each row execute function public.set_updated_at();
drop trigger if exists trg_clients_immutable on public.clients;
create trigger trg_clients_immutable before update on public.clients for each row execute function public.guard_immutable_ownership();

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at before update on public.projects for each row execute function public.set_updated_at();
drop trigger if exists trg_projects_immutable on public.projects;
create trigger trg_projects_immutable before update on public.projects for each row execute function public.guard_immutable_ownership();

drop trigger if exists trg_analyses_updated_at on public.analyses;
create trigger trg_analyses_updated_at before update on public.analyses for each row execute function public.set_updated_at();
drop trigger if exists trg_analyses_immutable on public.analyses;
create trigger trg_analyses_immutable before update on public.analyses for each row execute function public.guard_immutable_ownership();

drop trigger if exists trg_scope_versions_updated_at on public.scope_versions;
create trigger trg_scope_versions_updated_at before update on public.scope_versions for each row execute function public.set_updated_at();
drop trigger if exists trg_scope_versions_immutable on public.scope_versions;
create trigger trg_scope_versions_immutable before update on public.scope_versions for each row execute function public.guard_immutable_ownership();

drop trigger if exists trg_change_requests_updated_at on public.change_requests;
create trigger trg_change_requests_updated_at before update on public.change_requests for each row execute function public.set_updated_at();
drop trigger if exists trg_change_requests_immutable on public.change_requests;
create trigger trg_change_requests_immutable before update on public.change_requests for each row execute function public.guard_immutable_ownership();

drop trigger if exists trg_proposals_updated_at on public.proposals;
create trigger trg_proposals_updated_at before update on public.proposals for each row execute function public.set_updated_at();
drop trigger if exists trg_proposals_immutable on public.proposals;
create trigger trg_proposals_immutable before update on public.proposals for each row execute function public.guard_immutable_ownership();

drop trigger if exists trg_intake_links_updated_at on public.intake_links;
create trigger trg_intake_links_updated_at before update on public.intake_links for each row execute function public.set_updated_at();
drop trigger if exists trg_intake_links_immutable on public.intake_links;
create trigger trg_intake_links_immutable before update on public.intake_links for each row execute function public.guard_immutable_ownership();

drop trigger if exists trg_shared_briefs_updated_at on public.shared_client_briefs;
create trigger trg_shared_briefs_updated_at before update on public.shared_client_briefs for each row execute function public.set_updated_at();
drop trigger if exists trg_shared_briefs_guard on public.shared_client_briefs;
create trigger trg_shared_briefs_guard before update on public.shared_client_briefs for each row execute function public.guard_shared_brief_update();

drop trigger if exists trg_mail_dispatches_updated_at on public.mail_dispatches;
create trigger trg_mail_dispatches_updated_at before update on public.mail_dispatches for each row execute function public.set_updated_at();
drop trigger if exists trg_mail_dispatches_guard on public.mail_dispatches;
create trigger trg_mail_dispatches_guard before update on public.mail_dispatches for each row execute function public.guard_mail_dispatch_update();

-- 5. Enable Row Level Security (RLS)
alter table public.users enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.analyses enable row level security;
alter table public.scope_versions enable row level security;
alter table public.change_requests enable row level security;
alter table public.proposals enable row level security;
alter table public.intake_links enable row level security;
alter table public.shared_client_briefs enable row level security;
alter table public.mail_dispatches enable row level security;

-- 6. RLS Policies
-- users
drop policy if exists "users_select_own" on public.users;
create policy "users_select_own" on public.users
  for select using (auth.uid() = uid);

drop policy if exists "users_insert_own" on public.users;
create policy "users_insert_own" on public.users
  for insert with check (auth.uid() = uid and public.is_verified_user() and plan = 'starter');

drop policy if exists "users_update_own" on public.users;
create policy "users_update_own" on public.users
  for update using (auth.uid() = uid and public.is_verified_user())
  with check (auth.uid() = uid and public.is_verified_user());

-- clients
drop policy if exists "clients_select_own" on public.clients;
create policy "clients_select_own" on public.clients
  for select using (auth.uid() = owner_uid);

drop policy if exists "clients_insert_own" on public.clients;
create policy "clients_insert_own" on public.clients
  for insert with check (auth.uid() = owner_uid and public.is_verified_user());

drop policy if exists "clients_update_own" on public.clients;
create policy "clients_update_own" on public.clients
  for update using (auth.uid() = owner_uid and public.is_verified_user())
  with check (auth.uid() = owner_uid and public.is_verified_user());

drop policy if exists "clients_delete_own" on public.clients;
create policy "clients_delete_own" on public.clients
  for delete using (auth.uid() = owner_uid and public.is_verified_user());

-- projects
drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own" on public.projects
  for select using (auth.uid() = owner_uid);

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own" on public.projects
  for insert with check (auth.uid() = owner_uid and public.is_verified_user());

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own" on public.projects
  for update using (auth.uid() = owner_uid and public.is_verified_user())
  with check (auth.uid() = owner_uid and public.is_verified_user());

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own" on public.projects
  for delete using (auth.uid() = owner_uid and public.is_verified_user());

-- analyses
drop policy if exists "analyses_select_own" on public.analyses;
create policy "analyses_select_own" on public.analyses
  for select using (auth.uid() = owner_uid);

drop policy if exists "analyses_insert_own" on public.analyses;
create policy "analyses_insert_own" on public.analyses
  for insert with check (auth.uid() = owner_uid and public.is_verified_user() and public.owns_project(project_id));

drop policy if exists "analyses_update_own" on public.analyses;
create policy "analyses_update_own" on public.analyses
  for update using (auth.uid() = owner_uid and public.is_verified_user())
  with check (auth.uid() = owner_uid and public.is_verified_user());

drop policy if exists "analyses_delete_own" on public.analyses;
create policy "analyses_delete_own" on public.analyses
  for delete using (auth.uid() = owner_uid and public.is_verified_user());

-- scope_versions
drop policy if exists "scope_versions_select_own" on public.scope_versions;
create policy "scope_versions_select_own" on public.scope_versions
  for select using (auth.uid() = owner_uid);

drop policy if exists "scope_versions_insert_own" on public.scope_versions;
create policy "scope_versions_insert_own" on public.scope_versions
  for insert with check (
    auth.uid() = owner_uid
    and public.is_verified_user()
    and public.owns_project(project_id)
    and approval_status = 'approved'
  );

drop policy if exists "scope_versions_update_own" on public.scope_versions;
create policy "scope_versions_update_own" on public.scope_versions
  for update using (auth.uid() = owner_uid and public.is_verified_user() and approval_status = 'approved')
  with check (auth.uid() = owner_uid and public.is_verified_user() and approval_status = 'superseded');

drop policy if exists "scope_versions_delete_own" on public.scope_versions;
create policy "scope_versions_delete_own" on public.scope_versions
  for delete using (auth.uid() = owner_uid and public.is_verified_user());

-- change_requests
drop policy if exists "change_requests_select_own" on public.change_requests;
create policy "change_requests_select_own" on public.change_requests
  for select using (auth.uid() = owner_uid);

drop policy if exists "change_requests_insert_own" on public.change_requests;
create policy "change_requests_insert_own" on public.change_requests
  for insert with check (
    auth.uid() = owner_uid
    and public.is_verified_user()
    and public.owns_project(project_id)
    and status = 'pending_review'
    and freelancer_decision = 'pending'
  );

drop policy if exists "change_requests_update_own" on public.change_requests;
create policy "change_requests_update_own" on public.change_requests
  for update using (auth.uid() = owner_uid and public.is_verified_user() and status <> 'resolved')
  with check (auth.uid() = owner_uid and public.is_verified_user());

drop policy if exists "change_requests_delete_own" on public.change_requests;
create policy "change_requests_delete_own" on public.change_requests
  for delete using (auth.uid() = owner_uid and public.is_verified_user());

-- proposals
drop policy if exists "proposals_select_own" on public.proposals;
create policy "proposals_select_own" on public.proposals
  for select using (auth.uid() = owner_uid);

drop policy if exists "proposals_insert_own" on public.proposals;
create policy "proposals_insert_own" on public.proposals
  for insert with check (auth.uid() = owner_uid and public.is_verified_user() and public.owns_project(project_id));

drop policy if exists "proposals_update_own" on public.proposals;
create policy "proposals_update_own" on public.proposals
  for update using (auth.uid() = owner_uid and public.is_verified_user())
  with check (auth.uid() = owner_uid and public.is_verified_user());

drop policy if exists "proposals_delete_own" on public.proposals;
create policy "proposals_delete_own" on public.proposals
  for delete using (auth.uid() = owner_uid and public.is_verified_user());

-- intake_links
drop policy if exists "intake_links_select_own" on public.intake_links;
create policy "intake_links_select_own" on public.intake_links
  for select using (auth.uid() = owner_uid);

drop policy if exists "intake_links_insert_own" on public.intake_links;
create policy "intake_links_insert_own" on public.intake_links
  for insert with check (
    auth.uid() = owner_uid
    and public.is_verified_user()
    and public.owns_project(project_id)
    and revoked = false
  );

drop policy if exists "intake_links_update_own" on public.intake_links;
create policy "intake_links_update_own" on public.intake_links
  for update using (auth.uid() = owner_uid and public.is_verified_user())
  with check (auth.uid() = owner_uid and public.is_verified_user());

drop policy if exists "intake_links_delete_own" on public.intake_links;
create policy "intake_links_delete_own" on public.intake_links
  for delete using (auth.uid() = owner_uid and public.is_verified_user());

-- shared_client_briefs
drop policy if exists "shared_briefs_select" on public.shared_client_briefs;
create policy "shared_briefs_select" on public.shared_client_briefs
  for select using (
    public.is_verified_user()
    and (
      freelancer_uid = auth.uid()
      or lower(client_email) = public.current_user_email()
    )
  );

drop policy if exists "shared_briefs_insert_freelancer" on public.shared_client_briefs;
create policy "shared_briefs_insert_freelancer" on public.shared_client_briefs
  for insert with check (
    public.is_verified_user()
    and freelancer_uid = auth.uid()
    and public.owns_project(project_id)
  );

drop policy if exists "shared_briefs_update_participants" on public.shared_client_briefs;
create policy "shared_briefs_update_participants" on public.shared_client_briefs
  for update using (
    public.is_verified_user()
    and (
      freelancer_uid = auth.uid()
      or lower(client_email) = public.current_user_email()
    )
  )
  with check (
    public.is_verified_user()
    and (
      freelancer_uid = auth.uid()
      or (
        lower(client_email) = public.current_user_email()
        and status in ('clarified', 'approved', 'change_requested')
      )
    )
  );

drop policy if exists "shared_briefs_delete_freelancer" on public.shared_client_briefs;
create policy "shared_briefs_delete_freelancer" on public.shared_client_briefs
  for delete using (public.is_verified_user() and freelancer_uid = auth.uid());

-- mail_dispatches
drop policy if exists "mail_dispatches_select" on public.mail_dispatches;
create policy "mail_dispatches_select" on public.mail_dispatches
  for select using (
    public.is_verified_user()
    and (
      freelancer_uid = auth.uid()
      or lower(client_email) = public.current_user_email()
    )
  );

drop policy if exists "mail_dispatches_insert" on public.mail_dispatches;
create policy "mail_dispatches_insert" on public.mail_dispatches
  for insert with check (
    public.is_verified_user()
    and sender_uid = auth.uid()
    and status = 'sent'
    and (
      (
        sender_role = 'freelancer'
        and freelancer_uid = auth.uid()
        and public.owns_project(project_id)
      )
      or
      (
        sender_role = 'client'
        and lower(client_email) = public.current_user_email()
        and share_id <> ''
        and exists (
          select 1
          from public.shared_client_briefs sb
          where sb.share_id = mail_dispatches.share_id
            and lower(sb.client_email) = public.current_user_email()
            and sb.freelancer_uid = mail_dispatches.freelancer_uid
        )
      )
    )
  );

drop policy if exists "mail_dispatches_update_read" on public.mail_dispatches;
create policy "mail_dispatches_update_read" on public.mail_dispatches
  for update using (
    public.is_verified_user()
    and (
      freelancer_uid = auth.uid()
      or lower(client_email) = public.current_user_email()
    )
  )
  with check (
    public.is_verified_user()
    and status = 'read'
    and (
      freelancer_uid = auth.uid()
      or lower(client_email) = public.current_user_email()
    )
  );

drop policy if exists "mail_dispatches_delete_freelancer" on public.mail_dispatches;
create policy "mail_dispatches_delete_freelancer" on public.mail_dispatches
  for delete using (public.is_verified_user() and freelancer_uid = auth.uid());

-- 7. Atomic Scope Version Approval RPC
create or replace function public.approve_new_scope_version(
  p_version_id text,
  p_project_id text,
  p_approved_scope jsonb,
  p_notes text default '',
  p_expected_version_number integer default null,
  p_change_request_id text default null,
  p_decision_notes text default ''
)
returns public.scope_versions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_project public.projects%rowtype;
  v_cr public.change_requests%rowtype;
  v_max_version integer := 0;
  v_server_latest integer := 0;
  v_next_version integer := 1;
  v_new_version public.scope_versions%rowtype;
begin
  if v_uid is null or not public.is_verified_user() then
    raise exception 'Verified authentication is required to lock a scope version.';
  end if;

  if jsonb_typeof(p_approved_scope) <> 'array'
    or jsonb_array_length(p_approved_scope) < 1
    or jsonb_array_length(p_approved_scope) > 100 then
    raise exception 'Select or enter between 1 and 100 approved scope items before locking a version.';
  end if;

  select *
  into v_project
  from public.projects
  where project_id = p_project_id
  for update;

  if not found then
    raise exception 'Project not found. It may have been deleted.';
  end if;

  if v_project.owner_uid <> v_uid then
    raise exception 'Permission denied: you do not own this project.';
  end if;

  select coalesce(max(version_number), 0)
  into v_max_version
  from public.scope_versions
  where project_id = p_project_id
    and owner_uid = v_uid;

  v_server_latest := greatest(coalesce(v_project.latest_scope_version_number, 0), v_max_version);

  if p_expected_version_number is not null and v_server_latest <> p_expected_version_number then
    raise exception 'Scope version conflict: project baseline is already at v% (expected v%). Refresh to review the latest scope baseline before approving.',
      v_server_latest, p_expected_version_number;
  end if;

  if p_change_request_id is not null and trim(p_change_request_id) <> '' then
    select *
    into v_cr
    from public.change_requests
    where change_request_id = p_change_request_id
    for update;

    if not found then
      raise exception 'Change request could not be found.';
    end if;

    if v_cr.owner_uid <> v_uid or v_cr.project_id <> p_project_id then
      raise exception 'Change request does not belong to this project.';
    end if;

    if v_cr.status = 'resolved' then
      raise exception 'This change request has already been resolved. Refresh Scope Guard to view the latest baseline.';
    end if;
  end if;

  v_next_version := v_server_latest + 1;

  update public.scope_versions
  set approval_status = 'superseded'
  where project_id = p_project_id
    and owner_uid = v_uid
    and approval_status = 'approved';

  insert into public.scope_versions (
    version_id,
    owner_uid,
    project_id,
    version_number,
    approved_scope,
    approval_status,
    notes,
    approved_at
  ) values (
    p_version_id,
    v_uid,
    p_project_id,
    v_next_version,
    p_approved_scope,
    'approved',
    left(coalesce(trim(p_notes), ''), 3000),
    now()
  )
  returning * into v_new_version;

  update public.projects
  set project_status = 'approved',
      latest_scope_version_number = v_next_version,
      active_scope_version_id = p_version_id
  where project_id = p_project_id
    and owner_uid = v_uid;

  if p_change_request_id is not null and trim(p_change_request_id) <> '' then
    update public.change_requests
    set status = 'resolved',
        freelancer_decision = 'approved_new_version',
        decision_notes = coalesce(
          nullif(left(trim(p_decision_notes), 3000), ''),
          'Approved into Scope Version v' || v_next_version
        )
    where change_request_id = p_change_request_id
      and owner_uid = v_uid;
  end if;

  return v_new_version;
end;
$$;
