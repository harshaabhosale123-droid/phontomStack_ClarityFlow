import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  SearchCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BriefWorkflowStepper } from '../../components/BriefWorkflowStepper';
import { BriefWorkflowSteps } from '../../components/BriefWorkflowSteps';
import { requestBriefAnalysis } from '../../lib/aiClient';
import {
  computeBriefWorkflowGuidance,
  type BriefWorkflowStepId,
} from '../../lib/briefWorkflow';
import { formatFriendlySupabaseError } from '../../lib/supabaseError';
import {
  approveNewScopeVersion,
  createAnalysis,
  createProject,
  updateAnalysis,
  updateProject,
} from '../../lib/supabaseService';
import type {
  AnalysisRecord,
  ProjectRecord,
  ScopeItem,
  ScopeVersionRecord,
  StructuredAnalysis,
} from '../../shared/types';

interface NewAnalysisViewProps {
  ownerUid: string;
  projects: ProjectRecord[];
  scopeVersions?: ScopeVersionRecord[];
  initialProjectId?: string | null;
  onRefresh: () => Promise<void>;
  onOpenBriefs: (projectId: string) => void;
  onOpenMail?: (projectId: string) => void;
}

type InputMode = 'raw' | 'intake';

const SAMPLE_CLIENT_REQUEST = `Hi! We need a web application where customers can book 30-minute consultation appointments and receive a confirmation email.
The admin team should be able to view upcoming bookings in a simple calendar dashboard.
We want the initial launch within 4 weeks, though if budget allows in phase 2 we might also explore SMS reminders.`;

