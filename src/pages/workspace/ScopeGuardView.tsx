import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { requestScopeGuardEvaluation } from '../../lib/aiClient';
import { formatFriendlyFirestoreError } from '../../lib/firestoreError';
import {
  approveNewScopeVersion,
  createChangeRequest,
  formatFirestoreDate,
  updateChangeRequestDecision,
} from '../../lib/firestoreService';
import type {
  ChangeRequestRecord,
  ProjectRecord,
  ScopeItem,
  ScopeVersionRecord,
} from '../../shared/types';
import { scopeChangeTone, StatusTag } from '../../components/StatusTag';

interface ScopeGuardViewProps {
  ownerUid: string;
  projects: ProjectRecord[];
  scopeVersions: ScopeVersionRecord[];
  changeRequests: ChangeRequestRecord[];
  initialProjectId?: string | null;
  onRefresh: () => Promise<void>;
  onOpenBriefs: (projectId: string) => void;
}

export function ScopeGuardView({
  ownerUid,
  projects,
  scopeVersions,
  changeRequests,
  initialProjectId,
  onRefresh,
  onOpenBriefs,
}: ScopeGuardViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.projectId || '',
  );
  const [newClientRequest, setNewClientRequest] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Explicit confirmation dialog state for creating a new approved scope version
  const [confirmingRequestId, setConfirmingRequestId] = useState<string | null>(null);
  const [proposedItemsText, setProposedItemsText] = useState('');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [processingDecision, setProcessingDecision] = useState(false);

  React.useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
    } else if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].projectId);
    }
  }, [initialProjectId, projects, selectedProjectId]);

  const activeProject = projects.find((p) => p.projectId === selectedProjectId) || null;
  const projectVersions = useMemo(
    () =>
      scopeVersions
        .filter((v) => v.projectId === selectedProjectId)
        .sort((a, b) => b.versionNumber - a.versionNumber),
    [scopeVersions, selectedProjectId],
  );
  const activeBaseline =
    projectVersions.find((v) => v.approvalStatus === 'approved') || null;
  const projectChangeRequests = useMemo(
    () => changeRequests.filter((c) => c.projectId === selectedProjectId),
    [changeRequests, selectedProjectId],
  );

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBaseline || !activeProject) return;
    if (newClientRequest.trim().length < 5) {
      setError('Enter the new client request text before running Scope Guard.');
      return;
    }

    setEvaluating(true);
    setError(null);
    setNotice(null);
    try {
      const evaluation = await requestScopeGuardEvaluation({
        projectName: activeProject.projectName,
        approvedScope: activeBaseline.approvedScope,
        newClientRequest,
      });

      await createChangeRequest(ownerUid, {
        projectId: activeProject.projectId,
        scopeVersionId: activeBaseline.versionId,
        originalRequest: newClientRequest,
        detectedChanges: evaluation.detectedChanges,
      });

      setNewClientRequest('');
      await onRefresh();
      setNotice(
        'Scope impact evaluated and saved as pending review. Baseline was NOT modified automatically.',
      );
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setEvaluating(false);
    }
  };

  const handleDecision = async (
    chg: ChangeRequestRecord,
    decision: 'declined' | 'clarification_requested',
  ) => {
    setProcessingDecision(true);
    setError(null);
    try {
      await updateChangeRequestDecision(chg.changeRequestId, {
        status: decision === 'declined' ? 'resolved' : 'reviewed',
        freelancerDecision: decision,
        decisionNotes: decisionNotes || undefined,
      });
      setDecisionNotes('');
      await onRefresh();
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setProcessingDecision(false);
    }
  };

  const openApprovalConfirmation = (chg: ChangeRequestRecord) => {
    const newAdditions = chg.detectedChanges
      .filter((dc) => dc.classification === 'NEW_SCOPE' || dc.classification === 'POTENTIAL_CONFLICT')
      .map((dc) => `${dc.summary} — ${dc.reason}`);
    setConfirmingRequestId(chg.changeRequestId);
    setProposedItemsText(newAdditions.join('\n'));
  };

  const handleConfirmNewVersion = async (chg: ChangeRequestRecord) => {
    if (!activeBaseline || !activeProject) return;
    setProcessingDecision(true);
    setError(null);
    try {
      const addedLines = proposedItemsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      if (addedLines.length === 0) {
        setError('Add at least one approved scope line item before locking a new version.');
        setProcessingDecision(false);
        return;
      }

      const newItems: ScopeItem[] = addedLines.map((line, idx) => ({
        id: `CHG-${Date.now().toString(36).slice(-4)}-${idx + 1}`,
        title: line.slice(0, 80),
        description: line,
      }));

      const nextScope = [...activeBaseline.approvedScope, ...newItems];
      const created = await approveNewScopeVersion(ownerUid, {
        projectId: activeProject.projectId,
        approvedScope: nextScope,
        notes: decisionNotes || `Updated from Change Request ${chg.changeRequestId}`,
        existingApprovedVersions: projectVersions,
        expectedVersionNumber: activeBaseline.versionNumber,
        resolveChangeRequest: {
          changeRequestId: chg.changeRequestId,
          decisionNotes,
        },
      });

      setConfirmingRequestId(null);
      setProposedItemsText('');
      setDecisionNotes('');
      await onRefresh();
      setNotice(`Atomically resolved change request and locked Scope Version v${created.versionNumber}.`);
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setProcessingDecision(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">AI Scope Guard</h2>
          <p className="text-sm text-[#AAB9CC]">
            Compare new client requests against your locked scope baseline. Changes are never
            auto-approved.
          </p>
        </div>

        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="cf-glass-input rounded-xl px-3.5 py-2 text-sm text-white"
        >
          {projects.length === 0 && <option value="">No projects yet</option>}
          {projects.map((p) => (
            <option key={p.projectId} value={p.projectId}>
              {p.projectName}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2]">
          {notice}
        </div>
      )}

      {!activeProject || !activeBaseline ? (
        <div className="cf-card rounded-2xl p-10 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-[#A18BFF] mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-white">
              No Approved Scope Baseline for this project yet
            </h3>
            <p className="text-sm text-[#AAB9CC] max-w-lg mx-auto">
              Scope Guard compares new client messages against an approved baseline. Open Project
              Briefs to review confirmed requirements and lock Scope v1 first.
            </p>
          </div>
          {activeProject && (
            <button
              type="button"
              onClick={() => onOpenBriefs(activeProject.projectId)}
              className="cf-cyan-btn px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Go to Project Briefs
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Baseline + Evaluation Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 cf-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-white">
                  Active Baseline (v{activeBaseline.versionNumber})
                </h3>
                <StatusTag label="LOCKED BASELINE" tone="emerald" />
              </div>
              <ul className="space-y-2.5 text-xs">
                {activeBaseline.approvedScope.map((item) => (
                  <li key={item.id} className="cf-card-secondary rounded-xl p-3 space-y-1">
                    <div className="font-semibold text-white">{item.title}</div>
                    <div className="text-[#AAB9CC]">{item.description}</div>
                  </li>
                ))}
              </ul>
            </div>

            <form onSubmit={handleEvaluate} className="lg:col-span-7 cf-card cf-gloss-sheen rounded-2xl p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-white">
                  Evaluate New Client Request
                </h3>
                <p className="text-xs text-[#AAB9CC]">
                  Example: &ldquo;Can we also add three more landing pages and an online payment
                  gateway?&rdquo;
                </p>
              </div>

              <textarea
                rows={7}
                maxLength={20000}
                value={newClientRequest}
                onChange={(e) => setNewClientRequest(e.target.value)}
                placeholder="Paste the client's follow-up message or requested changes..."
                className="cf-glass-input w-full rounded-xl px-4 py-3 text-sm text-white"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#AAB9CC]">
                  <ShieldCheck className="w-4 h-4 text-[#42DDF2] shrink-0" />
                  <span>Never auto-approves changes or invents fees/deadlines.</span>
                </div>
                <button
                  type="submit"
                  disabled={evaluating}
                  className="cf-cyan-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {evaluating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Evaluating Scope...</span>
                    </>
                  ) : (
                    <span>Evaluate Scope Impact</span>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Evaluated Change Requests */}
          <div className="space-y-4">
            <h3 className="text-base font-semibold text-white">
              Change Request History ({projectChangeRequests.length})
            </h3>
            {projectChangeRequests.length === 0 ? (
              <div className="cf-card rounded-2xl p-6 text-sm text-[#AAB9CC]">
                No follow-up requests evaluated yet for this project.
              </div>
            ) : (
              projectChangeRequests.map((chg) => (
                <div key={chg.changeRequestId} className="cf-card rounded-2xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#AAB9CC]">
                      Evaluated {formatFirestoreDate(chg.createdAt)}
                    </span>
                    <div className="flex items-center gap-2">
                      <StatusTag label={chg.status.toUpperCase()} tone="cyan" />
                      <StatusTag
                        label={`DECISION: ${chg.freelancerDecision.toUpperCase()}`}
                        tone={
                          chg.freelancerDecision === 'approved_new_version'
                            ? 'emerald'
                            : chg.freelancerDecision === 'declined'
                              ? 'rose'
                              : 'purple'
                        }
                      />
                    </div>
                  </div>

                  <div className="cf-card-secondary rounded-xl p-3.5 text-xs text-slate-200">
                    <div className="font-semibold text-white mb-1">Client Request</div>
                    <p className="whitespace-pre-wrap">{chg.originalRequest}</p>
                  </div>

                  <div className="space-y-2.5">
                    {chg.detectedChanges.map((dc) => (
                      <div key={dc.id} className="cf-card-secondary rounded-xl p-4 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusTag
                            label={dc.classification}
                            tone={scopeChangeTone(dc.classification)}
                          />
                          <StatusTag
                            label={dc.quoteVerified ? 'EXACT QUOTE VERIFIED' : 'QUOTE UNVERIFIED'}
                            tone={dc.quoteVerified ? 'cyan' : 'rose'}
                          />
                        </div>
                        <div className="text-sm font-semibold text-white">{dc.summary}</div>
                        {dc.newRequestQuotation && (
                          <div className="italic text-[#AAB9CC]">
                            &ldquo;{dc.newRequestQuotation}&rdquo;
                          </div>
                        )}
                        {dc.relatedApprovedScopeItem && (
                          <div className="text-slate-300">
                            Related baseline item: {dc.relatedApprovedScopeItem}
                          </div>
                        )}
                        <p className="text-[#AAB9CC]">{dc.reason}</p>
                        <div className="text-[#42DDF2]">
                          Suggested clarification: {dc.suggestedClarificationQuestion}
                        </div>
                      </div>
                    ))}
                  </div>

                  {chg.status !== 'resolved' && (
                    <div className="pt-3 border-t border-slate-400/15 space-y-3">
                      <input
                        type="text"
                        value={decisionNotes}
                        onChange={(e) => setDecisionNotes(e.target.value)}
                        maxLength={3000}
                        placeholder="Optional decision note (never fabricated by AI)..."
                        className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-xs text-white"
                      />

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => openApprovalConfirmation(chg)}
                          disabled={processingDecision}
                          className="cf-cyan-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve &amp; Create New Scope Version</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDecision(chg, 'clarification_requested')}
                          disabled={processingDecision}
                          className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border-amber-400/35 text-amber-300 cursor-pointer"
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Request Client Clarification</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDecision(chg, 'declined')}
                          disabled={processingDecision}
                          className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border-rose-400/35 text-rose-300 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Decline / Keep Baseline</span>
                        </button>
                      </div>

                      <AnimatePresence>
                        {confirmingRequestId === chg.changeRequestId && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="rounded-xl bg-[#071321]/80 border border-[#42DDF2]/40 p-4 space-y-3">
                              <div className="text-xs font-semibold text-white">
                                Explicit Confirmation Required: Review items to append to Scope Version
                                v{activeBaseline.versionNumber + 1}
                              </div>
                              <textarea
                                rows={4}
                                value={proposedItemsText}
                                onChange={(e) => setProposedItemsText(e.target.value)}
                                placeholder="One scope item per line..."
                                className="cf-glass-input w-full rounded-lg px-3 py-2 text-xs text-white"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmNewVersion(chg)}
                                  disabled={processingDecision}
                                  className="cf-cyan-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                  Confirm New Scope Version v{activeBaseline.versionNumber + 1}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmingRequestId(null)}
                                  className="cf-glass-btn px-4 py-2 rounded-lg text-xs text-[#AAB9CC] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
