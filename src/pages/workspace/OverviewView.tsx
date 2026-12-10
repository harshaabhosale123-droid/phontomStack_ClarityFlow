import {
  AlertTriangle,
  ArrowRight,
  FileCheck2,
  FolderKanban,
  Inbox,
  Mail,
  PlusCircle,
  ShieldAlert,
  UserCircle2,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { formatSupabaseDate } from '../../lib/supabaseService';
import type {
  AnalysisRecord,
  ChangeRequestRecord,
  ClientRecord,
  ClientRequestDispatch,
  FreelancerNotification,
  ProjectRecord,
} from '../../shared/types';
import { projectStatusTone, StatusTag } from '../../components/StatusTag';
import type { WorkspaceSection } from '../../components/WorkspaceShell';

interface OverviewViewProps {
  userName: string;
  projects: ProjectRecord[];
  clients: ClientRecord[];
  analyses: AnalysisRecord[];
  changeRequests: ChangeRequestRecord[];
  clientRequests?: ClientRequestDispatch[];
  notifications?: FreelancerNotification[];
  unreadMailCount?: number;
  loading: boolean;
  onNavigate: (section: WorkspaceSection) => void;
  onOpenProject: (projectId: string) => void;
  onCreateProjectClick: () => void;
}

export function OverviewView({
  userName,
  projects,
  clients,
  analyses,
  changeRequests,
  clientRequests = [],
  notifications = [],
  unreadMailCount = 0,
  loading,
  onNavigate,
  onOpenProject,
  onCreateProjectClick,
}: OverviewViewProps) {
  const activeProjects = projects.filter((p) => p.projectStatus !== 'archived');
  const pendingScopeReviews = changeRequests.filter((c) => c.status === 'pending_review');
  const openClientRequests = clientRequests.filter((r) => r.status === 'open');
  const unreadExpiredAlerts = notifications.filter(
    (n) => !n.read && n.type === 'proposal_expired',
  );

  const stats = [
    {
      label: 'Open Client Requests',
      value: openClientRequests.length,
      icon: Inbox,
      target: 'client-requests' as const,
      accent: 'text-[#42DDF2]',
    },
    {
      label: 'Active Projects',
      value: activeProjects.length,
      icon: FolderKanban,
      target: 'projects' as const,
      accent: 'text-[#A18BFF]',
    },
    {
      label: 'Saved Clients',
      value: clients.length,
      icon: Users,
      target: 'clients' as const,
      accent: 'text-[#42DDF2]',
    },
    {
      label: 'Scope Reviews',
      value: pendingScopeReviews.length,
      icon: ShieldAlert,
      target: 'scope-guard' as const,
      accent: 'text-amber-300',
    },
    {
      label: 'Unread Client Mail',
      value: unreadMailCount,
      icon: Mail,
      target: 'mail' as const,
      accent: 'text-[#A18BFF]',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="cf-card cf-gloss-sheen rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5"
      >
        <div className="space-y-1.5">
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            Welcome back, {userName}
          </h2>
          <p className="text-sm text-[#AAB9CC] max-w-2xl">
            Review AI-clarified client requests, accept open briefs before they expire, confirm
            evidence, dispatch client mail, and protect approved scope baselines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('client-requests')}
            className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <Inbox className="w-4 h-4 text-[#42DDF2]" />
            <span>Client Requests ({openClientRequests.length})</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="cf-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <UserCircle2 className="w-4 h-4 text-[#A18BFF]" />
            <span>Profile Card</span>
          </button>
          <button
            type="button"
            onClick={onCreateProjectClick}
            className="cf-glass-btn px-4 py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            New Project
          </button>
          <button
            type="button"
            onClick={() => onNavigate('new-analysis')}
            className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Analyze Brief</span>
          </button>
        </div>
      </motion.div>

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
              <span className="cf-cyan-btn px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0">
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

      {/* Real Workspace Counts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <motion.button
              key={stat.label}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: idx * 0.04 }}
              onClick={() => onNavigate(stat.target)}
              className="cf-card cf-glass-interactive rounded-2xl p-5 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-[#AAB9CC]">{stat.label}</span>
                <Icon className={`w-4 h-4 ${stat.accent}`} />
              </div>
              <div className="font-mono-data text-3xl font-bold text-white">
                {loading ? '—' : stat.value}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Recent Projects & Recent Analyses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="cf-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Recent Projects</h3>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-[#42DDF2] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="cf-card-secondary rounded-xl p-6 text-center space-y-3">
              <p className="text-sm text-[#AAB9CC]">
                No projects yet. Create your first project to organize client briefs and scope versions.
              </p>
              <button
                type="button"
                onClick={onCreateProjectClick}
                className="cf-cyan-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Create First Project
              </button>
            </div>
          ) : (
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
          )}
        </div>

        <div className="cf-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Recent Analyses</h3>
            <button
              type="button"
              onClick={() => onNavigate('briefs')}
              className="text-xs font-medium text-[#42DDF2] hover:underline cursor-pointer"
            >
              Open Briefs
            </button>
          </div>

          {analyses.length === 0 ? (
            <div className="cf-card-secondary rounded-xl p-6 text-center space-y-3">
              <p className="text-sm text-[#AAB9CC]">
                No analyses saved yet. Paste a client request to extract requirements and evidence.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('new-analysis')}
                className="cf-cyan-btn px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Start First Analysis
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {analyses.slice(0, 5).map((analysis) => {
                const project = projects.find((p) => p.projectId === analysis.projectId);
                const reqs = analysis.structuredAnalysis.requirements || [];
                const confirmed = reqs.filter((r) => r.classification === 'CONFIRMED').length;
                const unclear = reqs.filter((r) => r.classification === 'UNCLEAR').length;
                const contradictions = analysis.structuredAnalysis.contradictions?.length || 0;
                return (
                  <button
                    key={analysis.analysisId}
                    type="button"
                    onClick={() => onOpenProject(analysis.projectId)}
                    className="w-full cf-card-secondary cf-glass-interactive rounded-xl px-4 py-3 text-left cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {project?.projectName || 'Project Brief'}
                      </span>
                      <span className="text-xs text-[#AAB9CC] shrink-0">
                        {formatSupabaseDate(analysis.createdAt)}
                      </span>
                    </div>
                    <div className="text-xs text-[#AAB9CC] font-mono-data">
                      {confirmed} confirmed · {unclear} unclear · {contradictions} contradictions
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
