import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BriefWorkflowSteps } from '../src/components/BriefWorkflowSteps';
import {
  buildProjectBriefPdfExportData,
  formatProjectBriefAsText,
} from '../src/lib/pdfExport';
import { ProjectBriefsView } from '../src/pages/workspace/ProjectBriefsView';
import {
  answerClarificationQuestion,
  assessQuoteRequirementAlignment,
  prioritizeClarificationQuestions,
  resolveContradictionWithClarification,
  sanitizeAndVerifyAnalysis,
  sanitizePartialAiAnalysis,
} from '../src/shared/analysisEngine';
import {
  AnalyzeBriefRequestSchema,
  MissingCategorySchema,
  RawAnalysisSchema,
} from '../src/shared/schemas';
import type { AnalysisRecord, ProjectRecord } from '../src/shared/types';

const SAMPLE_PROJECT: ProjectRecord = {
  projectId: 'prj_audit',
  ownerUid: 'usr_audit',
  clientId: 'cli_audit',
  clientName: 'Northstar Logistics',
  clientEmail: 'ops@northstar.example',
  projectName: 'Fleet Dispatch & Customer Portal',
  projectDescription: 'Client dispatch portal brief',
  projectStatus: 'clarifying',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

describe('ClarityFlow Core Product Final Audit (Tasks 1–8)', () => {
  it('Task 1 — validates empty, short, long, and oversized client requests while preserving original wording', () => {
    expect(
      AnalyzeBriefRequestSchema.safeParse({ originalClientRequest: '   ' }).success,
    ).toBe(false);
    expect(
      AnalyzeBriefRequestSchema.safeParse({ originalClientRequest: 'Too short' }).success,
    ).toBe(false);
    expect(
      AnalyzeBriefRequestSchema.safeParse({
        originalClientRequest: 'A'.repeat(35001),
      }).success,
    ).toBe(false);

    const shortValid = 'Build a client booking site with email confirmations.';
    const parsedShort = AnalyzeBriefRequestSchema.parse({
      projectName: 'Short Booking Site',
      originalClientRequest: shortValid,
    });
    expect(parsedShort.originalClientRequest).toBe(shortValid);

    const longBody =
      'We need a dispatch web portal where customers track shipments in real time. '.repeat(
        160,
      ) + 'Exact trailing requirement: export CSV dispatch logs.';
    expect(longBody.length).toBeGreaterThan(10000);
    const parsedLong = AnalyzeBriefRequestSchema.parse({
      originalClientRequest: longBody,
    });
    expect(parsedLong.originalClientRequest).toBe(longBody);
  });

  it('Task 2 & 3 — normalizes all 10 MissingCategorySchema categories in partial fallback, verifies exact quotes, downgrades conditional/unverified claims, and checks semantic alignment', () => {
    const partial = sanitizePartialAiAnalysis('We need a web app.', {
      projectOverview: {
        summary: 'Web app project',
        supportingEvidence: 'We need a web app.',
      },
      missingInformation: [
        { category: 'Project goals', description: 'Business KPIs missing', whyItMatters: 'Defines success.' },
        { category: 'Target audience', description: 'User persona missing', whyItMatters: 'Shapes UX.' },
        { category: 'Design expectations', description: 'Brand guide missing', whyItMatters: 'Affects UI.' },
        { category: 'Design/Content', description: 'Copy assets missing', whyItMatters: 'Needed for pages.' },
        { category: 'Success Criteria', description: 'Launch SLA missing', whyItMatters: 'Guides QA.' },
        { category: 'Unknown Category', description: 'Hosting region missing', whyItMatters: 'Compliance.' },
      ],
    });

    for (const item of partial.missingInformation) {
      expect(() => MissingCategorySchema.parse(item.category)).not.toThrow();
    }
    expect(partial.missingInformation[0].category).toBe('Project goals');
    expect(partial.missingInformation[1].category).toBe('Target audience');
    expect(partial.missingInformation[2].category).toBe('Design expectations');
    expect(partial.missingInformation[3].category).toBe('Design expectations');
    expect(partial.missingInformation[4].category).toBe('Acceptance criteria');
    expect(partial.missingInformation[5].category).toBe('Technical requirements');

    const source = [
      'Clients must log in with email and password.',
      'Maybe add dark mode toggle if possible.',
      'Keep page layouts fast and clean.',
    ].join(' ');

    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Portal login project',
        supportingEvidence: 'Clients must log in with email and password.',
      },
      clientObjectives: [],
      requirements: [
        {
          id: 'REQ-1',
          description: 'Clients can log in with email and password',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Clients must log in with email and password.',
          isConditional: false,
          explanation: 'Directly requested.',
        },
        {
          id: 'REQ-2',
          description: 'Dark mode theme toggle',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Maybe add dark mode toggle if possible.',
          isConditional: false,
          explanation: 'AI mistakenly tried to confirm conditional request.',
        },
        {
          id: 'REQ-3',
          description: 'Automated payroll tax filing',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Automated payroll tax filing',
          isConditional: false,
          explanation: 'Unsupported hallucinated claim.',
        },
      ],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [
        {
          id: 'DEL-1',
          name: 'Auth Portal',
          description: 'Email and password authentication portal',
          supportingEvidence: 'Clients must log in with email and password.',
          status: 'CONFIRMED',
        },
        {
          id: 'DEL-2',
          name: 'Mobile App',
          description: 'Native iOS application',
          supportingEvidence: 'Native iOS app',
          status: 'CONFIRMED',
        },
      ],
      knownConstraints: [],
      unresolvedDecisions: ['Confirm hosting provider'],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.requirements[0].classification).toBe('CONFIRMED');
    expect(verified.requirements[0].evidenceVerified).toBe(true);
    expect(verified.requirements[0].semanticSupportStatus).toBe('QUOTE_MATCHES_NEEDS_REVIEW');

    // Conditional phrase automatically downgraded from CONFIRMED -> UNCLEAR
    expect(verified.requirements[1].isConditional).toBe(true);
    expect(verified.requirements[1].classification).toBe('UNCLEAR');

    // Unverified quote automatically downgraded from CONFIRMED -> UNCLEAR
    expect(verified.requirements[2].evidenceVerified).toBe(false);
    expect(verified.requirements[2].classification).toBe('UNCLEAR');
    expect(verified.requirements[2].verificationStatus).toBe('UNVERIFIED');

    // Unverified deliverable automatically downgraded from CONFIRMED -> UNCLEAR
    expect(verified.requestedDeliverables[0].status).toBe('CONFIRMED');
    expect(verified.requestedDeliverables[1].status).toBe('UNCLEAR');
    expect(verified.requestedDeliverables[1].evidenceVerified).toBe(false);

    // Semantic alignment check distinguishes exact quote substring from actual topic mismatch
    const mismatch = assessQuoteRequirementAlignment(
      'Integrate Stripe recurring billing subscriptions and tax invoices',
      'Clients must log in with email and password.',
    );
    expect(mismatch.aligned).toBe(false);
  });

  it('Task 4 — detects multi-category conflicts, stays unresolved until client responds, and does not misclassify conditional or multi-phase items', () => {
    const conflictSource = [
      'The mobile app must support iOS and Android.',
      'Build the launch release as iOS-only.',
      'Our total budget is $15,000.',
      'Approved project budget is $40,000.',
      'Target launch timeline is 4 weeks.',
      'Delivery must be completed in 12 weeks.',
      'The platform must support online card payments.',
      'Do not include online card payments in this build.',
    ].join(' ');

    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Conflicting client brief across platform, budget, timeline, and payments.',
        supportingEvidence: 'The mobile app must support iOS and Android.',
      },
      clientObjectives: [],
      requirements: [],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });

    const analyzed = sanitizeAndVerifyAnalysis(conflictSource, raw);
    const categories = new Set(analyzed.contradictions.map((c) => c.category));
    expect(categories.has('platform')).toBe(true);
    expect(categories.has('budget')).toBe(true);
    expect(categories.has('timeline')).toBe(true);
    expect(categories.has('functionality')).toBe(true);

    for (const c of analyzed.contradictions) {
      expect(c.status).toBe('OPEN');
      expect(c.firstQuoteVerified).toBe(true);
      expect(c.secondQuoteVerified).toBe(true);
      expect(c.clarificationQuestion.length).toBeGreaterThan(10);
    }

    // Cannot resolve without client confirmation
    expect(() =>
      resolveContradictionWithClarification(analyzed, {
        contradictionId: analyzed.contradictions[0].id,
        chosenOption: 'A',
        clarificationText: 'Confirmed option A',
        resolvedByClient: false,
      }),
    ).toThrow(/explicit client clarification is required/i);

    const nonConflictSource =
      'Phase 1 will launch on Web in 4 weeks with core booking. Phase 2 will add Android and iOS mobile apps after launch. If possible, maybe support Apple Pay later.';
    const nonConflict = sanitizeAndVerifyAnalysis(nonConflictSource, raw);
    expect(nonConflict.contradictions.length).toBe(0);
  });

  it('Task 5, 6, 7 & 8 — traces complete workflow through prioritization, answers, unresolved decisions, deliverables checklist, reload hydration, and text/PDF export', () => {
    const clientRequest = [
      'We need a customer booking website where clients schedule consultations.',
      'Maybe add automated SMS reminders if budget allows.',
      'Launch in 3 weeks. However, marketing wants launch in 8 weeks.',
    ].join(' ');

    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Customer consultation booking website.',
        supportingEvidence: 'We need a customer booking website where clients schedule consultations.',
      },
      clientObjectives: [
        {
          text: 'Allow customers to schedule consultations online',
          supportingEvidence: 'clients schedule consultations',
        },
      ],
      requirements: [
        {
          id: 'REQ-1',
          description: 'Online consultation scheduling workflow',
          classification: 'CONFIRMED',
          evidenceQuotation: 'We need a customer booking website where clients schedule consultations.',
          isConditional: false,
          explanation: 'Directly stated in request.',
        },
        {
          id: 'REQ-2',
          description: 'Automated SMS reminders',
          classification: 'UNCLEAR',
          evidenceQuotation: 'Maybe add automated SMS reminders if budget allows.',
          isConditional: true,
          explanation: 'Conditional wording.',
        },
      ],
      missingInformation: [
        {
          category: 'Budget',
          description: 'No project budget cap specified',
          whyItMatters: 'Determines SMS gateway and scope limits.',
        },
      ],
      contradictions: [],
      requestedDeliverables: [
        {
          id: 'DEL-1',
          name: 'Consultation Booking Portal',
          description: 'Customer-facing booking site',
          supportingEvidence: 'We need a customer booking website where clients schedule consultations.',
          status: 'CONFIRMED',
        },
        {
          id: 'DEL-2',
          name: 'SMS Notification Module',
          description: 'Automated text reminders',
          supportingEvidence: 'Maybe add automated SMS reminders if budget allows.',
          status: 'CONDITIONAL',
        },
      ],
      knownConstraints: [],
      unresolvedDecisions: ['Confirm launch date (3 weeks vs 8 weeks)', 'Confirm SMS gateway budget'],
      clarificationQuestions: [
        {
          id: 'Q-HIGH',
          questionText: 'Should SMS reminders be part of v1 or deferred until Phase 2?',
          reason: 'Impacts MVP scope, gateway cost, and launch schedule.',
          relatedRequirementId: 'REQ-2',
          priority: 'HIGH',
          consequenceIfUnanswered: 'Delivery scope and gateway budget stay unconfirmed.',
          blocksDependentDecision: true,
        },
        {
          id: 'Q-LOW',
          questionText: 'What secondary accent color or sample footer copy should confirmation emails use?',
          reason: 'Minor cosmetic preference not stated in request.',
          relatedRequirementId: '',
          priority: 'LOW',
        },
      ],
    });

    // Step A: Verification + deterministic prioritization
    const analyzed = sanitizeAndVerifyAnalysis(clientRequest, raw);
    const prioritized = prioritizeClarificationQuestions(analyzed);

    expect(prioritized[0].priority).toBe('HIGH');
    expect(prioritized[prioritized.length - 1].priority).toBe('LOW');
    expect(prioritized[0].impactScores).toBeDefined();
    expect((prioritized[0].priorityExplanation || '').length).toBeGreaterThan(10);

    // Deliverables must NEVER start auto-completed
    expect(analyzed.requestedDeliverables.every((d) => !d.completed)).toBe(true);

    // Step B: Resolve contradiction with client confirmation & answer HIGH question
    const timelineConflict = analyzed.contradictions[0];
    expect(timelineConflict).toBeDefined();
    const afterContradiction = resolveContradictionWithClarification(
      { ...analyzed, clarificationQuestions: prioritized },
      {
        contradictionId: timelineConflict.id,
        chosenOption: 'B',
        clarificationText: 'Client approved 8-week launch to align with marketing.',
        resolvedByClient: true,
      },
    );
    expect(afterContradiction.resolvedContradiction.status).toBe('RESOLVED');

    const afterAnswer = answerClarificationQuestion(afterContradiction.analysis, {
      questionId: 'Q-HIGH',
      answerText: 'Defer SMS reminders to Phase 2.',
      answeredByClient: true,
    });
    expect(afterAnswer.answeredQuestion.status).toBe('ANSWERED');
    const stillOpen = afterAnswer.analysis.clarificationQuestions.find((q) => q.id === 'Q-LOW');
    expect(stillOpen?.status ?? 'OPEN').not.toBe('ANSWERED');

    // Step C: Edit project overview + unresolved decisions + toggle 1 of 2 deliverables manually
    const editedAnalysis = {
      ...afterAnswer.analysis,
      projectOverview: {
        ...afterAnswer.analysis.projectOverview,
        summary: 'Customer consultation booking website targeting an 8-week launch.',
      },
      unresolvedDecisions: ['Confirm SMS gateway vendor for Phase 2'],
      requestedDeliverables: afterAnswer.analysis.requestedDeliverables.map((d) =>
        d.id === 'DEL-1' ? { ...d, completed: true, completedAt: '2026-12-01T10:00:00Z' } : d,
      ),
    };

    const savedRecord: AnalysisRecord = {
      analysisId: 'anl_e2e',
      ownerUid: 'usr_audit',
      projectId: SAMPLE_PROJECT.projectId,
      originalClientRequest: clientRequest,
      structuredAnalysis: editedAnalysis,
      internalNotes: 'Keep internal margin estimate private.',
      resolvedQuestionIds: [timelineConflict.id, 'Q-HIGH'],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    };

    // Step D: Render Step 5 UI & verify reload hydration in ProjectBriefsView
    const step5Html = renderToStaticMarkup(
      <BriefWorkflowSteps
        currentStep={5}
        project={SAMPLE_PROJECT}
        analysis={savedRecord}
        draftAnalysis={editedAnalysis}
        onChangeDraftAnalysis={vi.fn()}
        internalNotes={savedRecord.internalNotes || ''}
        onChangeInternalNotes={vi.fn()}
        resolvedIds={savedRecord.resolvedQuestionIds}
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

    expect(step5Html).toContain('Unresolved Decisions (1)');
    expect(step5Html).toContain('EXPLICITLY UNRESOLVED');
    expect(step5Html).toContain('Confirm SMS gateway vendor for Phase 2');
    expect(step5Html).toContain('1 / 2 COMPLETED');

    // Simulate reload via ProjectBriefsView hydration (Step 2 when unapproved, Step 5 when approved)
    const reloadedStep2Html = renderToStaticMarkup(
      <ProjectBriefsView
        ownerUid="usr_audit"
        projects={[SAMPLE_PROJECT]}
        analyses={[savedRecord]}
        scopeVersions={[]}
        initialProjectId={SAMPLE_PROJECT.projectId}
        onRefresh={vi.fn()}
        onCreateNewBrief={vi.fn()}
      />,
    );
    expect(reloadedStep2Html).toContain('Online consultation scheduling workflow');

    const reloadedStep5Html = renderToStaticMarkup(
      <ProjectBriefsView
        ownerUid="usr_audit"
        projects={[SAMPLE_PROJECT]}
        analyses={[savedRecord]}
        scopeVersions={[
          {
            versionId: 'scp_e2e',
            ownerUid: 'usr_audit',
            projectId: SAMPLE_PROJECT.projectId,
            versionNumber: 1,
            approvedScope: [
              {
                id: 'REQ-1',
                title: 'REQ-1: Online consultation scheduling workflow',
                description: 'Online consultation scheduling workflow',
                sourceRequirementId: 'REQ-1',
                evidenceQuotation:
                  'We need a customer booking website where clients schedule consultations.',
              },
            ],
            approvalStatus: 'approved',
            notes: 'Approved by client',
            approvedAt: '2026-12-01T10:30:00Z',
          },
        ]}
        initialProjectId={SAMPLE_PROJECT.projectId}
        onRefresh={vi.fn()}
        onCreateNewBrief={vi.fn()}
      />,
    );
    expect(reloadedStep5Html).toContain(
      'Customer consultation booking website targeting an 8-week launch.',
    );
    expect(reloadedStep5Html).toContain('Confirm SMS gateway vendor for Phase 2');
    expect(reloadedStep5Html).toContain('1 / 2 COMPLETED');

    // Step E: Copy brief & PDF export preserve edits, unresolved decisions, and deliverable checklist states
    const briefText = formatProjectBriefAsText({
      project: SAMPLE_PROJECT,
      analysis: savedRecord,
      approvedScopeVersion: null,
      includeInternalNotes: false,
    });
    expect(briefText).toContain('Customer consultation booking website targeting an 8-week launch.');
    expect(briefText).toContain('[UNRESOLVED DECISION] Confirm SMS gateway vendor for Phase 2');
    expect(briefText).toContain('## 6. Requested Deliverables (1/2 completed)');
    expect(briefText).toContain('- [x] [CONFIRMED] Consultation Booking Portal');
    expect(briefText).toContain('- [ ] [CONDITIONAL] SMS Notification Module');
    expect(briefText).not.toContain('Keep internal margin estimate private.');

    const pdfData = buildProjectBriefPdfExportData({ analysis: savedRecord });
    expect(pdfData.unresolvedDecisions).toEqual(['Confirm SMS gateway vendor for Phase 2']);
  });
});
