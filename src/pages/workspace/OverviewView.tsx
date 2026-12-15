import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  FolderKanban,
  GitCompare,
  HelpCircle,
  Inbox,
  Mail,
  PlusCircle,
  SearchCheck,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { isContradictionResolved } from '../../lib/briefWorkflow';
import { formatSupabaseDate } from '../../lib/supabaseService';
import type {
  AnalysisRecord,
  ChangeRequestRecord,
  ClientRecord,
  ClientRequestDispatch,
  FreelancerNotification,
  ProjectRecord,
  ScopeVersionRecord,
} from '../../shared/types';
import { projectStatusTone, StatusTag } from '../../components/StatusTag';
import type { WorkspaceSection } from '../../components/WorkspaceShell';

interface OverviewViewProps {
  userName: string;
  projects: ProjectRecord[];
  clients: ClientRecord[];
  analyses: AnalysisRecord[];
  changeRequests: ChangeRequestRecord[];
  scopeVersions?: ScopeVersionRecord[];
  clientRequests?: ClientRequestDispatch[];
  notifications?: FreelancerNotification[];
  unreadMailCount?: number;
  loading: boolean;
  onNavigate: (section: WorkspaceSection) => void;
  onOpenProject: (projectId: string) => void;
  onOpenBrief?: (projectId: string, analysisId?: string) => void;
  onCreateProjectClick: () => void;
}

const ONBOARDING_STEPS = [
  {
    step: 'Step 1',
    title: 'Add Client Request',
    description: 'Paste raw emails, chat notes, or complete structured intake.',
    icon: ClipboardList,
  },
  {
    step: 'Step 2',
    title: 'Review Verified Requirements',
    description: 'Check every requirement against its exact client quotation.',
    icon: SearchCheck,
  },
  {
    step: 'Step 3',
    title: 'Resolve Contradictions',
    description: 'See conflicting client statements side by side without losing either side.',
    icon: GitCompare,
  },
  {
    step: 'Step 4',
    title: 'Answer Important Questions',
    description: 'Focus on HIGH, MEDIUM, and LOW impact questions first.',
    icon: HelpCircle,
  },
  {
    step: 'Step 5',
    title: 'Finalize Project Brief',
    description: 'Confirm scope items, export a PDF, or lock a baseline when ready.',
    icon: FileCheck2,
  },
] as const;

