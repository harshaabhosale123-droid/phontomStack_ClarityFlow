import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Compass,
  Cpu,
  FileCheck2,
  GitCompare,
  HelpCircle,
  Layers,
  PlayCircle,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import {
  AiCoordinationChatSection,
  type ChatSeedRequest,
} from '../components/AiCoordinationChatSection';
import { ContactAndNewsletterSection } from '../components/ContactAndNewsletterSection';
import { CoordinationVisualSection } from '../components/CoordinationVisualSection';
import { HeroIllustration } from '../components/HeroIllustration';
import { PerformanceChartSection } from '../components/PerformanceChartSection';
import { PublicHeader } from '../components/PublicHeader';
import {
  ScrollParallaxGlow,
  ScrollReveal,
  Tilt3DGlassCard,
} from '../components/ScrollAnimations';
import { WorkflowDiagramSection } from '../components/WorkflowDiagramSection';
import type { ClarityChatPerspective } from '../shared/schemas';
import {
  BLOG_ARTICLES,
  CASE_STUDY_CATALOG,
  EXPERTISE_PILLARS,
  FAQ_ITEMS,
  SERVICE_CATALOG,
  type BlogCategory,
  type CaseStudyItem,
} from '../shared/contentCatalog';
import { SAAS_PLANS } from '../shared/plans';

import type { PublicNavItem } from '../components/PublicHeader';

interface LandingPageProps {
  isAuthenticated: boolean;
  initialSection?: string | null;
  onConsumeInitialSection?: () => void;
  onGetStarted: () => void;
  onGoWorkspace: () => void;
  onOpenDashboard?: () => void;
  onCreateNewBrief?: () => void;
  onOpenMyBriefs?: () => void;
  onOpenService: (slug: string) => void;
  onOpenCaseStudy: (slug: string) => void;
  onOpenBlog: (slug: string) => void;
  onOpenStyleGuide: () => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    num: '1. Add Client Request',
    description: 'Paste raw client emails, chat threads, or fill in structured project intake notes.',
    icon: ClipboardList,
    accent: 'text-[#42DDF2] bg-[#42DDF2]/12 border-[#42DDF2]/30',
  },
  {
    num: '2. Review Requirements',
    description: 'Inspect extracted requirements paired with exact verbatim client quotes and verification statuses.',
    icon: SearchCheck,
    accent: 'text-[#A18BFF] bg-[#A18BFF]/12 border-[#A18BFF]/30',
  },
  {
    num: '3. Resolve Contradictions',
    description: 'Compare conflicting client statements side by side and record client clarification without silent overwrites.',
    icon: GitCompare,
    accent: 'text-amber-300 bg-amber-500/12 border-amber-400/30',
  },
  {
    num: '4. Answer Important Questions',
    description: 'Review HIGH, MEDIUM, and LOW priority questions ranked by decision impact before approving scope.',
    icon: HelpCircle,
    accent: 'text-[#42DDF2] bg-[#42DDF2]/12 border-[#42DDF2]/30',
  },
  {
    num: '5. Review Final Brief',
    description: 'Confirm what is verified, see what still needs sign-off, lock an approved baseline, or export a PDF.',
    icon: FileCheck2,
    accent: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/30',
  },
];

const CORE_CAPABILITIES = [
  {
    number: '01',
    title: 'Evidence-Based Requirement Verification',
    summary:
      'Matches every extracted requirement against the client’s exact words. Unverified or conditional phrasing cannot be marked confirmed automatically.',
    detail:
      'Separates exact quotation matches from semantic human review so assumptions never slip into scope.',
    serviceSlug: 'evidence-verification',
    icon: SearchCheck,
    accent: 'text-[#42DDF2] border-[#42DDF2]/30',
  },
  {
    number: '02',
    title: 'Contradiction Detection and Preservation',
    summary:
      'Surfaces conflicting scope, platform, budget, or timeline statements together with both original supporting quotes.',
    detail:
      'Both statements remain preserved until the client clarifies which direction applies.',
    serviceSlug: 'contradiction-detection',
    icon: GitCompare,
    accent: 'text-amber-300 border-amber-400/30',
  },
  {
    number: '03',
    title: 'Impact-Prioritized Clarification Questions',
    summary:
      'Evaluates missing or unclear details across scope, budget, timeline, functionality, and dependencies to surface HIGH-impact blockers first.',
    detail:
      'Explains why each question matters and what remains blocked if left unanswered.',
    serviceSlug: 'ai-requirement-extraction',
    icon: HelpCircle,
    accent: 'text-[#A18BFF] border-[#A18BFF]/30',
  },
];

