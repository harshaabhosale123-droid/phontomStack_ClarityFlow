import React, { useMemo, useState } from 'react';
import { Download, FileText, Loader2, Mail, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { requestProposalDraft } from '../../lib/aiClient';
import { formatFriendlyFirestoreError } from '../../lib/firestoreError';
import {
  deleteProposal,
  formatFirestoreDate,
  saveProposal,
} from '../../lib/firestoreService';
import { exportProposalPdf } from '../../lib/pdfExport';
import type {
  AnalysisRecord,
  ProjectRecord,
  ProposalMilestone,
  ProposalRecord,
  ScopeVersionRecord,
} from '../../shared/types';
import { StatusTag } from '../../components/StatusTag';

interface ProposalsViewProps {
  ownerUid: string;
  projects: ProjectRecord[];
  analyses: AnalysisRecord[];
  scopeVersions: ScopeVersionRecord[];
  proposals: ProposalRecord[];
  initialProjectId?: string | null;
  onRefresh: () => Promise<void>;
  onOpenMail?: (projectId: string) => void;
}

export function ProposalsView({
  ownerUid,
  projects,
  analyses,
  scopeVersions,
  proposals,
  initialProjectId,
  onRefresh,
  onOpenMail,
}: ProposalsViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.projectId || '',
  );
  const [editingProposalId, setEditingProposalId] = useState<string | undefined>(undefined);

  const [title, setTitle] = useState('');
  const [overview, setOverview] = useState('');
  const [confirmedScopeText, setConfirmedScopeText] = useState('');
  const [deliverablesText, setDeliverablesText] = useState('');
  const [exclusionsText, setExclusionsText] = useState('');
  const [assumptionsText, setAssumptionsText] = useState('');
  const [milestones, setMilestones] = useState<ProposalMilestone[]>([]);
  const [revisionPolicy, setRevisionPolicy] = useState('Up to 2 structured review rounds per milestone.');
  const [price, setPrice] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [timeline, setTimeline] = useState('');
  const [acceptanceTerms, setAcceptanceTerms] = useState('');
  const [status, setStatus] = useState<'draft' | 'ready'>('draft');

  const [draftingAi, setDraftingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeProject = projects.find((p) => p.projectId === selectedProjectId) || null;
  const latestAnalysis = analyses.find((a) => a.projectId === selectedProjectId) || null;
  const activeScope =
    scopeVersions
      .filter((v) => v.projectId === selectedProjectId && v.approvalStatus === 'approved')
      .sort((a, b) => b.versionNumber - a.versionNumber)[0] || null;

  const projectProposals = useMemo(
    () => proposals.filter((pr) => pr.projectId === selectedProjectId),
    [proposals, selectedProjectId],
  );

  const loadNewFromProject = () => {
    setEditingProposalId(undefined);
    setTitle(activeProject ? `${activeProject.projectName} — Scope of Work` : 'Scope of Work');
    setOverview(latestAnalysis?.structuredAnalysis.projectOverview.summary || '');
    const scopeList = activeScope
      ? activeScope.approvedScope.map((s) => `${s.title}: ${s.description}`)
      : (latestAnalysis?.structuredAnalysis.requirements
          .filter((r) => r.classification === 'CONFIRMED')
          .map((r) => r.description) ?? []);
    setConfirmedScopeText(scopeList.join('\n'));
    const delivs =
      latestAnalysis?.structuredAnalysis.requestedDeliverables.map(
        (d) => `${d.name} (${d.status}): ${d.description}`,
      ) ?? [];
    setDeliverablesText(delivs.join('\n'));
    setExclusionsText('');
    setAssumptionsText(
      (latestAnalysis?.structuredAnalysis.unresolvedDecisions ?? []).join('\n'),
    );
    setMilestones([{ id: 'M1', title: 'Discovery & Architecture Sign-off', deliverablesSummary: '', targetDate: '' }]);
    setPrice('');
    setPaymentTerms('');
    setTimeline('');
    setAcceptanceTerms('');
    setStatus('draft');
  };

  React.useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
    } else if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].projectId);
    }
  }, [initialProjectId, projects, selectedProjectId]);

  React.useEffect(() => {
    if (selectedProjectId && !editingProposalId && !title && activeProject) {
      loadNewFromProject();
    }
  }, [selectedProjectId, activeProject?.projectId]);

  const loadExistingProposal = (p: ProposalRecord) => {
    setEditingProposalId(p.proposalId);
    setTitle(p.title);
    setOverview(p.overview);
    setConfirmedScopeText(p.confirmedScope.join('\n'));
    setDeliverablesText(p.deliverables.join('\n'));
    setExclusionsText(p.exclusions.join('\n'));
    setAssumptionsText(p.assumptions.join('\n'));
    setMilestones(p.milestones);
    setRevisionPolicy(p.revisionPolicy);
    setPrice(p.price);
    setPaymentTerms(p.paymentTerms);
    setTimeline(p.timeline);
    setAcceptanceTerms(p.acceptanceTerms);
    setStatus(p.status);
  };

  const splitLines = (txt: string) =>
    txt
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

  const handleAiStructureDraft = async () => {
    if (!activeProject) return;
    setDraftingAi(true);
    setError(null);
    setMessage(null);
    try {
      const draft = await requestProposalDraft({
        projectName: activeProject.projectName,
        clientName: activeProject.clientName,
        overviewSummary: overview || latestAnalysis?.structuredAnalysis.projectOverview.summary,
        confirmedScope: splitLines(confirmedScopeText),
        deliverables: splitLines(deliverablesText),
        unresolvedDecisions: latestAnalysis?.structuredAnalysis.unresolvedDecisions,
      });

      setOverview(draft.overview);
      setExclusionsText(draft.exclusions.join('\n'));
      setAssumptionsText(draft.assumptions.join('\n'));
      setAcceptanceTerms(draft.acceptanceTerms);
      setMessage(
        'Structured proposal copy drafted from confirmed scope. Please enter and confirm your price, payment terms, and timeline below.',
      );
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setDraftingAi(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await saveProposal(ownerUid, {
        proposalId: editingProposalId,
        projectId: activeProject.projectId,
        title: title || `${activeProject.projectName} — Scope of Work`,
        overview,
        confirmedScope: splitLines(confirmedScopeText),
        deliverables: splitLines(deliverablesText),
        exclusions: splitLines(exclusionsText),
        assumptions: splitLines(assumptionsText),
        milestones,
        revisionPolicy,
        price,
        paymentTerms,
        timeline,
        acceptanceTerms,
        status,
      });
      setEditingProposalId(saved.proposalId);
      await onRefresh();
      setMessage('Proposal saved to Firestore.');
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = () => {
    if (!activeProject) return;
    exportProposalPdf(
      {
        proposalId: editingProposalId || 'draft',
        ownerUid,
        projectId: activeProject.projectId,
        title: title || `${activeProject.projectName} — Scope of Work`,
        overview,
        confirmedScope: splitLines(confirmedScopeText),
        deliverables: splitLines(deliverablesText),
        exclusions: splitLines(exclusionsText),
        assumptions: splitLines(assumptionsText),
        milestones,
        revisionPolicy,
        price,
        paymentTerms,
        timeline,
        acceptanceTerms,
        status,
      },
      activeProject,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Proposals &amp; Scope of Work</h2>
          <p className="text-sm text-[#AAB9CC]">
            Build editable proposals from approved scope. Pricing, payment terms, and dates are
            always entered by you—never invented by AI.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setEditingProposalId(undefined);
              setTitle('');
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

          <button
            type="button"
            onClick={loadNewFromProject}
            className="cf-glass-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            New Proposal
          </button>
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

      {!activeProject ? (
        <div className="cf-card rounded-2xl p-10 text-center space-y-3">
          <FileText className="w-8 h-8 text-[#42DDF2] mx-auto" />
          <h3 className="text-base font-semibold text-white">Create a project first</h3>
          <p className="text-sm text-[#AAB9CC]">
            Proposals link directly to your ClarityFlow projects and approved scope versions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Saved Proposals List */}
          <div className="lg:col-span-4 space-y-3">
            <div className="cf-card rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Saved Proposals ({projectProposals.length})
              </h3>
              {projectProposals.length === 0 ? (
                <p className="text-xs text-[#AAB9CC]">No proposals saved for this project yet.</p>
              ) : (
                <div className="space-y-2">
                  {projectProposals.map((pr) => (
                    <div
                      key={pr.proposalId}
                      className={`cf-card-secondary rounded-xl p-3 flex items-center justify-between gap-2 ${
                        editingProposalId === pr.proposalId ? 'border-[#42DDF2]/50' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => loadExistingProposal(pr)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white truncate">{pr.title}</div>
                        <div className="text-[11px] text-[#AAB9CC]">
                          {pr.price || 'Price TBD'} · {formatFirestoreDate(pr.updatedAt)}
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <StatusTag
                          label={pr.status.toUpperCase()}
                          tone={pr.status === 'ready' ? 'emerald' : 'amber'}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteProposal(pr.proposalId);
                            if (editingProposalId === pr.proposalId) loadNewFromProject();
                            await onRefresh();
                          }}
                          className="p-1.5 text-[#AAB9CC] hover:text-rose-300 cursor-pointer"
                          aria-label="Delete proposal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Proposal Editor */}
          <motion.form
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={handleSave}
            className="lg:col-span-8 cf-card cf-gloss-sheen rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-white">Proposal Editor</h3>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenMail && (
                  <button
                    type="button"
                    onClick={() => onOpenMail(activeProject.projectId)}
                    className="cf-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#42DDF2]" />
                    <span>Mail Client</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleAiStructureDraft()}
                  disabled={draftingAi}
                  className="cf-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border-[#A18BFF]/40 text-[#A18BFF] hover:border-[#A18BFF] cursor-pointer"
                >
                  {draftingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>Structure Draft from Approved Scope</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="cf-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#42DDF2]" />
                  <span>Export PDF</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs text-[#AAB9CC] mb-1">Proposal Title</label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'draft' | 'ready')}
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
                >
                  <option value="draft">Draft</option>
                  <option value="ready">Ready for Client</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Project Overview</label>
              <textarea
                rows={3}
                value={overview}
                onChange={(e) => setOverview(e.target.value)}
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">
                  Confirmed Scope (one item per line)
                </label>
                <textarea
                  rows={4}
                  value={confirmedScopeText}
                  onChange={(e) => setConfirmedScopeText(e.target.value)}
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">
                  Deliverables (one item per line)
                </label>
                <textarea
                  rows={4}
                  value={deliverablesText}
                  onChange={(e) => setDeliverablesText(e.target.value)}
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">
                  Exclusions (Out of Scope — one per line)
                </label>
                <textarea
                  rows={3}
                  value={exclusionsText}
                  onChange={(e) => setExclusionsText(e.target.value)}
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">
                  Assumptions Requiring Confirmation (one per line)
                </label>
                <textarea
                  rows={3}
                  value={assumptionsText}
                  onChange={(e) => setAssumptionsText(e.target.value)}
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Freelancer-Confirmed Commercial Fields */}
            <div className="rounded-xl bg-[#071321]/60 border border-slate-400/20 p-4 space-y-4">
              <div className="text-xs font-semibold text-[#42DDF2]">
                Freelancer-Confirmed Commercial Terms (Never Invented by AI)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">Price</label>
                  <input
                    type="text"
                    maxLength={200}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="e.g. $4,500 fixed"
                    className="cf-glass-input w-full rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">Payment Terms</label>
                  <input
                    type="text"
                    maxLength={1000}
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    placeholder="e.g. 50% deposit, 50% on launch"
                    className="cf-glass-input w-full rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAB9CC] mb-1">Timeline</label>
                  <input
                    type="text"
                    maxLength={1000}
                    value={timeline}
                    onChange={(e) => setTimeline(e.target.value)}
                    placeholder="e.g. 4 weeks from kickoff"
                    className="cf-glass-input w-full rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#AAB9CC] mb-1">Revision Policy</label>
                <input
                  type="text"
                  maxLength={2000}
                  value={revisionPolicy}
                  onChange={(e) => setRevisionPolicy(e.target.value)}
                  className="cf-glass-input w-full rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Milestones */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-white">Milestones</label>
                <button
                  type="button"
                  onClick={() =>
                    setMilestones((prev) => [
                      ...prev,
                      {
                        id: `M${prev.length + 1}`,
                        title: '',
                        deliverablesSummary: '',
                        targetDate: '',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs text-[#42DDF2] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Milestone</span>
                </button>
              </div>
              {milestones.map((m, idx) => (
                <div key={m.id} className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={m.title}
                    onChange={(e) => {
                      const next = [...milestones];
                      next[idx] = { ...m, title: e.target.value };
                      setMilestones(next);
                    }}
                    placeholder="Milestone title"
                    className="cf-glass-input md:col-span-4 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={m.deliverablesSummary}
                    onChange={(e) => {
                      const next = [...milestones];
                      next[idx] = { ...m, deliverablesSummary: e.target.value };
                      setMilestones(next);
                    }}
                    placeholder="Deliverables included"
                    className="cf-glass-input md:col-span-5 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={m.targetDate}
                    onChange={(e) => {
                      const next = [...milestones];
                      next[idx] = { ...m, targetDate: e.target.value };
                      setMilestones(next);
                    }}
                    placeholder="Target date"
                    className="cf-glass-input md:col-span-2 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setMilestones((prev) => prev.filter((_, i) => i !== idx))}
                    className="md:col-span-1 flex items-center justify-center text-[#AAB9CC] hover:text-rose-300 cursor-pointer"
                    aria-label="Remove milestone"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Acceptance Section</label>
              <textarea
                rows={3}
                maxLength={2000}
                value={acceptanceTerms}
                onChange={(e) => setAcceptanceTerms(e.target.value)}
                placeholder="Client sign-off terms and change request acknowledgment..."
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-xs text-white"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Proposal</span>
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </div>
  );
}
