import type { RawAnalysisOutput, RawScopeGuardOutput } from './schemas';
import type {
  ContradictionItem,
  DeliverableItem,
  DetectedScopeChange,
  EvidenceTextItem,
  ExtractedRequirement,
  ScopeGuardEvaluation,
  StructuredAnalysis,
} from './types';

export const CONDITIONAL_PHRASES = [
  'if possible',
  'maybe',
  'optional',
  'if the budget allows',
  'if budget allows',
  'we may need',
  'might need',
  'could include',
  'if time permits',
  'subject to approval',
  'nice to have',
  'nice-to-have',
  'pending approval',
  'tentatively',
  'depending on budget',
  'depending on timeline',
  'might include',
  'ideally',
  'stretch goal',
  'pending budget',
] as const;

/**
 * Checks whether a text fragment contains conditional, tentative, or non-committal language.
 */
export function detectConditionalLanguage(text: string): {
  isConditional: boolean;
  trigger: string | null;
} {
  const lower = text.toLowerCase();
  for (const phrase of CONDITIONAL_PHRASES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lower)) {
      return { isConditional: true, trigger: phrase };
    }
  }
  return { isConditional: false, trigger: null };
}

/**
 * Deterministic evidence verification ported from ClarityFlow's Python verification rule.
 * An exact substring match proves quotation authenticity in the original client request,
 * NOT semantic correctness of the AI's interpretation.
 */
export function verifyExactQuotation(originalRequest: string, quotation: string): boolean {
  if (!quotation || typeof quotation !== 'string') return false;
  const trimmed = quotation.trim();
  if (trimmed.length === 0) return false;
  return originalRequest.includes(trimmed);
}

function verifyEvidenceTextItem(
  originalRequest: string,
  item: { text: string; supportingEvidence: string },
): EvidenceTextItem {
  const verified = verifyExactQuotation(originalRequest, item.supportingEvidence);
  return {
    text: item.text,
    supportingEvidence: verified ? item.supportingEvidence.trim() : item.supportingEvidence,
    evidenceVerified: verified,
  };
}

function assertUniqueIds(items: ReadonlyArray<{ id: string }>, label: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    const key = item.id.trim().toLowerCase();
    if (!key || seen.has(key)) {
      throw new Error(`Duplicate or empty ID "${item.id}" detected in ${label}.`);
    }
    seen.add(key);
  }
}

/**
 * Enforces ClarityFlow's core verification invariants on raw AI analysis output:
 * 1. Unique IDs across requirements, contradictions, deliverables, and questions.
 * 2. Exact quotation match check against original client text.
 * 3. Unsupported CONFIRMED requirements are downgraded to UNCLEAR.
 * 4. Conditional requirements can NEVER be marked CONFIRMED.
 * 5. Both sides of every contradiction are verified independently.
 * 6. Unverified or conditional deliverables cannot remain CONFIRMED.
 */
