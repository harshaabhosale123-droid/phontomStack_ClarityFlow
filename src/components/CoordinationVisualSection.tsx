import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Cpu,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import type { ClarityChatPerspective } from '../shared/schemas';
import { Scroll3DChartStage, ScrollReveal, Tilt3DGlassCard } from './ScrollAnimations';

interface CoordinationStage {
  id: 'intake' | 'clarify' | 'scope-check';
  tabLabel: string;
  headline: string;
  clientSignalTitle: string;
  clientMessage: string;
  clientMeta: string;
  aiChecks: string[];
  aiMediatorSummary: string;
  freelancerActionTitle: string;
  freelancerOutcome: string;
  freelancerMeta: string;
  chatPerspective: ClarityChatPerspective;
  chatPrompt: string;
}

const COORDINATION_STAGES: CoordinationStage[] = [
  {
    id: 'intake',
    tabLabel: '01. Discovery Intake',
    headline: 'Raw ideas become structured questions before quoting',
    clientSignalTitle: 'Client Discovery Note',
    clientMessage:
      '“We need a custom booking portal with Stripe checkout, and maybe a referral rewards engine if budget fits.”',
    clientMeta: 'Mixed must-haves · Conditional phrasing',
    aiChecks: [
      'Booking + Stripe quoted verbatim as CONFIRMED candidates',
      '“maybe a referral rewards engine” held back as UNCLEAR',
      'Missing budget band & launch window flagged',
    ],
    aiMediatorSummary:
      'ClarityFlow isolates confirmed core booking deliverables from tentative add-ons so neither side assumes free scope.',
    freelancerActionTitle: 'Freelancer Brief Review',
    freelancerOutcome:
      'Quotes core booking flow clearly and sends 3 targeted clarification questions on referrals before locking price.',
    freelancerMeta: 'Zero guesswork · Clean baseline prep',
    chatPerspective: 'freelancer',
    chatPrompt:
      'A client wrote: "We need a custom booking portal with Stripe checkout, and maybe a referral rewards engine if budget fits." Which parts should stay out of confirmed v1 scope and what questions should I ask?',
  },
  {
    id: 'clarify',
    tabLabel: '02. Neutral Alignment',
    headline: 'Polite, jargon-free alignment between Client and Freelancer',
    clientSignalTitle: 'Client Clarification Reply',
    clientMessage:
      '“Let’s launch core bookings + Stripe in Phase 1 first, and revisit referrals after customer feedback.”',
    clientMeta: 'Clear phase split · Explicit confirmation',
    aiChecks: [
      'Phase 1 scope items promoted by freelancer to v1 baseline',
      'Referral engine recorded under explicit Proposal Exclusions',
      'Acceptance criteria aligned in plain language',
    ],
    aiMediatorSummary:
      'AI translates technical scope boundaries into neutral, collaborative wording that builds mutual trust.',
    freelancerActionTitle: 'Locked Scope Baseline v1',
    freelancerOutcome:
      'Publishes Scope of Work PDF showing exact inclusions, exclusions, and agreed handoff milestones.',
    freelancerMeta: 'Mutual sign-off · Auditable PDF',
    chatPerspective: 'joint',
    chatPrompt:
      'Help both the client and freelancer agree on splitting a project into Phase 1 (core website + contact workflow) and Phase 2 (customer loyalty portal) without friction.',
  },
  {
    id: 'scope-check',
    tabLabel: '03. Mid-Sprint Guard',
    headline: 'Unexpected mid-project requests never silently expand work',
    clientSignalTitle: 'Mid-Sprint Client Message',
    clientMessage:
      '“Quick thought—can we also add multi-currency invoicing and an admin analytics export before Friday?”',
    clientMeta: 'New deliverables · Tight deadline risk',
    aiChecks: [
      'Compared verbatim against Locked Scope Baseline v1',
      'Classified as NEW_SCOPE — never auto-approved',
      'Neutral impact & timeline question drafted for review',
    ],
    aiMediatorSummary:
      'Scope Guard surfaces the delta calmly and lets the freelancer choose: approve v2, request clarity, or defer.',
    freelancerActionTitle: 'Protected Change Decision',
    freelancerOutcome:
      'Sends a constructive Phase 2 change option while keeping Friday’s Phase 1 launch on track.',
    freelancerMeta: 'Freelancer decides · Client stays informed',
    chatPerspective: 'client',
    chatPrompt:
      'A client asks mid-project: "Quick thought—can we also add multi-currency invoicing before Friday?" Draft a polite, transparent coordination message explaining how it fits outside v1 scope.',
  },
];

