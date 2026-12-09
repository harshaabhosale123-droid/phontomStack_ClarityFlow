import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceShell, type WorkspaceSection } from './components/WorkspaceShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { formatFriendlyFirestoreError } from './lib/firestoreError';
import {
  listAnalyses,
  listChangeRequests,
  listClients,
  listIntakeLinks,
  listProjects,
  listProposals,
  listScopeVersions,
} from './lib/firestoreService';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import { ClientsView } from './pages/workspace/ClientsView';
import { NewAnalysisView } from './pages/workspace/NewAnalysisView';
import { OverviewView } from './pages/workspace/OverviewView';
import { ProjectBriefsView } from './pages/workspace/ProjectBriefsView';
import { ProjectDetailView } from './pages/workspace/ProjectDetailView';
import { ProjectsView } from './pages/workspace/ProjectsView';
import { ProposalsView } from './pages/workspace/ProposalsView';
import { ScopeGuardView } from './pages/workspace/ScopeGuardView';
import { SettingsView } from './pages/workspace/SettingsView';
import type {
  AnalysisRecord,
  ChangeRequestRecord,
  ClientRecord,
  IntakeLinkRecord,
  ProjectRecord,
  ProposalRecord,
  ScopeVersionRecord,
} from './shared/types';

type TopRoute = 'landing' | 'auth' | 'workspace';

