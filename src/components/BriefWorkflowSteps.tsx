import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  FileText,
  GitCompare,
  HelpCircle,
  Info,
  Loader2,
  Lock,
  Mail,
  Mic,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ClarificationVoiceInterview } from './ClarificationVoiceInterview';
import {
  countResolvedContradictions,
  countResolvedQuestions,
  describeRequirementVerification,
  getContradictionResolutionKey,
  isContradictionResolved,
  type BriefWorkflowStepId,
} from '../lib/briefWorkflow';
import { exportProjectBriefPdf, formatProjectBriefAsText } from '../lib/pdfExport';
import type {
  AnalysisRecord,
  ClarificationQuestion,
  ImpactLevel,
  ProjectRecord,
  QuestionPriority,
  ScopeVersionRecord,
  StructuredAnalysis,
} from '../shared/types';
import {
  deliverableTone,
  priorityTone,
  requirementTone,
  StatusTag,
} from './StatusTag';

interface BriefWorkflowStepsProps {
  currentStep: Exclude<BriefWorkflowStepId, 1>;
  project: ProjectRecord;
  analysis: AnalysisRecord;
  draftAnalysis: StructuredAnalysis;
  onChangeDraftAnalysis: (next: StructuredAnalysis) => void;
  internalNotes: string;
  onChangeInternalNotes: (notes: string) => void;
  resolvedIds: string[];
  onToggleResolvedId: (id: string) => void;
  selectedScopeReqIds: string[];
  onToggleScopeReqId: (reqId: string) => void;
  includeNotesInPdf: boolean;
  onChangeIncludeNotesInPdf: (val: boolean) => void;
  scopeNotes: string;
  onChangeScopeNotes: (val: string) => void;
  activeScopeVersion: ScopeVersionRecord | null;
  nextScopeVersionNumber: number;
  saving: boolean;
  lockingScope: boolean;
  onSaveChanges: () => Promise<void>;
  onPersistAnalysisUpdate?: (
    nextAnalysis: StructuredAnalysis,
    nextResolvedIds: string[],
  ) => Promise<void>;
  onApproveScopeBaseline: () => Promise<void>;
  onOpenMail?: (projectId: string) => void;
  onGoToStep: (stepId: BriefWorkflowStepId, markCompletedStep?: BriefWorkflowStepId) => void;
  backFromStep2Label?: string;
}

const IMPACT_LEVEL_LABELS: Record<ImpactLevel, string> = {
  0: 'None',
  1: 'Low',
  2: 'Medium',
  3: 'High',
};

const PRIORITY_GROUPS: {
  priority: QuestionPriority;
  heading: string;
  description: string;
}[] = [
  {
    priority: 'HIGH',
    heading: 'High Priority — Clarify First',
    description: 'Significant impact on scope, budget, timeline, core functionality, or blockers.',
  },
  {
    priority: 'MEDIUM',
    heading: 'Medium Priority — Clarify Before Finalizing Scope',
    description: 'Important operational details that refine architecture or integrations.',
  },
  {
    priority: 'LOW',
    heading: 'Low Priority — Helpful Follow-Ups',
    description: 'Minor preferences or details unlikely to shift core scope or timeline.',
  },
];

