import { describe, expect, it } from 'vitest';
import {
  resolveContradictionWithClarification,
  sanitizeAndVerifyAnalysis,
} from '../src/shared/analysisEngine';
import { RawAnalysisSchema, ResolveContradictionRequestSchema } from '../src/shared/schemas';

function makeBaseRaw(overrides?: {
  contradictions?: Array<{
    id: string;
    firstStatement: string;
    firstEvidenceQuotation: string;
    secondStatement: string;
    secondEvidenceQuotation: string;
    category?:
      | 'functionality'
      | 'platform'
      | 'budget'
      | 'timeline'
      | 'scope'
      | 'dependency'
      | 'other';
    explanation: string;
    clarificationQuestion: string;
  }>;
  supportingEvidence?: string;
}) {
  return RawAnalysisSchema.parse({
    projectOverview: {
      summary: 'Client project brief under review.',
      supportingEvidence: overrides?.supportingEvidence ?? '',
    },
    clientObjectives: [],
    requirements: [],
    missingInformation: [],
    contradictions: overrides?.contradictions ?? [],
    requestedDeliverables: [],
    knownConstraints: [],
    unresolvedDecisions: [],
    clarificationQuestions: [],
  });
}

describe('Task 2 — Contradiction Detection and Preservation', () => {
  it('1. detects direct functionality contradictions and preserves both sides (Rule A)', () => {
    const source =
      'The website must support online payments. Do not include online payments in this project.';
    const verified = sanitizeAndVerifyAnalysis(source, makeBaseRaw());

    expect(verified.contradictions.length).toBe(1);
    const c = verified.contradictions[0];
    expect(c.category).toBe('functionality');
    expect(c.status).toBe('OPEN');
    expect(c.firstQuoteVerified).toBe(true);
    expect(c.secondQuoteVerified).toBe(true);
    expect(c.evidenceStatusA).toBe('VERIFIED');
    expect(c.evidenceStatusB).toBe('VERIFIED');
    expect(c.sourceQuotesVerified).toBe(true);
    expect(c.statementA).toContain('online payments');
    expect(c.statementB).toContain('Do not include online payments');
    expect(c.quotationA).toBe('The website must support online payments.');
    expect(c.quotationB).toBe('Do not include online payments in this project.');
    expect(c.resolution).toBeNull();
  });

  it('2. detects scope and platform contradictions such as Android & iOS vs Android-only (Rule B)', () => {
    const source =
      'The application must support Android and iOS. Build the release as Android-only for launch.';
    const verified = sanitizeAndVerifyAnalysis(source, makeBaseRaw());

    expect(verified.contradictions.length).toBe(1);
    const c = verified.contradictions[0];
    expect(c.category).toBe('platform');
    expect(c.status).toBe('OPEN');
    expect(c.sourceQuotesVerified).toBe(true);
    expect(c.quotationA).toBe('The application must support Android and iOS.');
    expect(c.quotationB).toBe('Build the release as Android-only for launch.');
  });

  it('3. detects budget contradictions without picking a winner (Rule C)', () => {
    const source = 'The maximum budget is ₹50,000. The approved budget is ₹1,00,000.';
    const verified = sanitizeAndVerifyAnalysis(source, makeBaseRaw());

    expect(verified.contradictions.length).toBe(1);
    const c = verified.contradictions[0];
    expect(c.category).toBe('budget');
    expect(c.status).toBe('OPEN');
    expect(c.sourceQuotesVerified).toBe(true);
    expect(c.quotationA).toBe('The maximum budget is ₹50,000.');
    expect(c.quotationB).toBe('The approved budget is ₹1,00,000.');
    expect(c.clarificationQuestion.length).toBeGreaterThan(10);
  });

  it('4. detects incompatible milestone/timeline contradictions without resolving them (Rule C)', () => {
    const source = 'Delivery must be completed in 30 days. Launch timeline is 90 days.';
    const verified = sanitizeAndVerifyAnalysis(source, makeBaseRaw());

    expect(verified.contradictions.length).toBe(1);
    const c = verified.contradictions[0];
    expect(c.category).toBe('timeline');
    expect(c.status).toBe('OPEN');
    expect(c.sourceQuotesVerified).toBe(true);
    expect(c.quotationA).toBe('Delivery must be completed in 30 days.');
    expect(c.quotationB).toBe('Launch timeline is 90 days.');
  });

  it('5. does NOT flag different project phases (Phase 1 vs Phase 2) as contradictions (Rule D)', () => {
    const source =
      'SMS notifications are not needed in Phase 1. SMS notifications will be introduced in Phase 2.';
    const rawWithFalsePhaseConflict = makeBaseRaw({
      contradictions: [
        {
          id: 'CON-1',
          firstStatement: 'SMS notifications excluded in Phase 1',
          firstEvidenceQuotation: 'SMS notifications are not needed in Phase 1.',
          secondStatement: 'SMS notifications included in Phase 2',
          secondEvidenceQuotation: 'SMS notifications will be introduced in Phase 2.',
          category: 'scope',
          explanation: 'AI mistakenly flagged phased rollout as a conflict.',
          clarificationQuestion: 'Should SMS be included?',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, rawWithFalsePhaseConflict);
    expect(verified.contradictions).toHaveLength(0);
  });

  it('6. does NOT flag conditional or optional possibilities as direct contradictions (Rule D)', () => {
    const source =
      'Do not include loyalty points in the core scope. Maybe add loyalty points if possible and nice to have.';
    const rawWithConditionalFalseConflict = makeBaseRaw({
      contradictions: [
        {
          id: 'CON-1',
          firstStatement: 'Loyalty points excluded',
          firstEvidenceQuotation: 'Do not include loyalty points in the core scope.',
          secondStatement: 'Optional loyalty points idea',
          secondEvidenceQuotation: 'Maybe add loyalty points if possible and nice to have.',
          category: 'functionality',
          explanation: 'AI confused optional wish with direct contradiction.',
          clarificationQuestion: 'Include loyalty points?',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, rawWithConditionalFalseConflict);
    expect(verified.contradictions).toHaveLength(0);
  });

  it('7. preserves explicit chronological updates as history instead of unresolved conflicts (Rule E)', () => {
    const source =
      'Delivery must be completed in 30 days. Update: replace the 30-day deadline with a 60-day delivery timeline.';
    const verified = sanitizeAndVerifyAnalysis(source, makeBaseRaw());

    expect(verified.contradictions).toHaveLength(0);
    expect(verified.revisionsDetected).toBeDefined();
    expect(verified.revisionsDetected?.length).toBe(1);
    const rev = verified.revisionsDetected![0];
    expect(rev.preservedAsHistory).toBe(true);
    expect(rev.earlierQuoteVerified).toBe(true);
    expect(rev.updatedQuoteVerified).toBe(true);
    expect(rev.earlierQuotation).toBe('Delivery must be completed in 30 days.');
    expect(rev.updatedQuotation).toBe(
      'Update: replace the 30-day deadline with a 60-day delivery timeline.',
    );
  });

  it('8. flags ambiguous chronological updates as OPEN contradictions requiring clarification (Rule E)', () => {
    const source =
      'Delivery must be completed in 30 days. Actually, maybe we need a 60-day delivery timeline instead?';
    const verified = sanitizeAndVerifyAnalysis(source, makeBaseRaw());

    expect(verified.contradictions).toHaveLength(1);
    expect(verified.contradictions[0].status).toBe('OPEN');
    expect(verified.contradictions[0].category).toBe('timeline');
    expect(verified.contradictions[0].clarificationQuestion.length).toBeGreaterThan(10);
  });

  it('9. marks contradictions with unverified quotations as NEEDS_REVIEW rather than verified OPEN (Rule F)', () => {
    const source = 'The website must support online payments.';
    const raw = makeBaseRaw({
      contradictions: [
        {
          id: 'CON-1',
          firstStatement: 'Supports online payments',
          firstEvidenceQuotation: 'The website must support online payments.',
          secondStatement: 'Fabricated exclusion',
          secondEvidenceQuotation: 'Client stated online payments are banned.',
          category: 'functionality',
          explanation: 'AI hallucinated a counter-quote.',
          clarificationQuestion: 'Are online payments required?',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, raw);
    expect(verified.contradictions).toHaveLength(1);
    const c = verified.contradictions[0];
    expect(c.firstQuoteVerified).toBe(true);
    expect(c.secondQuoteVerified).toBe(false);
    expect(c.evidenceStatusA).toBe('VERIFIED');
    expect(c.evidenceStatusB).toBe('UNVERIFIED');
    expect(c.sourceQuotesVerified).toBe(false);
    expect(c.status).toBe('NEEDS_REVIEW');
    expect(c.explanation).toMatch(/Evidence review required/i);
  });

  it('10. never silently deletes, overwrites, or auto-resolves either conflicting statement', () => {
    const source =
      'The website must support online payments. Do not include online payments in this project.';
    const verified = sanitizeAndVerifyAnalysis(source, makeBaseRaw());

    expect(verified.contradictions).toHaveLength(1);
    const c = verified.contradictions[0];
    expect(c.status).toBe('OPEN');
    expect(c.resolution).toBeNull();
    expect(c.firstStatement).toBeTruthy();
    expect(c.secondStatement).toBeTruthy();
    expect(c.firstEvidenceQuotation).toBe('The website must support online payments.');
    expect(c.secondEvidenceQuotation).toBe('Do not include online payments in this project.');
  });

  it('11. resolves contradictions cleanly only on valid client clarification while preserving history', () => {
    const source =
      'The website must support online payments. Do not include online payments in this project.';
    const verified = sanitizeAndVerifyAnalysis(source, makeBaseRaw());
    const target = verified.contradictions[0];

    // Must reject non-client / AI auto-resolution
    expect(() =>
      resolveContradictionWithClarification(verified, {
        contradictionId: target.id,
        chosenOption: 'A',
        clarificationText: 'AI decided payments are needed.',
        resolvedByClient: false,
      }),
    ).toThrow(/automatically resolved/i);

    // Must reject empty clarification text
    expect(() =>
      resolveContradictionWithClarification(verified, {
        contradictionId: target.id,
        chosenOption: 'A',
        clarificationText: '   ',
        resolvedByClient: true,
      }),
    ).toThrow(/non-empty client clarification/i);

    // Schema also enforces non-empty client clarification and resolvedByClient: true
    expect(
      ResolveContradictionRequestSchema.safeParse({
        contradictionId: target.id,
        chosenOption: 'B',
        clarificationText: '',
        resolvedByClient: true,
        analysis: verified,
      }).success,
    ).toBe(false);

    // Valid client clarification resolves while preserving BOTH original statements and quotes
    const { analysis: resolvedAnalysis, resolvedContradiction } =
      resolveContradictionWithClarification(verified, {
        contradictionId: target.id,
        chosenOption: 'B',
        clarificationText: 'Confirmed: skip online payments in this release; handle invoicing offline.',
        resolvedByClient: true,
      });

    expect(resolvedContradiction.status).toBe('RESOLVED');
    expect(resolvedContradiction.resolution?.resolvedByClient).toBe(true);
    expect(resolvedContradiction.resolution?.chosenOption).toBe('B');
    expect(resolvedContradiction.resolution?.clarificationText).toContain('skip online payments');
    expect(resolvedContradiction.firstStatement).toBe(target.firstStatement);
    expect(resolvedContradiction.secondStatement).toBe(target.secondStatement);
    expect(resolvedContradiction.firstEvidenceQuotation).toBe(
      'The website must support online payments.',
    );
    expect(resolvedContradiction.secondEvidenceQuotation).toBe(
      'Do not include online payments in this project.',
    );
    expect(resolvedAnalysis.contradictions[0].status).toBe('RESOLVED');
  });

  it('12. deduplicates identical and swapped duplicate contradiction pairs', () => {
    const source =
      'The application must support Android and iOS. Build the release as Android-only for launch.';
    const rawWithDuplicate = makeBaseRaw({
      contradictions: [
        {
          id: 'CON-1',
          firstStatement: 'Support Android and iOS',
          firstEvidenceQuotation: 'The application must support Android and iOS.',
          secondStatement: 'Android-only release',
          secondEvidenceQuotation: 'Build the release as Android-only for launch.',
          category: 'platform',
          explanation: 'Platform conflict.',
          clarificationQuestion: 'Android and iOS or Android-only?',
        },
        {
          id: 'CON-2',
          firstStatement: 'Android-only release',
          firstEvidenceQuotation: 'Build the release as Android-only for launch.',
          secondStatement: 'Support Android and iOS',
          secondEvidenceQuotation: 'The application must support Android and iOS.',
          category: 'platform',
          explanation: 'Swapped duplicate conflict.',
          clarificationQuestion: 'Which platform applies?',
        },
      ],
    });

    const verified = sanitizeAndVerifyAnalysis(source, rawWithDuplicate);
    expect(verified.contradictions).toHaveLength(1);
    expect(verified.contradictions[0].id).toBe('CON-1');
    expect(verified.contradictions[0].category).toBe('platform');
  });
});