function ClarityFlowAppContent() {
  const { firebaseUser, profile, authReady, emailVerified, logout } = useAuth();

  const [route, setRoute] = useState<TopRoute>(() =>
    window.location.hash === '#workspace' ? 'workspace' : 'landing',
  );
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('overview');
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);
  const [createProjectSignal, setCreateProjectSignal] = useState(0);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>([]);
  const [scopeVersions, setScopeVersions] = useState<ScopeVersionRecord[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeRequestRecord[]>([]);
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [intakeLinks, setIntakeLinks] = useState<IntakeLinkRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const isAuthenticatedAndVerified = Boolean(firebaseUser && emailVerified);

  const loadWorkspaceData = useCallback(async () => {
    if (!firebaseUser || !emailVerified) return;
    setDataLoading(true);
    setDataError(null);
    try {
      const uid = firebaseUser.uid;
      const [prjs, clis, anls, scps, chgs, prps, lnks] = await Promise.all([
        listProjects(uid),
        listClients(uid),
        listAnalyses(uid),
        listScopeVersions(uid),
        listChangeRequests(uid),
        listProposals(uid),
        listIntakeLinks(uid),
      ]);
      setProjects(prjs);
      setClients(clis);
      setAnalyses(anls);
      setScopeVersions(scps);
      setChangeRequests(chgs);
      setProposals(prps);
      setIntakeLinks(lnks);
    } catch (err) {
      setDataError(formatFriendlyFirestoreError(err));
    } finally {
      setDataLoading(false);
    }
  }, [firebaseUser, emailVerified]);

  useEffect(() => {
    if (authReady && isAuthenticatedAndVerified) {
      void loadWorkspaceData();
      if (route === 'auth') {
        setRoute('workspace');
        window.location.hash = 'workspace';
      }
    }
  }, [authReady, isAuthenticatedAndVerified, loadWorkspaceData, route]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#071321] text-white flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#AAB9CC]">
          <Loader2 className="w-5 h-5 text-[#42DDF2] animate-spin" />
          <span>Loading ClarityFlow...</span>
        </div>
      </div>
    );
  }

  if (route === 'landing') {
    return (
      <LandingPage
        isAuthenticated={isAuthenticatedAndVerified}
        onGetStarted={() => setRoute('auth')}
        onGoWorkspace={() => {
          setRoute('workspace');
          window.location.hash = 'workspace';
        }}
      />
    );
  }

  if (!isAuthenticatedAndVerified || route === 'auth') {
    return <AuthPage onBackToLanding={() => setRoute('landing')} />;
  }

  const userName = profile?.fullName || firebaseUser?.displayName || 'Freelancer';
  const userEmail = firebaseUser?.email || '';

  const sectionTitles: Record<WorkspaceSection, string> = {
    overview: 'Workspace Overview',
    projects: detailProjectId ? 'Project Details' : 'Projects',
    clients: 'Clients',
    'new-analysis': 'New Brief Analysis',
    briefs: 'Project Briefs',
    'scope-guard': 'AI Scope Guard',
    proposals: 'Proposals & Scope of Work',
    settings: 'Settings',
  };

  const openProjectDetail = (projectId: string) => {
    setDetailProjectId(projectId);
    setActiveSection('projects');
  };

  const detailProject = projects.find((p) => p.projectId === detailProjectId) || null;

  return (
    <WorkspaceShell
      activeSection={activeSection}
      onSelectSection={(sec) => {
        setDetailProjectId(null);
        setActiveSection(sec);
      }}
      onBackHome={() => {
        setRoute('landing');
        window.location.hash = '';
      }}
      onLogout={async () => {
        await logout();
        setProjects([]);
        setClients([]);
        setAnalyses([]);
        setScopeVersions([]);
        setChangeRequests([]);
        setProposals([]);
        setIntakeLinks([]);
        setRoute('landing');
        window.location.hash = '';
      }}
      userName={userName}
      userEmail={userEmail}
      pageTitle={sectionTitles[activeSection]}
      headerAction={
        <button
          type="button"
          onClick={() => {
            setDetailProjectId(null);
            setActiveSection('new-analysis');
          }}
          className="cf-cyan-btn px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          Analyze Brief
        </button>
      }
    >
      {dataError && (
        <div className="mb-6 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {dataError}
        </div>
      )}

      {activeSection === 'overview' && (
        <OverviewView
          userName={userName}
          projects={projects}
          clients={clients}
          analyses={analyses}
          changeRequests={changeRequests}
          loading={dataLoading}
          onNavigate={(sec) => {
            setDetailProjectId(null);
            setActiveSection(sec);
          }}
          onOpenProject={openProjectDetail}
          onCreateProjectClick={() => {
            setDetailProjectId(null);
            setActiveSection('projects');
            setCreateProjectSignal((n) => n + 1);
          }}
        />
      )}

      {activeSection === 'projects' &&
        (detailProject ? (
          <ProjectDetailView
            ownerUid={firebaseUser!.uid}
            project={detailProject}
            analyses={analyses}
            scopeVersions={scopeVersions}
            changeRequests={changeRequests}
            intakeLinks={intakeLinks}
            onBack={() => setDetailProjectId(null)}
            onRunAnalysis={(projectId) => {
              setFocusedProjectId(projectId);
              setDetailProjectId(null);
              setActiveSection('new-analysis');
            }}
            onOpenBriefEditor={(projectId) => {
              setFocusedProjectId(projectId);
              setDetailProjectId(null);
              setActiveSection('briefs');
            }}
            onOpenScopeGuard={(projectId) => {
              setFocusedProjectId(projectId);
              setDetailProjectId(null);
              setActiveSection('scope-guard');
            }}
            onRefresh={loadWorkspaceData}
          />
        ) : (
          <ProjectsView
            ownerUid={firebaseUser!.uid}
            projects={projects}
            clients={clients}
            analyses={analyses}
            openCreateModalSignal={createProjectSignal}
            onRefresh={loadWorkspaceData}
            onOpenProject={openProjectDetail}
            onAnalyzeProject={(projectId) => {
              setFocusedProjectId(projectId);
              setActiveSection('new-analysis');
            }}
          />
        ))}

      {activeSection === 'clients' && (
        <ClientsView
          ownerUid={firebaseUser!.uid}
          clients={clients}
          projects={projects}
          onRefresh={loadWorkspaceData}
          onOpenProject={openProjectDetail}
        />
      )}

      {activeSection === 'new-analysis' && (
        <NewAnalysisView
          ownerUid={firebaseUser!.uid}
          projects={projects}
          initialProjectId={focusedProjectId}
          onRefresh={loadWorkspaceData}
          onOpenBriefs={(projectId) => {
            setFocusedProjectId(projectId);
            setActiveSection('briefs');
          }}
        />
      )}

      {activeSection === 'briefs' && (
        <ProjectBriefsView
          ownerUid={firebaseUser!.uid}
          projects={projects}
          analyses={analyses}
          scopeVersions={scopeVersions}
          initialProjectId={focusedProjectId}
          onRefresh={loadWorkspaceData}
        />
      )}

      {activeSection === 'scope-guard' && (
        <ScopeGuardView
          ownerUid={firebaseUser!.uid}
          projects={projects}
          scopeVersions={scopeVersions}
          changeRequests={changeRequests}
          initialProjectId={focusedProjectId}
          onRefresh={loadWorkspaceData}
          onOpenBriefs={(projectId) => {
            setFocusedProjectId(projectId);
            setActiveSection('briefs');
          }}
        />
      )}

      {activeSection === 'proposals' && (
        <ProposalsView
          ownerUid={firebaseUser!.uid}
          projects={projects}
          analyses={analyses}
          scopeVersions={scopeVersions}
          proposals={proposals}
          onRefresh={loadWorkspaceData}
        />
      )}

      {activeSection === 'settings' && <SettingsView />}
    </WorkspaceShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ClarityFlowAppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
