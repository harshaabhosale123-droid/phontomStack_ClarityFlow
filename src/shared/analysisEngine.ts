import type { RawAnalysisOutput, RawScopeGuardOutput } from './schemas';
import type {
  ContradictionItem,
  DeliverableItem,
  DetectedScopeChange,
  EvidenceTextItem,
  EvidenceVerificationStatus,
  ExtractedRequirement,
  ScopeGuardEvaluation,
  SemanticSupportStatus,
  StructuredAnalysis,
} from './types';

export const CONDITIONAL_PHRASES = [
  'if possible',
  'maybe',
  'optional',
  'if the budget allows',
  'if budget allows',
  'we may need',
  'may be needed',
  'may need',
  'might be needed',
  'might need',
  'could include',
  'could be needed',
  'if time permits',
  'if needed',
  'if required',
  'if feasible',
  'subject to approval',
  'nice to have',
  'nice-to-have',
  'pending approval',
  'tentatively',
  'depending on budget',
  'depending on timeline',
  'might include',
  'may include',
  'may want',
  'might want',
  'ideally',
  'stretch goal',
  'pending budget',
  'in the future',
  'later phase',
  'future phase',
  'phase 2',
  'potentially',
  'perhaps',
  'possibly',
  'wish list',
  'wishlist',
  'under consideration',
  'not sure if',
  'to be decided',
  'to be determined',
] as const;

const FUNCTION_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'if',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'with',
  'by',
  'from',
  'as',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'will',
  'would',
  'should',
  'could',
  'can',
  'may',
  'might',
  'must',
  'shall',
  'this',
  'that',
  'these',
  'those',
  'it',
  'its',
  'we',
  'our',
  'they',
  'their',
  'you',
  'your',
  'who',
  'which',
  'what',
  'where',
  'when',
  'how',
  'able',
  'need',
  'needs',
  'needed',
  'want',
  'wants',
  'wanted',
  'require',
  'requires',
  'required',
  'include',
  'includes',
  'included',
  'support',
  'supports',
  'supported',
  'allow',
  'allows',
  'allowed',
  'enable',
  'enables',
  'enabled',
  'provide',
  'provides',
  'provided',
  'ensure',
  'ensures',
  'make',
  'get',
  'use',
  'using',
  'via',
  'within',
  'into',
  'all',
  'any',
  'also',
  'only',
  'more',
  'new',
  'than',
  'such',
  'there',
  'here',
  'not',
  'no',
  'build',
  'create',
  'develop',
  'implement',
  'add',
  'have',
]);

const GENERIC_REQUIREMENT_NOUNS = new Set([
  'system',
  'platform',
  'software',
  'application',
  'app',
  'website',
  'site',
  'portal',
  'solution',
  'service',
  'product',
  'tool',
  'feature',
  'capability',
  'functionality',
  'function',
  'module',
  'requirement',
  'item',
  'user',
  'client',
  'customer',
  'member',
  'visitor',
  'people',
  'person',
  'team',
  'admin',
]);

