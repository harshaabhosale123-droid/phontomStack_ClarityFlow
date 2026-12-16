import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Inbox, Loader2, Mail, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceShell, type WorkspaceSection } from './components/WorkspaceShell';
import {
  AuthProvider,
  consumeOAuthPendingFlag,
  getSupabaseUserDisplayName,
  useAuth,
} from './context/AuthContext';
import {
  fetchClientRequestsFeed,
  fetchFreelancerNotifications,
} from './lib/aiClient';
import { formatFriendlySupabaseError } from './lib/supabaseError';
import {
  listAnalyses,
  listChangeRequests,
  listClients,
  listFreelancerMailDispatches,
  listFreelancerSharedBriefs,
  listIntakeLinks,
  listProjects,
  listProposals,
  listScopeVersions,
} from './lib/supabaseService';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import { ClientPortalView } from './pages/client/ClientPortalView';
import { BlogDetailPage } from './pages/content/BlogDetailPage';
import { CaseStudyDetailPage } from './pages/content/CaseStudyDetailPage';
import { ServiceDetailPage } from './pages/content/ServiceDetailPage';
import { StyleGuidePage } from './pages/content/StyleGuidePage';
import { ClientRequestsView } from './pages/workspace/ClientRequestsView';
import { ClientsView } from './pages/workspace/ClientsView';
import { HowItWorksView } from './pages/workspace/HowItWorksView';
import { MailView } from './pages/workspace/MailView';
import { NewAnalysisView } from './pages/workspace/NewAnalysisView';
import { OverviewView } from './pages/workspace/OverviewView';
import { ProfileView } from './pages/workspace/ProfileView';
import { ProjectBriefsView } from './pages/workspace/ProjectBriefsView';
import { ProjectDetailView } from './pages/workspace/ProjectDetailView';
import { ProjectsView } from './pages/workspace/ProjectsView';
import { ProposalsView } from './pages/workspace/ProposalsView';
import { ScopeGuardView } from './pages/workspace/ScopeGuardView';
import { SettingsView } from './pages/workspace/SettingsView';
import {
  BLOG_ARTICLES,
  CASE_STUDY_CATALOG,
  SERVICE_CATALOG,
} from './shared/contentCatalog';
import type {
  AnalysisRecord,
  ChangeRequestRecord,
  ClientRecord,
  ClientRequestDispatch,
  FreelancerNotification,
  IntakeLinkRecord,
  MailDispatchRecord,
  ProjectRecord,
  ProposalRecord,
  ScopeVersionRecord,
  SharedBriefRecord,
} from './shared/types';

type TopRoute = 'landing' | 'auth' | 'workspace';

type PublicContentRoute =
  | { kind: 'home' }
  | { kind: 'service'; slug: string }
  | { kind: 'case-study'; slug: string }
  | { kind: 'blog'; slug: string }
  | { kind: 'style-guide' };

