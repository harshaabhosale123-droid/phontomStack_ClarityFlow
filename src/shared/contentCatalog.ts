export interface ServiceCatalogItem {
  slug: string;
  title: string;
  category: string;
  tagline: string;
  summary: string;
  problemSolved: string;
  pipelineSteps: { title: string; detail: string }[];
  safeguards: string[];
  deliverables: string[];
  workspaceTarget: 'new-analysis' | 'briefs' | 'scope-guard' | 'proposals';
}

export interface CaseStudyItem {
  slug: string;
  title: string;
  category: 'Agency Discovery' | 'SaaS MVP' | 'Scope Protection';
  scenarioLabel: string;
  summary: string;
  challenge: string;
  rawExcerpt: string;
  clarityOutcome: string;
  breakdown: {
    confirmed: number;
    unclear: number;
    missing: number;
    conditional: number;
    contradictions: number;
  };
  keyFindings: { label: string; detail: string; status: 'CONFIRMED' | 'UNCLEAR' | 'NEW_SCOPE' }[];
  lessons: string[];
}

export type BlogCategory = 'All' | 'Requirements' | 'Scope Protection' | 'AI Safety' | 'Freelance Ops';

export interface BlogArticleItem {
  slug: string;
  title: string;
  category: Exclude<BlogCategory, 'All'>;
  publishedLabel: string;
  readTime: string;
  authorRole: string;
  excerpt: string;
  sections: { heading: string; body: string }[];
  takeaways: string[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const SERVICE_CATALOG: ServiceCatalogItem[] = [
  {
    slug: 'ai-requirement-extraction',
    title: 'AI Requirement Extraction',
    category: 'Discovery Engine',
    tagline: 'Convert unstructured client emails and transcripts into typed requirements.',
    summary:
      'Breaks messy project descriptions into individual requirements classified strictly as CONFIRMED, UNCLEAR, or MISSING.',
    problemSolved:
      'Raw client briefs often bury key constraints inside conversational paragraphs, causing freelancers to miss critical technical dependencies before quoting.',
    pipelineSteps: [
      {
        title: 'Untrusted Input Isolation',
        detail: 'Client text is wrapped in strict data delimiters separate from system analysis rules.',
      },
      {
        title: 'Atomic Requirement Decomposition',
        detail: 'Each feature, constraint, and expectation is separated into an individual requirement ID.',
      },
      {
        title: 'Strict Three-State Classification',
        detail: 'Items are tagged CONFIRMED, UNCLEAR, or MISSING—never guessed or assumed.',
      },
    ],
    safeguards: [
      'Conditional phrases automatically block CONFIRMED status.',
      'Zod schema validation rejects malformed or incomplete model payloads.',
      'Server-side execution keeps Gemini credentials isolated from the browser.',
    ],
    deliverables: [
      'Numbered requirement inventory',
      'Known constraints and unresolved decisions list',
      'Prioritized clarification question queue',
    ],
    workspaceTarget: 'new-analysis',
  },
  {
    slug: 'evidence-verification',
    title: 'Verbatim Evidence Verification',
    category: 'Verification Layer',
    tagline: 'Deterministic TypeScript quotation checks on every extracted claim.',
    summary:
      'Every requirement must carry a verbatim substring found in the original client request—unsupported claims are downgraded automatically.',
    problemSolved:
      'Standard AI summarizers often paraphrase aggressively or invent commitments that the client never actually wrote.',
    pipelineSteps: [
      {
        title: 'Exact Substring Inspection',
        detail: 'TypeScript verifies character-for-character presence in the original text.',
      },
      {
        title: 'Automatic Downgrade Gate',
        detail: 'Any CONFIRMED item lacking an exact match is downgraded to UNCLEAR.',
      },
      {
        title: 'Transparent UI Distinction',
        detail: 'Clearly informs reviewers that quote match proves authenticity only, not interpretation.',
      },
    ],
    safeguards: [
      'Zero trust in unverified AI quotations.',
      'Audit trail preserved alongside the immutable original client request.',
    ],
    deliverables: [
      'Per-requirement verification badges',
      'Inline verbatim evidence excerpts',
      'Automated safeguard audit annotations',
    ],
    workspaceTarget: 'new-analysis',
  },
  {
    slug: 'contradiction-detection',
    title: 'Contradiction Detection',
    category: 'Risk Analysis',
    tagline: 'Surface conflicting timelines, goals, and technical expectations early.',
    summary:
      'Detects mutually incompatible statements and preserves both original quotations side by side without choosing a winner.',
    problemSolved:
      'Clients frequently request rapid launch dates alongside complex integrations in the same brief without noticing the conflict.',
    pipelineSteps: [
      {
        title: 'Conflict Pair Extraction',
        detail: 'Identifies opposing constraints across timeline, scope, and platform expectations.',
      },
      {
        title: 'Dual Quotation Verification',
        detail: 'Verifies Quote A and Quote B independently against the source text.',
      },
      {
        title: 'Neutral Clarification Prompt',
        detail: 'Drafts an objective question so the client resolves the trade-off explicitly.',
      },
    ],
    safeguards: [
      'Both quotations must verify separately for full source confirmation.',
      'Never auto-picks one statement over the other.',
    ],
    deliverables: [
      'Side-by-side contradiction cards',
      'Independent quote verification status',
      'Ready-to-send clarification questions',
    ],
    workspaceTarget: 'new-analysis',
  },
  {
    slug: 'ai-scope-guard',
    title: 'AI Scope Guard',
    category: 'Scope Protection',
    tagline: 'Compare new client messages against your locked approved baseline.',
    summary:
      'Evaluates incoming client requests against versioned scope baselines and classifies deltas without ever auto-approving changes.',
    problemSolved:
      'Mid-project requests like "just add three extra pages" slowly erode margins when there is no formal baseline comparison.',
    pipelineSteps: [
      {
        title: 'Versioned Baseline Reference',
        detail: 'Compares incoming text strictly against your latest locked Scope Version.',
      },
      {
        title: 'Four-Way Delta Classification',
        detail: 'Tags each item as IN_SCOPE, NEW_SCOPE, UNCLEAR, or POTENTIAL_CONFLICT.',
      },
      {
        title: 'Explicit Freelancer Decision',
        detail: 'Requires manual confirmation before creating a new approved scope version.',
      },
    ],
    safeguards: [
      'Never modifies the approved baseline automatically.',
      'Never invents change-order pricing or deadline extensions.',
    ],
    deliverables: [
      'Change request audit log in Supabase',
      'Verbatim new-request quotation checks',
      'Versioned Scope History (v1, v2, ...)',
    ],
    workspaceTarget: 'scope-guard',
  },
  {
    slug: 'project-brief-editor',
    title: 'Brief Editor & PDF Export',
    category: 'Documentation',
    tagline: 'Refine requirements, resolve open questions, and export client briefs.',
    summary:
      'Edit overviews, manage private internal notes, resolve clarification items, and export structured client-facing PDFs.',
    problemSolved:
      'Freelancers need one place to separate client-facing agreements from private internal risk buffers.',
    pipelineSteps: [
      {
        title: 'Interactive Brief Editing',
        detail: 'Refine requirement phrasing and overview summaries before sharing.',
      },
      {
        title: 'Private Notes Isolation',
        detail: 'Internal freelancer notes stay hidden from exported PDFs unless opted in.',
      },
      {
        title: 'Client-Ready PDF Generation',
        detail: 'Produces structured ClarityFlow PDFs with approved scope version context.',
      },
    ],
    safeguards: [
      'Private internal notes excluded by default on PDF export.',
      'Previous analysis versions remain accessible in project history.',
    ],
    deliverables: [
      'Editable brief versions stored per project',
      'Question resolution tracker',
      'Clean client-facing PDF brief',
    ],
    workspaceTarget: 'briefs',
  },
  {
    slug: 'proposal-sow-builder',
    title: 'Proposal & Scope of Work Builder',
    category: 'Client Agreements',
    tagline: 'Turn approved scope into structured proposals with freelancer-owned pricing.',
    summary:
      'Organizes overview, deliverables, exclusions, and assumptions from approved scope while keeping fees and timelines strictly under your control.',
    problemSolved:
      'Writing exclusions and acceptance terms from scratch slows down quoting and leaves ambiguity around revisions.',
    pipelineSteps: [
      {
        title: 'Approved Scope Sync',
        detail: 'Pulls confirmed scope items and deliverables directly from the project.',
      },
      {
        title: 'Exclusions & Assumptions Drafting',
        detail: 'Highlights out-of-scope boundaries and unresolved client assumptions.',
      },
      {
        title: 'Freelancer Commercial Sign-Off',
        detail: 'You enter exact price, payment schedule, milestones, and target dates.',
      },
    ],
    safeguards: [
      'AI never invents prices, payment terms, or delivery dates.',
      'Full inline editing before saving or exporting PDF.',
    ],
    deliverables: [
      'Editable Scope of Work record',
      'Milestone schedule table',
      'Client-ready Proposal PDF',
    ],
    workspaceTarget: 'proposals',
  },
];

export const CASE_STUDY_CATALOG: CaseStudyItem[] = [
  {
    slug: 'b2b-marketing-site-scope-guard',
    title: 'Preventing Unbilled Additions on a B2B Website Build',
    category: 'Scope Protection',
    scenarioLabel: 'Representative Workflow Scenario',
    summary:
      'How a locked 5-page baseline caught three extra landing pages and an unscheduled payment gateway before delivery.',
    challenge:
      'After approving a five-page marketing website with a contact form, the client sent an informal follow-up asking to add three regional landing pages and Stripe checkout.',
    rawExcerpt:
      '"We love the wireframes! Also, can we add three product landing pages and an online payment gateway before launch?"',
    clarityOutcome:
      'Scope Guard flagged both additions as NEW_SCOPE with verified verbatim quotes, preserving the v1 baseline until the freelancer confirmed a formal v2 scope update.',
    breakdown: {
      confirmed: 5,
      unclear: 2,
      missing: 3,
      conditional: 1,
      contradictions: 1,
    },
    keyFindings: [
      {
        label: 'Three additional landing pages',
        detail: 'Classified NEW_SCOPE against approved "Five website pages" baseline item.',
        status: 'NEW_SCOPE',
      },
      {
        label: 'Online payment gateway',
        detail: 'Classified NEW_SCOPE — no e-commerce or checkout existed in Scope v1.',
        status: 'NEW_SCOPE',
      },
      {
        label: 'Responsive mobile styling',
        detail: 'Verified inside original approved Scope v1.',
        status: 'CONFIRMED',
      },
    ],
    lessons: [
      'Lock Scope v1 before starting visual implementation.',
      'Send Scope Guard clarification questions rather than absorbing vague "quick additions."',
    ],
  },
  {
    slug: 'saas-mvp-contradiction-discovery',
    title: 'Resolving Conflicting Launch & ERP Demands During SaaS Discovery',
    category: 'Agency Discovery',
    scenarioLabel: 'Representative Workflow Scenario',
    summary:
      'Detecting an impossible two-week deadline alongside a custom ERP integration in an incoming RFP.',
    challenge:
      'A prospective client submitted a dense four-paragraph brief mentioning a two-week launch window early on and a custom multi-region ERP sync at the end.',
    rawExcerpt:
      '"We need to launch the portal in two weeks... and the dashboard must sync live inventory across our custom multi-region ERP."',
    clarityOutcome:
      'ClarityFlow flagged the opposing timeline and integration statements side by side with both quotes verified verbatim, letting the agency propose a phased rollout.',
    breakdown: {
      confirmed: 4,
      unclear: 5,
      missing: 4,
      conditional: 2,
      contradictions: 2,
    },
    keyFindings: [
      {
        label: 'Timeline vs. ERP Complexity',
        detail: 'Both source quotations verified verbatim; neutral trade-off question generated.',
        status: 'UNCLEAR',
      },
      {
        label: 'Authentication & Role Access',
        detail: 'Confirmed via explicit client request for "customer and admin logins".',
        status: 'CONFIRMED',
      },
    ],
    lessons: [
      'Surface schedule vs. integration conflicts before quoting a fixed fee.',
      'Separate Phase 1 confirmed requirements from Phase 2 conditional wishes.',
    ],
  },
  {
    slug: 'conditional-features-triage',
    title: 'Filtering Conditional "Nice-to-Have" Requests Out of Fixed Quotes',
    category: 'SaaS MVP',
    scenarioLabel: 'Representative Workflow Scenario',
    summary:
      'Why conditional phrases like "if budget allows" and "maybe later" must never enter confirmed deliverables.',
    challenge:
      'A founder mixed core MVP features with tentative ideas ("maybe add AI chat if time permits", "optional mobile app") inside the same discovery email.',
    rawExcerpt:
      '"Core portal needs invoice downloads. Maybe add an AI assistant if time permits, and optional dark mode if budget allows."',
    clarityOutcome:
      'ClarityFlow’s conditional safeguard blocked all tentative items from CONFIRMED status and placed them into Assumptions Requiring Confirmation inside the Proposal.',
    breakdown: {
      confirmed: 6,
      unclear: 4,
      missing: 2,
      conditional: 3,
      contradictions: 0,
    },
    keyFindings: [
      {
        label: 'Invoice PDF Downloads',
        detail: 'Explicit request verified verbatim in original email.',
        status: 'CONFIRMED',
      },
      {
        label: 'AI Assistant ("if time permits")',
        detail: 'Automatically downgraded from CONFIRMED by conditional safeguard.',
        status: 'UNCLEAR',
      },
    ],
    lessons: [
      'Treat conditional wording as an open decision, never a guaranteed deliverable.',
      'Document excluded conditional items explicitly in the Scope of Work.',
    ],
  },
];

export const BLOG_ARTICLES: BlogArticleItem[] = [
  {
    slug: 'why-exact-evidence-quotes-matter-in-ai-briefs',
    title: 'Why Exact Evidence Quotations Matter When AI Reviews Client Briefs',
    category: 'AI Safety',
    publishedLabel: 'December 2026',
    readTime: '4 min read',
    authorRole: 'ClarityFlow Engineering',
    excerpt:
      'Paraphrased AI summaries hide subtle scope assumptions. Here is how deterministic substring verification keeps requirements grounded in what clients actually wrote.',
    sections: [
      {
        heading: 'The hidden risk of fluent AI summaries',
        body: 'Large language models excel at turning messy notes into polished prose—but polishing often turns a hesitant client question into what reads like a binding commitment. When freelancers copy those summaries straight into a proposal, misunderstandings happen.',
      },
      {
        heading: 'Quotation authenticity vs. semantic interpretation',
        body: 'ClarityFlow checks every extracted quotation verbatim against the original client text in TypeScript. If a quote is missing or altered, the requirement cannot remain CONFIRMED. Even when a quote matches verbatim, the UI reminds you to verify that the interpretation matches client intent.',
      },
    ],
    takeaways: [
      'Never rely on unquoted AI summaries when signing fixed-price agreements.',
      'Always separate what the client literally wrote from inferred technical tasks.',
    ],
  },
  {
    slug: 'handling-conditional-language-in-discovery',
    title: 'Spotting "If Possible" and "Maybe" Before They Become Unpaid Work',
    category: 'Requirements',
    publishedLabel: 'November 2026',
    readTime: '3 min read',
    authorRole: 'Product Workflow Team',
    excerpt:
      'Conditional phrases sound harmless in kickoff emails—until clients assume they were included in your fixed quote.',
    sections: [
      {
        heading: 'Why tentative phrasing creates scope disputes',
        body: 'Clients routinely write "if the budget allows" or "we might need" while brainstorming. Without explicit classification, freelancers either overestimate the quote or accidentally commit to building optional extras for free.',
      },
      {
        heading: 'Enforcing a deterministic conditional rule',
        body: 'ClarityFlow scans extracted text for conditional triggers and prevents them from ever being labeled CONFIRMED. Those items move directly into clarification questions and proposal exclusions until explicitly approved.',
      },
    ],
    takeaways: [
      'Keep conditional requests in an explicit Exclusions or Phase 2 section.',
      'Convert every tentative wish into a prioritized clarification question.',
    ],
  },
  {
    slug: 'versioned-scope-baselines-for-freelancers',
    title: 'How Versioned Scope Baselines Stop Mid-Project Scope Creep',
    category: 'Scope Protection',
    publishedLabel: 'November 2026',
    readTime: '5 min read',
    authorRole: 'ClarityFlow Architecture',
    excerpt:
      'Saying "that is out of scope" is much easier when you have a locked Scope v1 baseline and an objective delta report.',
    sections: [
      {
        heading: 'Locking Scope v1 after discovery',
        body: 'Once unclear items and contradictions are resolved, freelancers lock confirmed requirements into an immutable Scope Version v1. Previous versions are preserved as superseded history rather than overwritten silently.',
      },
      {
        heading: 'Evaluating new client requests without auto-approval',
        body: 'When new requests arrive mid-sprint, AI Scope Guard compares the incoming message against Scope v1 and flags NEW_SCOPE or POTENTIAL_CONFLICT items—always waiting for explicit freelancer confirmation before creating v2.',
      },
    ],
    takeaways: [
      'Never overwrite approved scope history silently.',
      'Require explicit freelancer sign-off before updating a scope baseline.',
    ],
  },
  {
    slug: 'separating-internal-notes-from-client-pdfs',
    title: 'What Belongs in a Client Brief PDF vs. Private Freelancer Notes',
    category: 'Freelance Ops',
    publishedLabel: 'October 2026',
    readTime: '3 min read',
    authorRole: 'Freelance Operations',
    excerpt:
      'Clear client documentation builds trust while private risk notes protect your delivery buffer and architecture choices.',
    sections: [
      {
        heading: 'Keep client-facing PDFs clean and objective',
        body: 'Clients want clarity on confirmed requirements, open decisions, deliverables, and approved scope versions. Sharing rough internal margin notes or candid risk reminders in a client PDF creates unnecessary friction.',
      },
      {
        heading: 'Opt-in control on export',
        body: 'ClarityFlow keeps internal freelancer notes strictly inside your private workspace by default, requiring an explicit checkbox opt-in if you ever choose to include them in an exported brief.',
      },
    ],
    takeaways: [
      'Exclude private internal notes from client PDFs by default.',
      'Always keep pricing, payment terms, and target dates freelancer-confirmed.',
    ],
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    question: 'Does ClarityFlow ever invent prices, deadlines, or client commitments?',
    answer:
      'No. ClarityFlow follows a strict "Never Assume. Always Clarify." rule. Prices, payment schedules, and target dates are entered and confirmed by the freelancer—never invented by AI.',
  },
  {
    id: 'faq-2',
    question: 'What does "Exact Quote Verified" actually guarantee?',
    answer:
      'It proves that the quoted text appears verbatim inside the original client request. It confirms quotation authenticity only—you should still verify that the AI interpretation matches client intent.',
  },
  {
    id: 'faq-3',
    question: 'Can AI Scope Guard automatically approve a change request?',
    answer:
      'No. Scope Guard never automatically approves changes or modifies your locked baseline. It classifies new requests against your active scope version and waits for your explicit decision.',
  },
  {
    id: 'faq-4',
    question: 'Is my client data or Gemini API key exposed in the browser?',
    answer:
      'No. All Gemini calls run strictly on the Node.js server using your server-side Gemini API key secret, protected by Supabase JWT verification. Private PostgreSQL records are protected with Row Level Security (RLS) restricted to your authenticated user ID.',
  },
  {
    id: 'faq-5',
    question: 'Are private internal notes included when I export a PDF brief?',
    answer:
      'By default, private internal notes are excluded from exported client-facing PDFs. You can explicitly check "Include private internal notes" if you want an internal copy.',
  },
  {
    id: 'faq-6',
    question: 'Are paid subscription tiers active right now?',
    answer:
      'Starter is available in free preview today. Professional and Agency / Team packages are structured in the codebase and clearly labeled "Coming Soon" until billing is configured.',
  },
];

export const EXPERTISE_PILLARS = [
  {
    title: 'Requirements Engineering',
    role: 'Discovery & Ambiguity Triage',
    description:
      'Decomposes unstructured client threads into verifiable requirements, constraints, and unresolved decisions.',
  },
  {
    title: 'Deterministic AI Verification',
    role: 'TypeScript Safeguard Layer',
    description:
      'Enforces exact quotation matching, conditional downgrades, and Zod schema validation on every model response.',
  },
  {
    title: 'Scope Baseline Governance',
    role: 'Versioned Change Protection',
    description:
      'Preserves immutable approved scope versions and flags mid-project additions before they turn into unbilled work.',
  },
  {
    title: 'Zero-Trust Data Isolation',
    role: 'Security & Server Architecture',
    description:
      'Enforces Supabase Row Level Security for verified owners and isolates Gemini execution on authenticated Node endpoints.',
  },
];
