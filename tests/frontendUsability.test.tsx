import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BriefWorkflowStepper } from '../src/components/BriefWorkflowStepper';
import { BriefWorkflowSteps } from '../src/components/BriefWorkflowSteps';
import { PublicHeader } from '../src/components/PublicHeader';
import { WorkspaceShell } from '../src/components/WorkspaceShell';
import {
  computeBriefWorkflowGuidance,
  describeRequirementVerification,
} from '../src/lib/briefWorkflow';
import { LandingPage } from '../src/pages/LandingPage';
import { HowItWorksView } from '../src/pages/workspace/HowItWorksView';
import { NewAnalysisView } from '../src/pages/workspace/NewAnalysisView';
import { OverviewView } from '../src/pages/workspace/OverviewView';
import { ProjectBriefsView } from '../src/pages/workspace/ProjectBriefsView';
import type { AnalysisRecord, ProjectRecord, StructuredAnalysis } from '../src/shared/types';

function makeSampleAnalysis(): StructuredAnalysis {
  return {
    sourceText:
      'We need a website where customers can book appointments. Maybe add SMS reminders in phase 2. Launch in 2 weeks vs 8 weeks.',
    projectOverview: {
      summary: 'Appointment booking web application with admin calendar.',
      supportingEvidence: 'We need a website where customers can book appointments.',
      evidenceVerified: true,
    },
    clientObjectives: [
      {
        text: 'Enable online appointment booking',
        supportingEvidence: 'customers can book appointments',
        evidenceVerified: true,
      },
    ],
    requirements: [
      {
        id: 'REQ-1',
        description: 'Customers can book appointments online',
        classification: 'CONFIRMED',
        evidenceQuotation: 'We need a website where customers can book appointments.',
        evidenceVerified: true,
        verificationStatus: 'VERIFIED',
        semanticSupportStatus: 'QUOTE_MATCHES_NEEDS_REVIEW',
        semanticVerified: false,
        isConditional: false,
        conditionalTrigger: null,
        explanation: 'Directly stated by the client.',
        evidenceNote: 'Exact quote match found.',
      },
      {
        id: 'REQ-2',
        description: 'SMS appointment reminders',
        classification: 'UNCLEAR',
        evidenceQuotation: 'Maybe add SMS reminders in phase 2.',
        evidenceVerified: true,
        verificationStatus: 'VERIFIED',
        semanticSupportStatus: 'QUOTE_MATCHES_NEEDS_REVIEW',
        semanticVerified: false,
        isConditional: true,
        conditionalTrigger: 'maybe',
        explanation: 'Tentative phase 2 idea.',
        evidenceNote: 'Conditional wording detected.',
      },
      {
        id: 'REQ-3',
        description: 'Online payment checkout integration',
        classification: 'UNCLEAR',
        evidenceQuotation: 'Online Stripe checkout',
        evidenceVerified: false,
        verificationStatus: 'UNVERIFIED',
        semanticSupportStatus: 'UNVERIFIED_QUOTE',
        semanticVerified: false,
        isConditional: false,
        conditionalTrigger: null,
        explanation: 'Not stated verbatim.',
        evidenceNote: 'Unverified quote.',
      },
    ],
    missingInformation: [
      {
        category: 'Budget',
        description: 'No project budget specified',
        whyItMatters: 'Needed to scope integrations.',
      },
    ],
    contradictions: [
      {
        id: 'CON-1',
        firstStatement: 'Launch in 2 weeks',
        firstEvidenceQuotation: 'Launch in 2 weeks',
        firstQuoteVerified: true,
        secondStatement: 'Launch in 8 weeks',
        secondEvidenceQuotation: '8 weeks',
        secondQuoteVerified: true,
        sourceQuotesVerified: true,
        explanation: 'Conflicting target launch timelines.',
        clarificationQuestion: 'Is the target launch date 2 weeks or 8 weeks?',
      },
    ],
    requestedDeliverables: [
      {
        id: 'DEL-1',
        name: 'Booking Web App',
        description: 'Customer appointment scheduler',
        supportingEvidence: 'We need a website where customers can book appointments.',
        evidenceVerified: true,
        status: 'CONFIRMED',
      },
    ],
    knownConstraints: [],
    unresolvedDecisions: ['Confirm target launch timeline'],
    clarificationQuestions: [
      {
        id: 'Q-1',
        questionText: 'Should SMS reminders be included in v1 or deferred to phase 2?',
        reason: 'Mentioned conditionally.',
        relatedRequirementId: 'REQ-2',
        priority: 'HIGH',
      },
    ],
    verificationSummary: {
      totalRequirements: 3,
      verifiedQuotes: 2,
      unverifiedQuotes: 1,
      suspectedMismatches: 0,
      conditionalRequirements: 1,
      semanticVerificationCompleted: false,
    },
    inputBoundary: {
      serializedAsJson: true,
      systemInstructionsSeparated: true,
      promptInjectionGuaranteedBlocked: false,
    },
    analyzedAt: '2026-12-01T00:00:00Z',
  };
}

