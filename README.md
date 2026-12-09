# ClarityFlow

**BriefReady — AI-Assisted Project Brief Review & Scope Protection SaaS**

ClarityFlow helps freelancers, independent developers, designers, digital agencies, and project managers transform raw client requests into structured, evidence-verified project briefs, lock versioned scope baselines, evaluate change requests with AI Scope Guard, and export client-facing Scope of Work PDFs.

**Core principle:** *Never assume. Always clarify.*

---

## Features

- **Landing Page & Configurable SaaS Packaging**: Dark navy, cyan, and purple interface with factual feature statements and configurable Starter, Professional (*Coming Soon*), and Agency (*Coming Soon*) plan tiers.
- **Firebase Authentication**: Google Sign-In, Email & Password registration/login, password reset, email verification gate, and protected workspace routes.
- **Cloud Firestore Persistence**: Per-user ownership (`ownerUid`) across `users`, `clients`, `projects`, `analyses`, `scopeVersions`, `changeRequests`, `proposals`, and `intakeLinks`.
- **Server-Side Gemini AI Analysis (`@google/genai`)**:
  - Requirement extraction classified strictly into `CONFIRMED`, `UNCLEAR`, or `MISSING`.
  - Deterministic TypeScript exact-quotation verification (downgrades unsupported `CONFIRMED` items to `UNCLEAR` and surfaces the distinction between quote authenticity and semantic interpretation).
  - Conditional phrase safeguards (`if possible`, `maybe`, `optional`, `if the budget allows`, `we may need`, `might need`, `could include`, `if time permits`, `subject to approval`).
  - Contradiction detection preserving and independently verifying both source quotations.
  - Missing information categories, deliverable extraction, and prioritized clarification questions (`HIGH`, `MEDIUM`, `LOW`).
  - Prompt injection isolation with separate `systemInstruction` and `<untrusted_client_request>` delimiters + Zod schema validation.
- **Editable Project Briefs & Versioned Scope Baselines**: Edit overviews and requirements, add private internal notes, resolve clarification questions, view analysis history, and lock approved scope baselines (`v1`, `v2`, ...).
- **AI Scope Guard**: Evaluates new client requests against the active approved baseline (`IN_SCOPE`, `NEW_SCOPE`, `UNCLEAR`, `POTENTIAL_CONFLICT`) without ever auto-approving changes or inventing fees/timelines.
- **Proposals & PDF Export (`jsPDF`)**: Editable Scope of Work proposals with freelancer-confirmed pricing, payment terms, milestones, and timelines, plus client-facing PDF export (excluding private internal notes by default).

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React, jsPDF
- **Backend**: Node.js + Express (`server.ts`), `express-rate-limit`, Zod
- **AI**: `@google/genai` (server-side only, default model `gemini-4-hydrogen` configurable via `GEMINI_MODEL`)
- **Database & Auth**: Firebase Authentication & Cloud Firestore (`firebase-applet-config.json`, `firestore.rules`)
- **Testing & Linting**: Vitest, TypeScript (`tsc --noEmit`), `@firebase/eslint-plugin-security-rules`

---

## Firebase Setup

1. Firebase is provisioned via `firebase-applet-config.json` and uses the named Firestore database (`ai-studio-6b4c29af-3adb-492a-8473-686cc8b1d6d5`).
2. `firestore.rules` enforces per-user `ownerUid == request.auth.uid` isolation, verified email writes (`email_verified == true`), server timestamp validation (`request.time`), strict field allowlists, and parent project ownership checks.
3. **Manual Firebase Console Step (Email/Password Provider)**: Google Sign-In is configured by default. To enable Email/Password registration, login, and password resets, open **Firebase Console → Authentication → Sign-in method** and enable **Email/Password**.

---

## Gemini Secret Setup

1. Open **Settings > Secrets** in Google AI Studio and ensure `GEMINI_API_KEY` is configured.
2. Optionally set `GEMINI_MODEL` (defaults to `gemini-4-hydrogen`).
3. `GEMINI_API_KEY` is accessed only on the Node server (`server/geminiService.ts`) and is never bundled into frontend assets.

---

## Development & Verification Commands

```bash
# Install dependencies
npm install

# Run full-stack development server (Express + Vite on port 3000)
npm run dev

# Run TypeScript type check
npm run lint

# Lint Firestore Security Rules
npm run lint:rules

# Run automated unit & server security tests
npm test

# Build production frontend bundle
npm run build

# Run production server (after npm run build)
NODE_ENV=production npm start
```

---

## Deployment Instructions

1. Configure `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) in your hosting environment secrets.
2. Deploy `firestore.rules` to your Firebase project (`firebase deploy --only firestore:rules` or via AI Studio DeployRules).
3. Run `npm run build` to compile the Vite frontend into `dist/`.
4. Start the server with `NODE_ENV=production npm start` (`node server.ts` listening on `PORT=3000`).

---

## Known Limitations

- **External Public Intake Submission**: Freelancers can generate high-entropy SHA-256 hashed intake token metadata inside Firestore (`/intakeLinks`), but unauthenticated public client submission endpoints remain disabled until Firebase Admin service account IAM access is configured on a user-owned Google Cloud project.
- **Email/Password Sign-In Provider**: Must be toggled on in Firebase Console (`Authentication > Sign-in method`) before Email/Password sign-up works; newly registered email accounts must verify their email address before writing to Firestore.
- **Billing**: Paid tiers (`Professional`, `Agency / Team`) are configurable in `src/shared/plans.ts` and labeled *Coming Soon* until a billing provider is connected.