const SERVICE_ICONS: Record<string, typeof Sparkles> = {
  'ai-requirement-extraction': Sparkles,
  'evidence-verification': SearchCheck,
  'contradiction-detection': GitCompare,
  'ai-scope-guard': ShieldCheck,
  'project-brief-editor': FileCheck2,
  'proposal-sow-builder': Briefcase,
};

const WORKFLOW_PROFILES = [
  {
    role: 'Independent Software Developer',
    focus: 'Fixed-Fee Web & SaaS Builds',
    beforeState:
      'Vague discovery threads hide integration dependencies, tentative ideas, and conflicting launch windows.',
    clarityState:
      'Every requirement is verified verbatim against client text, tentative phrases are held back from CONFIRMED scope, and open questions are sent prior to quoting.',
  },
  {
    role: 'Product Design Studio',
    focus: 'UX Audits & Design Systems',
    beforeState:
      'Clients casually ask for extra templates or brand assets mid-sprint without recognizing baseline changes.',
    clarityState:
      'Approved v1 deliverables lock cleanly inside Project Briefs while Scope Guard flags additional pages as NEW_SCOPE before studio hours slip.',
  },
  {
    role: 'Boutique Digital Agency',
    focus: 'Multi-Client Discovery & Handoff',
    beforeState:
      'Sales discovery notes, internal risk concerns, and client-facing proposals live across scattered documents.',
    clarityState:
      'Private internal notes stay workspace-only while client PDFs and Scope of Work tables reflect verified agreements and freelancer-confirmed milestones.',
  },
];

const PLAN_COMPARISON_ROWS = [
  {
    capability: 'AI Requirement Extraction & Triage',
    starter: 'Included',
    pro: 'Included',
    agency: 'Included',
  },
  {
    capability: 'Verbatim Quote & Conditional Safeguards',
    starter: 'Included',
    pro: 'Included',
    agency: 'Included',
  },
  {
    capability: 'Versioned Scope Guard Baselines',
    starter: 'Active Preview',
    pro: 'Unlimited (Soon)',
    agency: 'Team Shared (Soon)',
  },
  {
    capability: 'Proposal & Scope of Work PDF Export',
    starter: 'Included',
    pro: 'Included',
    agency: 'Agency Templates (Soon)',
  },
  {
    capability: 'Multi-Seat Team Governance',
    starter: 'Solo Owner',
    pro: 'Solo Owner',
    agency: 'Coming Soon',
  },
];

const CASE_CATEGORIES: ('All' | CaseStudyItem['category'])[] = [
  'All',
  'Scope Protection',
  'Agency Discovery',
  'SaaS MVP',
];

const BLOG_CATEGORIES: BlogCategory[] = [
  'All',
  'Requirements',
  'Scope Protection',
  'AI Safety',
  'Freelance Ops',
];

