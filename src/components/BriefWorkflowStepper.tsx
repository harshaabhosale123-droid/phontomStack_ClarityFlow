import { ArrowLeft, CheckCircle2, Info, Lock } from 'lucide-react';
import type { BriefWorkflowGuidance, BriefWorkflowStepId } from '../lib/briefWorkflow';

interface BriefWorkflowStepperProps {
  guidance: BriefWorkflowGuidance;
  onSelectStep: (stepId: BriefWorkflowStepId) => void;
}

export function BriefWorkflowStepper({
  guidance,
  onSelectStep,
}: BriefWorkflowStepperProps) {
  return (
    <section
      aria-label="Brief creation workflow progress"
      className="cf-card cf-gloss-sheen rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-mono-data uppercase tracking-wider text-[#42DDF2] font-semibold tabular-nums">
            Step {guidance.currentStep.id} of {guidance.totalCount}: {guidance.currentStep.title}
          </span>
          <span className="text-xs text-[#AAB9CC] tabular-nums">
            · {guidance.completedCount} of {guidance.totalCount} completed
          </span>
        </div>

        {guidance.canGoBack && guidance.previousStep && (
          <button
            type="button"
            onClick={() => onSelectStep(guidance.previousStep!.id)}
            className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[#AAB9CC] hover:text-[#42DDF2] transition-colors cursor-pointer self-start sm:self-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              Go back to Step {guidance.previousStep.id}: {guidance.previousStep.title}
            </span>
          </button>
        )}
      </div>

      {/* 5-step progress track */}
      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {guidance.steps.map((step) => {
          const isCurrent = step.state === 'current';
          const isCompleted = step.completed && !isCurrent;
          const isLocked = step.state === 'locked';

          return (
            <li key={step.id} className="min-w-0">
              <button
                type="button"
                disabled={!step.canNavigate}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => {
                  if (step.canNavigate) {
                    onSelectStep(step.id);
                  }
                }}
                title={
                  isLocked
                    ? 'Complete Step 1 (Analyze Client Request) to unlock this step.'
                    : `Jump to Step ${step.id}: ${step.title}`
                }
                className={`w-full min-h-[56px] text-left rounded-xl p-3 border transition-all flex items-start gap-2.5 h-full ${
                  isCurrent
                    ? 'bg-[#42DDF2]/16 border-[#42DDF2]/60 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] cursor-pointer'
                    : isCompleted
                      ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-100 hover:border-emerald-300/60 cursor-pointer'
                      : isLocked
                        ? 'bg-[#071321]/45 border-white/10 text-[#AAB9CC]/60 cursor-not-allowed'
                        : 'bg-white/[0.04] border-white/15 text-[#AAB9CC] hover:text-white hover:border-white/30 cursor-pointer'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-mono-data font-bold tabular-nums shrink-0 mt-0.5 ${
                    isCurrent
                      ? 'bg-[#42DDF2] text-[#071321]'
                      : isCompleted
                        ? 'bg-emerald-400/20 text-emerald-300'
                        : isLocked
                          ? 'bg-white/5 text-slate-500'
                          : 'bg-white/10 text-white'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : isLocked ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    step.id
                  )}
                </span>

                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-snug">
                    {step.title}
                  </div>
                  <div className="text-[11px] mt-0.5 leading-tight opacity-85">
                    {isCurrent
                      ? 'Current step'
                      : step.completed
                        ? 'Completed'
                        : isLocked
                          ? 'Analyze request first'
                          : 'Ready to review'}
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Clear "What to do next" guidance strip */}
      <div className="rounded-xl bg-[#071321]/65 border border-white/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#AAB9CC]">
        <Info className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-white">What to do next: </span>
          <span>{guidance.nextActionText}</span>
        </div>
      </div>
    </section>
  );
}
