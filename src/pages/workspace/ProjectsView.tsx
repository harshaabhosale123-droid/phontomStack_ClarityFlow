import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Edit3,
  FolderKanban,
  Loader2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatFriendlyFirestoreError } from '../../lib/firestoreError';
import {
  createProject,
  deleteProjectCascade,
  formatFirestoreDate,
  inspectProjectDependencies,
  type ProjectDependencySummary,
  updateProject,
} from '../../lib/firestoreService';
import type { AnalysisRecord, ClientRecord, ProjectRecord, ProjectStatus } from '../../shared/types';
import { projectStatusTone, StatusTag } from '../../components/StatusTag';

interface ProjectsViewProps {
  ownerUid: string;
  projects: ProjectRecord[];
  clients: ClientRecord[];
  analyses: AnalysisRecord[];
  openCreateModalSignal: number;
  onRefresh: () => Promise<void>;
  onOpenProject: (projectId: string) => void;
  onAnalyzeProject: (projectId: string) => void;
}

export function ProjectsView({
  ownerUid,
  projects,
  clients,
  analyses,
  openCreateModalSignal,
  onRefresh,
  onOpenProject,
  onAnalyzeProject,
}: ProjectsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [showForm, setShowForm] = useState(openCreateModalSignal > 0);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);

  const [projectName, setProjectName] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>('draft');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [loadingDependencies, setLoadingDependencies] = useState(false);
  const [deleteSummary, setDeleteSummary] = useState<ProjectDependencySummary | null>(null);

  React.useEffect(() => {
    if (openCreateModalSignal > 0) {
      setEditingProject(null);
      setProjectName('');
      setSelectedClientId('');
      setClientName('');
      setClientEmail('');
      setProjectDescription('');
      setProjectStatus('draft');
      setShowForm(true);
    }
  }, [openCreateModalSignal]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.projectStatus !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.projectName.toLowerCase().includes(q) ||
          p.clientName.toLowerCase().includes(q) ||
          p.projectDescription.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, search, statusFilter]);

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const match = clients.find((c) => c.clientId === clientId);
    if (match) {
      setClientName(match.name);
      setClientEmail(match.email || '');
    }
  };

  const openEdit = (p: ProjectRecord) => {
    setEditingProject(p);
    setProjectName(p.projectName);
    setSelectedClientId(p.clientId || '');
    setClientName(p.clientName);
    setClientEmail(p.clientEmail || '');
    setProjectDescription(p.projectDescription);
    setProjectStatus(p.projectStatus);
    setError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim() || !clientName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      if (editingProject) {
        await updateProject(editingProject.projectId, {
          projectName,
          clientId: selectedClientId,
          clientName,
          clientEmail,
          projectDescription,
          projectStatus,
        });
      } else {
        await createProject(ownerUid, {
          projectName,
          clientId: selectedClientId,
          clientName,
          clientEmail,
          projectDescription,
          projectStatus,
        });
      }
      await onRefresh();
      setShowForm(false);
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (p: ProjectRecord) => {
    setError(null);
    try {
      await updateProject(p.projectId, {
        projectStatus: p.projectStatus === 'archived' ? 'draft' : 'archived',
      });
      await onRefresh();
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    }
  };

  const initiateDelete = async (projectId: string) => {
    setConfirmDeleteId(projectId);
    setDeleteSummary(null);
    setLoadingDependencies(true);
    setError(null);
    try {
      const summary = await inspectProjectDependencies(ownerUid, projectId);
      setDeleteSummary(summary);
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
      setConfirmDeleteId(null);
    } finally {
      setLoadingDependencies(false);
    }
  };

  const handleDelete = async (projectId: string) => {
    setSaving(true);
    setError(null);
    try {
      await deleteProjectCascade(ownerUid, projectId);
      setConfirmDeleteId(null);
      setDeleteSummary(null);
      await onRefresh();
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Projects</h2>
          <p className="text-sm text-[#AAB9CC]">
            Create projects, link clients, track status, and inspect brief &amp; scope history.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingProject(null);
            setProjectName('');
            setSelectedClientId('');
            setClientName('');
            setClientEmail('');
            setProjectDescription('');
            setProjectStatus('draft');
            setShowForm(true);
          }}
          className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Project</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <AnimatePresence>
        {showForm && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleSubmit}
            className="cf-card cf-gloss-sheen rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                {editingProject ? 'Edit Project' : 'Create New Project'}
              </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-[#AAB9CC] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Project Name *</label>
              <input
                type="text"
                required
                maxLength={160}
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="B2B SaaS Onboarding Redesign"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Link Existing Client (optional)</label>
              <select
                value={selectedClientId}
                onChange={(e) => handleSelectClient(e.target.value)}
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              >
                <option value="">Manual client entry</option>
                {clients.map((c) => (
                  <option key={c.clientId} value={c.clientId}>
                    {c.name} {c.company ? `(${c.company})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Client Name *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Acme Logistics"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Client Email (optional)</label>
              <input
                type="email"
                maxLength={200}
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="contact@acmelogistics.com"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs text-[#AAB9CC] mb-1">Project Summary / Notes</label>
              <textarea
                rows={3}
                maxLength={15000}
                value={projectDescription}
                onChange={(e) => setProjectDescription(e.target.value)}
                placeholder="High-level context or initial client request..."
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Project Status</label>
              <select
                value={projectStatus}
                onChange={(e) => setProjectStatus(e.target.value as ProjectStatus)}
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              >
                <option value="draft">Draft</option>
                <option value="analyzing">Analyzing</option>
                <option value="clarifying">Clarifying</option>
                <option value="approved">Approved</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingProject ? 'Update Project' : 'Save Project'}</span>
            </button>
          </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Search & Status Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#AAB9CC] absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects or clients..."
            className="cf-glass-input w-full rounded-xl pl-10 pr-3.5 py-2 text-sm text-white placeholder:text-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'draft', 'clarifying', 'approved', 'archived'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-[#42DDF2]/15 text-[#42DDF2] border border-[#42DDF2]/35'
                  : 'cf-card-secondary text-[#AAB9CC] hover:text-white'
              }`}
            >
              {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {filteredProjects.length === 0 ? (
        <div className="cf-card rounded-2xl p-10 text-center space-y-3">
          <FolderKanban className="w-8 h-8 text-[#42DDF2] mx-auto" />
          <h3 className="text-base font-semibold text-white">No matching projects</h3>
          <p className="text-sm text-[#AAB9CC] max-w-md mx-auto">
            Create a project to keep requirements, analysis versions, scope baselines, and proposals
            organized in Firestore.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProjects.map((project) => {
            const analysisCount = analyses.filter((a) => a.projectId === project.projectId).length;
            return (
              <div key={project.projectId} className="cf-card cf-glass-interactive rounded-2xl p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.projectId)}
                        className="text-base font-semibold text-white hover:text-[#42DDF2] transition-colors text-left cursor-pointer"
                      >
                        {project.projectName}
                      </button>
                      <StatusTag
                        label={project.projectStatus.toUpperCase()}
                        tone={projectStatusTone(project.projectStatus)}
                      />
                    </div>
                    <div className="text-xs text-[#AAB9CC]">
                      Client: {project.clientName}
                      {project.clientEmail ? ` (${project.clientEmail})` : ''} · {analysisCount}{' '}
                      {analysisCount === 1 ? 'analysis' : 'analyses'} · Updated{' '}
                      {formatFirestoreDate(project.updatedAt)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAnalyzeProject(project.projectId)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#42DDF2]/15 text-[#42DDF2] border border-[#42DDF2]/30 hover:bg-[#42DDF2]/25 cursor-pointer"
                    >
                      Run Analysis
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProject(project.projectId)}
                      className="cf-glass-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
                    >
                      <span>Details</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(project)}
                      className="p-2 rounded-lg text-[#AAB9CC] hover:text-white hover:bg-[#192C42] cursor-pointer"
                      aria-label={`Edit ${project.projectName}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleArchiveToggle(project)}
                      className="p-2 rounded-lg text-[#AAB9CC] hover:text-amber-300 hover:bg-[#192C42] cursor-pointer"
                      aria-label={
                        project.projectStatus === 'archived' ? 'Restore project' : 'Archive project'
                      }
                      title={
                        project.projectStatus === 'archived' ? 'Restore project' : 'Archive project'
                      }
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void initiateDelete(project.projectId)}
                      className="p-2 rounded-lg text-[#AAB9CC] hover:text-rose-300 hover:bg-[#192C42] cursor-pointer"
                      aria-label={`Delete ${project.projectName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {project.projectDescription && (
                  <p className="text-xs text-[#AAB9CC] line-clamp-2">{project.projectDescription}</p>
                )}

                {confirmDeleteId === project.projectId && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-rose-200 font-semibold">
                        Permanent Delete Impact for &ldquo;{project.projectName}&rdquo;
                      </span>
                      {project.projectStatus !== 'archived' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await handleArchiveToggle(project);
                            setConfirmDeleteId(null);
                            setDeleteSummary(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/35 text-amber-200 font-semibold hover:bg-amber-500/30 cursor-pointer self-start"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Archive Safely Instead</span>
                        </button>
                      )}
                    </div>

                    {loadingDependencies || !deleteSummary ? (
                      <div className="flex items-center gap-2 text-[#AAB9CC]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#42DDF2]" />
                        <span>Inspecting related records before deletion...</span>
                      </div>
                    ) : (
                      <div className="space-y-2 text-[#AAB9CC]">
                        <p>
                          Deleting this project will permanently remove the project and{' '}
                          <span className="text-white font-semibold">
                            {deleteSummary.totalRelatedCount} related child{' '}
                            {deleteSummary.totalRelatedCount === 1 ? 'record' : 'records'}
                          </span>{' '}
                          to prevent orphaned data:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div className="rounded-lg bg-[#071321]/60 px-2.5 py-1.5">
                            Analyses: <span className="text-white font-semibold">{deleteSummary.analysesCount}</span>
                          </div>
                          <div className="rounded-lg bg-[#071321]/60 px-2.5 py-1.5">
                            Scope Versions: <span className="text-white font-semibold">{deleteSummary.scopeVersionsCount}</span>
                          </div>
                          <div className="rounded-lg bg-[#071321]/60 px-2.5 py-1.5">
                            Change Requests: <span className="text-white font-semibold">{deleteSummary.changeRequestsCount}</span>
                          </div>
                          <div className="rounded-lg bg-[#071321]/60 px-2.5 py-1.5">
                            Proposals: <span className="text-white font-semibold">{deleteSummary.proposalsCount}</span>
                          </div>
                          <div className="rounded-lg bg-[#071321]/60 px-2.5 py-1.5">
                            Intake Links: <span className="text-white font-semibold">{deleteSummary.intakeLinksCount}</span>
                          </div>
                          <div className="rounded-lg bg-[#071321]/60 px-2.5 py-1.5">
                            Shared Briefs: <span className="text-white font-semibold">{deleteSummary.sharedBriefsCount}</span>
                          </div>
                          <div className="rounded-lg bg-[#071321]/60 px-2.5 py-1.5">
                            Mail Dispatches: <span className="text-white font-semibold">{deleteSummary.mailDispatchesCount}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setDeleteSummary(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#192C42] text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving || loadingDependencies || !deleteSummary}
                        onClick={() => void handleDelete(project.projectId)}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {saving
                          ? 'Deleting...'
                          : `Permanently Delete (${(deleteSummary?.totalRelatedCount ?? 0) + 1} total records)`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
