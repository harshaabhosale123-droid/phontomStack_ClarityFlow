import { describe, expect, it } from 'vitest';
import {
  answerClarificationQuestion,
  CLARIFICATION_SCORING_MODEL,
  classifyPriorityFromScore,
  computeWeightedImpactScore,
  prioritizeClarificationQuestions,
  sanitizeAndVerifyAnalysis,
  sanitizePartialAiAnalysis,
} from '../src/shared/analysisEngine';
import {
  AnswerClarificationQuestionRequestSchema,
  RawAnalysisSchema,
  type RawAnalysisOutput,
} from '../src/shared/schemas';

function makeRaw(overrides: Partial<RawAnalysisOutput>) {
  return RawAnalysisSchema.parse({
    projectOverview: {
      summary: overrides.projectOverview?.summary ?? 'Client project brief under review.',
      supportingEvidence: overrides.projectOverview?.supportingEvidence ?? '',
    },
    clientObjectives: [],
    requirements: [],
    missingInformation: [],
    contradictions: [],
    requestedDeliverables: [],
    knownConstraints: [],
    unresolvedDecisions: [],
    clarificationQuestions: [],
    ...overrides,
  });
}

describe('Task 3 — Intelligent Impact-Prioritized Clarification Questions', () => {
  it('1. ranks high-scope and high-functionality decisions (payment gateway & user roles) as HIGH priority', () => {
    const source =
      'We need an online marketplace portal where buyers pay online and staff manage permissions.';
    const raw = makeRaw({
      projectOverview: {
        summary: 'Online marketplace with payments and role permissions.',
        supportingEvidence: source,
      },
      requirements: [
        {
          id: 'REQ-1',
          description: 'Online buyer payments',
          classification: 'UNCLEAR',
          evidenceQuotation: 'buyers pay online',
          isConditional: false,
          explanation: 'Payment provider not specified.',
        },
        {
          id: 'REQ-2',
          description: 'Staff role and permission management',
          classification: 'UNCLEAR',
          evidenceQuotation: 'staff manage permissions',
          isConditional: false,
          explanation: 'Exact roles and permissions are unspecified.',
        },
      ],
      clarificationQuestions: [
        {
          id: 'Q-1',
          questionText: 'Which payment gateway should be supported for online buyer checkout?',
          reason: 'Payment gateway choice affects checkout flow, transaction fees, and API integration.',
          relatedRequirementId: 'REQ-1',
          priority: 'LOW', // Intentionally wrong AI priority; backend must re-score accurately
        },
        {
          id: 'Q-2',
          questionText: 'How many user roles and permission levels does the system need?',
          reason: 'Role-based access controls authentication, screens, and admin permissions.',
          relatedRequirementId: 'REQ-2',
          priority: 'MEDIUM',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.clarificationQuestions).toHaveLength(2);

    const paymentQ = verified.clarificationQuestions.find((q) =>
      q.questionText.toLowerCase().includes('payment gateway'),
    )!;
    const rolesQ = verified.clarificationQuestions.find((q) =>
      q.questionText.toLowerCase().includes('user roles'),
    )!;

    expect(paymentQ.priority).toBe('HIGH');
    expect(paymentQ.impactScore).toBeGreaterThanOrEqual(65);
    expect(paymentQ.blocksDependentDecision).toBe(true);
    expect(paymentQ.functionalityImpact).toBe(3);
    expect(paymentQ.budgetImpact).toBe(3);
    expect(paymentQ.dependencyImpact).toBe(3);

    expect(rolesQ.priority).toBe('HIGH');
    expect(rolesQ.impactScore).toBeGreaterThanOrEqual(65);
    expect(rolesQ.blocksDependentDecision).toBe(true);
    expect(rolesQ.scopeImpact).toBe(3);
    expect(rolesQ.functionalityImpact).toBe(3);
  });

  it('2. assigns LOW priority and non-blocking score to purely visual preferences such as brand colours', () => {
    const source = 'We need a responsive five-page business website with a contact form.';
    const raw = makeRaw({
      projectOverview: { summary: 'Five-page website.', supportingEvidence: source },
      clarificationQuestions: [
        {
          id: 'Q-VIS',
          questionText: 'Which colours should the website use?',
          reason: 'Needed to apply brand styling.',
          relatedRequirementId: 'GENERAL',
          priority: 'HIGH', // Intentionally inflated AI label; engine must downgrade to LOW
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.clarificationQuestions).toHaveLength(1);
    const q = verified.clarificationQuestions[0];
    expect(q.priority).toBe('LOW');
    expect(q.impactScore).toBeLessThan(35);
    expect(q.blocksDependentDecision).toBe(false);
    expect(q.scopeImpact).toBe(0);
    expect(q.dependencyImpact).toBe(0);
    expect(q.functionalityImpact).toBe(0);
  });

  it('3. evaluates missing budget dynamically according to actual project complexity context', () => {
    const simpleSource = 'We need a simple five-page brochure website with a contact form.';
    const simpleVerified = sanitizeAndVerifyAnalysis(
      simpleSource,
      makeRaw({
        projectOverview: { summary: 'Brochure site.', supportingEvidence: simpleSource },
        requirements: [
          {
            id: 'REQ-1',
            description: 'Five-page brochure website with contact form',
            classification: 'CONFIRMED',
            evidenceQuotation: simpleSource,
            isConditional: false,
            explanation: 'Explicitly requested.',
          },
        ],
        missingInformation: [
          {
            category: 'Budget',
            description: 'No project budget specified',
            whyItMatters: 'Needed to confirm scope alignment.',
          },
        ],
      }),
    );

    const complexSource =
      'We need a multi-region booking portal with payment integration, ERP sync, CRM webhooks, and role-based dashboards.';
    const complexVerified = sanitizeAndVerifyAnalysis(
      complexSource,
      makeRaw({
        projectOverview: { summary: 'Complex portal.', supportingEvidence: complexSource },
        requirements: [
          {
            id: 'REQ-1',
            description: 'Multi-region booking portal with payment integration',
            classification: 'CONFIRMED',
            evidenceQuotation: complexSource,
            isConditional: false,
            explanation: 'Explicitly requested.',
          },
        ],
        missingInformation: [
          {
            category: 'Budget',
            description: 'No project budget specified',
            whyItMatters: 'Needed to scope paid integrations and architecture.',
          },
        ],
      }),
    );

    const simpleBudgetQ = simpleVerified.clarificationQuestions[0];
    const complexBudgetQ = complexVerified.clarificationQuestions[0];

    expect(simpleBudgetQ.budgetImpact).toBe(3);
    expect(complexBudgetQ.budgetImpact).toBe(3);
    expect(complexBudgetQ.impactScore!).toBeGreaterThan(simpleBudgetQ.impactScore!);
    expect(simpleBudgetQ.priority).toBe('MEDIUM');
    expect(complexBudgetQ.priority).toBe('HIGH');
    expect(complexBudgetQ.blocksDependentDecision).toBe(true);
  });

  it('4. evaluates unclear delivery deadline with high timelineImpact and ranks above visual preferences', () => {
    const source = 'We need a SaaS booking dashboard with payments and API sync, launched soon.';
    const raw = makeRaw({
      projectOverview: { summary: 'SaaS booking dashboard.', supportingEvidence: source },
      clarificationQuestions: [
        {
          id: 'Q-COLOR',
          questionText: 'Which colours should the website use?',
          reason: 'Brand styling.',
          relatedRequirementId: 'GENERAL',
          priority: 'HIGH',
        },
        {
          id: 'Q-TIME',
          questionText: 'What is the expected delivery deadline for the initial launch?',
          reason: 'Timeline is vague ("launched soon").',
          relatedRequirementId: 'GENERAL',
          priority: 'LOW',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.clarificationQuestions).toHaveLength(2);
    expect(verified.clarificationQuestions[0].id).toBe('Q-TIME');
    expect(verified.clarificationQuestions[0].timelineImpact).toBe(3);
    expect(verified.clarificationQuestions[0].priority).toBe('HIGH');
    expect(verified.clarificationQuestions[1].id).toBe('Q-COLOR');
    expect(verified.clarificationQuestions[1].priority).toBe('LOW');
  });

  it('5. elevates external database or third-party integration dependencies to dependencyImpact=3 and blocksDependentDecision=true', () => {
    const source = 'We need a customer portal connected to our existing company system.';
    const raw = makeRaw({
      projectOverview: { summary: 'Customer portal.', supportingEvidence: source },
      requirements: [
        {
          id: 'REQ-1',
          description: 'Connect portal to existing company database',
          classification: 'UNCLEAR',
          evidenceQuotation: 'connected to our existing company system',
          isConditional: false,
          explanation: 'Database schema and APIs unspecified.',
        },
      ],
      clarificationQuestions: [
        {
          id: 'Q-DB',
          questionText: 'Should this connect to an existing database or external API, and what access is available?',
          reason: 'External data connectivity dictates backend architecture.',
          relatedRequirementId: 'REQ-1',
          priority: 'LOW',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    const q = verified.clarificationQuestions[0];
    expect(q.dependencyImpact).toBe(3);
    expect(q.blocksDependentDecision).toBe(true);
    expect(q.priority).toBe('HIGH');
  });

  it('6. integrates unresolved Task 2 contradictions into HIGH-priority questions without altering or resolving statements', () => {
    const source =
      'The website must support online payments. Do not include online payments in this project.';
    const verified = sanitizeAndVerifyAnalysis(source, makeRaw({}));

    expect(verified.contradictions).toHaveLength(1);
    expect(verified.contradictions[0].status).toBe('OPEN');
    expect(verified.contradictions[0].resolution).toBeNull();
    expect(verified.contradictions[0].firstEvidenceQuotation).toBe(
      'The website must support online payments.',
    );
    expect(verified.contradictions[0].secondEvidenceQuotation).toBe(
      'Do not include online payments in this project.',
    );

    const conflictQ = verified.clarificationQuestions.find(
      (q) => q.relatedContradictionId === verified.contradictions[0].id,
    );
    expect(conflictQ).toBeDefined();
    expect(conflictQ!.priority).toBe('HIGH');
    expect(conflictQ!.blocksDependentDecision).toBe(true);
    expect(conflictQ!.originalEvidence).toContain('The website must support online payments.');
    expect(conflictQ!.originalEvidence).toContain('Do not include online payments in this project.');
  });

  it('7. suppresses unnecessary questions about already explicitly confirmed and verified facts', () => {
    const source =
      'We need a responsive website where customers can book appointments. Budget is $8,000 and delivery timeline is 4 weeks.';
    const raw = makeRaw({
      projectOverview: { summary: 'Booking site.', supportingEvidence: source },
      requirements: [
        {
          id: 'REQ-1',
          description: 'Customers can book appointments on a responsive website',
          classification: 'CONFIRMED',
          evidenceQuotation: 'We need a responsive website where customers can book appointments.',
          isConditional: false,
          explanation: 'Explicitly stated.',
        },
      ],
      knownConstraints: [
        {
          text: 'Approved budget is $8,000',
          supportingEvidence: 'Budget is $8,000',
        },
        {
          text: 'Delivery timeline is 4 weeks',
          supportingEvidence: 'delivery timeline is 4 weeks.',
        },
      ],
      clarificationQuestions: [
        {
          id: 'Q-REDUNDANT-REQ',
          questionText: 'Should customers be able to book appointments on a responsive website?',
          reason: 'Redundant check on already confirmed requirement.',
          relatedRequirementId: 'REQ-1',
          priority: 'HIGH',
        },
        {
          id: 'Q-REDUNDANT-BUDGET',
          questionText: 'What is your approved budget range?',
          reason: 'Already confirmed in source brief.',
          relatedRequirementId: 'GENERAL',
          priority: 'HIGH',
        },
        {
          id: 'Q-REDUNDANT-TIME',
          questionText: 'What is the target delivery timeline in weeks?',
          reason: 'Already confirmed in source brief.',
          relatedRequirementId: 'GENERAL',
          priority: 'MEDIUM',
        },
        {
          id: 'Q-GENUINE',
          questionText: 'Which appointment durations and staff availability rules should be supported?',
          reason: 'Specific scheduling rules were not specified.',
          relatedRequirementId: 'GENERAL',
          priority: 'MEDIUM',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.clarificationQuestions).toHaveLength(1);
    expect(verified.clarificationQuestions[0].id).toBe('Q-GENUINE');
  });

  it('8. preserves uncertainty without falsely citing verified evidence when Task 1 flags an unsupported AI claim', () => {
    const source = 'We need a website where customers can book appointments.';
    const raw = makeRaw({
      projectOverview: { summary: 'Appointment booking site.', supportingEvidence: source },
      requirements: [
        {
          id: 'REQ-UNVERIFIED',
          description: 'Customer loyalty programme and online payments',
          classification: 'CONFIRMED', // Hallucinated CONFIRMED without exact quote
          evidenceQuotation: 'Client confirmed loyalty programme and payments.',
          isConditional: false,
          explanation: 'AI hallucinated quote.',
        },
      ],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.requirements[0].evidenceVerified).toBe(false);
    expect(verified.requirements[0].classification).toBe('UNCLEAR');

    expect(verified.clarificationQuestions.length).toBeGreaterThanOrEqual(1);
    const unverifiedQ = verified.clarificationQuestions.find((q) =>
      q.relatedRequirementIds?.includes('REQ-UNVERIFIED'),
    );
    expect(unverifiedQ).toBeDefined();
    expect(unverifiedQ!.originalEvidence).toBeNull();
    expect(unverifiedQ!.status).toBe('OPEN');
  });

  it('9. consolidates duplicate/overlapping questions while preserving traceability to all affected requirements', () => {
    const source = 'We need checkout billing and refund support for online orders.';
    const raw = makeRaw({
      projectOverview: { summary: 'Order checkout.', supportingEvidence: source },
      requirements: [
        {
          id: 'REQ-1',
          description: 'Online checkout billing',
          classification: 'UNCLEAR',
          evidenceQuotation: 'checkout billing',
          isConditional: false,
          explanation: 'Provider unclear.',
        },
        {
          id: 'REQ-2',
          description: 'Order refund processing',
          classification: 'UNCLEAR',
          evidenceQuotation: 'refund support',
          isConditional: false,
          explanation: 'Refund payment flow unclear.',
        },
      ],
      clarificationQuestions: [
        {
          id: 'Q-1',
          questionText: 'Which payment gateway should handle checkout billing?',
          reason: 'Determines billing API.',
          relatedRequirementId: 'REQ-1',
          priority: 'HIGH',
        },
        {
          id: 'Q-2',
          questionText: 'Which payment gateway should process online order refunds?',
          reason: 'Determines refund webhook and gateway API setup.',
          relatedRequirementId: 'REQ-2',
          priority: 'HIGH',
        },
        {
          id: 'Q-3',
          questionText: 'Which colours should the website use?',
          reason: 'Visual styling.',
          relatedRequirementId: 'GENERAL',
          priority: 'LOW',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.clarificationQuestions).toHaveLength(2);

    const mergedPayment = verified.clarificationQuestions[0];
    expect(mergedPayment.relatedRequirementIds).toContain('REQ-1');
    expect(mergedPayment.relatedRequirementIds).toContain('REQ-2');
    expect(mergedPayment.consolidatedFromIds).toContain('Q-2');
    expect(verified.clarificationQuestions[1].id).toBe('Q-3');
  });

  it('10. guarantees deterministic priority ordering regardless of input question order', () => {
    const source = 'We need an online store with checkout, deadline clarification, and brand theme.';
    const qPayment = {
      id: 'Q-PAY',
      questionText: 'Which payment gateway should be integrated for checkout?',
      reason: 'Core checkout dependency.',
      relatedRequirementId: 'GENERAL',
      priority: 'LOW' as const,
    };
    const qTime = {
      id: 'Q-TIME',
      questionText: 'What is the target launch deadline for the store?',
      reason: 'Establishes delivery dates.',
      relatedRequirementId: 'GENERAL',
      priority: 'LOW' as const,
    };
    const qColor = {
      id: 'Q-COL',
      questionText: 'Which colours should the website use?',
      reason: 'Theme colors.',
      relatedRequirementId: 'GENERAL',
      priority: 'HIGH' as const,
    };

    const orderA = sanitizeAndVerifyAnalysis(
      source,
      makeRaw({ clarificationQuestions: [qColor, qTime, qPayment] }),
    );
    const orderB = sanitizeAndVerifyAnalysis(
      source,
      makeRaw({ clarificationQuestions: [qPayment, qColor, qTime] }),
    );

    expect(orderA.clarificationQuestions.map((q) => q.id)).toEqual(['Q-PAY', 'Q-TIME', 'Q-COL']);
    expect(orderB.clarificationQuestions.map((q) => q.id)).toEqual(['Q-PAY', 'Q-TIME', 'Q-COL']);
    expect(orderA.clarificationQuestions.map((q) => q.impactScore)).toEqual(
      orderB.clarificationQuestions.map((q) => q.impactScore),
    );
  });

  it('11. populates complete explainable impact metadata, consequenceIfUnanswered, and OPEN status on every question', () => {
    const source = 'Need an external API sync portal with user roles and a custom theme.';
    const raw = makeRaw({
      projectOverview: { summary: 'API portal.', supportingEvidence: source },
      clarificationQuestions: [
        {
          id: 'Q-1',
          questionText: 'How many user roles and permissions are required?',
          reason: 'Defines access boundaries.',
          relatedRequirementId: 'GENERAL',
          priority: 'MEDIUM',
        },
        {
          id: 'Q-2',
          questionText: 'Which external API endpoints need to be synchronized?',
          reason: 'Controls integration architecture.',
          relatedRequirementId: 'GENERAL',
          priority: 'MEDIUM',
        },
        {
          id: 'Q-3',
          questionText: 'Which theme colours do you prefer?',
          reason: 'Visual preference.',
          relatedRequirementId: 'GENERAL',
          priority: 'MEDIUM',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.prioritizationModel).toEqual(CLARIFICATION_SCORING_MODEL);

    for (const q of verified.clarificationQuestions) {
      expect(q.status).toBe('OPEN');
      expect(typeof q.priorityExplanation).toBe('string');
      expect(q.priorityExplanation!.trim().length).toBeGreaterThan(15);
      expect(typeof q.consequenceIfUnanswered).toBe('string');
      expect(q.consequenceIfUnanswered!.trim().length).toBeGreaterThan(10);
      expect(typeof q.blocksDependentDecision).toBe('boolean');
      expect(q.impactScores).toBeDefined();
      for (const dim of [
        q.scopeImpact,
        q.budgetImpact,
        q.timelineImpact,
        q.functionalityImpact,
        q.dependencyImpact,
      ]) {
        expect(dim).toBeGreaterThanOrEqual(0);
        expect(dim).toBeLessThanOrEqual(3);
      }
      expect(q.impactScore).toBe(computeWeightedImpactScore(q.impactScores!));
      expect(q.priority).toBe(classifyPriorityFromScore(q.impactScore!));
    }
  });

  it('12. safely handles missing/malformed AI fields and strips vague filler questions without crashing', () => {
    const source = 'Need a client intake portal with CRM integration.';
    const malformedPayload = {
      projectOverview: null,
      clientObjectives: 'invalid-not-an-array',
      requirements: [
        {
          id: 'REQ-1',
          description: 'CRM integration',
          classification: 'INVALID_CLASS',
          evidenceQuotation: 'CRM integration',
        },
      ],
      missingInformation: [
        { category: 'Timeline', description: 'Launch date omitted' },
      ],
      contradictions: null,
      requestedDeliverables: undefined,
      knownConstraints: null,
      unresolvedDecisions: null,
      clarificationQuestions: [
        {
          id: 'Q-VAGUE',
          questionText: 'Can you explain more about the project?',
          priority: 'CRITICAL_UNKNOWN',
        },
        {
          id: 'Q-REAL',
          questionText: 'Which CRM system should the portal integrate with?',
          priority: 'BAD_PRIORITY',
        },
      ],
    };

    const recovered = sanitizePartialAiAnalysis(source, malformedPayload);
    expect(recovered.clarificationQuestions.some((q) => q.id === 'Q-VAGUE')).toBe(false);
    expect(recovered.clarificationQuestions.some((q) => q.id === 'Q-REAL')).toBe(true);
    const crmQ = recovered.clarificationQuestions.find((q) => q.id === 'Q-REAL')!;
    expect(crmQ.priority).toBe('HIGH');
    expect(crmQ.dependencyImpact).toBe(3);

    // Direct prioritizeClarificationQuestions handles empty context conservatively without throwing
    const sparse = prioritizeClarificationQuestions({
      ...recovered,
      sourceText: '',
      requirements: [],
      missingInformation: [],
      contradictions: [],
      clarificationQuestions: [
        {
          id: 'Q-SPARSE',
          questionText: 'Does the workflow require regional compliance sign-off?',
          reason: 'Clarifies compliance scope.',
          relatedRequirementId: 'GENERAL',
          priority: 'HIGH',
        },
      ],
    });
    expect(sparse).toHaveLength(1);
    expect(sparse[0].impactScore).toBeLessThan(65);
  });

  it('13. updates question status to ANSWERED while preserving original question, evidence, and impact breakdown', () => {
    const source = 'We need an online booking website with payments and brand styling.';
    const verified = sanitizeAndVerifyAnalysis(
      source,
      makeRaw({
        projectOverview: { summary: 'Booking site.', supportingEvidence: source },
        clarificationQuestions: [
          {
            id: 'Q-1',
            questionText: 'Which payment gateway should be integrated?',
            reason: 'Required for checkout.',
            relatedRequirementId: 'GENERAL',
            priority: 'HIGH',
          },
          {
            id: 'Q-2',
            questionText: 'Which colours should the website use?',
            reason: 'Visual styling.',
            relatedRequirementId: 'GENERAL',
            priority: 'LOW',
          },
        ],
      }),
    );

    const target = verified.clarificationQuestions[0];
    expect(() =>
      answerClarificationQuestion(verified, {
        questionId: target.id,
        answerText: '   ',
      }),
    ).toThrow(/non-empty answer/i);

    expect(
      AnswerClarificationQuestionRequestSchema.safeParse({
        questionId: target.id,
        answerText: '',
        answeredByClient: true,
        analysis: verified,
      }).success,
    ).toBe(false);

    const { analysis: updated, answeredQuestion } = answerClarificationQuestion(verified, {
      questionId: target.id,
      answerText: 'Use Stripe Checkout for USD and INR payments.',
      answeredByClient: true,
    });

    expect(answeredQuestion.status).toBe('ANSWERED');
    expect(answeredQuestion.clientAnswer).toBe('Use Stripe Checkout for USD and INR payments.');
    expect(typeof answeredQuestion.answeredAt).toBe('string');
    expect(answeredQuestion.questionText).toBe(target.questionText);
    expect(answeredQuestion.impactScore).toBe(target.impactScore);
    expect(answeredQuestion.impactScores).toEqual(target.impactScores);
    expect(updated.clarificationQuestions[0].status).toBe('ANSWERED');
    expect(updated.clarificationQuestions[1].status).toBe('OPEN');
  });

  it('14. keeps scoring formula weights summing to 100 and priority classification strictly aligned with thresholds', () => {
    const { weights, thresholds } = CLARIFICATION_SCORING_MODEL;
    const totalWeight =
      weights.scopeImpact +
      weights.budgetImpact +
      weights.timelineImpact +
      weights.functionalityImpact +
      weights.dependencyImpact;
    expect(totalWeight).toBe(100);
    expect(thresholds.highMinScore).toBe(65);
    expect(thresholds.mediumMinScore).toBe(35);

    expect(
      computeWeightedImpactScore({
        scopeImpact: 3,
        budgetImpact: 3,
        timelineImpact: 3,
        functionalityImpact: 3,
        dependencyImpact: 3,
      }),
    ).toBe(100);
    expect(
      computeWeightedImpactScore({
        scopeImpact: 0,
        budgetImpact: 0,
        timelineImpact: 0,
        functionalityImpact: 0,
        dependencyImpact: 0,
      }),
    ).toBe(0);
    expect(classifyPriorityFromScore(65)).toBe('HIGH');
    expect(classifyPriorityFromScore(64)).toBe('MEDIUM');
    expect(classifyPriorityFromScore(35)).toBe('MEDIUM');
    expect(classifyPriorityFromScore(34)).toBe('LOW');
  });
});