export function NewAnalysisView({
  ownerUid,
  projects,
  scopeVersions = [],
  initialProjectId,
  onRefresh,
  onOpenBriefs,
  onOpenMail,
}: NewAnalysisViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.projectId || '__new__',
  );
  const hasUserChangedProjectRef = React.useRef(Boolean(initialProjectId));
  const [newProjectName, setNewProjectName] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [inputMode, setInputMode] = useState<InputMode>('raw');

  // Raw request text
  const [rawText, setRawText] = useState('');

  // Structured intake fields
  const [intakeTitle, setIntakeTitle] = useState('');
  const [intakeDescription, setIntakeDescription] = useState('');
  const [intakeObjectives, setIntakeObjectives] = useState('');
  const [intakeFeatures, setIntakeFeatures] = useState('');
  const [intakeAudience, setIntakeAudience] = useState('');
  const [intakePlatform, setIntakePlatform] = useState('');
  const [intakeBudget, setIntakeBudget] = useState('');
  const [intakeTimeline, setIntakeTimeline] = useState('');

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lockingScope, setLockingScope] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [latestSaved, setLatestSaved] = useState<AnalysisRecord | null>(null);
  const [draftAnalysis, setDraftAnalysis] = useState<StructuredAnalysis | null>(null);
  const [internalNotes, setInternalNotes] = useState('');
  const [resolvedIds, setResolvedIds] = useState<string[]>([]);
  const [selectedScopeReqIds, setSelectedScopeReqIds] = useState<string[]>([]);
  const [includeNotesInPdf, setIncludeNotesInPdf] = useState(false);
  const [scopeNotes, setScopeNotes] = useState('');

  const [currentStep, setCurrentStep] = useState<BriefWorkflowStepId>(1);
  const [confirmedSteps, setConfirmedSteps] = useState<BriefWorkflowStepId[]>([]);

  React.useEffect(() => {
    if (initialProjectId) {
      hasUserChangedProjectRef.current = true;
      setSelectedProjectId(initialProjectId);
    } else if (
      !hasUserChangedProjectRef.current &&
      selectedProjectId === '__new__' &&
      projects.length > 0
    ) {
      setSelectedProjectId(projects[0].projectId);
    }
  }, [initialProjectId, projects, selectedProjectId]);

  const activeProject = useMemo(() => {
    const pid = latestSaved?.projectId || selectedProjectId;
    return projects.find((p) => p.projectId === pid) || null;
  }, [latestSaved?.projectId, projects, selectedProjectId]);

  const projectScopeVersions = useMemo(
    () =>
      scopeVersions
        .filter((v) => v.projectId === (latestSaved?.projectId || selectedProjectId))
        .sort((a, b) => b.versionNumber - a.versionNumber),
    [scopeVersions, latestSaved?.projectId, selectedProjectId],
  );

  const activeScopeVersion =
    projectScopeVersions.find((v) => v.approvalStatus === 'approved') || null;

  const guidance = useMemo(
    () =>
      computeBriefWorkflowGuidance({
        currentStep,
        hasSavedAnalysis: Boolean(latestSaved && draftAnalysis),
        confirmedSteps,
        analysis: draftAnalysis,
        resolvedIds,
        hasApprovedScope: Boolean(activeScopeVersion),
      }),
    [
      currentStep,
      latestSaved,
      draftAnalysis,
      confirmedSteps,
      resolvedIds,
      activeScopeVersion,
    ],
  );

  const assembleRequestText = (): string => {
    if (inputMode === 'raw') {
      return rawText.trim();
    }
    const parts: string[] = [];
    if (intakeTitle.trim()) parts.push(`Project Title: ${intakeTitle.trim()}`);
    if (intakeDescription.trim()) parts.push(`Client Description:\n${intakeDescription.trim()}`);
    if (intakeObjectives.trim()) parts.push(`Project Objectives:\n${intakeObjectives.trim()}`);
    if (intakeFeatures.trim()) parts.push(`Expected Features:\n${intakeFeatures.trim()}`);
    if (intakeAudience.trim()) parts.push(`Target Audience: ${intakeAudience.trim()}`);
    if (intakePlatform.trim()) parts.push(`Preferred Platform: ${intakePlatform.trim()}`);
    if (intakeBudget.trim()) parts.push(`Supplied Budget: ${intakeBudget.trim()}`);
    if (intakeTimeline.trim()) parts.push(`Supplied Timeline: ${intakeTimeline.trim()}`);
    return parts.join('\n\n').trim();
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const requestText = assembleRequestText();
    if (requestText.length < 10) {
      setError('Please enter at least 10 characters of client requirements before analyzing.');
      return;
    }

    setAnalyzing(true);
    setError(null);
    setStatusMessage(null);

    try {
      let targetProjectId = selectedProjectId;
      let targetProjectName =
        projects.find((p) => p.projectId === targetProjectId)?.projectName || newProjectName;

      if (targetProjectId === '__new__' || !targetProjectId) {
        if (!newProjectName.trim() || !newClientName.trim()) {
          setError('Please enter a Project Name and Client Name for the new project.');
          setAnalyzing(false);
          return;
        }
        const created = await createProject(ownerUid, {
          projectName: newProjectName,
          clientName: newClientName,
          projectDescription: requestText.slice(0, 2000),
          projectStatus: 'analyzing',
        });
        targetProjectId = created.projectId;
        targetProjectName = created.projectName;
        setSelectedProjectId(created.projectId);
      } else {
        await updateProject(targetProjectId, { projectStatus: 'analyzing' });
      }

      const structuredAnalysis = await requestBriefAnalysis({
        projectName: targetProjectName,
        originalClientRequest: requestText,
      });

      const saved = await createAnalysis(ownerUid, {
        projectId: targetProjectId,
        originalClientRequest: requestText,
        structuredAnalysis,
      });

      await updateProject(targetProjectId, { projectStatus: 'clarifying' });
      setLatestSaved(saved);
      setDraftAnalysis(structuredClone(saved.structuredAnalysis));
      setInternalNotes(saved.internalNotes || '');
      setResolvedIds(saved.resolvedQuestionIds || []);
      setSelectedScopeReqIds(
        saved.structuredAnalysis.requirements
          .filter((r) => r.classification === 'CONFIRMED' && !r.isConditional)
          .map((r) => r.id),
      );
      setConfirmedSteps([]);
      setCurrentStep(2);
      setStatusMessage(
        'Client request analyzed and saved. Review extracted requirements and verification quotes below.',
      );
      await onRefresh();
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveChanges = async () => {
    if (!latestSaved || !draftAnalysis) return;
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      await updateAnalysis(latestSaved.analysisId, {
        structuredAnalysis: draftAnalysis,
        internalNotes,
        resolvedQuestionIds: resolvedIds,
      });
      await onRefresh();
      setStatusMessage('Brief edits, resolved items, and notes saved to Supabase.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleApproveScopeBaseline = async () => {
    if (!latestSaved || !draftAnalysis) return;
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
      setError(
        'Select at least one requirement in Step 2 before locking an approved scope baseline.',
      );
      return;
    }

    setLockingScope(true);
    setError(null);
    setStatusMessage(null);
    try {
      const created = await approveNewScopeVersion(ownerUid, {
        projectId: latestSaved.projectId,
        approvedScope: chosenItems,
        notes: scopeNotes,
        existingApprovedVersions: projectScopeVersions,
        expectedVersionNumber: projectScopeVersions[0]?.versionNumber ?? 0,
      });
      setScopeNotes('');
      await onRefresh();
      setStatusMessage(`Approved Scope Baseline v${created.versionNumber} locked in Supabase.`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setLockingScope(false);
    }
  };

  const handleGoToStep = (
    stepId: BriefWorkflowStepId,
    markCompletedStep?: BriefWorkflowStepId,
  ) => {
    if (stepId > 1 && !(latestSaved && draftAnalysis)) {
      return;
    }
    if (markCompletedStep) {
      setConfirmedSteps((prev) =>
        prev.includes(markCompletedStep) ? prev : [...prev, markCompletedStep],
      );
    }
    setCurrentStep(stepId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Create New Brief</h2>
          <p className="text-sm text-[#AAB9CC]">
            Turn an unclear client request into a verified project brief in 5 guided steps.
          </p>
        </div>

        {latestSaved && (
          <button
            type="button"
            onClick={() => onOpenBriefs(latestSaved.projectId)}
            className="cf-glass-btn px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer self-start sm:self-auto"
          >
            View in My Briefs
          </button>
        )}
      </div>

      {/* 5-Step Workflow Progress Indicator */}
      <BriefWorkflowStepper guidance={guidance} onSelectStep={handleGoToStep} />

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Step 1: Add Client Request */}
      {currentStep === 1 && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-xl cf-card-secondary self-start">
              <button
                type="button"
                onClick={() => setInputMode('raw')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  inputMode === 'raw'
                    ? 'bg-[#42DDF2]/15 text-[#42DDF2]'
                    : 'text-[#AAB9CC] hover:text-white'
                }`}
              >
                Paste Client Text
              </button>
              <button
                type="button"
                onClick={() => setInputMode('intake')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  inputMode === 'intake'
                    ? 'bg-[#42DDF2]/15 text-[#42DDF2]'
                    : 'text-[#AAB9CC] hover:text-white'
                }`}
              >
                Structured Client Intake
              </button>
            </div>

            {inputMode === 'raw' && (
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_CLIENT_REQUEST);
                  if (selectedProjectId === '__new__' && !newProjectName.trim()) {
                    setNewProjectName('Appointment Booking Web App');
                    setNewClientName('Sample Client');
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#42DDF2] hover:underline cursor-pointer self-start sm:self-auto"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Insert Sample Client Request</span>
              </button>
            )}
          </div>

          <form
            onSubmit={handleAnalyze}
            className="cf-card cf-gloss-sheen rounded-2xl p-6 space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                  Target Project
                </label>
                <select
                  value={selectedProjectId}
                  onChange={(e) => {
                    hasUserChangedProjectRef.current = true;
                    setSelectedProjectId(e.target.value);
                  }}
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white"
                >
                  <option value="__new__">+ Create New Project</option>
                  {projects.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.projectName} ({p.clientName})
                    </option>
                  ))}
                </select>
              </div>

              {selectedProjectId === '__new__' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                      New Project Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={newProjectName}
                      onChange={(e) => setNewProjectName(e.target.value)}
                      placeholder="E-Commerce Redesign"
                      className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                      Client Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={newClientName}
                      onChange={(e) => setNewClientName(e.target.value)}
                      placeholder="Maya Lin"
                      className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                </>
              )}
            </div>

            {inputMode === 'raw' ? (
              <div>
                <label className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                  Client Request Text (emails, Slack messages, RFP notes, or discovery notes)
                </label>
                <textarea
                  rows={8}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  maxLength={35000}
                  placeholder="Paste the client's email, chat message, RFP notes, or meeting transcript..."
                  className="cf-glass-input w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-400"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs text-[#AAB9CC] mb-1">Project Title</label>
                  <input
                    type="text"
                    value={intakeTitle}
                    onChange={(e) => setIntakeTitle(e.target.value)}
                    placeholder="Customer Portal MVP"
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs text-[#AAB9CC] mb-1">
                    Client&apos;s Description *
                  </label>
                  <textarea
                    rows={4}
                    value={intakeDescription}
                    onChange={(e) => setIntakeDescription(e.target.value)}
                    placeholder="Describe what the client asked for in their own words..."
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">Project Objectives</label>
                  <textarea
                    rows={3}
                    value={intakeObjectives}
                    onChange={(e) => setIntakeObjectives(e.target.value)}
                    placeholder="Business outcomes the client mentioned..."
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">Expected Features</label>
                  <textarea
                    rows={3}
                    value={intakeFeatures}
                    onChange={(e) => setIntakeFeatures(e.target.value)}
                    placeholder="Requested modules, pages, or integrations..."
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">Target Audience</label>
                  <input
                    type="text"
                    value={intakeAudience}
                    onChange={(e) => setIntakeAudience(e.target.value)}
                    placeholder="e.g. Returning B2B buyers"
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">Preferred Platform</label>
                  <input
                    type="text"
                    value={intakePlatform}
                    onChange={(e) => setIntakePlatform(e.target.value)}
                    placeholder="Web, iOS, Android, Shopify..."
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">
                    Budget (if supplied)
                  </label>
                  <input
                    type="text"
                    value={intakeBudget}
                    onChange={(e) => setIntakeBudget(e.target.value)}
                    placeholder="Leave blank if client has not shared"
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">
                    Timeline (if supplied)
                  </label>
                  <input
                    type="text"
                    value={intakeTimeline}
                    onChange={(e) => setIntakeTimeline(e.target.value)}
                    placeholder="Leave blank if not supplied"
                    className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-[#AAB9CC]">
                <ShieldCheck className="w-4 h-4 text-[#42DDF2] shrink-0" />
                <span>
                  Every extracted requirement is verified verbatim against your client&apos;s exact
                  words.
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 justify-end">
                {latestSaved && draftAnalysis && (
                  <button
                    type="button"
                    onClick={() => handleGoToStep(2)}
                    className="cf-glass-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    <span>Review Extracted Requirements</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="submit"
                  disabled={analyzing}
                  className="cf-cyan-btn inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Analyzing Client Request...</span>
                    </>
                  ) : (
                    <>
                      <SearchCheck className="w-4 h-4" />
                      <span>Analyze Client Request</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          <AnimatePresence>
            {analyzing && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="cf-card rounded-2xl p-6 flex items-center gap-4"
              >
                <Loader2 className="w-6 h-6 text-[#42DDF2] animate-spin shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-white">
                    Extracting requirements &amp; verifying quotes against client text
                  </div>
                  <div className="text-xs text-[#AAB9CC] mt-0.5">
                    Checking verbatim evidence, conditional phrasing, contradictions, and open
                    clarification questions...
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Steps 2 - 5 */}
      {currentStep !== 1 && latestSaved && draftAnalysis && (
        <BriefWorkflowSteps
          currentStep={currentStep}
          project={
            activeProject || {
              projectId: latestSaved.projectId,
              ownerUid,
              clientId: '',
              clientName: newClientName || 'Client',
              clientEmail: '',
              projectName: newProjectName || 'Project Brief',
              projectDescription: '',
              projectStatus: 'clarifying',
              createdAt: latestSaved.createdAt,
              updatedAt: latestSaved.updatedAt,
            }
          }
          analysis={latestSaved}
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
          onApproveScopeBaseline={handleApproveScopeBaseline}
          onOpenMail={onOpenMail}
          onGoToStep={handleGoToStep}
        />
      )}
    </div>
  );
}
