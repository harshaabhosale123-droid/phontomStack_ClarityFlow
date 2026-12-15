import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  GitCompare,
  HelpCircle,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import { BRIEF_WORKFLOW_STEPS } from '../../lib/briefWorkflow';
import type { WorkspaceSection } from '../../components/WorkspaceShell';

interface HowItWorksViewProps {
  onNavigate: (section: WorkspaceSection) => void;
}

const STEP_ICONS = [ClipboardList, SearchCheck, GitCompare, HelpCircle, FileCheck2];

export function HowItWorksView({ onNavigate }: HowItWorksViewProps) {
  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="cf-card cf-gloss-sheen rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-mono-data uppercase tracking-[0.14em] text-[#42DDF2] font-semibold">
            ClarityFlow · NEVER ASSUME. ALWAYS CLARIFY.
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            How ClarityFlow Works
          </h2>
          <p className="text-sm text-[#AAB9CC] leading-relaxed">
            Turn unclear client requests into clear, evidence-based and verified project briefs in 5
            guided steps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('briefs')}
            className="cf-glass-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            My Briefs
          </button>
          <button
            type="button"
            onClick={() => onNavigate('new-analysis')}
            className="cf-cyan-btn inline-flex items-center gap-2 min-h-[40px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <span>Create New Brief</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 5-Step Guided Flow */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {BRIEF_WORKFLOW_STEPS.map((step, idx) => {
          const Icon = STEP_ICONS[idx] || CheckCircle2;
          return (
            <div key={step.id} className="cf-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono-data text-xs font-bold text-[#42DDF2]">
                  STEP {step.id}
                </span>
                <Icon className="w-4 h-4 text-[#A18BFF]" />
              </div>
              <h3 className="text-sm font-semibold text-white">{step.title}</h3>
              <p className="text-xs text-[#AAB9CC] leading-relaxed">{step.actionSummary}</p>
            </div>
          );
        })}
      </div>

      {/* Evidence Verification Status Guide */}
      <div className="cf-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-white font-semibold text-base">
          <ShieldCheck className="w-5 h-5 text-[#42DDF2]" />
          <span>Understanding Verification Statuses</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="cf-card-secondary rounded-xl p-4 space-y-1">
            <div className="font-semibold text-[#42DDF2]">QUOTE VERIFIED</div>
            <p className="text-[#AAB9CC] leading-relaxed">
              The quoted text exists verbatim inside the client&apos;s original message. This proves
              text existence only — a human should still confirm the quote semantically supports the
              requirement.
            </p>
          </div>

          <div className="cf-card-secondary rounded-xl p-4 space-y-1">
            <div className="font-semibold text-rose-300">UNVERIFIED QUOTE</div>
            <p className="text-[#AAB9CC] leading-relaxed">
              The AI&apos;s quote could not be matched verbatim in the client request. ClarityFlow
              blocks these items from being marked CONFIRMED automatically.
            </p>
          </div>

          <div className="cf-card-secondary rounded-xl p-4 space-y-1">
            <div className="font-semibold text-amber-300">MISMATCH SUSPECTED</div>
            <p className="text-[#AAB9CC] leading-relaxed">
              A quote was found in the source text, but its key terms do not clearly match the
              claimed requirement. Inspect and confirm with the client before locking scope.
            </p>
          </div>

          <div className="cf-card-secondary rounded-xl p-4 space-y-1">
            <div className="font-semibold text-[#A18BFF]">CONDITIONAL</div>
            <p className="text-[#AAB9CC] leading-relaxed">
              Tentative wording like &ldquo;maybe&rdquo;, &ldquo;in phase 2&rdquo;, or &ldquo;if
              budget allows&rdquo; was detected. Conditional requests stay UNCLEAR until confirmed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
