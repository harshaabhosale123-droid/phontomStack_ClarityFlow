import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  GitCompare,
  HelpCircle,
  PlayCircle,
  SearchCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { HeroIllustration } from '../components/HeroIllustration';
import { SAAS_PLANS } from '../shared/plans';

interface LandingPageProps {
  isAuthenticated: boolean;
  onGetStarted: () => void;
  onGoWorkspace: () => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    num: '1. Paste Request',
    description: 'Drop raw client notes or project requirements.',
    icon: ClipboardList,
    accent: 'text-[#42DDF2] bg-[#42DDF2]/12 border-[#42DDF2]/30',
  },
  {
    num: '2. AI Analysis',
    description: 'Detect gaps, unclear requirements and contradictions.',
    icon: SearchCheck,
    accent: 'text-[#A18BFF] bg-[#A18BFF]/12 border-[#A18BFF]/30',
  },
  {
    num: '3. Get Project Brief',
    description: 'Generate a structured evidence-based project brief.',
    icon: FileCheck2,
    accent: 'text-[#42DDF2] bg-[#42DDF2]/12 border-[#42DDF2]/30',
  },
];

const CORE_FEATURES = [
  {
    title: 'AI Requirement Extraction',
    description:
      'Break unstructured client emails and discovery notes into Confirmed, Unclear, and Missing requirements.',
    icon: Sparkles,
  },
  {
    title: 'Evidence Verification',
    description:
      'Every extracted requirement is checked verbatim against the original client text—unverified claims are automatically downgraded.',
    icon: SearchCheck,
  },
  {
    title: 'Contradiction Detection',
    description:
      'Surface conflicting client statements side by side with both original quotations preserved and neutral clarification prompts.',
    icon: GitCompare,
  },
  {
    title: 'Smart Clarification Questions',
    description:
      'Generate prioritized HIGH, MEDIUM, and LOW questions linked directly to ambiguous or missing requirements.',
    icon: HelpCircle,
  },
  {
    title: 'Project Brief Generation',
    description:
      'Review, edit, add private freelancer notes, resolve open questions, and export client-facing PDFs in one click.',
    icon: FileCheck2,
  },
  {
    title: 'Freelancer Scope Protection',
    description:
      'Lock approved scope baselines as versioned records and run AI Scope Guard against new client requests before agreeing to changes.',
    icon: ShieldCheck,
  },
];

export function LandingPage({ isAuthenticated, onGetStarted, onGoWorkspace }: LandingPageProps) {
  const handlePrimaryAction = isAuthenticated ? onGoWorkspace : onGetStarted;

  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col">
      {/* Header matching 3-zone Top Bar Contract & reference screenshot */}
      <header className="sticky top-0 z-30 bg-[#101E30]/95 backdrop-blur-md border-b border-slate-400/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
          <a
            href="#home"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <BrandMark size={28} />
            <span>ClarityFlow</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#AAB9CC]">
            <a href="#home" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a
              href="#how-it-works"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#pricing" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="cf-cyan-btn px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open Workspace' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section id="home" className="relative overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
              <div className="lg:col-span-6 space-y-6">
                <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#42DDF2]">
                  AI-POWERED REQUIREMENTS PLATFORM
                </p>

                <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-[3.75rem] font-bold leading-[1.08] tracking-tight text-white [text-wrap:balance]">
                  From Confusion
                  <br />
                  to <span className="text-[#42DDF2]">Clarity</span>
                </h1>

                <p className="text-base sm:text-lg text-[#AAB9CC] leading-relaxed max-w-xl">
                  ClarityFlow analyzes client requests, identifies gaps, detects contradictions and
                  transforms vague requirements into structured, evidence-based project briefs.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={handlePrimaryAction}
                    className="cf-cyan-btn inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <span>Start Analyzing</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <a
                    href="#how-it-works"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm sm:text-base font-medium text-white bg-[#15263B] border border-slate-400/20 hover:border-[#42DDF2]/50 transition-colors whitespace-nowrap"
                  >
                    <PlayCircle className="w-4 h-4 text-[#42DDF2]" />
                    <span>See How It Works</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <HeroIllustration />
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">How It Works</h2>
            <p className="text-sm text-[#AAB9CC] mt-1">
              Never assume. Always clarify before committing to a timeline or price.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {HOW_IT_WORKS_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.num}
                  className="cf-card rounded-2xl p-6 flex items-start gap-4 hover:border-[#42DDF2]/35 transition-colors"
                >
                  <div
                    className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${step.accent}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold text-white">{step.num}</h3>
                    <p className="text-sm text-[#AAB9CC] leading-relaxed">{step.description}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Factual Trust Strip — no fabricated customer metrics */}
          <div className="mt-8 cf-card-secondary rounded-2xl px-6 py-5 grid grid-cols-1 md:grid-cols-3 gap-4 md:divide-x md:divide-slate-400/15">
            <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-white">
              <CheckCircle2 className="w-4 h-4 text-[#42DDF2] shrink-0" />
              <span>Evidence-linked analysis</span>
            </div>
            <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-white">
              <CheckCircle2 className="w-4 h-4 text-[#A18BFF] shrink-0" />
              <span>Freelancer-focused workflow</span>
            </div>
            <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-white">
              <CheckCircle2 className="w-4 h-4 text-[#42DDF2] shrink-0" />
              <span>Scope-aware project management</span>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Built for clear client agreements
            </h2>
            <p className="text-sm sm:text-base text-[#AAB9CC] mt-2">
              Every requirement, deliverable, and scope change is tied back to verifiable client
              statements so nothing slips through discovery.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {CORE_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="cf-card rounded-2xl p-6 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-[#192C42] border border-[#42DDF2]/25 flex items-center justify-center text-[#42DDF2]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-white">{feat.title}</h3>
                  <p className="text-sm text-[#AAB9CC] leading-relaxed">{feat.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Plans &amp; Packaging</h2>
            <p className="text-sm sm:text-base text-[#AAB9CC] mt-2">
              Start analyzing project briefs today. Paid billing tiers are configurable and clearly
              marked as coming soon until billing is enabled.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {SAAS_PLANS.map((plan) => (
              <div
                key={plan.id}
                className={`cf-card rounded-2xl p-7 flex flex-col justify-between space-y-6 ${
                  plan.id === 'professional' ? 'border-[#42DDF2]/40' : ''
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
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-400/15 bg-[#101E30]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#AAB9CC]">
          <div className="flex items-center gap-2.5 text-white font-semibold">
            <BrandMark size={20} />
            <span>ClarityFlow</span>
            <span className="text-[#AAB9CC] font-normal">· Never assume. Always clarify.</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