const sampleProject: ProjectRecord = {
  projectId: 'prj_1',
  ownerUid: 'usr_1',
  clientId: 'cli_1',
  clientName: 'Acme Clinic',
  clientEmail: 'acme@example.com',
  projectName: 'Appointment Booking Portal',
  projectDescription: 'Client booking portal',
  projectStatus: 'clarifying',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

describe('ClarityFlow frontend usability and workflow', () => {
  it('Journey A: LandingPage and PublicHeader make purpose, tagline, and primary Create New Brief action clear', () => {
    const html = renderToStaticMarkup(
      <LandingPage
        isAuthenticated={false}
        onGetStarted={vi.fn()}
        onGoWorkspace={vi.fn()}
        onOpenDashboard={vi.fn()}
        onCreateNewBrief={vi.fn()}
        onOpenMyBriefs={vi.fn()}
        onOpenService={vi.fn()}
        onOpenCaseStudy={vi.fn()}
        onOpenBlog={vi.fn()}
        onOpenStyleGuide={vi.fn()}
      />,
    );

    expect(html).toContain('ClarityFlow');
    expect(html).toContain('NEVER ASSUME. ALWAYS CLARIFY.');
    expect(html).toContain(
      'Turn unclear client requests into clear, evidence-based and verified project briefs.',
    );
    expect(html).toContain('Create New Brief');
    expect(html).toContain('Dashboard');
    expect(html).toContain('My Briefs');
    expect(html).toContain('How It Works');
    expect(html).toContain('1. Add Client Request');
    expect(html).toContain('5. Review Final Brief');
    expect(html).toContain('Open navigation menu');
  });

  it('PublicHeader highlights active navigation item', () => {
    const html = renderToStaticMarkup(
      <PublicHeader
        isAuthenticated={false}
        activeNav="how-it-works"
        onNavigateHome={vi.fn()}
        onPrimaryAction={vi.fn()}
      />,
    );

    expect(html).toContain('aria-current="page"');
    expect(html).toContain('Dashboard');
    expect(html).toContain('Create New Brief');
    expect(html).toContain('My Briefs');
    expect(html).toContain('How It Works');
  });

  it('Journey B: WorkspaceShell organizes navigation clearly while preserving existing tools, and OverviewView shows primary CTA', () => {
    const shellHtml = renderToStaticMarkup(
      <WorkspaceShell
        activeSection="new-analysis"
        onSelectSection={vi.fn()}
        onBackHome={vi.fn()}
        onLogout={vi.fn()}
        userName="Harsha"
        userEmail="harsha@example.com"
        pageTitle="Create New Brief"
      >
        <div>Body</div>
      </WorkspaceShell>,
    );

    expect(shellHtml).toContain('Dashboard');
    expect(shellHtml).toContain('Create New Brief');
    expect(shellHtml).toContain('My Briefs');
    expect(shellHtml).toContain('How It Works');
    expect(shellHtml).toContain('AI Scope Guard');
    expect(shellHtml).toContain('Proposals');
    expect(shellHtml).toContain('Client Mail');
    expect(shellHtml).toContain('aria-current="page"');

    const overviewHtml = renderToStaticMarkup(
      <OverviewView
        userName="Harsha"
        projects={[]}
        clients={[]}
        analyses={[]}
        changeRequests={[]}
        loading={false}
        onNavigate={vi.fn()}
        onOpenProject={vi.fn()}
        onCreateProjectClick={vi.fn()}
      />,
    );

    expect(overviewHtml).toContain('NEVER ASSUME. ALWAYS CLARIFY.');
    expect(overviewHtml).toContain(
      'Turn unclear client requests into clear, evidence-based and verified project briefs.',
    );
    expect(overviewHtml).toContain('Create New Brief');
    expect(overviewHtml).toContain('No briefs created yet');
  });

  it('Journey C: 5-step workflow guidance tracks real completion states without fake completions', () => {
    const initial = computeBriefWorkflowGuidance({
      currentStep: 1,
      hasSavedAnalysis: false,
      confirmedSteps: [],
      analysis: null,
      resolvedIds: [],
      hasApprovedScope: false,
    });

    expect(initial.completedCount).toBe(0);
    expect(initial.canGoBack).toBe(false);
    expect(initial.steps.slice(1).every((s) => s.state === 'locked')).toBe(true);

    const sample = makeSampleAnalysis();
    const afterAnalyze = computeBriefWorkflowGuidance({
      currentStep: 2,
      hasSavedAnalysis: true,
      confirmedSteps: [],
      analysis: sample,
      resolvedIds: [],
      hasApprovedScope: false,
    });

    expect(afterAnalyze.completedCount).toBe(1);
    expect(afterAnalyze.steps[0].completed).toBe(true);
    expect(afterAnalyze.steps[1].state).toBe('current');
    expect(afterAnalyze.steps[1].completed).toBe(false);
    expect(afterAnalyze.steps[2].completed).toBe(false);
    expect(afterAnalyze.canGoBack).toBe(true);
    expect(afterAnalyze.previousStep?.title).toBe('Add Client Request');

    const fullyDone = computeBriefWorkflowGuidance({
      currentStep: 5,
      hasSavedAnalysis: true,
      confirmedSteps: [2],
      analysis: sample,
      resolvedIds: ['contradiction:CON-1', 'Q-1'],
      hasApprovedScope: true,
    });

    expect(fullyDone.completedCount).toBe(5);
    expect(fullyDone.steps.every((s) => s.completed)).toBe(true);

    const stepperHtml = renderToStaticMarkup(
      <BriefWorkflowStepper guidance={afterAnalyze} onSelectStep={vi.fn()} />,
    );
    expect(stepperHtml).toContain('Step 2 of 5: Review Requirements');
    expect(stepperHtml).toContain('1 of 5 completed');
    expect(stepperHtml).toContain('Go back to Step 1: Add Client Request');
    expect(stepperHtml).toContain('Add Client Request');
    expect(stepperHtml).toContain('Resolve Contradictions');
    expect(stepperHtml).toContain('Answer Clarification Questions');
    expect(stepperHtml).toContain('Review Final Brief');
  });

  it('Journey D: Verification badges and Steps 2-5 render actionable statuses, contradictions, questions, and final brief controls', () => {
    const analysis = makeSampleAnalysis();
    const unverifiedDisplay = describeRequirementVerification(analysis.requirements[2]);
    expect(unverifiedDisplay.quoteLabel).toBe('UNVERIFIED QUOTE');
    expect(unverifiedDisplay.semanticWarningLabel).toBe('NEEDS SOURCE EVIDENCE');

    const analysisRecord: AnalysisRecord = {
      analysisId: 'anl_1',
      ownerUid: 'usr_1',
      projectId: 'prj_1',
      originalClientRequest: analysis.sourceText || '',
      structuredAnalysis: analysis,
      internalNotes: '',
      resolvedQuestionIds: [],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const step2Html = renderToStaticMarkup(
      <BriefWorkflowSteps
        currentStep={2}
        project={sampleProject}
        analysis={analysisRecord}
        draftAnalysis={analysis}
        onChangeDraftAnalysis={vi.fn()}
        internalNotes=""
        onChangeInternalNotes={vi.fn()}
        resolvedIds={[]}
        onToggleResolvedId={vi.fn()}
        selectedScopeReqIds={['REQ-1']}
        onToggleScopeReqId={vi.fn()}
        includeNotesInPdf={false}
        onChangeIncludeNotesInPdf={vi.fn()}
        scopeNotes=""
        onChangeScopeNotes={vi.fn()}
        activeScopeVersion={null}
        nextScopeVersionNumber={1}
        saving={false}
        lockingScope={false}
        onSaveChanges={vi.fn()}
        onApproveScopeBaseline={vi.fn()}
        onGoToStep={vi.fn()}
      />,
    );
    expect(step2Html).toContain('QUOTE VERIFIED');
    expect(step2Html).toContain('UNVERIFIED QUOTE');
    expect(step2Html).toContain('Continue to Next Step');

    const step3Html = renderToStaticMarkup(
      <BriefWorkflowSteps
        currentStep={3}
        project={sampleProject}
        analysis={analysisRecord}
        draftAnalysis={analysis}
        onChangeDraftAnalysis={vi.fn()}
        internalNotes=""
        onChangeInternalNotes={vi.fn()}
        resolvedIds={[]}
        onToggleResolvedId={vi.fn()}
        selectedScopeReqIds={['REQ-1']}
        onToggleScopeReqId={vi.fn()}
        includeNotesInPdf={false}
        onChangeIncludeNotesInPdf={vi.fn()}
        scopeNotes=""
        onChangeScopeNotes={vi.fn()}
        activeScopeVersion={null}
        nextScopeVersionNumber={1}
        saving={false}
        lockingScope={false}
        onSaveChanges={vi.fn()}
        onApproveScopeBaseline={vi.fn()}
        onGoToStep={vi.fn()}
      />,
    );
    expect(step3Html).toContain('Step 3: Resolve Contradictions');
    expect(step3Html).toContain('Launch in 2 weeks');
    expect(step3Html).toContain('Mark contradiction resolved');

    const step4Html = renderToStaticMarkup(
      <BriefWorkflowSteps
        currentStep={4}
        project={sampleProject}
        analysis={analysisRecord}
        draftAnalysis={analysis}
        onChangeDraftAnalysis={vi.fn()}
        internalNotes=""
        onChangeInternalNotes={vi.fn()}
        resolvedIds={[]}
        onToggleResolvedId={vi.fn()}
        selectedScopeReqIds={['REQ-1']}
        onToggleScopeReqId={vi.fn()}
        includeNotesInPdf={false}
        onChangeIncludeNotesInPdf={vi.fn()}
        scopeNotes=""
        onChangeScopeNotes={vi.fn()}
        activeScopeVersion={null}
        nextScopeVersionNumber={1}
        saving={false}
        lockingScope={false}
        onSaveChanges={vi.fn()}
        onApproveScopeBaseline={vi.fn()}
        onGoToStep={vi.fn()}
      />,
    );
    expect(step4Html).toContain('Step 4: Answer Clarification Questions');
    expect(step4Html).toContain('Generate Project Brief');
  });

  it('Journey E: NewAnalysisView, ProjectBriefsView empty state, and HowItWorksView render clear guidance', () => {
    const newAnalysisHtml = renderToStaticMarkup(
      <NewAnalysisView
        ownerUid="usr_1"
        projects={[]}
        onRefresh={vi.fn()}
        onOpenBriefs={vi.fn()}
      />,
    );
    expect(newAnalysisHtml).toContain('Create New Brief');
    expect(newAnalysisHtml).toContain('Step 1 of 5: Add Client Request');
    expect(newAnalysisHtml).toContain('Analyze Client Request');

    const emptyBriefsHtml = renderToStaticMarkup(
      <ProjectBriefsView
        ownerUid="usr_1"
        projects={[]}
        analyses={[]}
        scopeVersions={[]}
        onRefresh={vi.fn()}
        onCreateNewBrief={vi.fn()}
      />,
    );
    expect(emptyBriefsHtml).toContain('My Briefs');
    expect(emptyBriefsHtml).toContain('No briefs created yet');
    expect(emptyBriefsHtml).toContain('Create New Brief');

    const howItWorksHtml = renderToStaticMarkup(<HowItWorksView onNavigate={vi.fn()} />);
    expect(howItWorksHtml).toContain('How ClarityFlow Works');
    expect(howItWorksHtml).toContain('Understanding Verification Statuses');
    expect(howItWorksHtml).toContain('QUOTE VERIFIED');
    expect(howItWorksHtml).toContain('MISMATCH SUSPECTED');
  });
});
