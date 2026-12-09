import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  Lock,
  Mail,
  Save,
} from 'lucide-react';
import { motion } from 'motion/react';
import { formatFriendlyFirestoreError } from '../../lib/firestoreError';
import {
  approveNewScopeVersion,
  formatFirestoreDate,
  updateAnalysis,
} from '../../lib/firestoreService';
import { exportProjectBriefPdf } from '../../lib/pdfExport';
import type {
  AnalysisRecord,
  ProjectRecord,
  ScopeItem,
  ScopeVersionRecord,
  StructuredAnalysis,
} from '../../shared/types';
import { priorityTone, requirementTone, StatusTag } from '../../components/StatusTag';

interface ProjectBriefsViewProps {
  ownerUid: string;
  projects: ProjectRecord[];
  analyses: AnalysisRecord[];
  scopeVersions: ScopeVersionRecord[];
  initialProjectId?: string | null;
  onRefresh: () => Promise<void>;
  onOpenMail?: (projectId: string) => void;
}

export function ProjectBriefsView({
  ownerUid,
  projects,
  analyses,
  scopeVersions,
  initialProjectId,
  onRefresh,
  onOpenMail,
}: ProjectBriefsViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.projectId || '',
  );
  const [selectedAnalysisId, setSelectedAnalysisId] = useState('');

  React.useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
    } else if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].projectId);
    }
  }, [initialProjectId, projects, selectedProjectId]);

  const projectAnalyses = useMemo(
    () => analyses.filter((a) => a.projectId === selectedProjectId),
    [analyses, selectedProjectId],
  );

  const activeAnalysis = useMemo(() => {
    if (projectAnalyses.length === 0) return null;
    return (
      projectAnalyses.find((a) => a.analysisId === selectedAnalysisId) || projectAnalyses[0]
    );
  }, [projectAnalyses, selectedAnalysisId]);

  const activeProject = projects.find((p) => p.projectId === selectedProjectId) || null;

  const projectScopeVersions = useMemo(
    () =>
      scopeVersions
        .filter((v) => v.projectId === selectedProjectId)
        .sort((a, b) => b.versionNumber - a.versionNumber),
    [scopeVersions, selectedProjectId],
  );

  const activeScopeVersion =
    projectScopeVersions.find((v) => v.approvalStatus === 'approved') || null;

  const [draftAnalysis, setDraftAnalysis] = useState<StructuredAnalysis | null>(null);
  const [internalNotes, setInternalNotes] = useState('');
  const [resolvedIds, setResolvedIds] = useState<string[]>([]);
  const [includeNotesInPdf, setIncludeNotesInPdf] = useState(false);

  const [selectedScopeReqIds, setSelectedScopeReqIds] = useState<string[]>([]);
  const [scopeNotes, setScopeNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [lockingScope, setLockingScope] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (activeAnalysis) {
      setDraftAnalysis(structuredClone(activeAnalysis.structuredAnalysis));
      setInternalNotes(activeAnalysis.internalNotes || '');
      setResolvedIds(activeAnalysis.resolvedQuestionIds || []);
      setSelectedScopeReqIds(
        activeAnalysis.structuredAnalysis.requirements
          .filter((r) => r.classification === 'CONFIRMED' && !r.isConditional)
          .map((r) => r.id),
      );
      setMessage(null);
      setError(null);
    } else {
      setDraftAnalysis(null);
    }
  }, [activeAnalysis?.analysisId]);

  const handleSaveChanges = async () => {
    if (!activeAnalysis || !draftAnalysis) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await updateAnalysis(activeAnalysis.analysisId, {
        structuredAnalysis: draftAnalysis,
        internalNotes,
        resolvedQuestionIds: resolvedIds,
      });
      await onRefresh();
      setMessage('Brief edits, resolved questions, and internal notes saved to Firestore.');
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleApproveScopeBaseline = async () => {
    if (!activeProject || !draftAnalysis) return;
    const chosenItems: ScopeItem[] = draftAnalysis.requirements
      .filter((r) => selectedScopeReqIds.includes(r.id))
      .map((r) => ({
        id: r.id,
        title: `${r.id}: ${r.description.slice(0, 72)}`,
        description: r.description,
        sourceRequirementId: r.id,
        evidenceQuotation: r.evidenceQuotation,
      }));

    if (chosenItems.length === 0) {
      setError('Select at least one requirement to lock an approved scope baseline.');
      return;
    }

    setLockingScope(true);
    setError(null);
    setMessage(null);
    try {
      const created = await approveNewScopeVersion(ownerUid, {
        projectId: activeProject.projectId,
        approvedScope: chosenItems,
        notes: scopeNotes,
        existingApprovedVersions: projectScopeVersions,
        expectedVersionNumber: projectScopeVersions[0]?.versionNumber ?? 0,
      });
      setScopeNotes('');
      await onRefresh();
      setMessage(`Locked Approved Scope Baseline v${created.versionNumber}.`);
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setLockingScope(false);
    }
  };

  const toggleQuestionResolved = (qId: string) => {
    setResolvedIds((prev) =>
      prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId],
    );
  };

  const toggleScopeSelection = (reqId: string) => {
    setSelectedScopeReqIds((prev) =>
      prev.includes(reqId) ? prev.filter((id) => id !== reqId) : [...prev, reqId],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Editable Project Briefs</h2>
          <p className="text-sm text-[#AAB9CC]">
            Edit requirements, review evidence, resolve questions, export PDFs, and lock approved
            scope baselines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setSelectedAnalysisId('');
            }}
            className="cf-glass-input rounded-xl px-3.5 py-2 text-sm text-white"
          >
            {projects.length === 0 && <option value="">No projects yet</option>}
            {projects.map((p) => (
              <option key={p.projectId} value={p.projectId}>
                {p.projectName}
              </option>
            ))}
          </select>

          {projectAnalyses.length > 0 && (
            <select
              value={activeAnalysis?.analysisId || ''}
              onChange={(e) => setSelectedAnalysisId(e.target.value)}
              className="cf-glass-input rounded-xl px-3.5 py-2 text-sm text-white"
            >
              {projectAnalyses.map((a, idx) => (
                <option key={a.analysisId} value={a.analysisId}>
                  Version {projectAnalyses.length - idx} ({formatFirestoreDate(a.createdAt)})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2]">
          {message}
        </div>
      )}

      {!activeAnalysis || !draftAnalysis || !activeProject ? (
        <div className="cf-card rounded-2xl p-10 text-center space-y-3">
          <FileCheck2 className="w-8 h-8 text-[#42DDF2] mx-auto" />
          <h3 className="text-base font-semibold text-white">No saved analysis for this project</h3>
          <p className="text-sm text-[#AAB9CC] max-w-md mx-auto">
            Run an analysis under New Analysis first, then return here to edit the structured brief
            and export client-ready PDFs.
          </p>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {/* Action Bar */}
          <div className="cf-card cf-gloss-sheen rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-[#AAB9CC] cursor-pointer">
              <input
                type="checkbox"
                checked={includeNotesInPdf}
                onChange={(e) => setIncludeNotesInPdf(e.target.checked)}
                className="rounded border-slate-500 bg-[#192C42]"
              />
              <span>Include private internal notes in PDF export (excluded by default)</span>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              {onOpenMail && (
                <button
                  type="button"
                  onClick={() => onOpenMail(activeProject.projectId)}
                  className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 text-[#A18BFF]" />
                  <span>Mail Client</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  exportProjectBriefPdf({
                    project: activeProject,
                    analysis: {
                      ...activeAnalysis,
                      structuredAnalysis: draftAnalysis,
                      internalNotes,
                      resolvedQuestionIds: resolvedIds,
                    },
                    approvedScopeVersion: activeScopeVersion,
                    includeInternalNotes: includeNotesInPdf,
                  })
                }
                className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#42DDF2]" />
                <span>Export Brief PDF</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveChanges()}
                disabled={saving}
                className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Brief Changes</span>
              </button>
            </div>
          </div>

          {/* Editable Overview */}
          <div className="cf-card rounded-2xl p-6 space-y-3">
            <label className="block text-sm font-semibold text-white">
              Editable Project Overview
            </label>
            <textarea
              rows={4}
              value={draftAnalysis.projectOverview.summary}
              onChange={(e) =>
                setDraftAnalysis({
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
                Evidence ({draftAnalysis.projectOverview.evidenceVerified ? 'Exact quote' : 'Unverified'}):
                &ldquo;{draftAnalysis.projectOverview.supportingEvidence}&rdquo;
              </p>
            )}
          </div>

          {/* Editable Requirements & Scope Selection */}
          <div className="cf-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Requirements &amp; Scope Approval Selection
                </h3>
                <p className="text-xs text-[#AAB9CC]">
                  Edit requirement wording or select confirmed items below to lock an Approved Scope
                  Baseline.
                </p>
              </div>
              {activeScopeVersion && (
                <StatusTag
                  label={`Active Baseline: v${activeScopeVersion.versionNumber}`}
                  tone="emerald"
                />
              )}
            </div>

            <div className="space-y-3">
              {draftAnalysis.requirements.map((req, index) => (
                <div key={req.id} className="cf-card-secondary rounded-xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedScopeReqIds.includes(req.id)}
                          onChange={() => toggleScopeSelection(req.id)}
                          className="rounded border-slate-500 bg-[#071321]"
                        />
                        <span className="font-mono-data">{req.id}</span>
                      </label>
                      <StatusTag
                        label={req.classification}
                        tone={requirementTone(req.classification)}
                      />
                      {req.isConditional && <StatusTag label="CONDITIONAL" tone="purple" />}
                      <StatusTag
                        label={req.evidenceVerified ? 'QUOTE VERIFIED' : 'QUOTE UNVERIFIED'}
                        tone={req.evidenceVerified ? 'cyan' : 'rose'}
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={req.description}
                    onChange={(e) => {
                      const nextReqs = [...draftAnalysis.requirements];
                      nextReqs[index] = { ...req, description: e.target.value };
                      setDraftAnalysis({ ...draftAnalysis, requirements: nextReqs });
                    }}
                    className="cf-glass-input w-full rounded-lg px-3 py-2 text-sm text-white"
                  />

                  {req.evidenceQuotation && (
                    <p className="text-xs text-[#AAB9CC] italic">
                      &ldquo;{req.evidenceQuotation}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Explicit Scope Baseline Approval Panel */}
            <div className="rounded-xl bg-[#071321]/70 border border-[#42DDF2]/30 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Lock className="w-4 h-4 text-[#42DDF2]" />
                <span>Lock Approved Scope Baseline</span>
              </div>
              <input
                type="text"
                value={scopeNotes}
                onChange={(e) => setScopeNotes(e.target.value)}
                maxLength={3000}
                placeholder="Optional baseline approval note (e.g. Confirmed with client on discovery call)"
                className="cf-glass-input w-full rounded-lg px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => void handleApproveScopeBaseline()}
                disabled={lockingScope}
                className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {lockingScope ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>
                  Approve &amp; Lock Scope Version v
                  {(projectScopeVersions[0]?.versionNumber || 0) + 1} (
                  {selectedScopeReqIds.length} items)
                </span>
              </button>
            </div>
          </div>

          {/* Clarification Questions & Private Notes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="cf-card rounded-2xl p-6 space-y-3">
              <h3 className="text-base font-semibold text-white">Clarification Questions</h3>
              {draftAnalysis.clarificationQuestions.length === 0 ? (
                <p className="text-xs text-[#AAB9CC]">No open clarification questions.</p>
              ) : (
                <div className="space-y-2.5">
                  {draftAnalysis.clarificationQuestions.map((q) => {
                    const isResolved = resolvedIds.includes(q.id);
                    return (
                      <div
                        key={q.id}
                        className={`cf-card-secondary rounded-xl p-3.5 space-y-1.5 text-xs ${
                          isResolved ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 font-medium text-white cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isResolved}
                              onChange={() => toggleQuestionResolved(q.id)}
                              className="rounded border-slate-500 bg-[#071321]"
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
            </div>

            <div className="cf-card rounded-2xl p-6 space-y-3">
              <h3 className="text-base font-semibold text-white">
                Private Internal Freelancer Notes
              </h3>
              <p className="text-xs text-[#AAB9CC]">
                Kept private to your workspace and excluded from client-facing PDFs unless you
                explicitly opt in above.
              </p>
              <textarea
                rows={8}
                maxLength={10000}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Risk notes, technical unknowns, margin buffers, or follow-up reminders..."
                className="cf-glass-input w-full rounded-xl px-4 py-3 text-sm text-white"
              />
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