export function CoordinationVisualSection({
  onTestInChat,
}: {
  onTestInChat?: (prompt: string, perspective: ClarityChatPerspective) => void;
}) {
  const [activeId, setActiveId] = useState<CoordinationStage['id']>('intake');
  const stage =
    COORDINATION_STAGES.find((item) => item.id === activeId) || COORDINATION_STAGES[0];

  const handleTriggerChat = () => {
    if (onTestInChat) {
      onTestInChat(stage.chatPrompt, stage.chatPerspective);
    }
    document.getElementById('ai-chat')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section id="coordination" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
      <Scroll3DChartStage>
        <div className="cf-card rounded-2xl p-6 sm:p-8 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#42DDF2]">
                <ArrowLeftRight className="w-4 h-4" />
                <span>Freelancer · AI · Client Coordination</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white [text-wrap:balance]">
                One Shared Clarity Layer Between Client &amp; Freelancer
              </h2>
              <p className="text-sm text-[#AAB9CC]">
                See how ClarityFlow mediates discovery notes, neutral clarification loops, and
                mid-project scope checks so expectations match at every milestone.
              </p>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Coordination workflow stage"
            >
              {COORDINATION_STAGES.map((item) => {
                const selected = item.id === stage.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveId(item.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-[#42DDF2]/18 text-[#42DDF2] border border-[#42DDF2]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                        : 'bg-white/[0.04] backdrop-blur-md text-[#AAB9CC] border border-white/10 hover:text-white hover:border-white/25'
                    }`}
                  >
                    {item.tabLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3-Actor 3D Glass Visual Coordination Canvas */}
          <div className="relative pt-2">
            {/* Desktop animated bidirectional SVG signal bridge */}
            <svg
              aria-hidden="true"
              viewBox="0 0 1000 110"
              preserveAspectRatio="none"
              className="hidden lg:block absolute top-1/2 -translate-y-1/2 left-[12%] w-[76%] h-24 pointer-events-none z-0"
            >
              <defs>
                <linearGradient id="cf-coord-beam-left" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#42DDF2" />
                  <stop offset="100%" stopColor="#A18BFF" />
                </linearGradient>
                <linearGradient id="cf-coord-beam-right" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#A18BFF" />
                  <stop offset="100%" stopColor="#42DDF2" />
                </linearGradient>
              </defs>

              {/* Upper curve: Client -> AI -> Freelancer */}
              <path
                d="M 20 38 Q 250 10 480 42 Q 720 10 980 38"
                fill="none"
                stroke="url(#cf-coord-beam-left)"
                strokeWidth="2"
                opacity="0.24"
              />
              <path
                d="M 20 38 Q 250 10 480 42 Q 720 10 980 38"
                fill="none"
                stroke="url(#cf-coord-beam-left)"
                strokeWidth="2.5"
                className="cf-flow-line"
              />

              {/* Lower return curve: Freelancer -> AI -> Client */}
              <path
                d="M 980 74 Q 720 102 480 68 Q 250 102 20 74"
                fill="none"
                stroke="url(#cf-coord-beam-right)"
                strokeWidth="2"
                opacity="0.24"
              />
              <path
                d="M 980 74 Q 720 102 480 68 Q 250 102 20 74"
                fill="none"
                stroke="url(#cf-coord-beam-right)"
                strokeWidth="2.5"
                className="cf-flow-line"
              />
            </svg>

            <AnimatePresence mode="wait">
              <motion.div
                key={stage.id}
                initial={{ opacity: 0.25, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.25, y: -10 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
              >
                {/* Left Node: Client */}
                <div className="lg:col-span-4">
                  <ScrollReveal direction="left" className="h-full">
                    <Tilt3DGlassCard>
                      <div className="cf-card-secondary cf-glass-interactive rounded-2xl p-5 sm:p-6 h-full flex flex-col justify-between gap-4 border border-[#42DDF2]/25">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-10 h-10 rounded-xl bg-[#42DDF2]/15 border border-[#42DDF2]/40 flex items-center justify-center text-[#42DDF2] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
                                <Users className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="text-xs font-semibold uppercase tracking-wider text-[#42DDF2]">
                                  Client
                                </div>
                                <div className="text-sm font-semibold text-white">
                                  {stage.clientSignalTitle}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl bg-[#071321]/70 border border-white/10 p-4 text-xs sm:text-sm text-slate-200 leading-relaxed italic">
                            {stage.clientMessage}
                          </div>
                        </div>

                        <div className="text-[11px] text-[#AAB9CC] pt-2 border-t border-white/10">
                          {stage.clientMeta}
                        </div>
                      </div>
                    </Tilt3DGlassCard>
                  </ScrollReveal>
                </div>

                {/* Center Hub: ClarityFlow AI Mediator */}
                <div className="lg:col-span-4">
                  <ScrollReveal direction="down" delay={0.05} className="h-full">
                    <Tilt3DGlassCard>
                      <div className="cf-gloss-sheen rounded-2xl p-5 sm:p-6 h-full flex flex-col justify-between gap-4 bg-gradient-to-br from-[#1B3352]/95 via-[#15263B]/90 to-[#23214B]/80 backdrop-blur-xl border border-[#A18BFF]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_24px_54px_-18px_rgba(161,139,255,0.3)]">
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#42DDF2]/25 to-[#A18BFF]/25 border border-[#42DDF2]/45 flex items-center justify-center text-white">
                                <Cpu className="w-5 h-5 text-[#42DDF2]" />
                              </div>
                              <div>
                                <div className="text-xs font-semibold uppercase tracking-wider text-[#A18BFF]">
                                  ClarityFlow AI
                                </div>
                                <div className="text-sm font-semibold text-white">
                                  Zero-Assumption Mediator
                                </div>
                              </div>
                            </div>

                            {/* Compact orbital verification graphic */}
                            <svg
                              width="38"
                              height="38"
                              viewBox="0 0 38 38"
                              aria-hidden="true"
                              className="shrink-0"
                            >
                              <circle
                                cx="19"
                                cy="19"
                                r="15"
                                fill="none"
                                stroke="#42DDF2"
                                strokeOpacity="0.28"
                                strokeWidth="1.5"
                                strokeDasharray="4 4"
                              />
                              <circle
                                cx="19"
                                cy="19"
                                r="9"
                                fill="none"
                                stroke="#A18BFF"
                                strokeOpacity="0.6"
                                strokeWidth="1.5"
                              />
                              <circle cx="19" cy="19" r="3.5" fill="#42DDF2" />
                            </svg>
                          </div>

                          <p className="text-xs text-slate-200 leading-relaxed">
                            {stage.aiMediatorSummary}
                          </p>

                          <ul className="space-y-2">
                            {stage.aiChecks.map((check) => (
                              <li
                                key={check}
                                className="flex items-start gap-2 text-xs text-slate-100"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0 mt-0.5" />
                                <span>{check}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-[#42DDF2]">
                          <span>Verbatim quotes verified</span>
                          <span>No auto-approval</span>
                        </div>
                      </div>
                    </Tilt3DGlassCard>
                  </ScrollReveal>
                </div>

                {/* Right Node: Freelancer */}
                <div className="lg:col-span-4">
                  <ScrollReveal direction="right" delay={0.1} className="h-full">
                    <Tilt3DGlassCard>
                      <div className="cf-card-secondary cf-glass-interactive rounded-2xl p-5 sm:p-6 h-full flex flex-col justify-between gap-4 border border-[#A18BFF]/30">
                        <div className="space-y-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-xl bg-[#A18BFF]/15 border border-[#A18BFF]/40 flex items-center justify-center text-[#A18BFF] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
                              <UserCheck className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="text-xs font-semibold uppercase tracking-wider text-[#A18BFF]">
                                Freelancer / Agency
                              </div>
                              <div className="text-sm font-semibold text-white">
                                {stage.freelancerActionTitle}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl bg-[#071321]/70 border border-white/10 p-4 text-xs sm:text-sm text-slate-100 leading-relaxed">
                            {stage.freelancerOutcome}
                          </div>
                        </div>

                        <div className="text-[11px] text-[#AAB9CC] pt-2 border-t border-white/10">
                          {stage.freelancerMeta}
                        </div>
                      </div>
                    </Tilt3DGlassCard>
                  </ScrollReveal>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom Interactive Footer Strip connecting Diagram to AI Chat */}
          <div className="cf-card-secondary rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-[#42DDF2] shrink-0 mt-0.5 sm:mt-0" />
              <div className="text-xs sm:text-sm text-slate-200">
                <span className="font-semibold text-white">{stage.headline}.</span>{' '}
                <span className="text-[#AAB9CC]">
                  Try phrasing this exact situation with ClarityFlow AI below.
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTriggerChat}
              className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-[#42DDF2] cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Test Scenario in AI Chat</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </Scroll3DChartStage>
    </section>
  );
}
