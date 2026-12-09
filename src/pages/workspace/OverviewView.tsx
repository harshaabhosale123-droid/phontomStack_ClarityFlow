import { ArrowRight, FileCheck2, FolderKanban, PlusCircle, ShieldAlert, Users } from 'lucide-react';
import { formatFirestoreDate } from '../../lib/firestoreService';
import type {
  AnalysisRecord,
  ChangeRequestRecord,
  ClientRecord,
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
  loading,
  onNavigate,
  onOpenProject,
  onCreateProjectClick,
}: OverviewViewProps) {
  const activeProjects = projects.filter((p) => p.projectStatus !== 'archived');
  const pendingScopeReviews = changeRequests.filter((c) => c.status === 'pending_review');

  const stats = [
    {
      label: 'Active Projects',
      value: activeProjects.length,
      icon: FolderKanban,
      target: 'projects' as const,
      accent: 'text-[#42DDF2]',
    },
    {
      label: 'Saved Clients',
      value: clients.length,
      icon: Users,
      target: 'clients' as const,
      accent: 'text-[#A18BFF]',
    },
    {
      label: 'Brief Analyses',
      value: analyses.length,
      icon: FileCheck2,
      target: 'briefs' as const,
      accent: 'text-[#42DDF2]',
    },
    {
      label: 'Pending Scope Reviews',
      value: pendingScopeReviews.length,
      icon: ShieldAlert,
      target: 'scope-guard' as const,
      accent: 'text-amber-300',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="cf-card rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            Welcome back, {userName}
          </h2>
          <p className="text-sm text-[#AAB9CC] max-w-2xl">
            Every metric below reflects your live Firestore workspace. Analyze new client briefs,
            confirm evidence, and protect approved scope baselines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onCreateProjectClick}
            className="px-4 py-2.5 rounded-xl text-sm font-medium bg-[#192C42] border border-slate-400/20 hover:border-[#42DDF2]/40 text-white cursor-pointer whitespace-nowrap"
          >
            New Project
          </button>
          <button
            type="button"
            onClick={() => onNavigate('new-analysis')}
            className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Analyze Brief</span>
          </button>
        </div>
      </div>

      {/* Real Firestore Counts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={() => onNavigate(stat.target)}
              className="cf-card rounded-2xl p-5 text-left hover:border-[#42DDF2]/35 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-[#AAB9CC]">{stat.label}</span>
                <Icon className={`w-4 h-4 ${stat.accent}`} />
              </div>
              <div className="font-mono-data text-3xl font-bold text-white">
                {loading ? '—' : stat.value}
              </div>
            </button>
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
                  className="w-full cf-card-secondary rounded-xl px-4 py-3 flex items-center justify-between gap-3 hover:border-[#42DDF2]/40 transition-colors text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {project.projectName}
                    </div>
                    <div className="text-xs text-[#AAB9CC] truncate">
                      {project.clientName} · {formatFirestoreDate(project.updatedAt)}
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
                    className="w-full cf-card-secondary rounded-xl px-4 py-3 text-left hover:border-[#42DDF2]/40 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {project?.projectName || 'Project Brief'}
                      </span>
                      <span className="text-xs text-[#AAB9CC] shrink-0">
                        {formatFirestoreDate(analysis.createdAt)}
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
