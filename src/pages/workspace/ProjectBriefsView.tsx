import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  PlusCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { BriefWorkflowStepper } from '../../components/BriefWorkflowStepper';
import { BriefWorkflowSteps } from '../../components/BriefWorkflowSteps';
import {
  computeBriefWorkflowGuidance,
  type BriefWorkflowStepId,
} from '../../lib/briefWorkflow';
import { formatFriendlySupabaseError } from '../../lib/supabaseError';
import {
  approveNewScopeVersion,
  formatSupabaseDate,
  updateAnalysis,
} from '../../lib/supabaseService';
import type {
  AnalysisRecord,
  ProjectRecord,
  ScopeItem,
  ScopeVersionRecord,
  StructuredAnalysis,
} from '../../shared/types';

interface ProjectBriefsViewProps {
  ownerUid: string;
  projects: ProjectRecord[];
  analyses: AnalysisRecord[];
  scopeVersions: ScopeVersionRecord[];
  initialProjectId?: string | null;
  initialAnalysisId?: string | null;
  onRefresh: () => Promise<void>;
  onOpenMail?: (projectId: string) => void;
  onCreateNewBrief?: (projectId?: string) => void;
}

export function ProjectBriefsView({
  ownerUid,
  projects,
  analyses,
  scopeVersions,
  initialProjectId,
  initialAnalysisId,
  onRefresh,
  onOpenMail,
  onCreateNewBrief,
}: ProjectBriefsViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.projectId || '',
  );
  const [selectedAnalysisId, setSelectedAnalysisId] = useState(initialAnalysisId || '');

  React.useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
    } else if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].projectId);
    }
  }, [initialProjectId, projects, selectedProjectId]);

  React.useEffect(() => {
    if (initialAnalysisId) {
      setSelectedAnalysisId(initialAnalysisId);
    }
  }, [initialAnalysisId]);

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

  const [draftAnalysis, setDraftAnalysis] = useState<StructuredAnalysis | null>(() =>
    activeAnalysis ? structuredClone(activeAnalysis.structuredAnalysis) : null,
  );
  const [internalNotes, setInternalNotes] = useState(
    () => activeAnalysis?.internalNotes || '',
  );
  const [resolvedIds, setResolvedIds] = useState<string[]>(
    () => activeAnalysis?.resolvedQuestionIds || [],
  );
  const [includeNotesInPdf, setIncludeNotesInPdf] = useState(false);

  const [selectedScopeReqIds, setSelectedScopeReqIds] = useState<string[]>(() =>
    activeAnalysis
      ? activeAnalysis.structuredAnalysis.requirements
          .filter((r) => r.classification === 'CONFIRMED' && !r.isConditional)
          .map((r) => r.id)
      : [],
  );
  const [scopeNotes, setScopeNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [lockingScope, setLockingScope] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [currentStep, setCurrentStep] = useState<BriefWorkflowStepId>(() =>
    activeAnalysis ? (activeScopeVersion ? 5 : 2) : 1,
  );
  const [confirmedSteps, setConfirmedSteps] = useState<BriefWorkflowStepId[]>([]);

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
      setConfirmedSteps([]);
      setCurrentStep(activeScopeVersion ? 5 : 2);
      setMessage(null);
      setError(null);
    } else {
      setDraftAnalysis(null);
      setConfirmedSteps([]);
      setCurrentStep(1);
    }
  }, [activeAnalysis?.analysisId]);

  const guidance = useMemo(
    () =>
      computeBriefWorkflowGuidance({
        currentStep,
        hasSavedAnalysis: Boolean(activeAnalysis && draftAnalysis),
        confirmedSteps,
        analysis: draftAnalysis,
        resolvedIds,
        hasApprovedScope: Boolean(activeScopeVersion),
      }),
    [
      currentStep,
      activeAnalysis,
      draftAnalysis,
      confirmedSteps,
      resolvedIds,
      activeScopeVersion,
    ],
  );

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
      setMessage('Brief edits, resolved questions, and internal notes saved to Supabase.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePersistAnalysisUpdate = async (
    nextAnalysis: StructuredAnalysis,
    nextResolvedIds: string[],
  ) => {
    if (activeAnalysis) {
      await updateAnalysis(activeAnalysis.analysisId, {
        structuredAnalysis: nextAnalysis,
        internalNotes,
        resolvedQuestionIds: nextResolvedIds,
      });
    }
    setDraftAnalysis(nextAnalysis);
    setResolvedIds(nextResolvedIds);
    await onRefresh();
    setMessage('Brief progress saved to Supabase.');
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
      setError(formatFriendlySupabaseError(err));
    } finally {
      setLockingScope(false);
    }
  };

  const toggleResolvedId = (id: string) => {
    setResolvedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleScopeSelection = (reqId: string) => {
    setSelectedScopeReqIds((prev) =>
      prev.includes(reqId) ? prev.filter((id) => id !== reqId) : [...prev, reqId],
    );
  };

  const handleGoToStep = (
    stepId: BriefWorkflowStepId,
    markCompletedStep?: BriefWorkflowStepId,
  ) => {
    if (stepId === 1) {
      if (onCreateNewBrief) {
        onCreateNewBrief(activeProject?.projectId);
      }
      return;
    }
    if (!(activeAnalysis && draftAnalysis)) return;
    if (markCompletedStep) {
      setConfirmedSteps((prev) =>
        prev.includes(markCompletedStep) ? prev : [...prev, markCompletedStep],
      );
    }
    setCurrentStep(stepId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">My Briefs</h2>
          <p className="text-sm text-[#AAB9CC]">
            Select a project brief to review requirements, resolve contradictions, answer
            questions, lock scope baselines, and export PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedProjectId}
            aria-label="Select project"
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
              aria-label="Select brief version"
              onChange={(e) => setSelectedAnalysisId(e.target.value)}
              className="cf-glass-input rounded-xl px-3.5 py-2 text-sm text-white"
            >
              {projectAnalyses.map((a, idx) => (
                <option key={a.analysisId} value={a.analysisId}>
                  Version {projectAnalyses.length - idx} ({formatSupabaseDate(a.createdAt)})
                </option>
              ))}
            </select>
          )}

          {onCreateNewBrief && (
            <button
              type="button"
              onClick={() => onCreateNewBrief(activeProject?.projectId)}
              className="cf-cyan-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Create New Brief</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {!activeAnalysis || !draftAnalysis || !activeProject ? (
        <div className="cf-card rounded-2xl p-10 text-center space-y-4">
          <FileCheck2 className="w-9 h-9 text-[#42DDF2] mx-auto" />
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-white">
              {projects.length === 0
                ? 'No briefs created yet'
                : 'No analyzed brief for this project yet'}
            </h3>
            <p className="text-sm text-[#AAB9CC] max-w-md mx-auto">
              Create a new brief by pasting a client request. ClarityFlow will verify quotes,
              highlight contradictions, and generate an editable brief you can review here.
            </p>
          </div>
          {onCreateNewBrief && (
            <button
              type="button"
              onClick={() => onCreateNewBrief(activeProject?.projectId)}
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create New Brief</span>
            </button>
          )}
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <BriefWorkflowStepper guidance={guidance} onSelectStep={handleGoToStep} />

          {currentStep !== 1 && (
            <BriefWorkflowSteps
              currentStep={currentStep}
              project={activeProject}
              analysis={activeAnalysis}
              draftAnalysis={draftAnalysis}
              onChangeDraftAnalysis={setDraftAnalysis}
              internalNotes={internalNotes}
              onChangeInternalNotes={setInternalNotes}
              resolvedIds={resolvedIds}
              onToggleResolvedId={toggleResolvedId}
              selectedScopeReqIds={selectedScopeReqIds}
              onToggleScopeReqId={toggleScopeSelection}
              includeNotesInPdf={includeNotesInPdf}
              onChangeIncludeNotesInPdf={setIncludeNotesInPdf}
              scopeNotes={scopeNotes}
              onChangeScopeNotes={setScopeNotes}
              activeScopeVersion={activeScopeVersion}
              nextScopeVersionNumber={(projectScopeVersions[0]?.versionNumber || 0) + 1}
              saving={saving}
              lockingScope={lockingScope}
              onSaveChanges={handleSaveChanges}
              onPersistAnalysisUpdate={handlePersistAnalysisUpdate}
              onApproveScopeBaseline={handleApproveScopeBaseline}
              onOpenMail={onOpenMail}
              onGoToStep={handleGoToStep}
              backFromStep2Label="Analyze Updated Request (Step 1)"
            />
          )}
        </motion.div>
      )}
    </div>
  );
}
