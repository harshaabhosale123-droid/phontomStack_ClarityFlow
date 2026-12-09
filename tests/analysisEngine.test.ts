import { describe, expect, it } from 'vitest';
import {
  detectConditionalLanguage,
  sanitizeAndVerifyAnalysis,
  sanitizeAndVerifyScopeGuard,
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
    expect(verified.requirements[0].classification).toBe('CONFIRMED');
    expect(verified.requirements[0].evidenceVerified).toBe(true);
    expect(verified.requirements[1].classification).toBe('UNCLEAR');
    expect(verified.requirements[1].evidenceVerified).toBe(false);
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
});