const EXCLUSION_OR_NEGATION_REGEX =
  /\b(do not include|don't include|do not need|don't need|do not want|don't want|not needed|no need for|never include|exclude|excluding|without|prohibit|forbidden|omit)\b/i;

const REQUIREMENT_EXCLUSION_REGEX =
  /\b(do not|don't|does not|doesn't|not|no|never|without|exclude|excluding|prohibit|forbidden|omit|unless)\b/i;

function normalizeToken(token: string): string {
  if (token.length > 4 && token.endsWith('ies')) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.length > 5 && token.endsWith('ing')) {
    return token.slice(0, -3);
  }
  if (token.length > 4 && token.endsWith('ed')) {
    return token.slice(0, -2);
  }
  if (token.length > 4 && token.endsWith('es') && !token.endsWith('ss')) {
    return token.slice(0, -2);
  }
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

function extractDomainTokens(text: string, includeGenericNouns: boolean): Set<string> {
  const rawTokens = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const result = new Set<string>();
  for (const raw of rawTokens) {
    if (FUNCTION_STOPWORDS.has(raw)) continue;
    const normalized = normalizeToken(raw);
    if (FUNCTION_STOPWORDS.has(normalized)) continue;
    if (!includeGenericNouns && (GENERIC_REQUIREMENT_NOUNS.has(raw) || GENERIC_REQUIREMENT_NOUNS.has(normalized))) {
      continue;
    }
    result.add(normalized);
  }
  return result;
}

/**
 * Assesses whether an authentic verbatim quotation plausibly aligns with the extracted requirement.
 * Distinguishes quotation authenticity (present in source) from semantic support:
 * - Flags polarity contradictions (quote excludes a feature while requirement affirms it).
 * - Flags zero meaningful domain-term overlap (unrelated genuine quote attached to invented claim).
 * Never claims semantic verification is complete based solely on lexical overlap.
 */
export function assessQuoteRequirementAlignment(
  requirementDescription: string,
  quotation: string,
): { aligned: boolean; reason: string } {
  if (
    EXCLUSION_OR_NEGATION_REGEX.test(quotation) &&
    !REQUIREMENT_EXCLUSION_REGEX.test(requirementDescription)
  ) {
    return {
      aligned: false,
      reason:
        'Quotation contains an exclusion or negation that is not reflected in the extracted requirement.',
    };
  }

  let descTokens = extractDomainTokens(requirementDescription, false);
  let quoteTokens = extractDomainTokens(quotation, false);

  if (descTokens.size === 0 || quoteTokens.size === 0) {
    descTokens = extractDomainTokens(requirementDescription, true);
    quoteTokens = extractDomainTokens(quotation, true);
  }

  if (descTokens.size > 0 && quoteTokens.size > 0) {
    let overlap = 0;
    for (const token of descTokens) {
      if (quoteTokens.has(token)) {
        overlap++;
      }
    }
    if (overlap === 0) {
      return {
        aligned: false,
        reason:
          'Quotation exists verbatim in the source text, but shares no meaningful domain terms with the extracted requirement.',
      };
    }
  }

  return {
    aligned: true,
    reason:
      'Quotation matched verbatim and shares topical terms, but automated matching does not confirm full semantic validity.',
  };
}

/**
 * Checks whether a text fragment contains conditional, tentative, or non-committal language.
 */
export function detectConditionalLanguage(text: string): {
  isConditional: boolean;
  trigger: string | null;
} {
  if (!text || typeof text !== 'string') {
    return { isConditional: false, trigger: null };
  }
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
 * Deterministic evidence verification ported from ClarityFlow's verification rule.
 * An exact substring match proves quotation authenticity in the original client request,
 * NOT semantic correctness of the AI's interpretation.
 */
export function verifyExactQuotation(originalRequest: string, quotation: string): boolean {
  if (!originalRequest || typeof originalRequest !== 'string') return false;
  if (!quotation || typeof quotation !== 'string') return false;
  const trimmed = quotation.trim();
  if (trimmed.length === 0) return false;
  return originalRequest.includes(trimmed);
}

function toVerificationStatus(verified: boolean): EvidenceVerificationStatus {
  return verified ? 'VERIFIED' : 'UNVERIFIED';
}

function verifyEvidenceTextItem(
  originalRequest: string,
  item: { text: string; supportingEvidence: string },
): EvidenceTextItem {
  const verified = verifyExactQuotation(originalRequest, item.supportingEvidence);
  return {
    text: item.text,
    supportingEvidence: item.supportingEvidence,
    evidenceVerified: verified,
    verificationStatus: toVerificationStatus(verified),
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
 * 1. Preserves original client source text and exact AI-selected quotations without rewriting.
 * 2. Unique IDs across requirements, contradictions, deliverables, and questions.
 * 3. Exact quotation match check against original client text (VERIFIED vs UNVERIFIED).
 * 4. Separates quotation authenticity from semantic support (never claims semantic verification solely from a quote match).
 * 5. Unsupported or mismatched CONFIRMED requirements are downgraded to UNCLEAR.
 * 6. Conditional or future-tentative requirements can NEVER be marked CONFIRMED.
 * 7. Both sides of every contradiction are verified independently.
 * 8. Unverified, mismatched, or conditional deliverables cannot remain CONFIRMED.
 */
export function sanitizeAndVerifyAnalysis(
  originalRequest: string,
  raw: RawAnalysisOutput,
): StructuredAnalysis {
  if (typeof originalRequest !== 'string' || !originalRequest.trim()) {
    throw new Error('Original client request text is required for evidence verification.');
  }

  assertUniqueIds(raw.requirements, 'requirements');
  assertUniqueIds(raw.contradictions, 'contradictions');
  assertUniqueIds(raw.requestedDeliverables, 'requestedDeliverables');
  assertUniqueIds(raw.clarificationQuestions, 'clarificationQuestions');

  const overviewVerified = verifyExactQuotation(
    originalRequest,
    raw.projectOverview.supportingEvidence,
  );

  let verifiedQuotes = 0;
  let unverifiedQuotes = 0;
  let suspectedMismatches = 0;
  let conditionalRequirements = 0;

  const requirements: ExtractedRequirement[] = raw.requirements.map((req) => {
    const evidenceVerified = verifyExactQuotation(originalRequest, req.evidenceQuotation);
    const verificationStatus = toVerificationStatus(evidenceVerified);
    const quoteConditional = detectConditionalLanguage(req.evidenceQuotation);
    const descConditional = detectConditionalLanguage(req.description);
    const isConditional =
      req.isConditional || quoteConditional.isConditional || descConditional.isConditional;
    const conditionalTrigger =
      quoteConditional.trigger ?? descConditional.trigger ?? (req.isConditional ? 'conditional' : null);

    if (evidenceVerified) {
      verifiedQuotes++;
    } else {
      unverifiedQuotes++;
    }
    if (isConditional) {
      conditionalRequirements++;
    }

    let classification = req.classification;
    let explanation = req.explanation;
    let semanticSupportStatus: SemanticSupportStatus = 'UNVERIFIED_QUOTE';
    let evidenceNote = '';
    const hasQuotationText = typeof req.evidenceQuotation === 'string' && req.evidenceQuotation.trim().length > 0;

    if (evidenceVerified) {
      const alignment = assessQuoteRequirementAlignment(req.description, req.evidenceQuotation);
      if (alignment.aligned) {
        semanticSupportStatus = 'QUOTE_MATCHES_NEEDS_REVIEW';
        evidenceNote =
          'VERIFIED quote: Exact quotation matched in original client request (proves quotation authenticity only; semantic support is not automatically verified and requires review).';
      } else {
        semanticSupportStatus = 'MISMATCH_SUSPECTED';
        suspectedMismatches++;
        evidenceNote = `VERIFIED quote, MISMATCH suspected: ${alignment.reason} Do not treat as semantically confirmed without review.`;
      }
    } else if (!hasQuotationText) {
      evidenceNote =
        classification === 'MISSING'
          ? 'UNVERIFIED: No client quotation provided because this requirement was flagged as MISSING information.'
          : 'UNVERIFIED: No supporting quotation was provided; requirement cannot be treated as confirmed.';
    } else {
      evidenceNote =
        'UNVERIFIED: Supporting quotation was not found verbatim in the original client request (missing, fabricated, or altered wording).';
    }

    if (classification === 'CONFIRMED' && !evidenceVerified) {
      classification = 'UNCLEAR';
      explanation = `${explanation} [Safeguard downgrade: supporting quotation did not match the original text verbatim.]`;
    } else if (classification === 'CONFIRMED' && semanticSupportStatus === 'MISMATCH_SUSPECTED') {
      classification = 'UNCLEAR';
      explanation = `${explanation} [Safeguard downgrade: supporting quotation exists in the source text, but does not appear to semantically support the extracted requirement.]`;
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
      verificationStatus,
      semanticSupportStatus,
      semanticVerified: false,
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
    const verificationStatus = toVerificationStatus(evidenceVerified);
    const condCheck = detectConditionalLanguage(
      `${deliv.name} ${deliv.description} ${deliv.supportingEvidence}`,
    );
    let semanticSupportStatus: SemanticSupportStatus = 'UNVERIFIED_QUOTE';
    let status = deliv.status;

    if (!evidenceVerified) {
      if (status === 'CONFIRMED' || status === 'CONDITIONAL') {
        status = 'UNCLEAR';
      }
    } else {
      const alignment = assessQuoteRequirementAlignment(
        `${deliv.name} ${deliv.description}`,
        deliv.supportingEvidence,
      );
      if (!alignment.aligned) {
        semanticSupportStatus = 'MISMATCH_SUSPECTED';
        if (status === 'CONFIRMED') {
          status = 'UNCLEAR';
        }
      } else {
        semanticSupportStatus = 'QUOTE_MATCHES_NEEDS_REVIEW';
        if (condCheck.isConditional && status === 'CONFIRMED') {
          status = 'CONDITIONAL';
        }
      }
    }

    return {
      id: deliv.id,
      name: deliv.name,
      description: deliv.description,
      supportingEvidence: deliv.supportingEvidence,
      evidenceVerified,
      verificationStatus,
      semanticSupportStatus,
      semanticVerified: false,
      status,
    };
  });

  return {
    sourceText: originalRequest,
    projectOverview: {
      summary: raw.projectOverview.summary,
      supportingEvidence: raw.projectOverview.supportingEvidence,
      evidenceVerified: overviewVerified,
      verificationStatus: toVerificationStatus(overviewVerified),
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
    verificationSummary: {
      totalRequirements: requirements.length,
      verifiedQuotes,
      unverifiedQuotes,
      suspectedMismatches,
      conditionalRequirements,
      semanticVerificationCompleted: false,
    },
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
