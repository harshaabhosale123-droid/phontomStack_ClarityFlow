import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BriefWorkflowStepper } from '../src/components/BriefWorkflowStepper';
import { BriefWorkflowSteps } from '../src/components/BriefWorkflowSteps';
import { PublicHeader } from '../src/components/PublicHeader';
import { WorkspaceShell } from '../src/components/WorkspaceShell';
import {
  computeBriefWorkflowGuidance,
  countResolvedContradictions,
  countResolvedQuestions,
  describeRequirementVerification,
} from '../src/lib/briefWorkflow';
import { AuthProvider } from '../src/context/AuthContext';
import {
  buildProjectBriefPdfExportData,
  formatProjectBriefAsText,
} from '../src/lib/pdfExport';
import { AuthPage } from '../src/pages/AuthPage';
import { LandingPage } from '../src/pages/LandingPage';
import { HowItWorksView } from '../src/pages/workspace/HowItWorksView';
import { MailView } from '../src/pages/workspace/MailView';
import { NewAnalysisView } from '../src/pages/workspace/NewAnalysisView';
import { OverviewView } from '../src/pages/workspace/OverviewView';
import { ProjectBriefsView } from '../src/pages/workspace/ProjectBriefsView';
import type {
  AnalysisRecord,
  ProjectRecord,
  ScopeVersionRecord,
  StructuredAnalysis,
} from '../src/shared/types';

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
        category: 'timeline',
        status: 'OPEN',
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
        priorityExplanation: 'Impacts project scope and notification gateway budget.',
        consequenceIfUnanswered: 'Delivery scope and SMS integration budget remain undefined.',
        blocksDependentDecision: true,
        impactScores: {
          scopeImpact: 3,
          budgetImpact: 2,
          timelineImpact: 2,
          functionalityImpact: 3,
          dependencyImpact: 1,
        },
        relatedRequirementId: 'REQ-2',
        priority: 'HIGH',
      },
      {
        id: 'Q-2',
        questionText: 'Which brand color palette should be applied to confirmation emails?',
        reason: 'Design detail missing.',
        priorityExplanation: 'Affects visual styling only without changing scope.',
        consequenceIfUnanswered: 'Default dark theme palette will be drafted for email templates.',
        blocksDependentDecision: false,
        impactScores: {
          scopeImpact: 0,
          budgetImpact: 0,
          timelineImpact: 0,
          functionalityImpact: 1,
          dependencyImpact: 0,
        },
        relatedRequirementId: 'REQ-1',
        priority: 'LOW',
      },
    ],
    prioritizationModel: {
      scale: {
        min: 0,
        max: 3,
        labels: { 0: 'None', 1: 'Low', 2: 'Medium', 3: 'High' },
      },
      weights: {
        scopeImpact: 3,
        functionalityImpact: 3,
        budgetImpact: 2,
        timelineImpact: 2,
        dependencyImpact: 2,
      },
      thresholds: { highMinScore: 18, mediumMinScore: 9 },
      decisionSupportDisclaimer:
        'Priority indicates project decision impact, not a guaranteed cost or schedule estimate.',
    },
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
  it('Scenario A: LandingPage and PublicHeader communicate value prop, 3 capabilities, 5 steps, and primary CTAs clearly', () => {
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
    expect(html).toContain('Turn Unclear Client Requests Into Clear Project Briefs.');
    expect(html).toContain(
      'ClarityFlow helps freelancers, developers and project teams transform informal client requests into structured, evidence-backed project briefs. Identify confirmed requirements, uncover missing information, preserve contradictions and ask the right questions before development begins.',
    );
    expect(html).toContain('Create New Brief');
    expect(html).toContain('See How It Works');
    expect(html).toContain('Evidence-Based Requirement Verification');
    expect(html).toContain('Contradiction Detection and Preservation');
    expect(html).toContain('Impact-Prioritized Clarification Questions');
    expect(html).toContain('1. Add Client Request');
    expect(html).toContain('4. Answer Important Questions');
    expect(html).toContain('5. Review Final Brief');
    expect(html).toContain('Open navigation menu');
  });

  it('PublicHeader highlights active navigation item without clutter', () => {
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

  it('Scenario B (New User): OverviewView shows Welcome to ClarityFlow onboarding and 5-step guidance', () => {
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

    const newUserOverviewHtml = renderToStaticMarkup(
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

    expect(newUserOverviewHtml).toContain('NEVER ASSUME. ALWAYS CLARIFY.');
    expect(newUserOverviewHtml).toContain('Welcome to ClarityFlow');
    expect(newUserOverviewHtml).toContain('Create Your First Brief');
    expect(newUserOverviewHtml).toContain('Add Client Request');
    expect(newUserOverviewHtml).toContain('Review Verified Requirements');
    expect(newUserOverviewHtml).toContain('Resolve Contradictions');
    expect(newUserOverviewHtml).toContain('Answer Important Questions');
    expect(newUserOverviewHtml).toContain('Finalize Project Brief');
  });

  it('Scenario B (Returning User): OverviewView separates Pending Work vs Approved Briefs using real records', () => {
    const pendingAnalysis = makeSampleAnalysis();
    const completedAnalysis: StructuredAnalysis = {
      ...pendingAnalysis,
      contradictions: [],
      clarificationQuestions: [
        { ...pendingAnalysis.clarificationQuestions[1], status: 'ANSWERED' },
      ],
      requirements: [pendingAnalysis.requirements[0]],
    };

    const completedProject: ProjectRecord = {
      ...sampleProject,
      projectId: 'prj_2',
      projectName: 'Completed Marketing Site',
      projectStatus: 'approved',
    };

    const analyses: AnalysisRecord[] = [
      {
        analysisId: 'anl_pending',
        ownerUid: 'usr_1',
        projectId: 'prj_1',
        originalClientRequest: pendingAnalysis.sourceText || '',
        structuredAnalysis: pendingAnalysis,
        internalNotes: '',
        resolvedQuestionIds: [],
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        analysisId: 'anl_done',
        ownerUid: 'usr_1',
        projectId: 'prj_2',
        originalClientRequest: 'Build marketing site',
        structuredAnalysis: completedAnalysis,
        internalNotes: '',
        resolvedQuestionIds: ['Q-2'],
        createdAt: '2026-12-02T00:00:00Z',
        updatedAt: '2026-12-02T00:00:00Z',
      },
    ];

    const scopeVersions: ScopeVersionRecord[] = [
      {
        versionId: 'scp_1',
        ownerUid: 'usr_1',
        projectId: 'prj_2',
        versionNumber: 1,
        approvedScope: [],
        approvalStatus: 'approved',
        notes: 'Signed off by client',
        approvedAt: '2026-12-02T00:00:00Z',
      },
    ];

    const returningHtml = renderToStaticMarkup(
      <OverviewView
        userName="Harsha"
        projects={[sampleProject, completedProject]}
        clients={[]}
        analyses={analyses}
        changeRequests={[]}
        scopeVersions={scopeVersions}
        loading={false}
        onNavigate={vi.fn()}
        onOpenProject={vi.fn()}
        onOpenBrief={vi.fn()}
        onCreateProjectClick={vi.fn()}
      />,
    );

    expect(returningHtml).toContain('Pending Work — Needs Review');
    expect(returningHtml).toContain('Completed Work — Approved Briefs');
    expect(returningHtml).toContain('Appointment Booking Portal');
    expect(returningHtml).toContain('Completed Marketing Site');
    expect(returningHtml).toContain('Continue Review');
    expect(returningHtml).toContain('Open Brief');
    expect(returningHtml).toContain('Secondary Workspace Tools');
  });

  it('Scenario C: 5-step workflow guidance tracks real completion states without fake completions', () => {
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
      resolvedIds: ['contradiction:CON-1', 'Q-1', 'Q-2'],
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
    expect(stepperHtml).toContain('Answer Important Questions');
    expect(stepperHtml).toContain('Review Final Brief');
  });

  it('Scenario D: Steps 2-5 clearly render verbatim vs human meaning checks, side-by-side contradictions, prioritized question reasons, and explicit approval controls', () => {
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
    expect(step2Html).toContain('HUMAN REVIEW REQUIRED');
    expect(step2Html).toContain('it does not automatically prove semantic support');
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
    expect(step3Html).toContain('Statement A');
    expect(step3Html).toContain('Statement B');
    expect(step3Html).toContain('Launch in 2 weeks');
    expect(step3Html).toContain('Launch in 8 weeks');
    expect(step3Html).toContain('Client chose A');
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
    expect(step4Html).toContain('Step 4: Answer Important Questions');
    expect(step4Html).toContain('High Priority — Clarify First');
    expect(step4Html).toContain('Low Priority — Helpful Follow-Ups');
    expect(step4Html).toContain('Impacts project scope and notification gateway budget.');
    expect(step4Html).toContain('Delivery scope and SMS integration budget remain undefined.');
    expect(step4Html).toContain(
      'Priority indicates project decision impact, not a guaranteed cost or schedule estimate.',
    );
    expect(step4Html).toContain('Generate Project Brief');

    const step5Html = renderToStaticMarkup(
      <BriefWorkflowSteps
        currentStep={5}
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
    expect(step5Html).toContain('1. CONFIRMED ITEMS');
    expect(step5Html).toContain('2. UNRESOLVED ITEMS');
    expect(step5Html).toContain('3. APPROVAL STATUS');
    expect(step5Html).toContain('Human Approval Required');
    expect(step5Html).toContain('Approve &amp; Lock Scope Version v1');
    expect(step5Html).toContain('Copy Brief');
    expect(step5Html).toContain('Export Brief PDF');
    expect(step5Html).toContain('0 / 1 COMPLETED');
    expect(step5Html).toContain('Mark deliverable Booking Web App complete');
  });

  it('Step 5 deliverables checklist reflects completion state, Copy Brief formats confirmed vs unclear requirements, MailView fixes Copy Email label, and AuthPage omits stale preview URLs', () => {
    const analysis = makeSampleAnalysis();
    analysis.requestedDeliverables[0] = {
      ...analysis.requestedDeliverables[0],
      completed: true,
      completedAt: '2026-12-01T12:00:00Z',
    };

    const analysisRecord: AnalysisRecord = {
      analysisId: 'anl_deliv',
      ownerUid: 'usr_1',
      projectId: 'prj_1',
      originalClientRequest: analysis.sourceText || '',
      structuredAnalysis: analysis,
      internalNotes: 'Margin note — keep confidential.',
      resolvedQuestionIds: [],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const completedStep5Html = renderToStaticMarkup(
      <BriefWorkflowSteps
        currentStep={5}
        project={sampleProject}
        analysis={analysisRecord}
        draftAnalysis={analysis}
        onChangeDraftAnalysis={vi.fn()}
        internalNotes={analysisRecord.internalNotes || ''}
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

    expect(completedStep5Html).toContain('1 / 1 COMPLETED');
    expect(completedStep5Html).toContain('COMPLETED');
    expect(completedStep5Html).toContain('checked=""');

    const briefText = formatProjectBriefAsText({
      project: sampleProject,
      analysis: analysisRecord,
      approvedScopeVersion: null,
      includeInternalNotes: false,
    });
    expect(briefText).toContain('## 2. Confirmed Requirements');
    expect(briefText).toContain('## 3. Unclear & Conditional Requirements (Requires Clarification)');
    expect(briefText).toContain('## 6. Requested Deliverables (1/1 completed)');
    expect(briefText).toContain('- [x] [CONFIRMED] Booking Web App');
    expect(briefText).not.toContain('Margin note — keep confidential.');

    const mailHtml = renderToStaticMarkup(
      <MailView
        ownerUid="usr_1"
        profile={null}
        projects={[sampleProject]}
        analyses={[analysisRecord]}
        scopeVersions={[]}
        proposals={[]}
        sharedBriefs={[]}
        mailDispatches={[]}
        onRefresh={vi.fn()}
      />,
    );
    expect(mailHtml).toContain('Copy Email');
    expect(mailHtml).not.toContain('Copy Copy');

    const authHtml = renderToStaticMarkup(
      <AuthProvider>
        <AuthPage onBackToLanding={vi.fn()} />
      </AuthProvider>,
    );
    expect(authHtml).not.toContain('run.app');
    expect(authHtml).not.toContain('harshaabhosale123@gmail.com');
  });

  it('NewAnalysisView, ProjectBriefsView empty state, and HowItWorksView render clear guidance', () => {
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
    expect(newAnalysisHtml).toContain('Insert Sample Client Request');
    expect(newAnalysisHtml).toContain('it never automatically approves scope');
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
    expect(howItWorksHtml).toContain('Answer Important Questions');
  });

  it('keeps workflow resolved counters and PDF export synchronized with ANSWERED questions and RESOLVED contradictions', () => {
    const analysis = makeSampleAnalysis();
    analysis.contradictions[0] = {
      ...analysis.contradictions[0],
      status: 'RESOLVED',
      resolution: {
        resolvedByClient: true,
        chosenOption: 'B',
        clarificationText: 'Confirmed 8-week launch schedule.',
        clarifiedInstructionSummary:
          'Client confirmed Statement B ("Launch in 8 weeks"): Confirmed 8-week launch schedule.',
        resolvedAt: '2026-12-01T00:00:00Z',
      },
    };
    analysis.clarificationQuestions[0] = {
      ...analysis.clarificationQuestions[0],
      status: 'ANSWERED',
      clientAnswer: 'Phase 2 only; keep v1 focused on email reminders.',
      followUpHistory: [
        {
          followUpQuestion: 'Should SMS reminders be included in v1 or Phase 2?',
          answerText: 'Phase 2 only; keep v1 focused on email reminders.',
          askedAt: '2026-12-01T00:00:00Z',
        },
      ],
    };

    // Even when resolvedQuestionIds is empty, status === 'ANSWERED' / 'RESOLVED' stays synchronized
    expect(countResolvedQuestions(analysis, [])).toBe(1);
    expect(countResolvedContradictions(analysis, [])).toBe(1);

    const guidance = computeBriefWorkflowGuidance({
      currentStep: 4,
      hasSavedAnalysis: true,
      confirmedSteps: [2, 3],
      analysis,
      resolvedIds: [],
      hasApprovedScope: false,
    });
    expect(guidance.nextActionText).toContain('1 of 2 question(s) marked answered');

    const analysisRecord: AnalysisRecord = {
      analysisId: 'anl_pdf',
      ownerUid: 'usr_1',
      projectId: 'prj_1',
      originalClientRequest: analysis.sourceText || '',
      structuredAnalysis: analysis,
      internalNotes: '',
      resolvedQuestionIds: [],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const pdfData = buildProjectBriefPdfExportData({ analysis: analysisRecord });
    // Preserves both original quotes while including resolution summary
    expect(pdfData.contradictions[0].label).toContain('[RESOLVED]');
    expect(pdfData.contradictions[0].detail).toContain('Launch in 2 weeks');
    expect(pdfData.contradictions[0].detail).toContain('Launch in 8 weeks');
    expect(pdfData.contradictions[0].detail).toContain(
      'Resolution: Client confirmed Statement B ("Launch in 8 weeks"): Confirmed 8-week launch schedule.',
    );

    // Includes answered status, client answer, and follow-up count
    expect(pdfData.clarificationQuestions[0].label).toContain('[ANSWERED]');
    expect(pdfData.clarificationQuestions[0].detail).toContain(
      'Client Answer: Phase 2 only; keep v1 focused on email reminders.',
    );
    expect(pdfData.clarificationQuestions[0].detail).toContain('Follow-up Clarifications Recorded: 1');
    expect(pdfData.clarificationQuestions[1].label).not.toContain('[ANSWERED]');
  });
});
