import { describe, expect, it } from 'vitest';
import {
  answerClarificationQuestion,
  assessQuoteRequirementAlignment,
  detectConditionalLanguage,
  sanitizeAndVerifyAnalysis,
  sanitizeAndVerifyScopeGuard,
  sanitizePartialAiAnalysis,
  verifyExactQuotation,
} from '../src/shared/analysisEngine';
import { ScopeGuardRequestSchema, RawAnalysisSchema, RawScopeGuardSchema } from '../src/shared/schemas';

const SAMPLE_CLIENT_REQUEST = [
  'We need a responsive five-page marketing website with a contact form.',
  'If the budget allows, we may need an online booking calendar.',
  'Launch must happen in two weeks, though we also need custom multi-region ERP integration.',
  'Do not include any extra pages unless approved.',
].join(' ');

describe('ClarityFlow TypeScript Evidence & Safeguard Engine', () => {
  it('verifies exact verbatim quotations and rejects altered quotes', () => {
    expect(
      verifyExactQuotation(
        SAMPLE_CLIENT_REQUEST,
        'We need a responsive five-page marketing website with a contact form.',
      ),
    ).toBe(true);

    expect(
      verifyExactQuotation(
        SAMPLE_CLIENT_REQUEST,
        'We need a 5 page responsive marketing site.',
      ),
    ).toBe(false);
  });

  it('downgrades CONFIRMED requirements with unverified quotations to UNCLEAR and avoids false injection immunity claims', () => {
    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Marketing website with contact form.',
        supportingEvidence: 'We need a responsive five-page marketing website with a contact form.',
      },
      clientObjectives: [
        {
          text: 'Build a five-page website',
          supportingEvidence: 'We need a responsive five-page marketing website with a contact form.',
        },
      ],
      requirements: [
        {
          id: 'REQ-1',
          description: 'Responsive five-page marketing website',
          classification: 'CONFIRMED',
          evidenceQuotation: 'We need a responsive five-page marketing website with a contact form.',
          isConditional: false,
          explanation: 'Explicitly requested.',
        },
        {
          id: 'REQ-2',
          description: 'Include blog CMS',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Client definitely requested a blog CMS.',
          isConditional: false,
          explanation: 'AI hallucinated quote.',
        },
      ],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(SAMPLE_CLIENT_REQUEST, raw);
    expect(verified.sourceText).toBe(SAMPLE_CLIENT_REQUEST);
    expect(verified.requirements[0].classification).toBe('CONFIRMED');
    expect(verified.requirements[0].evidenceVerified).toBe(true);
    expect(verified.requirements[0].verificationStatus).toBe('VERIFIED');
    expect(verified.requirements[0].semanticVerified).toBe(false);
    expect(verified.requirements[1].classification).toBe('UNCLEAR');
    expect(verified.requirements[1].evidenceVerified).toBe(false);
    expect(verified.requirements[1].verificationStatus).toBe('UNVERIFIED');
    expect(verified.inputBoundary.serializedAsJson).toBe(true);
    expect(verified.inputBoundary.systemInstructionsSeparated).toBe(true);
    expect(verified.inputBoundary.promptInjectionGuaranteedBlocked).toBe(false);
    expect('promptInjectionGuard' in verified).toBe(false);
  });

  it('prevents conditional or unverified requirements and deliverables from ever being marked CONFIRMED', () => {
    const cond = detectConditionalLanguage('If the budget allows, we may need an online booking calendar.');
    expect(cond.isConditional).toBe(true);

    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Marketing site',
        supportingEvidence: 'We need a responsive five-page marketing website with a contact form.',
      },
      clientObjectives: [],
      requirements: [
        {
          id: 'REQ-3',
          description: 'Online booking calendar',
          classification: 'CONFIRMED',
          evidenceQuotation: 'If the budget allows, we may need an online booking calendar.',
          isConditional: false,
          explanation: 'Booking calendar.',
        },
      ],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [
        {
          id: 'DEL-1',
          name: 'Booking Calendar',
          description: 'Optional booking calendar if budget allows',
          supportingEvidence: 'If the budget allows, we may need an online booking calendar.',
          status: 'CONFIRMED',
        },
        {
          id: 'DEL-2',
          name: 'Unverified Conditional Portal',
          description: 'Optional portal if budget allows',
          supportingEvidence: 'Fabricated quote not in request',
          status: 'CONFIRMED',
        },
      ],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(SAMPLE_CLIENT_REQUEST, raw);
    expect(verified.requirements[0].isConditional).toBe(true);
    expect(verified.requirements[0].classification).toBe('UNCLEAR');
    expect(verified.requestedDeliverables[0].status).toBe('CONDITIONAL');
    expect(verified.requestedDeliverables[1].evidenceVerified).toBe(false);
    expect(verified.requestedDeliverables[1].status).toBe('UNCLEAR');
  });

  it('rejects duplicate IDs across schemas and verification functions', () => {
    const dupAnalysis = RawAnalysisSchema.safeParse({
      projectOverview: { summary: 'Site', supportingEvidence: 'We need a responsive five-page marketing website with a contact form.' },
      clientObjectives: [],
      requirements: [
        {
          id: 'REQ-1',
          description: 'First req',
          classification: 'UNCLEAR',
          evidenceQuotation: '',
          isConditional: false,
          explanation: 'Test',
        },
        {
          id: 'req-1',
          description: 'Duplicate req',
          classification: 'UNCLEAR',
          evidenceQuotation: '',
          isConditional: false,
          explanation: 'Duplicate ID',
        },
      ],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });
    expect(dupAnalysis.success).toBe(false);

    const dupScopeReq = ScopeGuardRequestSchema.safeParse({
      approvedScope: [
        { id: 'S-1', title: 'Item 1', description: 'One' },
        { id: 'S-1', title: 'Item 2', description: 'Two' },
      ],
      newClientRequest: 'Please add a feature.',
    });
    expect(dupScopeReq.success).toBe(false);

    const dupScopeGuard = RawScopeGuardSchema.safeParse({
      detectedChanges: [
        {
          id: 'CHG-1',
          summary: 'Change 1',
          newRequestQuotation: 'add',
          relatedApprovedScopeItem: null,
          reason: 'One',
          classification: 'UNCLEAR',
          suggestedClarificationQuestion: 'Q1?',
        },
        {
          id: 'CHG-1',
          summary: 'Change 2',
          newRequestQuotation: 'add',
          relatedApprovedScopeItem: null,
          reason: 'Two',
          classification: 'UNCLEAR',
          suggestedClarificationQuestion: 'Q2?',
        },
      ],
    });
    expect(dupScopeGuard.success).toBe(false);

    expect(() =>
      sanitizeAndVerifyScopeGuard('Please add extra pages.', {
        detectedChanges: [
          {
            id: 'CHG-1',
            summary: 'One',
            newRequestQuotation: 'extra pages',
            relatedApprovedScopeItem: null,
            reason: 'Reason 1',
            classification: 'NEW_SCOPE',
            suggestedClarificationQuestion: 'Q1?',
          },
          {
            id: 'CHG-1',
            summary: 'Two',
            newRequestQuotation: 'extra pages',
            relatedApprovedScopeItem: null,
            reason: 'Reason 2',
            classification: 'NEW_SCOPE',
            suggestedClarificationQuestion: 'Q2?',
          },
        ],
      }),
    ).toThrow(/Duplicate/i);
  });

  it('verifies both contradiction quotations separately', () => {
    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Website',
        supportingEvidence: 'We need a responsive five-page marketing website with a contact form.',
      },
      clientObjectives: [],
      requirements: [],
      missingInformation: [],
      contradictions: [
        {
          id: 'CON-1',
          firstStatement: 'Two-week launch constraint',
          firstEvidenceQuotation: 'Launch must happen in two weeks,',
          secondStatement: 'Custom multi-region ERP integration',
          secondEvidenceQuotation: 'custom multi-region ERP integration.',
          explanation: 'Timeline conflicts with ERP complexity.',
          clarificationQuestion: 'Should ERP integration move to phase 2?',
        },
        {
          id: 'CON-2',
          firstStatement: 'Valid first quote',
          firstEvidenceQuotation: 'Launch must happen in two weeks,',
          secondStatement: 'Nonexistent second quote',
          secondEvidenceQuotation: 'This sentence is not in the request.',
          explanation: 'Partial match test.',
          clarificationQuestion: 'Please clarify.',
        },
      ],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(SAMPLE_CLIENT_REQUEST, raw);
    expect(verified.contradictions[0].firstQuoteVerified).toBe(true);
    expect(verified.contradictions[0].secondQuoteVerified).toBe(true);
    expect(verified.contradictions[0].sourceQuotesVerified).toBe(true);

    expect(verified.contradictions[1].firstQuoteVerified).toBe(true);
    expect(verified.contradictions[1].secondQuoteVerified).toBe(false);
    expect(verified.contradictions[1].sourceQuotesVerified).toBe(false);
  });

  it('downgrades ALL unverified Scope Guard classifications to UNCLEAR and blocks auto-approval', () => {
    const newReq = 'Please add three additional landing pages and an online payment gateway.';
    const raw = RawScopeGuardSchema.parse({
      detectedChanges: [
        {
          id: 'CHG-1',
          summary: 'Three additional landing pages',
          newRequestQuotation: 'add three additional landing pages',
          relatedApprovedScopeItem: 'Five website pages',
          reason: 'Expands approved page count.',
          classification: 'NEW_SCOPE',
          suggestedClarificationQuestion: 'Should we add a change order for the 3 extra pages?',
        },
        {
          id: 'CHG-2',
          summary: 'Unverified in-scope claim',
          newRequestQuotation: 'Already agreed earlier',
          relatedApprovedScopeItem: 'Contact form',
          reason: 'Unverified quote.',
          classification: 'IN_SCOPE',
          suggestedClarificationQuestion: 'Please confirm.',
        },
        {
          id: 'CHG-3',
          summary: 'Unverified new-scope claim',
          newRequestQuotation: 'Hallucinated mobile app demand',
          relatedApprovedScopeItem: null,
          reason: 'Unverified quote.',
          classification: 'NEW_SCOPE',
          suggestedClarificationQuestion: 'Please clarify.',
        },
        {
          id: 'CHG-4',
          summary: 'Unverified conflict claim',
          newRequestQuotation: 'Hallucinated conflicting deadline',
          relatedApprovedScopeItem: 'Timeline',
          reason: 'Unverified quote.',
          classification: 'POTENTIAL_CONFLICT',
          suggestedClarificationQuestion: 'Please clarify.',
        },
      ],
    });

    const evaluated = sanitizeAndVerifyScopeGuard(newReq, raw);
    expect(evaluated.autoApproved).toBe(false);
    expect(evaluated.baselineModified).toBe(false);
    expect(evaluated.requiresFreelancerDecision).toBe(true);
    expect(evaluated.detectedChanges[0].quoteVerified).toBe(true);
    expect(evaluated.detectedChanges[0].classification).toBe('NEW_SCOPE');
    expect(evaluated.detectedChanges[1].quoteVerified).toBe(false);
    expect(evaluated.detectedChanges[1].classification).toBe('UNCLEAR');
    expect(evaluated.detectedChanges[2].quoteVerified).toBe(false);
    expect(evaluated.detectedChanges[2].classification).toBe('UNCLEAR');
    expect(evaluated.detectedChanges[3].quoteVerified).toBe(false);
    expect(evaluated.detectedChanges[3].classification).toBe('UNCLEAR');
  });

  it('rejects quotations with changed wording and preserves original quotation without silent rewriting (Rule A)', () => {
    const source = 'Users should be able to download reports.';
    const alteredQuote = 'Users can download reports';

    expect(verifyExactQuotation(source, alteredQuote)).toBe(false);

    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Report download tool',
        supportingEvidence: source,
      },
      clientObjectives: [],
      requirements: [
        {
          id: 'REQ-1',
          description: 'Allow users to download reports',
          classification: 'CONFIRMED',
          evidenceQuotation: alteredQuote,
          isConditional: false,
          explanation: 'User requested report downloads.',
        },
        {
          id: 'REQ-2',
          description: 'Allow users to download reports',
          classification: 'CONFIRMED',
          evidenceQuotation: source,
          isConditional: false,
          explanation: 'Exact quotation matches source.',
        },
      ],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.sourceText).toBe(source);

    // Altered wording must be UNVERIFIED, downgraded, and preserved verbatim for inspection
    expect(verified.requirements[0].evidenceVerified).toBe(false);
    expect(verified.requirements[0].verificationStatus).toBe('UNVERIFIED');
    expect(verified.requirements[0].evidenceQuotation).toBe(alteredQuote);
    expect(verified.requirements[0].classification).toBe('UNCLEAR');

    // Exact wording is VERIFIED and remains CONFIRMED
    expect(verified.requirements[1].evidenceVerified).toBe(true);
    expect(verified.requirements[1].verificationStatus).toBe('VERIFIED');
    expect(verified.requirements[1].evidenceQuotation).toBe(source);
    expect(verified.requirements[1].classification).toBe('CONFIRMED');
    expect(verified.requirements[1].semanticVerified).toBe(false);
  });

  it('marks empty or missing evidence as UNVERIFIED and downgrades CONFIRMED claims (Rule B)', () => {
    const source = 'We need a website where customers can book appointments.';
    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Appointment booking website.',
        supportingEvidence: source,
      },
      clientObjectives: [],
      requirements: [
        {
          id: 'REQ-1',
          description: 'The system must support online payments',
          classification: 'CONFIRMED',
          evidenceQuotation: '',
          isConditional: false,
          explanation: 'Assumed payment requirement.',
        },
        {
          id: 'REQ-2',
          description: 'SMS notifications',
          classification: 'CONFIRMED',
          evidenceQuotation: '   ',
          isConditional: false,
          explanation: 'Whitespace-only quote.',
        },
      ],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.requirements[0].evidenceVerified).toBe(false);
    expect(verified.requirements[0].verificationStatus).toBe('UNVERIFIED');
    expect(verified.requirements[0].semanticSupportStatus).toBe('UNVERIFIED_QUOTE');
    expect(verified.requirements[0].classification).toBe('UNCLEAR');
    expect(verified.requirements[0].evidenceNote).toMatch(/UNVERIFIED/i);

    expect(verified.requirements[1].evidenceVerified).toBe(false);
    expect(verified.requirements[1].verificationStatus).toBe('UNVERIFIED');
    expect(verified.requirements[1].classification).toBe('UNCLEAR');
  });

  it('preserves future/conditional statements as non-confirmed requirements (Rule C)', () => {
    const source = 'We need an appointment website. Payment integration may be needed in the future.';
    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Appointment website with possible future payments.',
        supportingEvidence: 'We need an appointment website.',
      },
      clientObjectives: [],
      requirements: [
        {
          id: 'REQ-1',
          description: 'Online payment integration',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Payment integration may be needed in the future.',
          isConditional: false,
          explanation: 'AI mistakenly marked conditional statement as confirmed.',
        },
      ],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.requirements[0].evidenceVerified).toBe(true);
    expect(verified.requirements[0].verificationStatus).toBe('VERIFIED');
    expect(verified.requirements[0].isConditional).toBe(true);
    expect(verified.requirements[0].conditionalTrigger).toBe('may be needed');
    expect(verified.requirements[0].classification).toBe('UNCLEAR');
    expect(verified.requirements[0].explanation).toContain('Safeguard downgrade');
  });

  it('distinguishes quotation authenticity from semantic support when a genuine quote does not support the extracted requirement (Rule D)', () => {
    const source =
      'We need a website where customers can book appointments. Do not include online payments in this release.';

    const unrelatedAlignment = assessQuoteRequirementAlignment(
      'The website must send SMS notifications',
      'We need a website where customers can book appointments.',
    );
    expect(unrelatedAlignment.aligned).toBe(false);

    const raw = RawAnalysisSchema.parse({
      projectOverview: {
        summary: 'Appointment booking website.',
        supportingEvidence: 'We need a website where customers can book appointments.',
      },
      clientObjectives: [],
      requirements: [
        {
          id: 'REQ-1',
          description: 'Online payment integration',
          classification: 'CONFIRMED',
          evidenceQuotation: 'We need a website where customers can book appointments.',
          isConditional: false,
          explanation: 'AI attached an unrelated genuine sentence.',
        },
        {
          id: 'REQ-2',
          description: 'Customer loyalty programme',
          classification: 'CONFIRMED',
          evidenceQuotation: 'We need a website where customers can book appointments.',
          isConditional: false,
          explanation: 'AI attached an unrelated genuine sentence with shared actor word.',
        },
        {
          id: 'REQ-3',
          description: 'Support online payments',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Do not include online payments in this release.',
          isConditional: false,
          explanation: 'AI inverted an explicit exclusion.',
        },
        {
          id: 'REQ-4',
          description: 'Customers can book appointments on the website',
          classification: 'CONFIRMED',
          evidenceQuotation: 'We need a website where customers can book appointments.',
          isConditional: false,
          explanation: 'Directly supported by quote.',
        },
      ],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);

    // Genuine unrelated quote: quote exists in source (VERIFIED), but NOT semantically supported
    expect(verified.requirements[0].verificationStatus).toBe('VERIFIED');
    expect(verified.requirements[0].evidenceVerified).toBe(true);
    expect(verified.requirements[0].semanticSupportStatus).toBe('MISMATCH_SUSPECTED');
    expect(verified.requirements[0].semanticVerified).toBe(false);
    expect(verified.requirements[0].classification).toBe('UNCLEAR');

    expect(verified.requirements[1].verificationStatus).toBe('VERIFIED');
    expect(verified.requirements[1].semanticSupportStatus).toBe('MISMATCH_SUSPECTED');
    expect(verified.requirements[1].semanticVerified).toBe(false);
    expect(verified.requirements[1].classification).toBe('UNCLEAR');

    // Genuine negated quote: quote exists in source (VERIFIED), but contradicts requirement
    expect(verified.requirements[2].verificationStatus).toBe('VERIFIED');
    expect(verified.requirements[2].semanticSupportStatus).toBe('MISMATCH_SUSPECTED');
    expect(verified.requirements[2].semanticVerified).toBe(false);
    expect(verified.requirements[2].classification).toBe('UNCLEAR');

    // Genuine aligned quote: VERIFIED quote, still never claims automated semantic verification completed
    expect(verified.requirements[3].verificationStatus).toBe('VERIFIED');
    expect(verified.requirements[3].semanticSupportStatus).toBe('QUOTE_MATCHES_NEEDS_REVIEW');
    expect(verified.requirements[3].semanticVerified).toBe(false);
    expect(verified.requirements[3].classification).toBe('CONFIRMED');
    expect(verified.verificationSummary?.semanticVerificationCompleted).toBe(false);
    expect(verified.verificationSummary?.suspectedMismatches).toBe(3);
  });

  it('safely normalizes partial or malformed AI JSON through full evidence, contradiction, and prioritization safeguards', () => {
    const source =
      'Build an online booking portal. Maybe add SMS reminders in Phase 2. Launch in 2 weeks or wait 8 weeks.';
    const partial = {
      projectOverview: {
        summary: 'Booking portal',
        supportingEvidence: 'Build an online booking portal.',
      },
      requirements: [
        {
          id: 'REQ-1',
          description: 'Online booking portal',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Build an online booking portal.',
        },
        {
          // Fabricated quote + missing classification -> must never become CONFIRMED
          description: 'Offline iOS app',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Must include native iOS offline sync',
        },
        {
          id: 'REQ-1', // duplicate ID must be deduplicated cleanly
          description: 'SMS reminders',
          classification: 'CONFIRMED',
          evidenceQuotation: 'Maybe add SMS reminders in Phase 2.',
        },
      ],
      contradictions: [
        {
          firstStatement: 'Launch in 2 weeks',
          firstEvidenceQuotation: 'Launch in 2 weeks',
          secondStatement: 'Wait 8 weeks',
          secondEvidenceQuotation: 'wait 8 weeks',
          clarificationQuestion: 'Should we target 2 weeks or 8 weeks for launch?',
        },
      ],
      clarificationQuestions: [
        {
          questionText: 'Should we target 2 weeks or 8 weeks for launch?',
          relatedRequirementId: 'REQ-1',
        },
      ],
    };

    const sanitized = sanitizePartialAiAnalysis(source, partial);
    expect(sanitized.requirements).toHaveLength(3);
    expect(new Set(sanitized.requirements.map((r) => r.id)).size).toBe(3);
    expect(sanitized.requirements[0].evidenceVerified).toBe(true);
    expect(sanitized.requirements[1].evidenceVerified).toBe(false);
    expect(sanitized.requirements[1].classification).toBe('UNCLEAR');
    expect(sanitized.requirements[2].isConditional).toBe(true);
    expect(sanitized.requirements[2].classification).toBe('UNCLEAR');
    expect(sanitized.contradictions).toHaveLength(1);
    expect(sanitized.contradictions[0].status).toBe('OPEN');
    expect(sanitized.clarificationQuestions[0].priority).toBeDefined();
    expect(typeof sanitized.clarificationQuestions[0].impactScore).toBe('number');
  });

  it('handles repeated answer submissions idempotently and rejects empty answers or unknown question IDs', () => {
    const source = 'Need Stripe or PayPal checkout and optional blog.';
    const raw = RawAnalysisSchema.parse({
      projectOverview: { summary: 'Checkout site', supportingEvidence: source },
      clientObjectives: [],
      requirements: [],
      missingInformation: [],
      contradictions: [],
      requestedDeliverables: [],
      knownConstraints: [],
      unresolvedDecisions: [],
      clarificationQuestions: [
        {
          id: 'Q-PAY',
          questionText: 'Which payment gateway should be integrated?',
          reason: 'Impacts checkout architecture.',
          relatedRequirementId: 'GENERAL',
          priority: 'HIGH',
        },
      ],
    });
    const base = sanitizeAndVerifyAnalysis(source, raw);

    expect(() =>
      answerClarificationQuestion(base, {
        questionId: 'Q-PAY',
        answerText: '   ',
      }),
    ).toThrow(/non-empty answer/i);

    expect(() =>
      answerClarificationQuestion(base, {
        questionId: 'Q-UNKNOWN',
        answerText: 'Stripe',
      }),
    ).toThrow(/not found/i);

    const first = answerClarificationQuestion(base, {
      questionId: 'Q-PAY',
      answerText: 'Stripe',
      originalTranscript: 'Stripe',
    });
    const second = answerClarificationQuestion(first.analysis, {
      questionId: 'Q-PAY',
      answerText: 'Stripe Checkout with Apple Pay',
      originalTranscript: 'Stripe Checkout with Apple Pay',
    });

    expect(second.answeredQuestion.status).toBe('ANSWERED');
    expect(second.answeredQuestion.clientAnswer).toBe('Stripe Checkout with Apple Pay');
    // Original first spoken transcript remains preserved
    expect(second.answeredQuestion.originalTranscript).toBe('Stripe');
    expect(second.answeredQuestion.questionText).toBe('Which payment gateway should be integrated?');
  });
});