export function BriefWorkflowSteps({
  currentStep,
  project,
  analysis,
  draftAnalysis,
  onChangeDraftAnalysis,
  internalNotes,
  onChangeInternalNotes,
  resolvedIds,
  onToggleResolvedId,
  selectedScopeReqIds,
  onToggleScopeReqId,
  includeNotesInPdf,
  onChangeIncludeNotesInPdf,
  scopeNotes,
  onChangeScopeNotes,
  activeScopeVersion,
  nextScopeVersionNumber,
  saving,
  lockingScope,
  onSaveChanges,
  onPersistAnalysisUpdate,
  onApproveScopeBaseline,
  onOpenMail,
  onGoToStep,
  backFromStep2Label = 'Back to Step 1: Add Client Request',
}: BriefWorkflowStepsProps) {
  const [showSourceText, setShowSourceText] = useState(false);
  const [voiceInterviewOpen, setVoiceInterviewOpen] = useState(false);
  const [copyBriefState, setCopyBriefState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [deliverableError, setDeliverableError] = useState<string | null>(null);
  const [newUnresolvedDecision, setNewUnresolvedDecision] = useState('');

  const sourceText = draftAnalysis.sourceText || analysis.originalClientRequest;
  const totalReqs = draftAnalysis.requirements.length;
  const verifiedCount = draftAnalysis.requirements.filter(
    (r) => r.verificationStatus === 'VERIFIED' || r.evidenceVerified,
  ).length;
  const unverifiedCount = totalReqs - verifiedCount;
  const mismatchCount = draftAnalysis.requirements.filter(
    (r) => r.semanticSupportStatus === 'MISMATCH_SUSPECTED',
  ).length;
  const conditionalCount = draftAnalysis.requirements.filter((r) => r.isConditional).length;
  const confirmedCount = draftAnalysis.requirements.filter(
    (r) => r.classification === 'CONFIRMED',
  ).length;

  const contradictionCount = draftAnalysis.contradictions.length;
  const resolvedContradictionsCount = countResolvedContradictions(draftAnalysis, resolvedIds);
  const questionCount = draftAnalysis.clarificationQuestions.length;
  const resolvedQuestionsCount = countResolvedQuestions(draftAnalysis, resolvedIds);
  const totalDeliverablesCount = draftAnalysis.requestedDeliverables.length;
  const completedDeliverablesCount = draftAnalysis.requestedDeliverables.filter((d) =>
    Boolean(d.completed),
  ).length;

  const handleExportPdf = () => {
    exportProjectBriefPdf({
      project,
      analysis: {
        ...analysis,
        structuredAnalysis: draftAnalysis,
        internalNotes,
        resolvedQuestionIds: resolvedIds,
      },
      approvedScopeVersion: activeScopeVersion,
      includeInternalNotes: includeNotesInPdf,
    });
  };

  const handleCopyBrief = async () => {
    try {
      const formattedBrief = formatProjectBriefAsText({
        project,
        analysis: {
          ...analysis,
          structuredAnalysis: draftAnalysis,
          internalNotes,
          resolvedQuestionIds: resolvedIds,
        },
        approvedScopeVersion: activeScopeVersion,
        includeInternalNotes: includeNotesInPdf,
      });
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.writeText !== 'function'
      ) {
        throw new Error('Clipboard access is unavailable in this browser.');
      }
      await navigator.clipboard.writeText(formattedBrief);
      setCopyBriefState('copied');
      setTimeout(() => setCopyBriefState('idle'), 2500);
    } catch {
      setCopyBriefState('error');
    }
  };

  const handleToggleDeliverableComplete = async (deliverableId: string) => {
    setDeliverableError(null);
    const previousAnalysis = draftAnalysis;
    const nextDeliverables = draftAnalysis.requestedDeliverables.map((d) => {
      if (d.id !== deliverableId) return d;
      const nextCompleted = !Boolean(d.completed);
      return {
        ...d,
        completed: nextCompleted,
        completedAt: nextCompleted ? new Date().toISOString() : null,
      };
    });

    const nextAnalysis: StructuredAnalysis = {
      ...draftAnalysis,
      requestedDeliverables: nextDeliverables,
    };

    onChangeDraftAnalysis(nextAnalysis);

    if (onPersistAnalysisUpdate) {
      try {
        await onPersistAnalysisUpdate(nextAnalysis, resolvedIds);
      } catch (err) {
        onChangeDraftAnalysis(previousAnalysis);
        setDeliverableError(
          err instanceof Error
            ? err.message
            : 'Unable to save deliverable checklist status.',
        );
      }
    }
  };

  const updateQuestionAnswer = (questionId: string, answerText: string) => {
    const nextQuestions: ClarificationQuestion[] = draftAnalysis.clarificationQuestions.map((q) => {
      if (q.id !== questionId) return q;
      const trimmed = answerText;
      return {
        ...q,
        clientAnswer: trimmed,
        status: trimmed.trim() ? 'ANSWERED' : resolvedIds.includes(q.id) ? 'ANSWERED' : 'OPEN',
        answeredAt: trimmed.trim() ? new Date().toISOString() : null,
      };
    });
    onChangeDraftAnalysis({
      ...draftAnalysis,
      clarificationQuestions: nextQuestions,
    });
  };

  const updateContradictionClarification = (
    contradictionId: string,
    chosenOption: 'A' | 'B' | 'CUSTOM',
    clarificationText: string,
  ) => {
    const nextContradictions = draftAnalysis.contradictions.map((c) => {
      if (c.id !== contradictionId) return c;
      const sideA = c.statementA || c.firstStatement;
      const sideB = c.statementB || c.secondStatement;
      const summary =
        chosenOption === 'A'
          ? `Client confirmed Statement A: ${sideA}`
          : chosenOption === 'B'
            ? `Client confirmed Statement B: ${sideB}`
            : clarificationText || 'Client clarified custom direction.';

      return {
        ...c,
        status: 'RESOLVED' as const,
        resolution: {
          resolvedByClient: true as const,
          chosenOption,
          clarificationText: clarificationText || summary,
          clarifiedInstructionSummary: summary,
          resolvedAt: new Date().toISOString(),
        },
      };
    });

    onChangeDraftAnalysis({
      ...draftAnalysis,
      contradictions: nextContradictions,
    });

    const resolutionKey = getContradictionResolutionKey(contradictionId);
    if (!resolvedIds.includes(resolutionKey)) {
      onToggleResolvedId(resolutionKey);
    }
  };

  if (currentStep === 2) {
    return (
      <div className="space-y-5">
        {/* Verification Summary & Plain-English Legend */}
        <div className="cf-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                Step 2: Review Extracted Requirements ({totalReqs})
              </h3>
              <p className="text-xs sm:text-sm text-[#AAB9CC] mt-0.5">
                Compare each requirement against its exact client quotation, check whether the quote
                actually supports the requirement, and select confirmed items for scope.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowSourceText((prev) => !prev)}
              className="cf-glass-btn inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer self-start shrink-0 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-[#42DDF2]" />
              <span>{showSourceText ? 'Hide Original Request' : 'Inspect Original Request'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5">
              <div className="font-mono-data text-base font-bold text-emerald-300 tabular-nums">
                {confirmedCount}
              </div>
              <div className="text-[#AAB9CC]">Confirmed</div>
            </div>
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5">
              <div className="font-mono-data text-base font-bold text-[#42DDF2] tabular-nums">
                {verifiedCount}
              </div>
              <div className="text-[#AAB9CC]">Quote Verified</div>
            </div>
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5">
              <div className="font-mono-data text-base font-bold text-rose-300 tabular-nums">
                {unverifiedCount + mismatchCount}
              </div>
              <div className="text-[#AAB9CC]">Needs Verification</div>
            </div>
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5">
              <div className="font-mono-data text-base font-bold text-[#A18BFF] tabular-nums">
                {conditionalCount}
              </div>
              <div className="text-[#AAB9CC]">Conditional / Maybe</div>
            </div>
          </div>

          {/* Distinct Verbatim vs Semantic Support Explainer */}
          <div className="rounded-xl bg-[#071321]/65 border border-white/10 px-4 py-3 text-xs text-[#AAB9CC] flex items-start gap-2.5">
            <ClipboardList className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
            <div className="space-y-1 leading-relaxed">
              <div>
                <strong className="text-white">Verbatim Quote Check vs. Meaning Review:</strong>{' '}
                <span className="text-[#42DDF2] font-semibold">QUOTE VERIFIED</span> proves those
                exact words exist in the client&apos;s text —{' '}
                <strong className="text-white">
                  it does not automatically prove semantic support
                </strong>
                . Always review whether the quote genuinely supports the requirement.
              </div>
              <div>
                <span className="text-rose-300 font-semibold">UNVERIFIED QUOTE</span> or{' '}
                <span className="text-amber-300 font-semibold">MISMATCH SUSPECTED</span> items are
                blocked from remaining CONFIRMED until clarified with the client.
              </div>
            </div>
          </div>

          {showSourceText && (
            <div className="rounded-xl bg-[#071321] border border-[#42DDF2]/25 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-[#42DDF2]">
                Original Client Request (Reference Source)
              </div>
              <pre className="text-xs text-[#AAB9CC] whitespace-pre-wrap font-sans leading-relaxed max-h-60 overflow-y-auto">
                {sourceText}
              </pre>
            </div>
          )}
        </div>

        {/* Requirements List */}
        {draftAnalysis.requirements.length === 0 ? (
          <div className="cf-card rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm text-white font-semibold">
              No explicit requirements could be extracted from this request.
            </p>
            <p className="text-xs text-[#AAB9CC]">
              Go back to Step 1 to add more detail from your client, or continue to review
              clarification questions.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {draftAnalysis.requirements.map((req, index) => {
              const verification = describeRequirementVerification(req);
              const isSelectedForScope = selectedScopeReqIds.includes(req.id);
              const needsHumanSemanticCheck =
                req.semanticSupportStatus === 'QUOTE_MATCHES_NEEDS_REVIEW' ||
                (!req.semanticVerified && req.evidenceVerified);

              return (
                <div
                  key={req.id}
                  className="cf-card rounded-2xl p-4 sm:p-5 space-y-3 border border-white/10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        className="inline-flex items-center gap-2 text-xs text-white cursor-pointer select-none"
                        title="Include this requirement when locking your approved scope baseline in Step 5."
                      >
                        <input
                          type="checkbox"
                          checked={isSelectedForScope}
                          onChange={() => onToggleScopeReqId(req.id)}
                          className="rounded border-slate-500 bg-[#071321]"
                        />
                        <span className="font-mono-data font-semibold">{req.id}</span>
                        <span className="text-[11px] text-[#AAB9CC]">Include in Scope</span>
                      </label>

                      <StatusTag
                        label={req.classification}
                        tone={requirementTone(req.classification)}
                        title={
                          req.classification === 'CONFIRMED'
                            ? 'Supported by a verified, non-conditional client statement.'
                            : 'Needs clarification or additional detail before confirming.'
                        }
                      />
                      <StatusTag
                        label={verification.quoteLabel}
                        tone={verification.quoteTone}
                        title={verification.quoteTooltip}
                      />
                      {verification.semanticWarningLabel ? (
                        <StatusTag
                          label={verification.semanticWarningLabel}
                          tone="amber"
                          title={verification.semanticWarningTooltip || undefined}
                        />
                      ) : needsHumanSemanticCheck ? (
                        <StatusTag
                          label="HUMAN REVIEW REQUIRED"
                          tone="slate"
                          title="Quote wording exists verbatim, but a human should confirm the quote genuinely means this requirement."
                        />
                      ) : null}
                      {req.isConditional && (
                        <StatusTag
                          label={`CONDITIONAL${req.conditionalTrigger ? ` (${req.conditionalTrigger})` : ''}`}
                          tone="purple"
                          title="Contains tentative or conditional phrasing (e.g. maybe, later, phase 2) and is not a confirmed commitment."
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="sr-only" htmlFor={`req-edit-${req.id}`}>
                      Edit requirement {req.id}
                    </label>
                    <input
                      id={`req-edit-${req.id}`}
                      type="text"
                      value={req.description}
                      onChange={(e) => {
                        const nextReqs = [...draftAnalysis.requirements];
                        nextReqs[index] = { ...req, description: e.target.value };
                        onChangeDraftAnalysis({ ...draftAnalysis, requirements: nextReqs });
                      }}
                      className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                    />
                  </div>

                  {req.evidenceQuotation ? (
                    <div className="text-xs text-[#AAB9CC] bg-[#071321]/60 rounded-xl px-3.5 py-2.5 border border-slate-400/15">
                      <span className="text-slate-400 font-medium">Exact client quotation: </span>
                      <span className="italic text-slate-200">&ldquo;{req.evidenceQuotation}&rdquo;</span>
                    </div>
                  ) : (
                    <div className="text-xs text-rose-200 bg-rose-500/10 rounded-xl px-3.5 py-2 border border-rose-400/20">
                      No supporting client quote was provided for this item.
                    </div>
                  )}

                  <div className="text-xs text-[#AAB9CC] space-y-1">
                    <p>{req.explanation}</p>
                    <p className="text-[11px] text-slate-400">{req.evidenceNote}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Step 2 Navigation Bar */}
        <div className="cf-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onGoToStep(1)}
            className="cf-glass-btn inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backFromStep2Label}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => void onSaveChanges()}
              disabled={saving}
              className="cf-glass-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5 text-[#42DDF2]" />
              )}
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              onClick={() => onGoToStep(3, 2)}
              className="cf-cyan-btn inline-flex items-center gap-2 min-h-[40px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>Continue to Next Step</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentStep === 3) {
    return (
      <div className="space-y-5">
        <div className="cf-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <GitCompare className="w-5 h-5 text-amber-300" />
                <span>Step 3: Resolve Contradictions ({contradictionCount})</span>
              </h3>
              <p className="text-xs sm:text-sm text-[#AAB9CC] mt-0.5">
                Both conflicting statements are preserved side by side with exact quotations.
                Nothing is overwritten or auto-selected — contradictions stay unresolved until the
                client clarifies.
              </p>
            </div>
            {contradictionCount > 0 && (
              <StatusTag
                label={`${resolvedContradictionsCount} / ${contradictionCount} RESOLVED`}
                tone={resolvedContradictionsCount >= contradictionCount ? 'emerald' : 'amber'}
              />
            )}
          </div>

          {contradictionCount === 0 ? (
            <div className="cf-card-secondary rounded-2xl p-6 text-center space-y-2 border border-emerald-400/20">
              <CheckCircle2 className="w-7 h-7 text-emerald-300 mx-auto" />
              <h4 className="text-sm font-semibold text-white">No contradictions detected</h4>
              <p className="text-xs text-[#AAB9CC] max-w-md mx-auto">
                No directly conflicting statements were found in this request. Continue to Step 4 to
                review prioritized clarification questions.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {draftAnalysis.contradictions.map((c) => {
                const resolved =
                  c.status === 'RESOLVED' || isContradictionResolved(resolvedIds, c.id);
                const resolutionKey = getContradictionResolutionKey(c.id);
                const statementA = c.statementA || c.firstStatement;
                const statementB = c.statementB || c.secondStatement;
                const quoteA = c.quotationA ?? c.firstEvidenceQuotation;
                const quoteB = c.quotationB ?? c.secondEvidenceQuotation;
                const quoteAVerified = c.firstQuoteVerified || c.evidenceStatusA === 'VERIFIED';
                const quoteBVerified = c.secondQuoteVerified || c.evidenceStatusB === 'VERIFIED';

                return (
                  <div
                    key={c.id}
                    className={`cf-card-secondary rounded-2xl p-4 sm:p-5 space-y-3.5 border ${
                      resolved ? 'border-emerald-400/35' : 'border-amber-400/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-data text-xs text-[#AAB9CC]">{c.id}</span>
                        {c.category && (
                          <StatusTag label={c.category.toUpperCase()} tone="purple" />
                        )}
                        <StatusTag
                          label={
                            c.sourceQuotesVerified
                              ? 'BOTH QUOTES VERIFIED'
                              : 'PARTIAL / UNVERIFIED QUOTES'
                          }
                          tone={c.sourceQuotesVerified ? 'cyan' : 'rose'}
                        />
                        <StatusTag
                          label={resolved ? 'RESOLVED' : 'OPEN — AWAITING CLIENT'}
                          tone={resolved ? 'emerald' : 'amber'}
                        />
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={resolved}
                          onChange={() => onToggleResolvedId(resolutionKey)}
                          className="rounded border-slate-500 bg-[#071321]"
                        />
                        <span>Mark contradiction resolved</span>
                      </label>
                    </div>

                    {/* Side-by-side preserved conflicting statements */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl bg-[#071321]/65 p-3.5 space-y-1.5 border border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">Statement A</span>
                          <span
                            className={`text-[11px] font-mono-data ${
                              quoteAVerified ? 'text-[#42DDF2]' : 'text-rose-300'
                            }`}
                          >
                            {quoteAVerified ? 'Exact quote verified' : 'Unverified quote'}
                          </span>
                        </div>
                        <div className="text-slate-200">{statementA}</div>
                        {quoteA && (
                          <div className="italic text-[#AAB9CC] pt-1 border-t border-white/10">
                            &ldquo;{quoteA}&rdquo;
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#071321]/65 p-3.5 space-y-1.5 border border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">Statement B</span>
                          <span
                            className={`text-[11px] font-mono-data ${
                              quoteBVerified ? 'text-[#42DDF2]' : 'text-rose-300'
                            }`}
                          >
                            {quoteBVerified ? 'Exact quote verified' : 'Unverified quote'}
                          </span>
                        </div>
                        <div className="text-slate-200">{statementB}</div>
                        {quoteB && (
                          <div className="italic text-[#AAB9CC] pt-1 border-t border-white/10">
                            &ldquo;{quoteB}&rdquo;
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-[#AAB9CC]">
                      <span className="font-semibold text-white">Why these conflict: </span>
                      <span>{c.explanation}</span>
                    </div>

                    <div className="text-xs text-[#42DDF2] bg-[#42DDF2]/10 rounded-lg px-3 py-2 border border-[#42DDF2]/25">
                      <span className="font-semibold">Clarification question for client: </span>
                      <span>{c.clarificationQuestion}</span>
                    </div>

                    {/* Non-destructive client resolution recorder */}
                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#AAB9CC]">
                        {c.resolution
                          ? `Recorded clarification: ${c.resolution.clarifiedInstructionSummary}`
                          : 'Record which direction the client confirmed (preserves both original quotes):'}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateContradictionClarification(c.id, 'A', statementA)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                            c.resolution?.chosenOption === 'A'
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-white/[0.04] border-white/15 text-[#AAB9CC] hover:text-white'
                          }`}
                        >
                          Client chose A
                        </button>
                        <button
                          type="button"
                          onClick={() => updateContradictionClarification(c.id, 'B', statementB)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                            c.resolution?.chosenOption === 'B'
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-white/[0.04] border-white/15 text-[#AAB9CC] hover:text-white'
                          }`}
                        >
                          Client chose B
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="space-y-1.5 pt-1">
                <label
                  htmlFor="contradiction-resolution-notes"
                  className="block text-xs font-medium text-[#AAB9CC]"
                >
                  Contradiction Resolution &amp; Internal Notes
                </label>
                <textarea
                  id="contradiction-resolution-notes"
                  rows={3}
                  maxLength={10000}
                  value={internalNotes}
                  onChange={(e) => onChangeInternalNotes(e.target.value)}
                  placeholder="Record how the client resolved conflicting statements or note items to verify on the discovery call..."
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white"
                />
              </div>
            </div>
          )}
        </div>

        <div className="cf-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onGoToStep(2)}
            className="cf-glass-btn inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Step 2: Review Requirements</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => void onSaveChanges()}
              disabled={saving}
              className="cf-glass-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5 text-[#42DDF2]" />
              )}
              <span>Save Progress</span>
            </button>

            <button
              type="button"
              onClick={() => onGoToStep(4, 3)}
              className="cf-cyan-btn inline-flex items-center gap-2 min-h-[40px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>Continue to Next Step</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentStep === 4) {
    const decisionDisclaimer =
      draftAnalysis.prioritizationModel?.decisionSupportDisclaimer ||
      'Priority reflects project decision impact across scope, budget, timeline, functionality, and dependencies — it is not a guaranteed cost or schedule estimate.';

    return (
      <div className="space-y-5">
        <div className="cf-card rounded-2xl p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#42DDF2]" />
              <span>Step 4: Answer Important Questions ({questionCount})</span>
            </h3>
            {questionCount > 0 && (
              <StatusTag
                label={`${resolvedQuestionsCount} / ${questionCount} ANSWERED`}
                tone={resolvedQuestionsCount >= questionCount ? 'emerald' : 'cyan'}
              />
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#AAB9CC]">
            Questions are ordered by impact (HIGH, MEDIUM, LOW) so you ask decision-blocking
            questions first before locking scope.
          </p>
          <div className="rounded-xl bg-[#071321]/65 border border-white/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#AAB9CC]">
            <Info className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
            <span>{decisionDisclaimer}</span>
          </div>

          {!voiceInterviewOpen && (
            <div className="rounded-xl bg-[#071321]/75 border border-[#42DDF2]/30 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs sm:text-sm font-semibold text-white flex items-center gap-2">
                  <Mic className="w-4 h-4 text-[#42DDF2]" />
                  <span>Voice Clarification Interview</span>
                </div>
                <p className="text-xs text-[#AAB9CC]">
                  ClarityFlow will ask your project clarification questions aloud. You can respond
                  using your microphone or type your answers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setVoiceInterviewOpen(true)}
                  className="cf-cyan-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Mic className="w-4 h-4" />
                  <span>Start Voice Interview</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {voiceInterviewOpen && (
          <ClarificationVoiceInterview
            draftAnalysis={draftAnalysis}
            resolvedIds={resolvedIds}
            onApplyPersistedUpdate={async (nextAnalysis, nextResolvedIds) => {
              if (onPersistAnalysisUpdate) {
                await onPersistAnalysisUpdate(nextAnalysis, nextResolvedIds);
                return;
              }
              onChangeDraftAnalysis(nextAnalysis);
              for (const id of nextResolvedIds) {
                if (!resolvedIds.includes(id)) {
                  onToggleResolvedId(id);
                }
              }
            }}
            onContinueWithText={() => setVoiceInterviewOpen(false)}
            onEndInterview={() => setVoiceInterviewOpen(false)}
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            {draftAnalysis.clarificationQuestions.length === 0 ? (
              <div className="cf-card rounded-2xl p-6 text-center space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-emerald-300 mx-auto" />
                <p className="text-sm font-medium text-white">No open clarification questions</p>
                <p className="text-xs text-[#AAB9CC]">
                  You can still add private delivery notes on the right or continue to generate your
                  final brief.
                </p>
              </div>
            ) : (
              PRIORITY_GROUPS.map((group) => {
                const items = draftAnalysis.clarificationQuestions.filter(
                  (q) => q.priority === group.priority,
                );
                if (items.length === 0) return null;

                return (
                  <section key={group.priority} className="cf-card rounded-2xl p-5 sm:p-6 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-white">{group.heading}</h4>
                        <p className="text-xs text-[#AAB9CC]">{group.description}</p>
                      </div>
                      <StatusTag
                        label={`${group.priority} (${items.length})`}
                        tone={priorityTone(group.priority)}
                      />
                    </div>

                    <div className="space-y-3">
                      {items.map((q) => {
                        const isResolved =
                          q.status === 'ANSWERED' || resolvedIds.includes(q.id);
                        const scores = q.impactScores || {
                          scopeImpact: q.scopeImpact ?? 0,
                          budgetImpact: q.budgetImpact ?? 0,
                          timelineImpact: q.timelineImpact ?? 0,
                          functionalityImpact: q.functionalityImpact ?? 0,
                          dependencyImpact: q.dependencyImpact ?? 0,
                        };
                        const hasImpactBreakdown =
                          Boolean(q.impactScores) ||
                          q.scopeImpact !== undefined ||
                          q.budgetImpact !== undefined;

                        return (
                          <div
                            key={q.id}
                            className={`cf-card-secondary rounded-xl p-4 space-y-2.5 text-xs border border-white/10 ${
                              isResolved ? 'opacity-80 border-emerald-400/30' : ''
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <label className="inline-flex items-start gap-2.5 font-semibold text-white cursor-pointer flex-1">
                                <input
                                  type="checkbox"
                                  checked={isResolved}
                                  onChange={() => onToggleResolvedId(q.id)}
                                  className="rounded border-slate-500 bg-[#071321] mt-0.5"
                                />
                                <span className={isResolved ? 'line-through text-slate-300' : ''}>
                                  {q.questionText}
                                </span>
                              </label>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {q.blocksDependentDecision && (
                                  <StatusTag label="BLOCKS DECISION" tone="rose" />
                                )}
                                <StatusTag label={q.priority} tone={priorityTone(q.priority)} />
                              </div>
                            </div>

                            <div className="pl-6 space-y-2">
                              <div className="text-[#AAB9CC]">
                                <strong className="text-slate-200">Why this matters: </strong>
                                <span>{q.priorityExplanation || q.reason}</span>
                              </div>

                              {q.consequenceIfUnanswered && (
                                <div className="text-amber-200/90 bg-amber-500/10 rounded-lg px-3 py-2 border border-amber-400/20">
                                  <strong>If left unanswered: </strong>
                                  <span>{q.consequenceIfUnanswered}</span>
                                </div>
                              )}

                              {hasImpactBreakdown && (
                                <div className="text-[11px] font-mono-data text-[#AAB9CC] tabular-nums">
                                  Impact — Scope:{' '}
                                  <span className="text-white">
                                    {IMPACT_LEVEL_LABELS[scores.scopeImpact as ImpactLevel]}
                                  </span>{' '}
                                  · Budget:{' '}
                                  <span className="text-white">
                                    {IMPACT_LEVEL_LABELS[scores.budgetImpact as ImpactLevel]}
                                  </span>{' '}
                                  · Timeline:{' '}
                                  <span className="text-white">
                                    {IMPACT_LEVEL_LABELS[scores.timelineImpact as ImpactLevel]}
                                  </span>{' '}
                                  · Functionality:{' '}
                                  <span className="text-white">
                                    {IMPACT_LEVEL_LABELS[scores.functionalityImpact as ImpactLevel]}
                                  </span>{' '}
                                  · Dependency:{' '}
                                  <span className="text-white">
                                    {IMPACT_LEVEL_LABELS[scores.dependencyImpact as ImpactLevel]}
                                  </span>
                                </div>
                              )}

                              <div>
                                <label
                                  htmlFor={`question-answer-${q.id}`}
                                  className="block text-[11px] text-[#AAB9CC] mb-1"
                                >
                                  Client Answer / Clarification Record
                                </label>
                                <input
                                  id={`question-answer-${q.id}`}
                                  type="text"
                                  value={q.clientAnswer || ''}
                                  onChange={(e) => updateQuestionAnswer(q.id, e.target.value)}
                                  placeholder="Type client response once confirmed..."
                                  className="cf-glass-input w-full rounded-lg px-3 py-1.5 text-xs text-white"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            )}

            {draftAnalysis.missingInformation.length > 0 && (
              <div className="cf-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Missing Information Areas ({draftAnalysis.missingInformation.length})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {draftAnalysis.missingInformation.map((m, idx) => (
                    <div key={idx} className="cf-card-secondary rounded-xl p-3 text-xs space-y-1">
                      <div className="font-semibold text-amber-200">{m.category}</div>
                      <div className="text-white">{m.description}</div>
                      <div className="text-[#AAB9CC]">{m.whyItMatters}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 cf-card rounded-2xl p-6 space-y-3 self-start">
            <label
              htmlFor="clarification-internal-notes"
              className="block text-sm font-semibold text-white"
            >
              Client Answers &amp; Private Freelancer Notes
            </label>
            <p className="text-xs text-[#AAB9CC]">
              Document answers received from the client, technical assumptions, or margin buffers.
              Notes stay private unless you explicitly include them when exporting PDFs.
            </p>
            <textarea
              id="clarification-internal-notes"
              rows={12}
              maxLength={10000}
              value={internalNotes}
              onChange={(e) => onChangeInternalNotes(e.target.value)}
              placeholder="Client answers, confirmed constraints, technical unknowns, or follow-up reminders..."
              className="cf-glass-input w-full rounded-xl px-4 py-3 text-sm text-white"
            />
          </div>
        </div>

        <div className="cf-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onGoToStep(3)}
            className="cf-glass-btn inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Step 3: Resolve Contradictions</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => void onSaveChanges()}
              disabled={saving}
              className="cf-glass-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5 text-[#42DDF2]" />
              )}
              <span>Save Progress</span>
            </button>

            <button
              type="button"
              onClick={() => onGoToStep(5, 4)}
              className="cf-cyan-btn inline-flex items-center gap-2 min-h-[40px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>Generate Project Brief</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 5: Review Final Brief
  const unresolvedHighQuestions = draftAnalysis.clarificationQuestions.filter(
    (q) => q.priority === 'HIGH' && q.status !== 'ANSWERED' && !resolvedIds.includes(q.id),
  ).length;
  const openQuestionsTotal = draftAnalysis.clarificationQuestions.filter(
    (q) => q.status !== 'ANSWERED' && !resolvedIds.includes(q.id),
  ).length;
  const unresolvedDecisionsList = draftAnalysis.unresolvedDecisions || [];
  const nonEmptyUnresolvedDecisionsCount = unresolvedDecisionsList.filter(
    (item) => item.trim().length > 0,
  ).length;
  const unresolvedContradictions = contradictionCount - resolvedContradictionsCount;
  const hasUnresolvedItems =
    unverifiedCount > 0 ||
    mismatchCount > 0 ||
    unresolvedContradictions > 0 ||
    unresolvedHighQuestions > 0 ||
    nonEmptyUnresolvedDecisionsCount > 0;

  return (
    <div className="space-y-6">
      {/* Action & Export Bar */}
      <div className="cf-card cf-gloss-sheen rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              Step 5: Review Final Brief — {project.projectName}
            </h3>
            <p className="text-xs sm:text-sm text-[#AAB9CC] mt-0.5">
              Review confirmed items, unresolved warnings, and explicit approval requirements before
              locking scope or sharing with the client.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenMail && (
              <button
                type="button"
                onClick={() => onOpenMail(project.projectId)}
                className="cf-glass-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5 text-[#A18BFF]" />
                <span>Mail Client</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyBrief()}
              className="cf-glass-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              {copyBriefState === 'copied' ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#42DDF2]" />
              )}
              <span>{copyBriefState === 'copied' ? 'Copied Brief' : 'Copy Brief'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="cf-glass-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#42DDF2]" />
              <span>Export Brief PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void onSaveChanges()}
              disabled={saving}
              className="cf-cyan-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save Brief Changes</span>
            </button>
          </div>
        </div>

        {copyBriefState === 'copied' && (
          <div
            role="status"
            className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Formatted project brief copied to clipboard.</span>
          </div>
        )}

        {copyBriefState === 'error' && (
          <div
            role="alert"
            className="rounded-xl bg-rose-500/10 border border-rose-400/30 px-3.5 py-2 text-xs text-rose-200"
          >
            Unable to copy brief automatically. Please use Export Brief PDF or copy sections manually.
          </div>
        )}

        <label className="inline-flex items-center gap-2 text-xs text-[#AAB9CC] cursor-pointer">
          <input
            type="checkbox"
            checked={includeNotesInPdf}
            onChange={(e) => onChangeIncludeNotesInPdf(e.target.checked)}
            className="rounded border-slate-500 bg-[#192C42]"
          />
          <span>Include private internal notes in PDF export &amp; Copy Brief (excluded by default)</span>
        </label>
      </div>

      {/* Distinct 3-Status Overview Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="cf-card rounded-2xl p-4 border border-emerald-400/25 space-y-1">
          <div className="text-xs font-mono-data text-emerald-300 font-semibold">
            1. CONFIRMED ITEMS
          </div>
          <div className="text-lg font-bold text-white tabular-nums">
            {selectedScopeReqIds.length} Selected for Scope
          </div>
          <p className="text-xs text-[#AAB9CC]">
            Requirements reviewed and chosen for your project baseline.
          </p>
        </div>

        <div
          className={`cf-card rounded-2xl p-4 border space-y-1 ${
            hasUnresolvedItems || openQuestionsTotal > 0
              ? 'border-amber-400/35'
              : 'border-white/10'
          }`}
        >
          <div className="text-xs font-mono-data text-amber-300 font-semibold">
            2. UNRESOLVED ITEMS
          </div>
          <div className="text-lg font-bold text-white tabular-nums">
            {unresolvedContradictions} Contradictions · {openQuestionsTotal} Questions
          </div>
          <p className="text-xs text-[#AAB9CC]">
            {hasUnresolvedItems
              ? nonEmptyUnresolvedDecisionsCount > 0
                ? `${nonEmptyUnresolvedDecisionsCount} unresolved decision(s) remain explicitly marked open below.`
                : 'Resolve remaining blockers or unverified items before locking scope.'
              : 'No unresolved contradictions or high-priority blockers.'}
          </p>
        </div>

        <div
          className={`cf-card rounded-2xl p-4 border space-y-1 ${
            activeScopeVersion ? 'border-emerald-400/35' : 'border-[#42DDF2]/30'
          }`}
        >
          <div className="text-xs font-mono-data text-[#42DDF2] font-semibold">
            3. APPROVAL STATUS
          </div>
          <div className="text-lg font-bold text-white tabular-nums">
            {activeScopeVersion
              ? `Approved Baseline v${activeScopeVersion.versionNumber}`
              : 'Human Approval Required'}
          </div>
          <p className="text-xs text-[#AAB9CC]">
            {activeScopeVersion
              ? 'Scope baseline is explicitly locked and protected.'
              : 'AI never auto-approves scope. Explicitly approve and lock below when ready.'}
          </p>
        </div>
      </div>

      {/* Unresolved Items Needing Attention */}
      {hasUnresolvedItems && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 sm:p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-amber-200 text-sm">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Unresolved Items Requiring Clarification Before Final Approval</span>
          </div>
          <ul className="space-y-1 text-amber-100/90 list-disc pl-5">
            {unverifiedCount > 0 && (
              <li>
                {unverifiedCount} requirement(s) do not have a verbatim quote match (UNVERIFIED).{' '}
                <button
                  type="button"
                  onClick={() => onGoToStep(2)}
                  className="underline text-[#42DDF2] cursor-pointer"
                >
                  Review in Step 2
                </button>
              </li>
            )}
            {mismatchCount > 0 && (
              <li>
                {mismatchCount} requirement(s) have a suspected quote-meaning mismatch.{' '}
                <button
                  type="button"
                  onClick={() => onGoToStep(2)}
                  className="underline text-[#42DDF2] cursor-pointer"
                >
                  Inspect in Step 2
                </button>
              </li>
            )}
            {unresolvedContradictions > 0 && (
              <li>
                {unresolvedContradictions} detected contradiction(s) are not yet marked resolved.{' '}
                <button
                  type="button"
                  onClick={() => onGoToStep(3)}
                  className="underline text-[#42DDF2] cursor-pointer"
                >
                  Resolve in Step 3
                </button>
              </li>
            )}
            {unresolvedHighQuestions > 0 && (
              <li>
                {unresolvedHighQuestions} high-priority clarification question(s) are still open.{' '}
                <button
                  type="button"
                  onClick={() => onGoToStep(4)}
                  className="underline text-[#42DDF2] cursor-pointer"
                >
                  Review in Step 4
                </button>
              </li>
            )}
            {nonEmptyUnresolvedDecisionsCount > 0 && (
              <li>
                {nonEmptyUnresolvedDecisionsCount} unresolved project decision(s) remain explicitly
                marked open in the brief below.
              </li>
            )}
          </ul>
        </div>
      )}

      {/* Editable Project Overview */}
      <div className="cf-card rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="final-brief-overview"
            className="block text-sm font-semibold text-white"
          >
            Project Overview Summary
          </label>
          {activeScopeVersion && (
            <StatusTag
              label={`Approved Baseline v${activeScopeVersion.versionNumber}`}
              tone="emerald"
            />
          )}
        </div>
        <textarea
          id="final-brief-overview"
          rows={4}
          value={draftAnalysis.projectOverview.summary}
          onChange={(e) =>
            onChangeDraftAnalysis({
              ...draftAnalysis,
              projectOverview: {
                ...draftAnalysis.projectOverview,
                summary: e.target.value,
              },
            })
          }
          className="cf-glass-input w-full rounded-xl px-4 py-3 text-sm text-white"
        />
        {draftAnalysis.projectOverview.supportingEvidence && (
          <p className="text-xs text-[#AAB9CC] italic">
            Overview evidence (
            {draftAnalysis.projectOverview.evidenceVerified ? 'Exact quote' : 'Unverified'}): &ldquo;
            {draftAnalysis.projectOverview.supportingEvidence}&rdquo;
          </p>
        )}
      </div>

      {/* Explicit Unresolved Decisions Editor */}
      <div className="cf-card rounded-2xl p-6 space-y-3 border border-amber-400/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-white">
              Unresolved Decisions ({nonEmptyUnresolvedDecisionsCount})
            </h4>
            <p className="text-xs text-[#AAB9CC] mt-0.5">
              Items without a client decision stay explicitly marked unresolved in the saved brief,
              copied text, and exported PDF.
            </p>
          </div>
          {nonEmptyUnresolvedDecisionsCount > 0 && (
            <StatusTag label="EXPLICITLY UNRESOLVED" tone="amber" />
          )}
        </div>

        {unresolvedDecisionsList.length === 0 ? (
          <p className="text-xs text-[#AAB9CC]">
            No unresolved decisions listed. Add one below if a scope, budget, or launch decision is
            still waiting on client confirmation.
          </p>
        ) : (
          <ul className="space-y-2">
            {unresolvedDecisionsList.map((decision, idx) => (
              <li key={`unresolved-${idx}`} className="flex items-center gap-2">
                <StatusTag label="UNRESOLVED" tone="amber" />
                <input
                  type="text"
                  aria-label={`Unresolved decision ${idx + 1}`}
                  value={decision}
                  onChange={(e) => {
                    const next = [...unresolvedDecisionsList];
                    next[idx] = e.target.value;
                    onChangeDraftAnalysis({
                      ...draftAnalysis,
                      unresolvedDecisions: next,
                    });
                  }}
                  maxLength={500}
                  className="cf-glass-input flex-1 rounded-xl px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  aria-label={`Remove unresolved decision ${idx + 1}`}
                  onClick={() => {
                    const next = unresolvedDecisionsList.filter((_, i) => i !== idx);
                    onChangeDraftAnalysis({
                      ...draftAnalysis,
                      unresolvedDecisions: next,
                    });
                  }}
                  className="cf-glass-btn p-2 rounded-lg text-rose-300 hover:text-rose-200 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="text"
            aria-label="Add unresolved decision"
            value={newUnresolvedDecision}
            onChange={(e) => setNewUnresolvedDecision(e.target.value)}
            maxLength={500}
            placeholder="Add an unresolved decision (e.g. Confirm payment gateway provider)"
            className="cf-glass-input flex-1 rounded-xl px-3.5 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={() => {
              const trimmed = newUnresolvedDecision.trim();
              if (!trimmed) return;
              onChangeDraftAnalysis({
                ...draftAnalysis,
                unresolvedDecisions: [...unresolvedDecisionsList, trimmed],
              });
              setNewUnresolvedDecision('');
            }}
            className="cf-glass-btn inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-2 rounded-xl text-xs font-semibold text-[#42DDF2] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Unresolved Decision</span>
          </button>
        </div>
      </div>

      {/* Confirmed Scope Summary & Deliverables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="cf-card rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">
              Confirmed Scope Items ({selectedScopeReqIds.length})
            </h4>
            <button
              type="button"
              onClick={() => onGoToStep(2)}
              className="text-xs text-[#42DDF2] hover:underline cursor-pointer"
            >
              Edit Selection
            </button>
          </div>
          {selectedScopeReqIds.length === 0 ? (
            <p className="text-xs text-[#AAB9CC]">
              No requirements selected yet. Return to Step 2 to check confirmed requirements for the
              scope baseline.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {draftAnalysis.requirements
                .filter((r) => selectedScopeReqIds.includes(r.id))
                .map((r) => (
                  <li
                    key={r.id}
                    className="cf-card-secondary rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono-data text-[#42DDF2] mr-2">{r.id}</span>
                      <span className="text-white">{r.description}</span>
                    </div>
                    <StatusTag
                      label={r.classification}
                      tone={requirementTone(r.classification)}
                    />
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="cf-card rounded-2xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-white">
              Requested Deliverables ({totalDeliverablesCount})
            </h4>
            {totalDeliverablesCount > 0 && (
              <StatusTag
                label={`${completedDeliverablesCount} / ${totalDeliverablesCount} COMPLETED`}
                tone={completedDeliverablesCount >= totalDeliverablesCount ? 'emerald' : 'slate'}
              />
            )}
          </div>

          {deliverableError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-400/30 px-3 py-2 text-xs text-rose-200"
            >
              {deliverableError}
            </div>
          )}

          {draftAnalysis.requestedDeliverables.length === 0 ? (
            <p className="text-xs text-[#AAB9CC]">No explicit deliverables listed.</p>
          ) : (
            <div className="space-y-2">
              {draftAnalysis.requestedDeliverables.map((d) => {
                const isDone = Boolean(d.completed);
                return (
                  <div
                    key={d.id}
                    className={`cf-card-secondary rounded-xl p-3 text-xs space-y-1.5 border transition-colors ${
                      isDone ? 'border-emerald-400/35' : 'border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2.5 font-semibold text-white cursor-pointer select-none flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => void handleToggleDeliverableComplete(d.id)}
                          aria-label={`Mark deliverable ${d.name} complete`}
                          className="rounded border-slate-500 bg-[#071321] shrink-0"
                        />
                        <span className={isDone ? 'line-through text-slate-300' : ''}>
                          {d.name}
                        </span>
                      </label>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isDone && <StatusTag label="COMPLETED" tone="emerald" />}
                        <StatusTag label={d.status} tone={deliverableTone(d.status)} />
                      </div>
                    </div>
                    <p className="text-[#AAB9CC] pl-6">{d.description}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Explicit Scope Baseline Approval Panel */}
      <div className="cf-card rounded-2xl p-6 border border-[#42DDF2]/30 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Lock className="w-4 h-4 text-[#42DDF2]" />
          <span>Explicit Scope Approval Required — Lock Approved Scope Baseline</span>
        </div>
        <p className="text-xs text-[#AAB9CC] flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
          <span>
            ClarityFlow never approves scope automatically. Review the items above with your client,
            then explicitly approve Scope Version v{nextScopeVersionNumber} so AI Scope Guard can
            flag future out-of-scope requests.
          </span>
        </p>
        <label htmlFor="scope-approval-notes" className="sr-only">
          Baseline approval note
        </label>
        <input
          id="scope-approval-notes"
          type="text"
          value={scopeNotes}
          onChange={(e) => onChangeScopeNotes(e.target.value)}
          maxLength={3000}
          placeholder="Optional baseline approval note (e.g. Confirmed with client on discovery call)"
          className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-xs text-white"
        />
        <button
          type="button"
          onClick={() => void onApproveScopeBaseline()}
          disabled={lockingScope}
          className="cf-cyan-btn inline-flex items-center gap-2 min-h-[42px] px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          {lockingScope ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5" />
          )}
          <span>
            Approve &amp; Lock Scope Version v{nextScopeVersionNumber} ({selectedScopeReqIds.length}{' '}
            items)
          </span>
        </button>
      </div>

      <div className="cf-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onGoToStep(4)}
          className="cf-glass-btn inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Step 4: Answer Important Questions</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5 justify-end">
          <button
            type="button"
            onClick={() => void handleCopyBrief()}
            className="cf-glass-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            {copyBriefState === 'copied' ? (
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#42DDF2]" />
            )}
            <span>{copyBriefState === 'copied' ? 'Copied Brief' : 'Copy Brief'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="cf-glass-btn inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#42DDF2]" />
            <span>Export Brief PDF</span>
          </button>
          <button
            type="button"
            onClick={() => void onSaveChanges()}
            disabled={saving}
            className="cf-cyan-btn inline-flex items-center gap-2 min-h-[40px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Final Brief</span>
          </button>
        </div>
      </div>
    </div>
  );
}