export function ClarityFlowAppContent() {
  const {
    user,
    profile,
    authReady,
    emailVerified,
    passwordRecoveryActive,
    authCallbackRouteTarget,
    consumeAuthCallbackRouteTarget,
    authNotice,
    clearAuthNotice,
    logout,
  } = useAuth();

  const [route, setRoute] = useState<TopRoute>(() =>
    window.location.hash === '#workspace' ? 'workspace' : 'landing',
  );
  const [contentRoute, setContentRoute] = useState<PublicContentRoute>({ kind: 'home' });
  const [pendingSection, setPendingSection] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('overview');
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const [focusedAnalysisId, setFocusedAnalysisId] = useState<string | null>(null);
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);
  const [createProjectSignal, setCreateProjectSignal] = useState(0);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>([]);
  const [scopeVersions, setScopeVersions] = useState<ScopeVersionRecord[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeRequestRecord[]>([]);
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [intakeLinks, setIntakeLinks] = useState<IntakeLinkRecord[]>([]);
  const [sharedBriefs, setSharedBriefs] = useState<SharedBriefRecord[]>([]);
  const [mailDispatches, setMailDispatches] = useState<MailDispatchRecord[]>([]);
  const [dispatchedRequests, setDispatchedRequests] = useState<ClientRequestDispatch[]>([]);
  const [freelancerNotifications, setFreelancerNotifications] = useState<FreelancerNotification[]>([]);
  const [marketplaceError, setMarketplaceError] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const isAuthenticatedAndVerified = Boolean(user && emailVerified);
  const isClientPortal = profile?.portalRole === 'client';

  const loadRequestDispatchFeed = useCallback(async () => {
    if (!user || !emailVerified || isClientPortal) return;
    try {
      const [reqs, ntfs] = await Promise.all([
        fetchClientRequestsFeed('freelancer'),
        fetchFreelancerNotifications(),
      ]);
      setDispatchedRequests(reqs);
      setFreelancerNotifications(ntfs);
      setMarketplaceError(null);
    } catch (err) {
      setMarketplaceError(
        err instanceof Error ? err.message : 'Unable to reach client request marketplace.',
      );
    }
  }, [user, emailVerified, isClientPortal]);

  const loadWorkspaceData = useCallback(async () => {
    if (!user || !emailVerified || isClientPortal) return;
    setDataLoading(true);
    setDataError(null);
    try {
      const uid = user.id;
      const [prjs, clis, anls, scps, chgs, prps, lnks, shbs, mails] = await Promise.all([
        listProjects(uid),
        listClients(uid),
        listAnalyses(uid),
        listScopeVersions(uid),
        listChangeRequests(uid),
        listProposals(uid),
        listIntakeLinks(uid),
        listFreelancerSharedBriefs(uid),
        listFreelancerMailDispatches(uid),
      ]);
      setProjects(prjs);
      setClients(clis);
      setAnalyses(anls);
      setScopeVersions(scps);
      setChangeRequests(chgs);
      setProposals(prps);
      setIntakeLinks(lnks);
      setSharedBriefs(shbs);
      setMailDispatches(mails);

      try {
        const [reqs, ntfs] = await Promise.all([
          fetchClientRequestsFeed('freelancer'),
          fetchFreelancerNotifications(),
        ]);
        setDispatchedRequests(reqs);
        setFreelancerNotifications(ntfs);
        setMarketplaceError(null);
      } catch (mktErr) {
        setDispatchedRequests([]);
        setFreelancerNotifications([]);
        setMarketplaceError(
          mktErr instanceof Error ? mktErr.message : 'Client request marketplace unavailable.',
        );
      }
    } catch (err) {
      setDataError(formatFriendlySupabaseError(err));
    } finally {
      setDataLoading(false);
    }
  }, [user, emailVerified, isClientPortal]);

  useEffect(() => {
    if (!authReady) return;
    const callbackTarget = consumeAuthCallbackRouteTarget();
    if (passwordRecoveryActive || callbackTarget === 'auth') {
      setRoute('auth');
      return;
    }
    if (callbackTarget === 'workspace' && isAuthenticatedAndVerified) {
      setRoute('workspace');
      window.location.hash = 'workspace';
    }
  }, [
    authReady,
    authCallbackRouteTarget,
    consumeAuthCallbackRouteTarget,
    isAuthenticatedAndVerified,
    passwordRecoveryActive,
  ]);

  useEffect(() => {
    if (authReady && isAuthenticatedAndVerified && !passwordRecoveryActive) {
      if (!isClientPortal) {
        void loadWorkspaceData();
      }
      const cameFromOAuth = consumeOAuthPendingFlag();
      if (route === 'auth' || cameFromOAuth || window.location.hash.includes('workspace')) {
        setRoute('workspace');
        window.location.hash = 'workspace';
      }
    }
  }, [
    authReady,
    isAuthenticatedAndVerified,
    isClientPortal,
    loadWorkspaceData,
    passwordRecoveryActive,
    route,
  ]);

  useEffect(() => {
    if (!authReady || !isAuthenticatedAndVerified || isClientPortal || passwordRecoveryActive) {
      return;
    }
    const timer = window.setInterval(() => {
      void loadRequestDispatchFeed();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [
    authReady,
    isAuthenticatedAndVerified,
    isClientPortal,
    loadRequestDispatchFeed,
    passwordRecoveryActive,
  ]);

  const navigatePublicHome = (sectionId?: string) => {
    setRoute('landing');
    setContentRoute({ kind: 'home' });
    setPendingSection(sectionId || 'home');
  };

  const openDetailRoute = (next: PublicContentRoute) => {
    setRoute('landing');
    setContentRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const launchWorkspaceOrAuth = (targetSection?: WorkspaceSection) => {
    if (targetSection) {
      setActiveSection(targetSection);
      setDetailProjectId(null);
    }
    if (isAuthenticatedAndVerified && !passwordRecoveryActive) {
      setRoute('workspace');
      window.location.hash = 'workspace';
    } else {
      setRoute('auth');
    }
  };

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

  if (passwordRecoveryActive) {
    return <AuthPage onBackToLanding={() => navigatePublicHome('home')} />;
  }

  if (route === 'landing') {
    if (contentRoute.kind === 'service') {
      const svc =
        SERVICE_CATALOG.find((s) => s.slug === contentRoute.slug) || SERVICE_CATALOG[0];
      return (
        <ServiceDetailPage
          service={svc}
          isAuthenticated={isAuthenticatedAndVerified}
          onBackHome={navigatePublicHome}
          onPrimaryAction={() => launchWorkspaceOrAuth(svc.workspaceTarget)}
          onSelectService={(slug) => openDetailRoute({ kind: 'service', slug })}
        />
      );
    }

    if (contentRoute.kind === 'case-study') {
      const cs =
        CASE_STUDY_CATALOG.find((c) => c.slug === contentRoute.slug) || CASE_STUDY_CATALOG[0];
      return (
        <CaseStudyDetailPage
          caseStudy={cs}
          isAuthenticated={isAuthenticatedAndVerified}
          onBackHome={navigatePublicHome}
          onPrimaryAction={() => launchWorkspaceOrAuth('new-analysis')}
          onSelectCaseStudy={(slug) => openDetailRoute({ kind: 'case-study', slug })}
        />
      );
    }

    if (contentRoute.kind === 'blog') {
      const article =
        BLOG_ARTICLES.find((a) => a.slug === contentRoute.slug) || BLOG_ARTICLES[0];
      return (
        <BlogDetailPage
          article={article}
          isAuthenticated={isAuthenticatedAndVerified}
          onBackHome={navigatePublicHome}
          onPrimaryAction={() => launchWorkspaceOrAuth()}
          onSelectArticle={(slug) => openDetailRoute({ kind: 'blog', slug })}
        />
      );
    }

    if (contentRoute.kind === 'style-guide') {
      return (
        <StyleGuidePage
          isAuthenticated={isAuthenticatedAndVerified}
          onBackHome={navigatePublicHome}
          onPrimaryAction={() => launchWorkspaceOrAuth()}
        />
      );
    }

    return (
      <LandingPage
        isAuthenticated={isAuthenticatedAndVerified}
        initialSection={pendingSection}
        onConsumeInitialSection={() => setPendingSection(null)}
        onGetStarted={() => launchWorkspaceOrAuth('new-analysis')}
        onGoWorkspace={() => launchWorkspaceOrAuth('overview')}
        onOpenDashboard={() => launchWorkspaceOrAuth('overview')}
        onCreateNewBrief={() => launchWorkspaceOrAuth('new-analysis')}
        onOpenMyBriefs={() => launchWorkspaceOrAuth('briefs')}
        onOpenService={(slug) => openDetailRoute({ kind: 'service', slug })}
        onOpenCaseStudy={(slug) => openDetailRoute({ kind: 'case-study', slug })}
        onOpenBlog={(slug) => openDetailRoute({ kind: 'blog', slug })}
        onOpenStyleGuide={() => openDetailRoute({ kind: 'style-guide' })}
      />
    );
  }

  if (!isAuthenticatedAndVerified || passwordRecoveryActive || route === 'auth') {
    const authTargetNames: Partial<Record<WorkspaceSection, string>> = {
      overview: 'Dashboard',
      'new-analysis': 'Create New Brief',
      briefs: 'My Briefs',
    };
    return (
      <AuthPage
        onBackToLanding={() => navigatePublicHome('home')}
        nextDestinationLabel={authTargetNames[activeSection] || null}
      />
    );
  }

  // Distinct Client Portal Experience when logged in as Client
  if (isClientPortal) {
    return (
      <ClientPortalView
        onBackHome={() => {
          navigatePublicHome('home');
          window.location.hash = '';
        }}
      />
    );
  }

  const userName = profile?.fullName || getSupabaseUserDisplayName(user) || 'Freelancer';
  const userEmail = user?.email || '';
  const unreadClientReplies = mailDispatches.filter(
    (m) => m.senderRole === 'client' && m.status === 'sent',
  ).length;
  const openRequestsCount = dispatchedRequests.filter((r) => r.status === 'open').length;
  const unreadRequestAlertCount = freelancerNotifications.filter((n) => !n.read).length;

  const sectionTitles: Record<WorkspaceSection, string> = {
    overview: 'Dashboard',
    'new-analysis': 'Create New Brief',
    briefs: 'My Briefs',
    'how-it-works': 'How It Works',
    'client-requests': 'AI-Clarified Client Requests',
    profile: 'Freelancer Profile',
    projects: detailProjectId ? 'Project Details' : 'Projects',
    clients: 'Clients',
    'scope-guard': 'AI Scope Guard',
    proposals: 'Proposals & Scope of Work',
    mail: 'Client Mail & Dispatch',
    settings: 'Settings',
  };

  const openProjectDetail = (projectId: string) => {
    setDetailProjectId(projectId);
    setActiveSection('projects');
  };

  const openMailForProject = (projectId: string) => {
    setFocusedProjectId(projectId);
    setDetailProjectId(null);
    setActiveSection('mail');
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
        navigatePublicHome('home');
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
        setSharedBriefs([]);
        setMailDispatches([]);
        setDispatchedRequests([]);
        setFreelancerNotifications([]);
        navigatePublicHome('home');
        window.location.hash = '';
      }}
      userName={userName}
      userEmail={userEmail}
      unreadMailCount={unreadClientReplies}
      openRequestsBadgeCount={unreadRequestAlertCount || openRequestsCount}
      pageTitle={sectionTitles[activeSection]}
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDetailProjectId(null);
              setActiveSection('client-requests');
            }}
            className="hidden md:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-[#AAB9CC] hover:text-white hover:bg-white/[0.06] cursor-pointer whitespace-nowrap transition-colors"
          >
            {unreadRequestAlertCount > 0 ? (
              <Bell className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <Inbox className="w-3.5 h-3.5 text-[#A18BFF]" />
            )}
            <span>
              Requests ({openRequestsCount}
              {unreadRequestAlertCount > 0 ? ` · ${unreadRequestAlertCount} alert` : ''})
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDetailProjectId(null);
              setActiveSection('mail');
            }}
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-[#AAB9CC] hover:text-white hover:bg-white/[0.06] cursor-pointer whitespace-nowrap transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-[#42DDF2]" />
            <span>Client Mail</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDetailProjectId(null);
              setFocusedAnalysisId(null);
              setActiveSection('new-analysis');
            }}
            className="cf-cyan-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Create New Brief
          </button>
        </div>
      }
    >
      {authNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{authNotice}</span>
          </div>
          <button
            type="button"
            onClick={clearAuthNotice}
            aria-label="Dismiss notification"
            className="text-[#AAB9CC] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {dataError && (
        <div
          role="alert"
          className="mb-6 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300"
        >
          {dataError}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={`${activeSection}-${detailProjectId || 'list'}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {activeSection === 'overview' && (
            <OverviewView
              userName={userName}
              projects={projects}
              clients={clients}
              analyses={analyses}
              changeRequests={changeRequests}
              scopeVersions={scopeVersions}
              clientRequests={dispatchedRequests}
              notifications={freelancerNotifications}
              unreadMailCount={unreadClientReplies}
              loading={dataLoading}
              onNavigate={(sec) => {
                setDetailProjectId(null);
                setFocusedAnalysisId(null);
                setActiveSection(sec);
              }}
              onOpenProject={openProjectDetail}
              onOpenBrief={(projectId, analysisId) => {
                setFocusedProjectId(projectId);
                setFocusedAnalysisId(analysisId || null);
                setDetailProjectId(null);
                setActiveSection('briefs');
              }}
              onCreateProjectClick={() => {
                setDetailProjectId(null);
                setActiveSection('projects');
                setCreateProjectSignal((n) => n + 1);
              }}
            />
          )}

          {activeSection === 'client-requests' && (
            <ClientRequestsView
              ownerUid={user!.id}
              profile={profile}
              freelancerName={userName}
              requests={dispatchedRequests}
              notifications={freelancerNotifications}
              marketplaceError={marketplaceError}
              onRefreshAll={loadWorkspaceData}
              onRefreshFeedOnly={loadRequestDispatchFeed}
              onOpenProject={openProjectDetail}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileView projectCount={projects.length} clientCount={clients.length} />
          )}

          {activeSection === 'projects' &&
            (detailProject ? (
              <ProjectDetailView
                ownerUid={user!.id}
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
                onOpenMail={openMailForProject}
                onRefresh={loadWorkspaceData}
              />
            ) : (
              <ProjectsView
                ownerUid={user!.id}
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
              ownerUid={user!.id}
              clients={clients}
              projects={projects}
              onRefresh={loadWorkspaceData}
              onOpenProject={openProjectDetail}
            />
          )}

          {activeSection === 'how-it-works' && (
            <HowItWorksView
              onNavigate={(sec) => {
                setDetailProjectId(null);
                setActiveSection(sec);
              }}
            />
          )}

          {activeSection === 'new-analysis' && (
            <NewAnalysisView
              ownerUid={user!.id}
              projects={projects}
              scopeVersions={scopeVersions}
              initialProjectId={focusedProjectId}
              onRefresh={loadWorkspaceData}
              onOpenBriefs={(projectId) => {
                setFocusedProjectId(projectId);
                setActiveSection('briefs');
              }}
              onOpenMail={openMailForProject}
            />
          )}

          {activeSection === 'briefs' && (
            <ProjectBriefsView
              ownerUid={user!.id}
              projects={projects}
              analyses={analyses}
              scopeVersions={scopeVersions}
              initialProjectId={focusedProjectId}
              initialAnalysisId={focusedAnalysisId}
              onRefresh={loadWorkspaceData}
              onOpenMail={openMailForProject}
              onCreateNewBrief={(projectId) => {
                setFocusedProjectId(projectId || null);
                setFocusedAnalysisId(null);
                setDetailProjectId(null);
                setActiveSection('new-analysis');
              }}
            />
          )}

          {activeSection === 'scope-guard' && (
            <ScopeGuardView
              ownerUid={user!.id}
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
              ownerUid={user!.id}
              projects={projects}
              analyses={analyses}
              scopeVersions={scopeVersions}
              proposals={proposals}
              initialProjectId={focusedProjectId}
              onRefresh={loadWorkspaceData}
              onOpenMail={openMailForProject}
            />
          )}

          {activeSection === 'mail' && (
            <MailView
              ownerUid={user!.id}
              profile={profile}
              projects={projects}
              analyses={analyses}
              scopeVersions={scopeVersions}
              proposals={proposals}
              sharedBriefs={sharedBriefs}
              mailDispatches={mailDispatches}
              initialProjectId={focusedProjectId}
              onRefresh={loadWorkspaceData}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView onOpenProfile={() => setActiveSection('profile')} />
          )}
        </motion.div>
      </AnimatePresence>
    </WorkspaceShell>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AuthProvider>
          <ClarityFlowAppContent />
        </AuthProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
