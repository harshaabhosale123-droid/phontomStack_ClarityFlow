import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  GitCompare,
  HelpCircle,
  Loader2,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { requestBriefAnalysis } from '../../lib/aiClient';
import { formatFriendlyFirestoreError } from '../../lib/firestoreError';
import { createAnalysis, createProject, updateProject } from '../../lib/firestoreService';
import type { AnalysisRecord, ProjectRecord } from '../../shared/types';
import {
  deliverableTone,
  priorityTone,
  requirementTone,
  StatusTag,
} from '../../components/StatusTag';

interface NewAnalysisViewProps {
  ownerUid: string;
  projects: ProjectRecord[];
  initialProjectId?: string | null;
  onRefresh: () => Promise<void>;
  onOpenBriefs: (projectId: string) => void;
}

type InputMode = 'raw' | 'intake';

export function NewAnalysisView({
  ownerUid,
  projects,
  initialProjectId,
  onRefresh,
  onOpenBriefs,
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
  const [error, setError] = useState<string | null>(null);
  const [latestSaved, setLatestSaved] = useState<AnalysisRecord | null>(null);

  React.useEffect(() => {
    if (initialProjectId) {
      hasUserChangedProjectRef.current = true;
      setSelectedProjectId(initialProjectId);
    } else if (!hasUserChangedProjectRef.current && selectedProjectId === '__new__' && projects.length > 0) {
      setSelectedProjectId(projects[0].projectId);
    }
  }, [initialProjectId, projects, selectedProjectId]);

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
      setError('Please provide at least 10 characters of client requirements before analyzing.');
      return;
    }

    setAnalyzing(true);
    setError(null);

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
      await onRefresh();
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const sa = latestSaved?.structuredAnalysis;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">New Brief Analysis</h2>
          <p className="text-sm text-[#AAB9CC]">
            Analyze raw client messages or structured intake notes with evidence quotation checks.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl cf-card-secondary self-start">
          <button
            type="button"
            onClick={() => setInputMode('raw')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              inputMode === 'raw' ? 'bg-[#42DDF2]/15 text-[#42DDF2]' : 'text-[#AAB9CC] hover:text-white'
            }`}
          >
            Paste Client Text
          </button>
          <button
            type="button"
            onClick={() => setInputMode('intake')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              inputMode === 'intake' ? 'bg-[#42DDF2]/15 text-[#42DDF2]' : 'text-[#AAB9CC] hover:text-white'
            }`}
          >
            Structured Client Intake
          </button>
        </div>
      </div>

      <form onSubmit={handleAnalyze} className="cf-card cf-gloss-sheen rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#AAB9CC] mb-1.5">Target Project</label>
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
              Original Client Request (untrusted input — isolated from system instructions)
            </label>
            <textarea
              rows={9}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              maxLength={35000}
              placeholder="Paste the client's email, Slack thread, RFP notes, or discovery transcript..."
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
              <label className="block text-xs text-[#AAB9CC] mb-1">Client&apos;s Description *</label>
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
              <label className="block text-xs text-[#AAB9CC] mb-1">Budget (if supplied)</label>
              <input
                type="text"
                value={intakeBudget}
                onChange={(e) => setIntakeBudget(e.target.value)}
                placeholder="Leave blank if client has not shared"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Timeline (if supplied)</label>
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

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-[#AAB9CC]">
            <ShieldCheck className="w-4 h-4 text-[#42DDF2] shrink-0" />
            <span>
              Exact quotation verification &amp; conditional safeguards run automatically on every
              result.
            </span>
          </div>

          <button
            type="submit"
            disabled={analyzing}
            className="cf-cyan-btn inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing Brief...</span>
              </>
            ) : (
              <>
                <SearchCheck className="w-4 h-4" />
                <span>Analyze Request</span>
              </>
            )}
          </button>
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
                Running Gemini structured extraction &amp; TypeScript evidence verification
              </div>
              <div className="text-xs text-[#AAB9CC] mt-0.5">
                Checking exact quotations, conditional phrases, contradictions, and missing details...
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {sa && latestSaved && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <div className="cf-card cf-glass-interactive rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#42DDF2]/40">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#42DDF2] text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Analysis Saved to Firestore</span>
              </div>
              <h3 className="text-lg font-bold text-white">Project Overview</h3>
              <p className="text-sm text-[#AAB9CC]">{sa.projectOverview.summary}</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenBriefs(latestSaved.projectId)}
              className="cf-cyan-btn px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open in Brief Editor
            </button>
          </div>

          {/* Evidence Note */}
          <div className="rounded-xl bg-[#15263B] border border-slate-400/20 px-4 py-3 text-xs text-[#AAB9CC] flex items-start gap-2.5">
            <ClipboardList className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Verification Note:</strong> An exact quotation match
              proves the quote appeared verbatim in the original client text—it does not prove that
              the AI&apos;s semantic interpretation is accurate. Conditional requirements are never
              marked as confirmed commitments.
            </span>
          </div>

          {/* Requirements */}
          <div className="cf-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">
              Extracted Requirements ({sa.requirements.length})
            </h3>
            <div className="space-y-3">
              {sa.requirements.map((req) => (
                <div key={req.id} className="cf-card-secondary rounded-xl p-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-data text-xs text-[#AAB9CC]">{req.id}</span>
                    <StatusTag
                      label={req.classification}
                      tone={requirementTone(req.classification)}
                    />
                    {req.isConditional && (
                      <StatusTag
                        label={`CONDITIONAL${req.conditionalTrigger ? ` (${req.conditionalTrigger})` : ''}`}
                        tone="purple"
                      />
                    )}
                    <StatusTag
                      label={req.evidenceVerified ? 'EXACT QUOTE MATCH' : 'QUOTE NOT VERIFIED'}
                      tone={req.evidenceVerified ? 'cyan' : 'rose'}
                    />
                  </div>
                  <p className="text-sm font-medium text-white">{req.description}</p>
                  {req.evidenceQuotation && (
                    <div className="text-xs text-[#AAB9CC] bg-[#071321]/50 rounded-lg px-3 py-2 border border-slate-400/15">
                      <span className="text-slate-400">Evidence: </span>
                      <span className="italic">&ldquo;{req.evidenceQuotation}&rdquo;</span>
                    </div>
                  )}
                  <p className="text-xs text-[#AAB9CC]">{req.explanation}</p>
                  <p className="text-[11px] text-slate-400">{req.evidenceNote}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Contradictions */}
          {sa.contradictions.length > 0 && (
            <div className="cf-card rounded-2xl p-6 space-y-4 border-amber-400/30">
              <div className="flex items-center gap-2 text-amber-300">
                <GitCompare className="w-5 h-5" />
                <h3 className="text-base font-semibold">
                  Detected Contradictions ({sa.contradictions.length})
                </h3>
              </div>
              <div className="space-y-4">
                {sa.contradictions.map((c) => (
                  <div key={c.id} className="cf-card-secondary rounded-xl p-4 space-y-3">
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
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-[#071321]/60 p-3 space-y-1">
                        <div className="font-semibold text-white">
                          Statement A ({c.firstQuoteVerified ? 'Exact quote' : 'Unverified'})
                        </div>
                        <div className="text-[#AAB9CC]">{c.firstStatement}</div>
                        <div className="italic text-slate-400">&ldquo;{c.firstEvidenceQuotation}&rdquo;</div>
                      </div>
                      <div className="rounded-lg bg-[#071321]/60 p-3 space-y-1">
                        <div className="font-semibold text-white">
                          Statement B ({c.secondQuoteVerified ? 'Exact quote' : 'Unverified'})
                        </div>
                        <div className="text-[#AAB9CC]">{c.secondStatement}</div>
                        <div className="italic text-slate-400">&ldquo;{c.secondEvidenceQuotation}&rdquo;</div>
                      </div>
                    </div>
                    <p className="text-xs text-[#AAB9CC]">{c.explanation}</p>
                    <div className="text-xs text-[#42DDF2]">
                      Clarification question: {c.clarificationQuestion}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing Info, Deliverables, Questions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="cf-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-white">
                <AlertTriangle className="w-4 h-4 text-amber-300" />
                <h3 className="text-base font-semibold">
                  Missing Information ({sa.missingInformation.length})
                </h3>
              </div>
              {sa.missingInformation.length === 0 ? (
                <p className="text-xs text-[#AAB9CC]">No critical missing categories identified.</p>
              ) : (
                <div className="space-y-2.5">
                  {sa.missingInformation.map((m, i) => (
                    <div key={i} className="cf-card-secondary rounded-xl p-3 space-y-1 text-xs">
                      <div className="font-semibold text-amber-300">{m.category}</div>
                      <div className="text-white">{m.description}</div>
                      <div className="text-[#AAB9CC]">{m.whyItMatters}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="cf-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-white">
                <HelpCircle className="w-4 h-4 text-[#42DDF2]" />
                <h3 className="text-base font-semibold">
                  Clarification Questions ({sa.clarificationQuestions.length})
                </h3>
              </div>
              <div className="space-y-2.5">
                {sa.clarificationQuestions.map((q) => (
                  <div key={q.id} className="cf-card-secondary rounded-xl p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-data text-[#AAB9CC]">
                        {q.id} {q.relatedRequirementId ? `· ${q.relatedRequirementId}` : ''}
                      </span>
                      <StatusTag label={q.priority} tone={priorityTone(q.priority)} />
                    </div>
                    <div className="text-white font-medium">{q.questionText}</div>
                    <div className="text-[#AAB9CC]">{q.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {sa.requestedDeliverables.length > 0 && (
            <div className="cf-card rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-white">
                Requested Deliverables ({sa.requestedDeliverables.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sa.requestedDeliverables.map((d) => (
                  <div key={d.id} className="cf-card-secondary rounded-xl p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{d.name}</span>
                      <StatusTag label={d.status} tone={deliverableTone(d.status)} />
                    </div>
                    <p className="text-[#AAB9CC]">{d.description}</p>
                    {d.supportingEvidence && (
                      <p className="italic text-slate-400">
                        &ldquo;{d.supportingEvidence}&rdquo; ({d.evidenceVerified ? 'Verified' : 'Unverified'})
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
