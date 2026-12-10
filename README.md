# ClarityFlow

**BriefReady — AI-Assisted Project Brief Review & Scope Protection SaaS**

ClarityFlow helps freelancers, independent developers, designers, digital agencies, and project managers transform raw client requests into structured, evidence-verified project briefs, lock versioned scope baselines, evaluate change requests with AI Scope Guard, and export client-facing Scope of Work PDFs.

**Core principle:** *Never assume. Always clarify.*

---

## Features

- **Landing Page & Configurable SaaS Packaging**: Dark navy, cyan, and purple interface with factual feature statements and configurable Starter, Professional (*Coming Soon*), and Agency (*Coming Soon*) plan tiers.
- **Supabase Authentication**: Google OAuth Sign-In, Email & Password registration/login, password reset, email verification gate, and protected freelancer & client portal routes.
- **Supabase PostgreSQL + Row Level Security (RLS)**: Per-user ownership (`owner_uid`) and verified participant access across `users`, `clients`, `projects`, `analyses`, `scope_versions`, `change_requests`, `proposals`, `intake_links`, `shared_client_briefs`, and `mail_dispatches`, plus an atomic `approve_new_scope_version` PostgreSQL RPC function.
- **Server-Side Gemini AI Analysis (`@google/genai`)**:
  - Requirement extraction classified strictly into `CONFIRMED`, `UNCLEAR`, or `MISSING`.
  - Deterministic TypeScript exact-quotation verification (downgrades unsupported `CONFIRMED` items to `UNCLEAR` and surfaces the distinction between quote authenticity and semantic interpretation).
  - Conditional phrase safeguards (`if possible`, `maybe`, `optional`, `if the budget allows`, `we may need`, `might need`, `could include`, `if time permits`, `subject to approval`).
  - Contradiction detection preserving and independently verifying both source quotations.
  - Missing information categories, deliverable extraction, and prioritized clarification questions (`HIGH`, `MEDIUM`, `LOW`).
  - Prompt injection isolation with separate `systemInstruction` and JSON input boundaries + Zod schema validation.
- **Editable Project Briefs & Versioned Scope Baselines**: Edit overviews and requirements, add private internal notes, resolve clarification questions, view analysis history, and lock approved scope baselines (`v1`, `v2`, ...).
- **AI Scope Guard**: Evaluates new client requests against the active approved baseline (`IN_SCOPE`, `NEW_SCOPE`, `UNCLEAR`, `POTENTIAL_CONFLICT`) without ever auto-approving changes or inventing fees/timelines.
- **Proposals & PDF Export (`jsPDF`)**: Editable Scope of Work proposals with freelancer-confirmed pricing, payment terms, milestones, and timelines, plus client-facing PDF export (excluding private internal notes by default).

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React, jsPDF
- **Backend**: Node.js + Express (`server.ts`, Vercel entrypoint `api/index.ts`), `express-rate-limit`, Zod
- **AI**: `@google/genai` (server-side only, default model `gemini-4-hydrogen` configurable via `GEMINI_MODEL`)
- **Database & Auth**: Supabase Auth & PostgreSQL with Row Level Security (`supabase/migrations/001_initial_schema.sql`)
- **Testing & Linting**: Vitest, TypeScript (`tsc --noEmit`)

---

## Supabase Setup

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard and execute [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) to create all tables, triggers, Row Level Security policies, and the `approve_new_scope_version` RPC function.
3. In **Authentication → URL Configuration**, add your local and deployed URLs (e.g., `http://localhost:3000` and your Vercel URL) to **Site URL** and **Redirect URLs**.
4. In **Authentication → Providers**, ensure **Email** is enabled (with email confirmation enabled) and configure **Google** OAuth if using Google Sign-In.
5. Set the following environment variables (locally in `.env`, or in Vercel Project Settings):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_URL` (optional server override, falls back to `VITE_SUPABASE_URL`)
   - `SUPABASE_ANON_KEY` (optional server override, falls back to `VITE_SUPABASE_ANON_KEY`)
   - `GEMINI_API_KEY` (server-side only)

---

## Gemini Secret Setup

1. Add `GEMINI_API_KEY` to your `.env` file or hosting provider environment secrets.
2. Optionally set `GEMINI_MODEL` (defaults to `gemini-4-hydrogen`).
3. `GEMINI_API_KEY` is accessed only on the Node server (`server/geminiService.ts`) and is never bundled into frontend assets.

---

## Known Limitations

- **External Public Intake Submission**: Freelancers can generate high-entropy SHA-256 hashed intake token metadata inside Supabase (`intake_links`), while unauthenticated public client intake submission remains disabled until a dedicated `SUPABASE_SERVICE_ROLE_KEY` verification handler is enabled.
- **Billing**: Paid tiers (`Professional`, `Agency / Team`) are configurable in `src/shared/plans.ts` and labeled *Coming Soon* until a billing provider is connected.
