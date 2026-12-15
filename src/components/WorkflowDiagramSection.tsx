import { useState } from 'react';
import {
  ArrowRight,
  Cpu,
  FileText,
  Lock,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { Scroll3DChartStage, ScrollReveal, Tilt3DGlassCard } from './ScrollAnimations';

interface PipelineNode {
  id: string;
  step: string;
  title: string;
  role: string;
  inputLabel: string;
  checkLabel: string;
  outputLabel: string;
  accent: 'cyan' | 'purple';
  icon: typeof FileText;
}

const PIPELINE_NODES: PipelineNode[] = [
  {
    id: 'intake',
    step: '01',
    title: 'Raw Client Request',
    role: 'Untrusted Input Fence',
    inputLabel: 'Unstructured discovery emails, transcripts, and chat threads',
    checkLabel: 'Serialized as JSON payload separate from trusted server instructions',
    outputLabel: 'Immutable source text preserved verbatim for quote verification',
    accent: 'cyan',
    icon: FileText,
  },
  {
    id: 'triage',
    step: '02',
    title: 'AI Triage & Extraction',
    role: 'Server-Side Gemini Analysis',
    inputLabel: 'Isolated client narrative + optional project title context',
    checkLabel: 'Typed Zod schema enforcement rejects missing or malformed fields',
    outputLabel: 'Requirements split strictly into CONFIRMED, UNCLEAR, or MISSING',
    accent: 'purple',
    icon: Cpu,
  },
  {
    id: 'safeguards',
    step: '03',
    title: 'Deterministic Safeguards',
    role: 'Zero-Assumption Engine',
    inputLabel: 'Extracted requirements, conditional phrases, and contradiction pairs',
    checkLabel: 'Exact substring match + conditional phrase blocker + dual quote check',
    outputLabel: 'Unverified or tentative claims automatically downgraded to UNCLEAR',
    accent: 'cyan',
    icon: ShieldCheck,
  },
  {
    id: 'scope-guard',
    step: '04',
    title: 'Scope v1 & Guard',
    role: 'Versioned Change Protection',
    inputLabel: 'Freelancer-approved baseline + incoming mid-project client message',
    checkLabel: 'Evaluates delta without ever auto-approving or inventing pricing',
    outputLabel: 'Flags IN_SCOPE, NEW_SCOPE, UNCLEAR, or POTENTIAL_CONFLICT',
    accent: 'purple',
    icon: Lock,
  },
];

export function WorkflowDiagramSection({
  onExploreServices,
}: {
  onExploreServices: (slug: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(PIPELINE_NODES[2].id);
  const activeNode =
    PIPELINE_NODES.find((n) => n.id === selectedId) || PIPELINE_NODES[2];

  const targetSlugMap: Record<string, string> = {
    intake: 'ai-requirement-extraction',
    triage: 'ai-requirement-extraction',
    safeguards: 'evidence-verification',
    'scope-guard': 'ai-scope-guard',
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
      <Scroll3DChartStage>
        <div className="cf-card rounded-2xl p-6 sm:p-8 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A18BFF]">
                <Workflow className="w-4 h-4" />
                <span>Verification Architecture Diagram</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                How ClarityFlow Guards Every Requirement
              </h2>
              <p className="text-sm text-[#AAB9CC]">
                Click any stage in the pipeline diagram to inspect how raw client words pass
                through server-side isolation, deterministic verification, and locked scope baselines.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onExploreServices(targetSlugMap[activeNode.id])}
              className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-[#42DDF2] cursor-pointer whitespace-nowrap self-start lg:self-auto"
            >
              <span>Inspect {activeNode.title}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Interactive 4-Node Visual Flow Diagram with animated SVG connectors */}
          <div className="relative">
            {/* Desktop connecting SVG flow rails */}
            <svg
              aria-hidden="true"
              viewBox="0 0 1000 40"
              preserveAspectRatio="none"
              className="hidden lg:block absolute top-11 left-[11%] w-[78%] h-10 pointer-events-none z-0"
            >
              <defs>
                <linearGradient id="cf-pipe-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#42DDF2" />
                  <stop offset="50%" stopColor="#A18BFF" />
                  <stop offset="100%" stopColor="#42DDF2" />
                </linearGradient>
              </defs>
              <line
                x1="0"
                y1="20"
                x2="1000"
                y2="20"
                stroke="url(#cf-pipe-grad)"
                strokeWidth="2.5"
                opacity="0.28"
              />
              <line
                x1="0"
                y1="20"
                x2="1000"
                y2="20"
                stroke="url(#cf-pipe-grad)"
                strokeWidth="2.5"
                className="cf-flow-line"
              />
            </svg>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
              {PIPELINE_NODES.map((node, idx) => {
                const Icon = node.icon;
                const isSelected = node.id === activeNode.id;
                const accentColor =
                  node.accent === 'cyan'
                    ? 'text-[#42DDF2] border-[#42DDF2]/40 bg-[#42DDF2]/15'
                    : 'text-[#A18BFF] border-[#A18BFF]/40 bg-[#A18BFF]/15';

                const stageDirections = ['left', 'up', 'down', 'right'] as const;
                return (
                  <ScrollReveal
                    key={node.id}
                    direction={stageDirections[idx % stageDirections.length]}
                    delay={idx * 0.06}
                  >
                    <Tilt3DGlassCard>
                      <button
                        type="button"
                        onClick={() => setSelectedId(node.id)}
                        className={`w-full h-full text-left rounded-2xl p-5 transition-all cursor-pointer flex flex-col justify-between gap-4 border backdrop-blur-md ${
                          isSelected
                            ? 'bg-[#1D3552]/90 border-[#42DDF2]/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_18px_40px_-14px_rgba(66,221,242,0.28)]'
                            : 'cf-card-secondary hover:border-white/25'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`w-10 h-10 rounded-xl border flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${accentColor}`}
                            >
                              <Icon className="w-5 h-5" />
                            </span>
                            <span className="font-mono-data text-xs text-[#AAB9CC]">
                              Stage {node.step}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-sm font-semibold text-white">{node.title}</h3>
                            <p className="text-xs text-[#AAB9CC] mt-0.5">{node.role}</p>
                          </div>
                        </div>

                        <div className="text-[11px] font-medium text-[#42DDF2]">
                          {isSelected ? 'Selected stage' : 'Inspect stage →'}
                        </div>
                      </button>
                    </Tilt3DGlassCard>
                  </ScrollReveal>
                );
              })}
            </div>
          </div>

          {/* Selected Stage Input -> Safeguard -> Output Visual Breakdown */}
          <div className="cf-card-secondary rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            <div className="rounded-xl bg-[#071321]/65 border border-white/10 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#AAB9CC]">
                Input Signal
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{activeNode.inputLabel}</p>
            </div>

            <div className="rounded-xl bg-[#071321]/65 border border-[#42DDF2]/25 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#42DDF2]">
                Verification Gate
              </div>
              <p className="text-xs text-white leading-relaxed">{activeNode.checkLabel}</p>
            </div>

            <div className="rounded-xl bg-[#071321]/65 border border-[#A18BFF]/25 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A18BFF]">
                Guaranteed Output
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{activeNode.outputLabel}</p>
            </div>
          </div>
        </div>
      </Scroll3DChartStage>
    </section>
  );
}
