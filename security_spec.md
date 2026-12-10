# ClarityFlow Supabase Security Specification

## 1. Data Invariants
1. Every row in `users`, `clients`, `projects`, `analyses`, `scope_versions`, `change_requests`, `proposals`, and `intake_links` is strictly private to a single authenticated and email-verified owner (`owner_uid = auth.uid()`, or `uid = auth.uid()` for `users`) via PostgreSQL Row Level Security (RLS).
2. Child records (`analyses`, `scope_versions`, `change_requests`, `proposals`, `intake_links`) reference `public.projects(project_id) ON DELETE CASCADE` and cannot be inserted without an existing parent project owned by `auth.uid()`.
3. `owner_uid`, `uid`, `email`, `plan`, and `created_at` are immutable after creation (enforced via `BEFORE UPDATE` triggers).
4. `users` cannot escalate `plan` directly to paid tiers via client writes (`plan` stays locked at `'starter'` until billing integration is added).
5. `shared_client_briefs` and `mail_dispatches` restrict access to the owning freelancer (`freelancer_uid = auth.uid()`) or the matched email-verified client (`lower(client_email) = public.current_user_email()`), and triggers prevent clients from modifying freelancer-owned scope fields.
6. `approve_new_scope_version` runs inside a PostgreSQL transaction with row-level locking (`SELECT ... FOR UPDATE`), optimistic version checks, and ownership validation.
7. Server-side AI and mail endpoints (`/api/ai/*`, `/api/mail/send`) verify Supabase JWTs via `requireSupabaseAuth` and reject unverified email accounts with HTTP 403.