export function LandingPage({
  isAuthenticated,
  initialSection,
  onConsumeInitialSection,
  onGetStarted,
  onGoWorkspace,
  onOpenDashboard,
  onCreateNewBrief,
  onOpenMyBriefs,
  onOpenService,
  onOpenCaseStudy,
  onOpenBlog,
  onOpenStyleGuide,
}: LandingPageProps) {
  const handlePrimaryAction = onCreateNewBrief || (isAuthenticated ? onGoWorkspace : onGetStarted);
  const handleDashboardAction = onOpenDashboard || (isAuthenticated ? onGoWorkspace : onGetStarted);
  const handleMyBriefsAction = onOpenMyBriefs || (isAuthenticated ? onGoWorkspace : onGetStarted);

  const [activeNav, setActiveNav] = useState<PublicNavItem>('home');
  const [caseCategory, setCaseCategory] = useState<'All' | CaseStudyItem['category']>('All');
  const [blogCategory, setBlogCategory] = useState<BlogCategory>('All');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);
  const [chatSeed, setChatSeed] = useState<ChatSeedRequest | null>(null);

  const handleTestScenarioInChat = (
    prompt: string,
    perspective: ClarityChatPerspective,
  ) => {
    setChatSeed({
      id: Date.now(),
      prompt,
      perspective,
    });
  };

  const scrollToSection = (sectionId?: string) => {
    if (!sectionId || sectionId === 'home') {
      setActiveNav('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (sectionId === 'how-it-works') {
      setActiveNav('how-it-works');
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  useEffect(() => {
    if (initialSection) {
      const id = initialSection;
      onConsumeInitialSection?.();
      if (id === 'how-it-works') {
        setActiveNav('how-it-works');
      } else {
        setActiveNav('home');
      }
      requestAnimationFrame(() => {
        if (id === 'home') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }
  }, [initialSection, onConsumeInitialSection]);

  const visibleCaseStudies =
    caseCategory === 'All'
      ? CASE_STUDY_CATALOG
      : CASE_STUDY_CATALOG.filter((c) => c.category === caseCategory);

  const visibleArticles =
    blogCategory === 'All'
      ? BLOG_ARTICLES
      : BLOG_ARTICLES.filter((a) => a.category === blogCategory);

  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col">
      <PublicHeader
        isAuthenticated={isAuthenticated}
        activeNav={activeNav}
        onNavigateHome={scrollToSection}
        onPrimaryAction={handlePrimaryAction}
        onOpenDashboard={handleDashboardAction}
        onCreateNewBrief={handlePrimaryAction}
        onOpenMyBriefs={handleMyBriefsAction}
      />

      <main className="flex-1 relative overflow-x-clip">
        <ScrollParallaxGlow />

        {/* Hero Section */}
        <section id="home" className="relative overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
              <ScrollReveal direction="left" className="lg:col-span-6 space-y-6">
                <div className="space-y-3">
                  <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#42DDF2]">
                    ClarityFlow · NEVER ASSUME. ALWAYS CLARIFY.
                  </p>

                  <h1 className="font-serif-display text-3xl sm:text-5xl lg:text-[3.35rem] font-bold leading-[1.1] tracking-tight text-white [text-wrap:balance]">
                    Turn Unclear Client Requests Into Clear Project Briefs.
                  </h1>
                </div>

                <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
                  ClarityFlow helps freelancers, developers and project teams transform informal client requests into structured, evidence-backed project briefs. Identify confirmed requirements, uncover missing information, preserve contradictions and ask the right questions before development begins.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handlePrimaryAction}
                    className="cf-cyan-btn inline-flex items-center gap-2 px-6 py-3.5 min-h-[44px] rounded-xl text-sm sm:text-base font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <span>Create New Brief</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('how-it-works')}
                    className="cf-glass-btn inline-flex items-center gap-2 px-5 py-3.5 min-h-[44px] rounded-xl text-sm sm:text-base font-medium text-white whitespace-nowrap cursor-pointer"
                  >
                    <PlayCircle className="w-4 h-4 text-[#42DDF2]" />
                    <span>See How It Works</span>
                  </button>
                </div>

                <div className="cf-card-secondary rounded-xl p-4 border border-[#42DDF2]/20 max-w-xl">
                  <div className="text-xs font-semibold text-[#42DDF2] mb-1">
                    What happens when you click Create New Brief
                  </div>
                  <p className="text-xs sm:text-sm text-[#AAB9CC] leading-relaxed">
                    Paste a raw client email, message, or intake note. ClarityFlow extracts
                    requirements, checks quotes word-for-word against the client&apos;s request,
                    surfaces contradictions and ranked questions, and never approves scope
                    automatically.
                  </p>
                </div>
              </ScrollReveal>

              <ScrollReveal direction="right" delay={0.08} className="lg:col-span-6">
                <HeroIllustration />
              </ScrollReveal>
            </div>
          </div>
        </section>

        {/* Three Main Capabilities Section */}
        <section id="capabilities" className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
          <ScrollReveal className="max-w-2xl mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-white [text-wrap:balance]">
              Three safeguards before you agree on project scope
            </h2>
            <p className="text-sm sm:text-base text-[#AAB9CC] mt-2">
              Instead of guessing what a client meant, inspect every extracted statement alongside
              its source wording and decision impact.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {CORE_CAPABILITIES.map((cap, idx) => {
              const Icon = cap.icon;
              const dirs = ['left', 'up', 'right'] as const;
              return (
                <ScrollReveal
                  key={cap.title}
                  direction={dirs[idx % dirs.length]}
                  delay={idx * 0.06}
                  className="h-full"
                >
                  <div className="cf-card rounded-2xl p-6 flex flex-col justify-between gap-5 h-full">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl bg-white/[0.05] border flex items-center justify-center shrink-0 ${cap.accent}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-mono-data text-xs text-[#AAB9CC]">
                          {cap.number}
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold text-white leading-snug">
                        {cap.title}
                      </h3>
                      <p className="text-sm text-slate-200 leading-relaxed">{cap.summary}</p>
                      <p className="text-xs text-[#AAB9CC] leading-relaxed">{cap.detail}</p>
                    </div>

                    <div className="pt-3 border-t border-slate-400/15">
                      <button
                        type="button"
                        onClick={() => onOpenService(cap.serviceSlug)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#42DDF2] hover:underline cursor-pointer"
                      >
                        <span>Learn how this safeguard works</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* How It Works Section (5-Step Workflow) */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
          <ScrollReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">How It Works</h2>
              <p className="text-sm text-[#AAB9CC] mt-1">
                Follow five guided steps from raw client request to a verified, human-approved
                project brief.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold cursor-pointer self-start sm:self-auto"
            >
              <span>Create New Brief</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </ScrollReveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {HOW_IT_WORKS_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const stepDirs = ['left', 'up', 'down', 'up', 'right'] as const;
              return (
                <ScrollReveal
                  key={step.num}
                  direction={stepDirs[idx % stepDirs.length]}
                  delay={idx * 0.06}
                  className="h-full"
                >
                  <Tilt3DGlassCard>
                    <div className="cf-card cf-glass-interactive rounded-2xl p-5 flex flex-col gap-3 h-full">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${step.accent}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="text-sm font-semibold text-white">{step.num}</h3>
                        <p className="text-xs text-[#AAB9CC] leading-relaxed">{step.description}</p>
                      </div>
                    </div>
                  </Tilt3DGlassCard>
                </ScrollReveal>
              );
            })}
          </div>

          {/* Factual Trust Strip */}
          <ScrollReveal delay={0.12}>
            <div className="mt-8 cf-card-secondary rounded-2xl px-6 py-5 grid grid-cols-1 md:grid-cols-3 gap-4 md:divide-x md:divide-slate-400/15">
              <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-white">
                <CheckCircle2 className="w-4 h-4 text-[#42DDF2] shrink-0" />
                <span>Evidence-linked analysis</span>
              </div>
              <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-white">
                <CheckCircle2 className="w-4 h-4 text-[#A18BFF] shrink-0" />
                <span>Contradictions preserved for client review</span>
              </div>
              <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-white">
                <CheckCircle2 className="w-4 h-4 text-[#42DDF2] shrink-0" />
                <span>Human sign-off required before locking scope</span>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* AI Services & Capabilities Showcase (with dedicated Detail Pages) */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
          <ScrollReveal className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#42DDF2] mb-2">
                <Cpu className="w-4 h-4" />
                <span>AI Services &amp; Capabilities</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Built for clear client agreements
              </h2>
              <p className="text-sm sm:text-base text-[#AAB9CC] mt-2">
                Every requirement, deliverable, and scope change runs through deterministic
                TypeScript safeguards tied back to verbatim client statements.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {SERVICE_CATALOG.map((service, idx) => {
              const Icon = SERVICE_ICONS[service.slug] || Sparkles;
              const serviceDirs = ['left', 'up', 'right', 'left', 'down', 'right'] as const;
              return (
                <ScrollReveal
                  key={service.slug}
                  direction={serviceDirs[idx % serviceDirs.length]}
                  delay={(idx % 3) * 0.07}
                  className="h-full"
                >
                  <Tilt3DGlassCard>
                    <div className="cf-card cf-glass-interactive rounded-2xl p-6 flex flex-col justify-between gap-5 h-full">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-[#42DDF2]/30 flex items-center justify-center text-[#42DDF2] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                            <Icon className="w-5 h-5" />
                          </div>
                          <span className="text-xs font-medium text-[#A18BFF]">{service.category}</span>
                        </div>

                        <h3 className="text-base font-semibold text-white">{service.title}</h3>
                        <p className="text-sm text-[#AAB9CC] leading-relaxed">{service.summary}</p>
                      </div>

                      <div className="pt-3 border-t border-slate-400/15 flex items-center justify-between">
                        <span className="font-mono-data text-[11px] text-[#AAB9CC]">
                          {service.pipelineSteps.length} pipeline stages
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenService(service.slug)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#42DDF2] hover:underline cursor-pointer"
                        >
                          <span>Capability detail</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </Tilt3DGlassCard>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* Interactive Visual Pipeline & Verification Diagram */}
        <WorkflowDiagramSection onExploreServices={onOpenService} />

        {/* Freelancer-Client-AI Coordination Visual */}
        <CoordinationVisualSection onTestInChat={handleTestScenarioInChat} />

        {/* Live Animated AI Coordination Chat */}
        <AiCoordinationChatSection
          seedRequest={chatSeed}
          onOpenWorkspace={handlePrimaryAction}
        />

        {/* Data Visualization & Brief Clarity Performance Section */}
        <PerformanceChartSection onOpenCaseStudy={onOpenCaseStudy} />

        {/* Case Study & Workflow Showcase Layouts */}
        <section id="case-studies" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
          <ScrollReveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A18BFF] mb-2">
                <Layers className="w-4 h-4" />
                <span>Workflow Case Studies</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Representative Project Scenarios
              </h2>
              <p className="text-sm sm:text-base text-[#AAB9CC] mt-2">
                Explore how ClarityFlow isolates confirmed scope, flags conditional requests, and
                catches conflicting project expectations before commitments are signed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter case studies">
              {CASE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCaseCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                    caseCategory === cat
                      ? 'bg-[#42DDF2]/18 text-[#42DDF2] border border-[#42DDF2]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                      : 'bg-white/[0.04] backdrop-blur-md text-[#AAB9CC] border border-white/10 hover:text-white hover:border-white/25'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {visibleCaseStudies.map((cs, idx) => {
              const caseDirs = ['left', 'up', 'right'] as const;
              return (
              <ScrollReveal
                key={cs.slug}
                direction={caseDirs[idx % caseDirs.length]}
                delay={idx * 0.07}
                className="h-full"
              >
                <Tilt3DGlassCard>
                  <article className="cf-card cf-glass-interactive rounded-2xl p-6 flex flex-col justify-between gap-5 h-full">
                    <div className="space-y-4">
                      <div className="text-xs text-[#AAB9CC]">
                        <span className="text-[#42DDF2] font-medium">{cs.category}</span>
                        <span className="mx-2" aria-hidden="true">
                          ·
                        </span>
                        <span>{cs.scenarioLabel}</span>
                      </div>

                      <h3 className="text-lg font-semibold text-white leading-snug">{cs.title}</h3>
                      <p className="text-sm text-[#AAB9CC] leading-relaxed">{cs.summary}</p>

                      <div className="cf-card-secondary rounded-xl p-3.5 text-xs text-slate-200 italic">
                        {cs.rawExcerpt}
                      </div>
                    </div>

                    <div className="space-y-4 pt-3 border-t border-slate-400/15">
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="cf-card-secondary rounded-lg py-2 px-2">
                          <div className="font-mono-data text-sm font-bold text-[#42DDF2]">
                            {cs.breakdown.confirmed}
                          </div>
                          <div className="text-[11px] text-[#AAB9CC]">Confirmed</div>
                        </div>
                        <div className="cf-card-secondary rounded-lg py-2 px-2">
                          <div className="font-mono-data text-sm font-bold text-amber-300">
                            {cs.breakdown.unclear}
                          </div>
                          <div className="text-[11px] text-[#AAB9CC]">Unclear</div>
                        </div>
                        <div className="cf-card-secondary rounded-lg py-2 px-2">
                          <div className="font-mono-data text-sm font-bold text-[#A18BFF]">
                            {cs.breakdown.contradictions}
                          </div>
                          <div className="text-[11px] text-[#AAB9CC]">Conflicts</div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenCaseStudy(cs.slug)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#42DDF2] hover:underline cursor-pointer"
                      >
                        <span>Open scenario breakdown</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                </Tilt3DGlassCard>
              </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* Team Expertise & Freelancer Workflow Fit Section */}
        <section id="expertise" className="max-w-7xl mx-auto px-4 sm:px-8 py-14 space-y-12">
          <div>
            <ScrollReveal className="max-w-2xl mb-8">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#42DDF2] mb-2">
                <Users className="w-4 h-4" />
                <span>Engineering Architecture &amp; Expertise</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Built on deterministic verification principles
              </h2>
              <p className="text-sm sm:text-base text-[#AAB9CC] mt-2">
                ClarityFlow pairs server-side Gemini reasoning with strict TypeScript guards,
                versioned baselines, and isolated per-owner persistence.
              </p>
            </ScrollReveal>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {EXPERTISE_PILLARS.map((pillar, idx) => {
                const pillarDirs = ['left', 'up', 'down', 'right'] as const;
                return (
                <ScrollReveal
                  key={pillar.title}
                  direction={pillarDirs[idx % pillarDirs.length]}
                  delay={idx * 0.06}
                  className="h-full"
                >
                  <Tilt3DGlassCard>
                    <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-3 h-full">
                      <div className="font-mono-data text-xs text-[#42DDF2]">0{idx + 1}</div>
                      <h3 className="text-base font-semibold text-white">{pillar.title}</h3>
                      <div className="text-xs font-medium text-[#A18BFF]">{pillar.role}</div>
                      <p className="text-xs text-[#AAB9CC] leading-relaxed">{pillar.description}</p>
                    </div>
                  </Tilt3DGlassCard>
                </ScrollReveal>
                );
              })}
            </div>
          </div>

          <div className="space-y-6">
            <ScrollReveal className="max-w-2xl">
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Designed around real freelancer delivery roles
              </h3>
              <p className="text-sm text-[#AAB9CC] mt-1">
                Structured discovery workflows tailored to how independent builders, studios, and
                agencies protect project scope.
              </p>
            </ScrollReveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {WORKFLOW_PROFILES.map((profile, idx) => {
                const profileDirs = ['left', 'down', 'right'] as const;
                return (
                <ScrollReveal
                  key={profile.role}
                  direction={profileDirs[idx % profileDirs.length]}
                  delay={idx * 0.07}
                  className="h-full"
                >
                  <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-4 h-full">
                    <div>
                      <div className="text-xs font-medium text-[#42DDF2]">{profile.focus}</div>
                      <h4 className="text-base font-semibold text-white mt-1">{profile.role}</h4>
                    </div>

                    <div className="cf-card-secondary rounded-xl p-3.5 space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#AAB9CC]">
                        Typical Risk
                      </div>
                      <p className="text-xs text-[#AAB9CC] leading-relaxed">{profile.beforeState}</p>
                    </div>

                    <div className="cf-card-secondary rounded-xl p-3.5 space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#42DDF2]">
                        With ClarityFlow
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">{profile.clarityState}</p>
                    </div>
                  </div>
                </ScrollReveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pricing Section + Comparison Matrix */}
        <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-8 py-14 space-y-10">
          <ScrollReveal className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Plans &amp; Packaging</h2>
            <p className="text-sm sm:text-base text-[#AAB9CC] mt-2">
              Start analyzing project briefs today. Paid billing tiers are configurable and clearly
              marked as coming soon until billing is enabled.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {SAAS_PLANS.map((plan, idx) => {
              const planDirs = ['left', 'up', 'right'] as const;
              return (
              <ScrollReveal
                key={plan.id}
                direction={planDirs[idx % planDirs.length]}
                delay={idx * 0.07}
                className="h-full"
              >
                <Tilt3DGlassCard>
                  <div
                    className={`cf-card cf-glass-interactive rounded-2xl p-7 flex flex-col justify-between space-y-6 h-full ${
                      plan.id === 'professional'
                        ? 'cf-gloss-sheen border-[#42DDF2]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_22px_50px_-20px_rgba(66,221,242,0.25)]'
                        : ''
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-xl font-semibold text-white">{plan.name}</h3>
                          <p className="text-xs text-[#AAB9CC] mt-0.5">{plan.audience}</p>
                        </div>
                        <span className="text-xs font-medium text-[#42DDF2]">
                          {plan.billingStatus}
                        </span>
                      </div>

                      <div className="text-2xl font-bold text-white">{plan.pricingLabel}</div>
                      <p className="text-sm text-[#AAB9CC] leading-relaxed">{plan.description}</p>

                      <ul className="space-y-2.5 pt-2 border-t border-slate-400/15">
                        {plan.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2.5 text-sm text-slate-200">
                            <CheckCircle2 className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {plan.id === 'starter' ? (
                      <button
                        type="button"
                        onClick={handlePrimaryAction}
                        className="cf-cyan-btn w-full py-2.5 px-4 rounded-xl text-sm font-semibold cursor-pointer"
                      >
                        {isAuthenticated ? 'Go to Workspace' : 'Start Free Preview'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-[#192C42] text-[#AAB9CC] border border-slate-400/20 cursor-not-allowed"
                      >
                        Billing Coming Soon
                      </button>
                    )}
                  </div>
                </Tilt3DGlassCard>
              </ScrollReveal>
              );
            })}
          </div>

          {/* Package Comparison Table */}
          <ScrollReveal delay={0.1}>
            <div className="cf-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-400/15 bg-[#101E30]/70 text-xs uppercase tracking-wider text-[#AAB9CC]">
                      <th className="py-3.5 px-5 font-semibold">Workflow Capability</th>
                      <th className="py-3.5 px-5 font-semibold text-white">Starter</th>
                      <th className="py-3.5 px-5 font-semibold text-white">Professional</th>
                      <th className="py-3.5 px-5 font-semibold text-white">Agency / Team</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400/10 text-xs sm:text-sm">
                    {PLAN_COMPARISON_ROWS.map((row) => (
                      <tr key={row.capability} className="hover:bg-[#192C42]/50 transition-colors">
                        <td className="py-3.5 px-5 font-medium text-white">{row.capability}</td>
                        <td className="py-3.5 px-5 text-[#42DDF2]">{row.starter}</td>
                        <td className="py-3.5 px-5 text-[#AAB9CC]">{row.pro}</td>
                        <td className="py-3.5 px-5 text-[#AAB9CC]">{row.agency}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* Blog & Engineering Insights with Category Filter */}
        <section id="blog" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
          <ScrollReveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#42DDF2] mb-2">
                <BookOpen className="w-4 h-4" />
                <span>Engineering &amp; Freelance Journal</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Guides on Discovery &amp; Scope Protection
              </h2>
              <p className="text-sm sm:text-base text-[#AAB9CC] mt-2">
                Practical playbooks covering verbatim evidence checks, conditional phrasing, and
                clean client PDF handoffs.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter blog categories">
              {BLOG_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBlogCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                    blogCategory === cat
                      ? 'bg-[#42DDF2]/18 text-[#42DDF2] border border-[#42DDF2]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                      : 'bg-white/[0.04] backdrop-blur-md text-[#AAB9CC] border border-white/10 hover:text-white hover:border-white/25'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {visibleArticles.map((article, idx) => (
              <ScrollReveal
                key={article.slug}
                direction={idx % 2 === 0 ? 'left' : 'right'}
                delay={(idx % 2) * 0.07}
                className="h-full"
              >
                <article className="cf-card cf-glass-interactive rounded-2xl p-6 flex flex-col justify-between gap-4 h-full">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#AAB9CC]">
                      <span className="text-[#42DDF2] font-medium">{article.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{article.publishedLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{article.readTime}</span>
                    </div>

                    <h3 className="text-lg font-semibold text-white leading-snug">{article.title}</h3>
                    <p className="text-sm text-[#AAB9CC] leading-relaxed">{article.excerpt}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-400/15 flex items-center justify-between">
                    <span className="text-xs text-[#AAB9CC]">{article.authorRole}</span>
                    <button
                      type="button"
                      onClick={() => onOpenBlog(article.slug)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#42DDF2] hover:underline cursor-pointer"
                    >
                      <span>Read article</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/* Frequently Asked Questions Accordion */}
        <section id="faq" className="max-w-5xl mx-auto px-4 sm:px-8 py-14">
          <ScrollReveal className="max-w-2xl mb-8">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A18BFF] mb-2">
              <HelpCircle className="w-4 h-4" />
              <span>Frequently Asked Questions</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Clarity on AI Safeguards &amp; Security
            </h2>
          </ScrollReveal>

          <ScrollReveal delay={0.08}>
            <div className="space-y-3">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id} className="cf-card rounded-2xl overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                      className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[#192C42]/40 transition-colors"
                    >
                      <span className="text-sm sm:text-base font-semibold text-white">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#42DDF2] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-5 pt-1 text-sm text-[#AAB9CC] leading-relaxed border-t border-slate-400/10">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </ScrollReveal>
        </section>

        {/* Contact & Newsletter Section */}
        <ContactAndNewsletterSection />
      </main>

      <footer className="border-t border-white/10 bg-[#101E30]/60 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#AAB9CC]">
          <div className="flex items-center gap-2.5 text-white font-semibold">
            <BrandMark size={20} />
            <span>ClarityFlow</span>
            <span className="text-[#AAB9CC] font-normal">· Never assume. Always clarify.</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5">
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#features" className="hover:text-white transition-colors">
              Capabilities
            </a>
            <a href="#coordination" className="hover:text-white transition-colors">
              Coordination
            </a>
            <a href="#ai-chat" className="hover:text-white transition-colors">
              AI Chat
            </a>
            <a href="#case-studies" className="hover:text-white transition-colors">
              Case Studies
            </a>
            <a href="#blog" className="hover:text-white transition-colors">
              Blog
            </a>
            <a href="#faq" className="hover:text-white transition-colors">
              FAQ
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
            <button
              type="button"
              onClick={onOpenStyleGuide}
              className="inline-flex items-center gap-1.5 text-[#42DDF2] hover:underline cursor-pointer font-medium"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Style Guide</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