export function OverviewView({
  userName,
  projects,
  clients,
  analyses,
  changeRequests,
  scopeVersions = [],
  clientRequests = [],
  notifications = [],
  unreadMailCount = 0,
  loading,
  onNavigate,
  onOpenProject,
  onOpenBrief,
  onCreateProjectClick,
}: OverviewViewProps) {
  const activeProjects = projects.filter((p) => p.projectStatus !== 'archived');
  const pendingScopeReviews = changeRequests.filter((c) => c.status === 'pending_review');
  const openClientRequests = clientRequests.filter((r) => r.status === 'open');
  const unreadExpiredAlerts = notifications.filter(
    (n) => !n.read && n.type === 'proposal_expired',
  );

  const openBriefTarget = (projectId: string, analysisId?: string) => {
    if (onOpenBrief) {
      onOpenBrief(projectId, analysisId);
    } else {
      onOpenProject(projectId);
    }
  };

  const briefSummaries = analyses.map((analysis) => {
    const project = projects.find((p) => p.projectId === analysis.projectId) || null;
    const reqs = analysis.structuredAnalysis.requirements || [];
    const confirmedCount = reqs.filter((r) => r.classification === 'CONFIRMED').length;
    const unverifiedCount = reqs.filter(
      (r) =>
        !r.evidenceVerified ||
        r.verificationStatus === 'UNVERIFIED' ||
        r.semanticSupportStatus === 'MISMATCH_SUSPECTED',
    ).length;

    const resolvedIds = analysis.resolvedQuestionIds || [];
    const contradictions = analysis.structuredAnalysis.contradictions || [];
    const unresolvedContradictions = contradictions.filter(
      (c) => c.status !== 'RESOLVED' && !isContradictionResolved(resolvedIds, c.id),
    ).length;

    const questions = analysis.structuredAnalysis.clarificationQuestions || [];
    const openQuestions = questions.filter(
      (q) => q.status !== 'ANSWERED' && !resolvedIds.includes(q.id),
    ).length;

    const approvedScope =
      scopeVersions
        .filter((v) => v.projectId === analysis.projectId && v.approvalStatus === 'approved')
        .sort((a, b) => b.versionNumber - a.versionNumber)[0] || null;

    const needsReview =
      unresolvedContradictions > 0 ||
      openQuestions > 0 ||
      unverifiedCount > 0 ||
      !approvedScope;

    return {
      analysis,
      project,
      confirmedCount,
      unverifiedCount,
      unresolvedContradictions,
      openQuestions,
      approvedScope,
      needsReview,
    };
  });

  const pendingBriefs = briefSummaries.filter((b) => b.needsReview);
  const completedBriefs = briefSummaries.filter((b) => !b.needsReview);

  // Loading state before data arrives
  if (loading && projects.length === 0 && analyses.length === 0) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard workspace">
        <div className="cf-card rounded-2xl p-6 sm:p-8 space-y-4 animate-pulse">
          <div className="h-3 w-44 rounded bg-white/10" />
          <div className="h-7 w-72 rounded bg-white/15" />
          <div className="h-4 w-full max-w-xl rounded bg-white/10" />
          <div className="h-11 w-48 rounded-xl bg-[#42DDF2]/20" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="cf-card rounded-2xl p-6 h-48 animate-pulse" />
          <div className="cf-card rounded-2xl p-6 h-48 animate-pulse" />
        </div>
      </div>
    );
  }

  // First-time onboarding state (0 projects and 0 briefs)
  if (projects.length === 0 && analyses.length === 0) {
    return (
      <div className="space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          aria-labelledby="dashboard-onboarding-heading"
          className="cf-card cf-gloss-sheen rounded-2xl p-6 sm:p-8 border border-[#42DDF2]/25 space-y-6"
        >
          <div className="space-y-2.5 max-w-2xl">
            <div className="text-xs font-mono-data uppercase tracking-[0.14em] text-[#42DDF2] font-semibold">
              ClarityFlow · NEVER ASSUME. ALWAYS CLARIFY.
            </div>
            <h2
              id="dashboard-onboarding-heading"
              className="text-2xl sm:text-3xl font-bold text-white tracking-tight"
            >
              Welcome to ClarityFlow
            </h2>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              Start by adding a client&apos;s project request. ClarityFlow will help you review the
              requirements, identify conflicting statements and determine what needs clarification.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('new-analysis')}
              className="cf-cyan-btn inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create Your First Brief</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('how-it-works')}
              className="cf-glass-btn inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-white cursor-pointer whitespace-nowrap"
            >
              <span>How ClarityFlow Works</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* 5-step process explanation */}
          <div className="pt-2 border-t border-white/10 space-y-3">
            <div className="text-xs font-mono-data uppercase tracking-[0.12em] text-[#AAB9CC]">
              What happens in 5 guided steps
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {ONBOARDING_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="cf-card-secondary rounded-xl p-4 space-y-2 border border-white/10"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono-data text-[#42DDF2] font-semibold">
                        {item.step}
                      </span>
                      <Icon className="w-4 h-4 text-[#A18BFF]" />
                    </div>
                    <h3 className="text-xs font-semibold text-white">{item.title}</h3>
                    <p className="text-[11px] text-[#AAB9CC] leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.section>

        {/* Secondary Client Request / Expired Alerts if any exist */}
        {(unreadExpiredAlerts.length > 0 || openClientRequests.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {openClientRequests.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('client-requests')}
                className="cf-card cf-glass-interactive rounded-2xl p-5 text-left flex items-center justify-between gap-4 border border-[#42DDF2]/35 cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="text-xs font-mono-data text-[#42DDF2]">
                    {openClientRequests.length} OPEN CLIENT REQUEST
                    {openClientRequests.length === 1 ? '' : 'S'}
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {openClientRequests[0].projectTitle}
                  </div>
                  <div className="text-xs text-[#AAB9CC]">
                    From {openClientRequests[0].clientName} · {openClientRequests[0].targetCategory}
                  </div>
                </div>
                <span className="cf-cyan-btn px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap">
                  Review Request
                </span>
              </button>
            )}
          </div>
        )}

        {/* Secondary Workspace Tools (muted & clearly separated) */}
        <section
          aria-label="Additional workspace tools"
          className="cf-card-secondary rounded-2xl p-5 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-0.5">
            <h3 className="text-xs font-mono-data uppercase tracking-[0.12em] text-[#AAB9CC]">
              More Workspace Tools
            </h3>
            <p className="text-xs text-slate-400">
              Manage projects, saved clients, incoming client requests, or scope protection once you
              have created a brief.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('client-requests')}
              className="cf-glass-btn px-3 py-2 rounded-lg text-xs text-[#AAB9CC] hover:text-white cursor-pointer whitespace-nowrap"
            >
              Client Requests ({openClientRequests.length})
            </button>
            <button
              type="button"
              onClick={onCreateProjectClick}
              className="cf-glass-btn px-3 py-2 rounded-lg text-xs text-[#AAB9CC] hover:text-white cursor-pointer whitespace-nowrap"
            >
              New Project
            </button>
          </div>
        </section>
      </div>
    );
  }

  // Returning user workspace view (real saved projects and briefs)
  const secondaryTools = [
    {
      label: 'Projects',
      count: activeProjects.length,
      icon: FolderKanban,
      target: 'projects' as const,
      accent: 'text-[#A18BFF]',
    },
    {
      label: 'Client Requests',
      count: openClientRequests.length,
      icon: Inbox,
      target: 'client-requests' as const,
      accent: 'text-[#42DDF2]',
    },
    {
      label: 'AI Scope Guard',
      count: pendingScopeReviews.length,
      icon: ShieldAlert,
      target: 'scope-guard' as const,
      accent: 'text-amber-300',
    },
    {
      label: 'Unread Client Mail',
      count: unreadMailCount,
      icon: Mail,
      target: 'mail' as const,
      accent: 'text-[#A18BFF]',
    },
    {
      label: 'Saved Clients',
      count: clients.length,
      icon: Users,
      target: 'clients' as const,
      accent: 'text-[#42DDF2]',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Returning User Summary & Primary Action */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="cf-card cf-gloss-sheen rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-mono-data uppercase tracking-[0.14em] text-[#42DDF2] font-semibold">
            ClarityFlow · NEVER ASSUME. ALWAYS CLARIFY.
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            Welcome back, {userName}
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">
            Continue reviewing pending client briefs below, or start a new brief from a client
            request.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('briefs')}
            className="cf-glass-btn min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-white cursor-pointer whitespace-nowrap"
          >
            My Briefs ({analyses.length})
          </button>
          <button
            type="button"
            onClick={() => onNavigate('new-analysis')}
            className="cf-cyan-btn inline-flex items-center gap-2 min-h-[40px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create New Brief</span>
          </button>
        </div>
      </motion.section>

      {/* Incoming Client Requests or Proposal Expired Alert Strip */}
      {(unreadExpiredAlerts.length > 0 || openClientRequests.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {openClientRequests.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('client-requests')}
              className="cf-card cf-glass-interactive rounded-2xl p-5 text-left flex items-center justify-between gap-4 border border-[#42DDF2]/35 cursor-pointer"
            >
              <div className="space-y-1">
                <div className="text-xs font-mono-data text-[#42DDF2]">
                  {openClientRequests.length} OPEN AI-CLARIFIED BRIEF
                  {openClientRequests.length === 1 ? '' : 'S'}
                </div>
                <div className="text-sm font-semibold text-white">
                  {openClientRequests[0].projectTitle}
                </div>
                <div className="text-xs text-[#AAB9CC]">
                  From {openClientRequests[0].clientName} · {openClientRequests[0].targetCategory} ·{' '}
                  {openClientRequests[0].budgetHint}
                </div>
              </div>
              <span className="cf-cyan-btn px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap">
                Review &amp; Accept
              </span>
            </button>
          )}

          {unreadExpiredAlerts.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('client-requests')}
              className="cf-card cf-glass-interactive rounded-2xl p-5 text-left flex items-center justify-between gap-4 border border-rose-400/40 bg-rose-500/10 cursor-pointer"
            >
              <div className="space-y-1">
                <div className="text-xs font-mono-data text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{unreadExpiredAlerts.length} PROPOSAL EXPIRED NOTIFICATION</span>
                </div>
                <div className="text-sm font-semibold text-white">
                  {unreadExpiredAlerts[0].title}
                </div>
                <div className="text-xs text-rose-100/90">
                  {unreadExpiredAlerts[0].message}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-rose-300 shrink-0" />
            </button>
          )}
        </div>
      )}

      {/* Pending Work vs Completed Work */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Work: Briefs Needing Clarification / Approval */}
        <section className="cf-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white">
                Pending Work — Needs Review
              </h3>
              <p className="text-xs text-[#AAB9CC]">
                Briefs with unresolved contradictions, open questions, unverified quotes, or pending
                scope approval.
              </p>
            </div>
            <span className="font-mono-data text-sm font-bold text-amber-300 tabular-nums shrink-0">
              {pendingBriefs.length}
            </span>
          </div>

          {pendingBriefs.length === 0 ? (
            <div className="cf-card-secondary rounded-xl p-6 text-center space-y-2.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-300 mx-auto" />
              <p className="text-sm text-white font-medium">No pending brief reviews</p>
              <p className="text-xs text-[#AAB9CC]">
                {analyses.length === 0
                  ? 'You have projects created, but no brief analysis yet.'
                  : 'All saved briefs have resolved contradictions and approved scope baselines.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('new-analysis')}
                className="cf-cyan-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Create New Brief
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingBriefs.slice(0, 5).map((item) => (
                <div
                  key={item.analysis.analysisId}
                  className="cf-card-secondary rounded-xl p-4 space-y-3 border border-amber-400/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {item.project?.projectName || 'Project Brief'}
                      </div>
                      <div className="text-xs text-[#AAB9CC] truncate">
                        {item.project?.clientName || 'Client'} ·{' '}
                        {formatSupabaseDate(item.analysis.createdAt)}
                      </div>
                    </div>
                    <StatusTag label="NEEDS REVIEW" tone="amber" />
                  </div>

                  <div className="text-xs text-[#AAB9CC] font-mono-data tabular-nums">
                    {item.unresolvedContradictions} open contradictions · {item.openQuestions} open
                    questions · {item.unverifiedCount} items needing verification
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenProject(item.analysis.projectId)}
                      className="text-xs font-medium text-[#AAB9CC] hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      View Project
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openBriefTarget(item.analysis.projectId, item.analysis.analysisId)
                      }
                      className="cf-cyan-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <span>Continue Review</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Completed Work: Scope-Approved Briefs */}
        <section className="cf-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white">
                Completed Work — Approved Briefs
              </h3>
              <p className="text-xs text-[#AAB9CC]">
                Verified project briefs with resolved items and locked scope baselines.
              </p>
            </div>
            <span className="font-mono-data text-sm font-bold text-emerald-300 tabular-nums shrink-0">
              {completedBriefs.length}
            </span>
          </div>

          {completedBriefs.length === 0 ? (
            <div className="cf-card-secondary rounded-xl p-6 text-center space-y-2.5">
              <FileCheck2 className="w-6 h-6 text-[#42DDF2] mx-auto" />
              <p className="text-sm text-white font-medium">No completed briefs yet</p>
              <p className="text-xs text-[#AAB9CC]">
                Once contradictions and open questions are resolved and scope is approved in Step 5,
                completed briefs appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {completedBriefs.slice(0, 5).map((item) => (
                <div
                  key={item.analysis.analysisId}
                  className="cf-card-secondary rounded-xl p-4 space-y-3 border border-emerald-400/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {item.project?.projectName || 'Approved Brief'}
                      </div>
                      <div className="text-xs text-[#AAB9CC] truncate">
                        {item.project?.clientName || 'Client'} ·{' '}
                        {formatSupabaseDate(item.analysis.createdAt)}
                      </div>
                    </div>
                    <StatusTag
                      label={`APPROVED v${item.approvedScope?.versionNumber ?? 1}`}
                      tone="emerald"
                    />
                  </div>

                  <div className="text-xs text-[#AAB9CC] font-mono-data tabular-nums">
                    {item.confirmedCount} confirmed requirements · 0 unresolved contradictions
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenProject(item.analysis.projectId)}
                      className="text-xs font-medium text-[#AAB9CC] hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      View Project
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openBriefTarget(item.analysis.projectId, item.analysis.analysisId)
                      }
                      className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      <span>Open Brief</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#42DDF2]" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Saved Projects + Secondary Workspace Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 cf-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-white">Your Projects ({projects.length})</h3>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onCreateProjectClick}
                className="text-xs font-medium text-[#A18BFF] hover:underline cursor-pointer whitespace-nowrap"
              >
                + New Project
              </button>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-medium text-[#42DDF2] hover:underline cursor-pointer whitespace-nowrap"
              >
                View all
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {projects.slice(0, 5).map((project) => (
              <button
                key={project.projectId}
                type="button"
                onClick={() => onOpenProject(project.projectId)}
                className="w-full cf-card-secondary cf-glass-interactive rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {project.projectName}
                  </div>
                  <div className="text-xs text-[#AAB9CC] truncate">
                    {project.clientName} · {formatSupabaseDate(project.updatedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusTag
                    label={project.projectStatus.toUpperCase()}
                    tone={projectStatusTone(project.projectStatus)}
                  />
                  <ArrowRight className="w-4 h-4 text-[#AAB9CC]" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Secondary Workspace Tools — visually separated from primary workflow */}
        <section className="lg:col-span-5 cf-card-secondary rounded-2xl p-6 border border-white/10 space-y-4">
          <div>
            <h3 className="text-xs font-mono-data uppercase tracking-[0.12em] text-[#AAB9CC]">
              Secondary Workspace Tools
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Supporting tools for client requests, scope guard monitoring, and email follow-ups.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            {secondaryTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.label}
                  type="button"
                  onClick={() => onNavigate(tool.target)}
                  className="cf-glass-btn rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${tool.accent}`} />
                    <span className="text-xs font-medium text-white truncate">{tool.label}</span>
                  </span>
                  <span className="font-mono-data text-xs font-semibold text-[#AAB9CC] tabular-nums">
                    {tool.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
