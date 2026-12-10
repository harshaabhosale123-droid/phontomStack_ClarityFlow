-- ClarityFlow Migration 002: AI-Clarified Client Request Marketplace & Expiration Notifications
-- Run this migration in the Supabase SQL Editor when deploying multi-instance persistence.

create table if not exists public.client_requests (
  request_id text primary key check (request_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  client_uid uuid not null references auth.users(id) on delete cascade,
  client_name text not null check (char_length(client_name) between 1 and 120),
  client_email text not null check (char_length(client_email) between 3 and 200),
  company_name text not null default '' check (char_length(company_name) <= 120),
  project_title text not null check (char_length(project_title) between 2 and 160),
  raw_request text not null check (char_length(raw_request) between 15 and 25000),
  clarified_summary text not null check (char_length(clarified_summary) between 5 and 8000),
  target_category text not null default 'General Project' check (char_length(target_category) <= 120),
  budget_hint text not null default 'To be quoted' check (char_length(budget_hint) <= 120),
  timeline_hint text not null default 'To be confirmed' check (char_length(timeline_hint) <= 120),
  confirmed_scope jsonb not null default '[]'::jsonb check (jsonb_typeof(confirmed_scope) = 'array'),
  deliverables jsonb not null default '[]'::jsonb check (jsonb_typeof(deliverables) = 'array'),
  clarification_questions jsonb not null default '[]'::jsonb check (jsonb_typeof(clarification_questions) = 'array'),
  client_answers jsonb not null default '{}'::jsonb check (jsonb_typeof(client_answers) = 'object'),
  structured_analysis jsonb not null default '{}'::jsonb check (jsonb_typeof(structured_analysis) = 'object'),
  status text not null default 'open' check (status in ('open', 'accepted', 'cancelled')),
  accepted_by_uid uuid references auth.users(id) on delete set null,
  accepted_by_name text not null default '',
  accepted_by_email text not null default '',
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_client_requests_status on public.client_requests (status);
create index if not exists idx_client_requests_client_uid on public.client_requests (client_uid);

create table if not exists public.freelancer_notifications (
  notification_id text primary key check (notification_id ~ '^[a-zA-Z0-9_\-]{1,128}$'),
  recipient_uid uuid not null references auth.users(id) on delete cascade,
  request_id text not null references public.client_requests(request_id) on delete cascade,
  project_title text not null,
  type text not null check (type in ('proposal_expired', 'new_request')),
  title text not null,
  message text not null,
  accepted_by_name text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_freelancer_notifications_recipient
  on public.freelancer_notifications (recipient_uid, read, created_at desc);

alter table public.client_requests enable row level security;
alter table public.freelancer_notifications enable row level security;

drop policy if exists "client_requests_select_verified" on public.client_requests;
create policy "client_requests_select_verified" on public.client_requests
  for select using (public.is_verified_user());

drop policy if exists "client_requests_insert_own" on public.client_requests;
create policy "client_requests_insert_own" on public.client_requests
  for insert with check (public.is_verified_user() and client_uid = auth.uid() and status = 'open');

drop policy if exists "freelancer_notifications_select_own" on public.freelancer_notifications;
create policy "freelancer_notifications_select_own" on public.freelancer_notifications
  for select using (public.is_verified_user() and recipient_uid = auth.uid());

drop policy if exists "freelancer_notifications_update_own" on public.freelancer_notifications;
create policy "freelancer_notifications_update_own" on public.freelancer_notifications
  for update using (public.is_verified_user() and recipient_uid = auth.uid())
  with check (public.is_verified_user() and recipient_uid = auth.uid() and read = true);

create or replace function public.accept_client_request(
  p_request_id text,
  p_freelancer_name text,
  p_freelancer_email text
)
returns public.client_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.client_requests%rowtype;
begin
  if v_uid is null or not public.is_verified_user() then
    raise exception 'Verified authentication is required to accept a client request.';
  end if;

  select *
  into v_req
  from public.client_requests
  where request_id = p_request_id
  for update;

  if not found then
    raise exception 'Client request not found.';
  end if;

  if v_req.status <> 'open' then
    raise exception 'Proposal Expired: This project brief has already been accepted by %.',
      coalesce(nullif(v_req.accepted_by_name, ''), 'another freelancer');
  end if;

  update public.client_requests
  set status = 'accepted',
      accepted_by_uid = v_uid,
      accepted_by_name = left(coalesce(nullif(trim(p_freelancer_name), ''), 'Freelancer'), 120),
      accepted_by_email = lower(left(coalesce(trim(p_freelancer_email), ''), 200)),
      accepted_at = now(),
      updated_at = now()
  where request_id = p_request_id
  returning * into v_req;

  insert into public.freelancer_notifications (
    notification_id,
    recipient_uid,
    request_id,
    project_title,
    type,
    title,
    message,
    accepted_by_name,
    read
  )
  select
    'ntf_' || replace(gen_random_uuid()::text, '-', ''),
    u.uid,
    v_req.request_id,
    v_req.project_title,
    'proposal_expired',
    'Proposal Expired: ' || v_req.project_title,
    'Proposal Expired — "' || v_req.project_title || '" was accepted by ' || v_req.accepted_by_name || '. This brief is no longer accepting proposals.',
    v_req.accepted_by_name,
    false
  from public.users u
  where u.uid <> v_uid
    and coalesce(u.portal_role, 'freelancer') = 'freelancer';

  return v_req;
end;
$$;