export function sanitizeAndVerifyAnalysis(
  originalRequest: string,
  raw: RawAnalysisOutput,
): StructuredAnalysis {
  assertUniqueIds(raw.requirements, 'requirements');
  assertUniqueIds(raw.contradictions, 'contradictions');
  assertUniqueIds(raw.requestedDeliverables, 'requestedDeliverables');
  assertUniqueIds(raw.clarificationQuestions, 'clarificationQuestions');

  const overviewVerified = verifyExactQuotation(
    originalRequest,
    raw.projectOverview.supportingEvidence,
  );

  const requirements: ExtractedRequirement[] = raw.requirements.map((req) => {
    const evidenceVerified = verifyExactQuotation(originalRequest, req.evidenceQuotation);
    const quoteConditional = detectConditionalLanguage(req.evidenceQuotation);
    const descConditional = detectConditionalLanguage(req.description);
    const isConditional =
      req.isConditional || quoteConditional.isConditional || descConditional.isConditional;
    const conditionalTrigger =
      quoteConditional.trigger ?? descConditional.trigger ?? (req.isConditional ? 'conditional' : null);

    let classification = req.classification;
    let explanation = req.explanation;
    let evidenceNote = '';

    if (evidenceVerified) {
      evidenceNote =
        'Exact quotation matched in original client request (proves quotation authenticity only; review semantic interpretation).';
    } else {
      evidenceNote =
        'Quotation was not found verbatim in the original client request and could not be verified.';
    }

    if (classification === 'CONFIRMED' && !evidenceVerified) {
      classification = 'UNCLEAR';
      explanation = `${explanation} [Safeguard downgrade: supporting quotation did not match the original text verbatim.]`;
    }

    if (isConditional && classification === 'CONFIRMED') {
      classification = 'UNCLEAR';
      explanation = `${explanation} [Safeguard downgrade: conditional phrasing ("${conditionalTrigger ?? 'conditional'}") cannot be treated as a confirmed commitment.]`;
    }

    return {
      id: req.id,
      description: req.description,
      classification,
      evidenceQuotation: req.evidenceQuotation,
      evidenceVerified,
      evidenceNote,
      isConditional,
      conditionalTrigger,
      explanation,
    };
  });

  const contradictions: ContradictionItem[] = raw.contradictions.map((c) => {
    const firstQuoteVerified = verifyExactQuotation(originalRequest, c.firstEvidenceQuotation);
    const secondQuoteVerified = verifyExactQuotation(originalRequest, c.secondEvidenceQuotation);
    return {
      id: c.id,
      firstStatement: c.firstStatement,
      firstEvidenceQuotation: c.firstEvidenceQuotation,
      firstQuoteVerified,
      secondStatement: c.secondStatement,
      secondEvidenceQuotation: c.secondEvidenceQuotation,
      secondQuoteVerified,
      sourceQuotesVerified: firstQuoteVerified && secondQuoteVerified,
      explanation: c.explanation,
      clarificationQuestion: c.clarificationQuestion,
    };
  });

  const requestedDeliverables: DeliverableItem[] = raw.requestedDeliverables.map((deliv) => {
    const evidenceVerified = verifyExactQuotation(originalRequest, deliv.supportingEvidence);
    const condCheck = detectConditionalLanguage(
      `${deliv.name} ${deliv.description} ${deliv.supportingEvidence}`,
    );
    let status = deliv.status;

    if (!evidenceVerified) {
      if (status === 'CONFIRMED' || status === 'CONDITIONAL') {
        status = 'UNCLEAR';
      }
    } else if (condCheck.isConditional && status === 'CONFIRMED') {
      status = 'CONDITIONAL';
    }

    return {
      id: deliv.id,
      name: deliv.name,
      description: deliv.description,
      supportingEvidence: deliv.supportingEvidence,
      evidenceVerified,
      status,
    };
  });

  return {
    projectOverview: {
      summary: raw.projectOverview.summary,
      supportingEvidence: raw.projectOverview.supportingEvidence,
      evidenceVerified: overviewVerified,
    },
    clientObjectives: raw.clientObjectives.map((item) =>
      verifyEvidenceTextItem(originalRequest, item),
    ),
    requirements,
    missingInformation: raw.missingInformation,
    contradictions,
    requestedDeliverables,
    knownConstraints: raw.knownConstraints.map((item) =>
      verifyEvidenceTextItem(originalRequest, item),
    ),
    unresolvedDecisions: raw.unresolvedDecisions,
    clarificationQuestions: raw.clarificationQuestions,
    inputBoundary: {
      serializedAsJson: true,
      systemInstructionsSeparated: true,
      promptInjectionGuaranteedBlocked: false,
    },
    analyzedAt: new Date().toISOString(),
  };
}

/**
 * Enforces Scope Guard safety invariants:
 * - Rejects duplicate change IDs.
 * - Verifies each newRequestQuotation against the new client request.
 * - Downgrades ANY unverified quotation classification to UNCLEAR.
 * - Never auto-approves changes or modifies the baseline.
 */
export function sanitizeAndVerifyScopeGuard(
  newClientRequest: string,
  raw: RawScopeGuardOutput,
): ScopeGuardEvaluation {
  assertUniqueIds(raw.detectedChanges, 'detectedChanges');

  const detectedChanges: DetectedScopeChange[] = raw.detectedChanges.map((change) => {
    const quoteVerified = verifyExactQuotation(newClientRequest, change.newRequestQuotation);
    let classification = change.classification;
    let reason = change.reason;

    if (!quoteVerified && classification !== 'UNCLEAR') {
      classification = 'UNCLEAR';
      reason = `${reason} [Safeguard downgrade: new request quotation could not be verified verbatim.]`;
    }

    return {
      id: change.id,
      summary: change.summary,
      newRequestQuotation: change.newRequestQuotation,
      quoteVerified,
      relatedApprovedScopeItem: change.relatedApprovedScopeItem,
      reason,
      classification,
      suggestedClarificationQuestion: change.suggestedClarificationQuestion,
    };
  });

  return {
    detectedChanges,
    autoApproved: false,
    baselineModified: false,
    requiresFreelancerDecision: true,
    evaluatedAt: new Date().toISOString(),
  };
}
