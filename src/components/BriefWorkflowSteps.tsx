import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  GitCompare,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  Save,
  ShieldAlert,
} from 'lucide-react';
import {
  countResolvedContradictions,
  countResolvedQuestions,
  describeRequirementVerification,
  getContradictionResolutionKey,
  isContradictionResolved,
  type BriefWorkflowStepId,
} from '../lib/briefWorkflow';
import { exportProjectBriefPdf } from '../lib/pdfExport';
import type {
  AnalysisRecord,
  ProjectRecord,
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
  onApproveScopeBaseline: () => Promise<void>;
  onOpenMail?: (projectId: string) => void;
  onGoToStep: (stepId: BriefWorkflowStepId, markCompletedStep?: BriefWorkflowStepId) => void;
  backFromStep2Label?: string;
}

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
  onApproveScopeBaseline,
  onOpenMail,
  onGoToStep,
  backFromStep2Label = 'Back to Step 1: Add Client Request',
}: BriefWorkflowStepsProps) {
  const [showSourceText, setShowSourceText] = useState(false);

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
                Verify every requirement against its exact client quotation, refine wording if
                needed, and check the confirmed items you want included in the project scope.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowSourceText((prev) => !prev)}
              className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer self-start shrink-0"
            >
              <FileText className="w-3.5 h-3.5 text-[#42DDF2]" />
              <span>{showSourceText ? 'Hide Original Request' : 'Inspect Original Request'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5">
              <div className="font-mono-data text-base font-bold text-emerald-300">
                {confirmedCount}
              </div>
              <div className="text-[#AAB9CC]">Confirmed</div>
            </div>
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5">
              <div className="font-mono-data text-base font-bold text-[#42DDF2]">
                {verifiedCount}
              </div>
              <div className="text-[#AAB9CC]">Quote Verified</div>
            </div>
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5">
              <div className="font-mono-data text-base font-bold text-rose-300">
                {unverifiedCount + mismatchCount}
              </div>
              <div className="text-[#AAB9CC]">Needs Verification</div>
            </div>
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5">
              <div className="font-mono-data text-base font-bold text-[#A18BFF]">
                {conditionalCount}
              </div>
              <div className="text-[#AAB9CC]">Conditional / Maybe</div>
            </div>
          </div>

          <div className="rounded-xl bg-[#071321]/65 border border-white/10 px-4 py-3 text-xs text-[#AAB9CC] flex items-start gap-2.5">
            <ClipboardList className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div>
                <strong className="text-white">How verification works:</strong>{' '}
                <span className="text-[#42DDF2]">QUOTE VERIFIED</span> means the quote matches the
                client&apos;s exact words.{' '}
                <span className="text-rose-300">UNVERIFIED QUOTE</span> or{' '}
                <span className="text-amber-300">MISMATCH SUSPECTED</span> items are automatically
                blocked from remaining CONFIRMED until you clarify them.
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
                      {verification.semanticWarningLabel && (
                        <StatusTag
                          label={verification.semanticWarningLabel}
                          tone="amber"
                          title={verification.semanticWarningTooltip || undefined}
                        />
                      )}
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
                      <span className="text-slate-400 font-medium">Client quote: </span>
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
            className="cf-glass-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backFromStep2Label}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => void onSaveChanges()}
              disabled={saving}
              className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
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
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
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
                Compare conflicting statements from the client request and mark each one as
                reviewed once you decide which direction applies or add a clarification note.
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
                The client&apos;s statements did not directly conflict with each other. Continue to
                Step 4 to review clarification questions.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {draftAnalysis.contradictions.map((c) => {
                const resolved = isContradictionResolved(resolvedIds, c.id);
                const resolutionKey = getContradictionResolutionKey(c.id);
                return (
                  <div
                    key={c.id}
                    className={`cf-card-secondary rounded-2xl p-4 sm:p-5 space-y-3 border ${
                      resolved ? 'border-emerald-400/35 opacity-85' : 'border-amber-400/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-data text-xs text-[#AAB9CC]">{c.id}</span>
                        <StatusTag
                          label={
                            c.sourceQuotesVerified
                              ? 'BOTH QUOTES VERIFIED'
                              : 'PARTIAL / UNVERIFIED QUOTES'
                          }
                          tone={c.sourceQuotesVerified ? 'cyan' : 'rose'}
                        />
                        <StatusTag
                          label={resolved ? 'MARKED RESOLVED' : 'NEEDS DECISION'}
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

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl bg-[#071321]/65 p-3.5 space-y-1.5 border border-white/10">
                        <div className="font-semibold text-white">
                          Statement A ({c.firstQuoteVerified ? 'Exact quote' : 'Unverified'})
                        </div>
                        <div className="text-[#AAB9CC]">{c.firstStatement}</div>
                        {c.firstEvidenceQuotation && (
                          <div className="italic text-slate-300">
                            &ldquo;{c.firstEvidenceQuotation}&rdquo;
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#071321]/65 p-3.5 space-y-1.5 border border-white/10">
                        <div className="font-semibold text-white">
                          Statement B ({c.secondQuoteVerified ? 'Exact quote' : 'Unverified'})
                        </div>
                        <div className="text-[#AAB9CC]">{c.secondStatement}</div>
                        {c.secondEvidenceQuotation && (
                          <div className="italic text-slate-300">
                            &ldquo;{c.secondEvidenceQuotation}&rdquo;
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-[#AAB9CC]">{c.explanation}</p>
                    <div className="text-xs text-[#42DDF2] bg-[#42DDF2]/10 rounded-lg px-3 py-2 border border-[#42DDF2]/25">
                      <span className="font-semibold">Suggested question for client: </span>
                      <span>{c.clarificationQuestion}</span>
                    </div>
                  </div>
                );
              })}

              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-medium text-[#AAB9CC]">
                  Contradiction Resolution &amp; Internal Notes
                </label>
                <textarea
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
            className="cf-glass-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Step 2: Review Requirements</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => void onSaveChanges()}
              disabled={saving}
              className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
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
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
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
    return (
      <div className="space-y-5">
        <div className="cf-card rounded-2xl p-5 sm:p-6 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#42DDF2]" />
              <span>Step 4: Answer Clarification Questions ({questionCount})</span>
            </h3>
            {questionCount > 0 && (
              <StatusTag
                label={`${resolvedQuestionsCount} / ${questionCount} ANSWERED`}
                tone={resolvedQuestionsCount >= questionCount ? 'emerald' : 'cyan'}
              />
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#AAB9CC]">
            Check off questions once answered by the client, inspect missing project categories, and
            capture internal answers or risk notes before generating your final brief.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="cf-card rounded-2xl p-6 space-y-4">
            <h4 className="text-sm font-semibold text-white">Clarification Questions</h4>
            {draftAnalysis.clarificationQuestions.length === 0 ? (
              <div className="cf-card-secondary rounded-xl p-5 text-center space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-emerald-300 mx-auto" />
                <p className="text-xs font-medium text-white">No open clarification questions</p>
                <p className="text-xs text-[#AAB9CC]">
                  You can still add private delivery notes on the right or generate your project
                  brief.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {draftAnalysis.clarificationQuestions.map((q) => {
                  const isResolved = resolvedIds.includes(q.id);
                  return (
                    <div
                      key={q.id}
                      className={`cf-card-secondary rounded-xl p-3.5 space-y-1.5 text-xs border border-white/10 ${
                        isResolved ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="inline-flex items-start gap-2 font-medium text-white cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isResolved}
                            onChange={() => onToggleResolvedId(q.id)}
                            className="rounded border-slate-500 bg-[#071321] mt-0.5"
                          />
                          <span className={isResolved ? 'line-through' : ''}>
                            {q.questionText}
                          </span>
                        </label>
                        <StatusTag label={q.priority} tone={priorityTone(q.priority)} />
                      </div>
                      <p className="text-[#AAB9CC] pl-6">{q.reason}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {draftAnalysis.missingInformation.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Missing Information Areas ({draftAnalysis.missingInformation.length})</span>
                </div>
                <div className="space-y-2">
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

          <div className="cf-card rounded-2xl p-6 space-y-3">
            <h4 className="text-sm font-semibold text-white">
              Client Answers &amp; Private Freelancer Notes
            </h4>
            <p className="text-xs text-[#AAB9CC]">
              Document answers received from the client, technical assumptions, or margin buffers.
              Notes stay private unless you explicitly include them when exporting PDFs.
            </p>
            <textarea
              rows={10}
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
            className="cf-glass-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Step 3: Resolve Contradictions</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => void onSaveChanges()}
              disabled={saving}
              className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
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
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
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
    (q) => q.priority === 'HIGH' && !resolvedIds.includes(q.id),
  ).length;
  const unresolvedContradictions = contradictionCount - resolvedContradictionsCount;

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
              Review verification warnings, save your edited brief, lock an approved scope baseline,
              or export a client-ready PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenMail && (
              <button
                type="button"
                onClick={() => onOpenMail(project.projectId)}
                className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5 text-[#A18BFF]" />
                <span>Mail Client</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportPdf}
              className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#42DDF2]" />
              <span>Export Brief PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void onSaveChanges()}
              disabled={saving}
              className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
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

        <label className="inline-flex items-center gap-2 text-xs text-[#AAB9CC] cursor-pointer">
          <input
            type="checkbox"
            checked={includeNotesInPdf}
            onChange={(e) => onChangeIncludeNotesInPdf(e.target.checked)}
            className="rounded border-slate-500 bg-[#192C42]"
          />
          <span>Include private internal notes in PDF export (excluded by default)</span>
        </label>
      </div>

      {/* Readiness & Verification Warnings */}
      {(unverifiedCount > 0 ||
        mismatchCount > 0 ||
        unresolvedContradictions > 0 ||
        unresolvedHighQuestions > 0) && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 sm:p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-amber-200 text-sm">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Items Needing Attention Before Final Client Sign-Off</span>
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

      {/* Confirmed Scope Summary & Deliverables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="cf-card rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">
              Selected Scope Items ({selectedScopeReqIds.length})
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
          <h4 className="text-sm font-semibold text-white">
            Requested Deliverables ({draftAnalysis.requestedDeliverables.length})
          </h4>
          {draftAnalysis.requestedDeliverables.length === 0 ? (
            <p className="text-xs text-[#AAB9CC]">No explicit deliverables listed.</p>
          ) : (
            <div className="space-y-2">
              {draftAnalysis.requestedDeliverables.map((d) => (
                <div key={d.id} className="cf-card-secondary rounded-xl p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{d.name}</span>
                    <StatusTag label={d.status} tone={deliverableTone(d.status)} />
                  </div>
                  <p className="text-[#AAB9CC]">{d.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Explicit Scope Baseline Approval Panel */}
      <div className="cf-card rounded-2xl p-6 border border-[#42DDF2]/30 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Lock className="w-4 h-4 text-[#42DDF2]" />
          <span>Lock Approved Scope Baseline</span>
        </div>
        <p className="text-xs text-[#AAB9CC]">
          Locking a baseline creates Scope Version v{nextScopeVersionNumber} in Supabase so AI
          Scope Guard can detect out-of-scope client requests later.
        </p>
        <input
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
          className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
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
          className="cf-glass-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Step 4: Answer Clarification Questions</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5 justify-end">
          <button
            type="button"
            onClick={handleExportPdf}
            className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#42DDF2]" />
            <span>Export Brief PDF</span>
          </button>
          <button
            type="button"
            onClick={() => void onSaveChanges()}
            disabled={saving}
            className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Final Brief</span>
          </button>
        </div>
      </div>
    </div>
  );
}
