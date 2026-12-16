import type { RawAnalysisOutput, RawScopeGuardOutput } from './schemas';
import type {
  ClarificationQuestion,
  ContradictionCategory,
  ContradictionItem,
  ContradictionStatus,
  DeliverableItem,
  DetectedScopeChange,
  EvidenceTextItem,
  EvidenceVerificationStatus,
  ExplicitRevisionItem,
  ExtractedRequirement,
  ImpactLevel,
  MissingInfoItem,
  PrioritizationModelMetadata,
  QuestionImpactBreakdown,
  QuestionPriority,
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

function normalizeComparableText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9₹$€£]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function inferContradictionCategory(
  providedCategory: ContradictionCategory | undefined,
  text: string,
): ContradictionCategory {
  if (providedCategory) return providedCategory;
  if (
    /\b(budget|cost|price|pricing|fee|inr|usd|rupees?|dollars?|euros?|lakh|lakhs|crore)\b|[₹$€£]\s*\d/i.test(
      text,
    )
  ) {
    return 'budget';
  }
  if (
    /\b(timeline|deadline|launch|deliver(?:y|ed)?|go[- ]live|due\s+date|milestone|schedule|weeks?|days?|months?)\b/i.test(
      text,
    )
  ) {
    return 'timeline';
  }
  if (
    /\b(android|ios|iphone|ipad|mobile\s+app|web[- ]only|desktop|windows|macos|linux|cross[- ]platform|browser)\b/i.test(
      text,
    )
  ) {
    return 'platform';
  }
  if (
    /\b(erp|crm|stripe|paypal|razorpay|api|webhook|sso|oauth|third[- ]party|integration|database)\b/i.test(
      text,
    )
  ) {
    return 'dependency';
  }
  if (/\b(phase\s*\d+|in[- ]scope|out[- ]of[- ]scope|mvp|only\s+\d+\s+pages|scope)\b/i.test(text)) {
    return 'scope';
  }
  if (
    /\b(payment|login|auth|notification|sms|email|booking|checkout|chat|search|analytics|dashboard|export|report|feature|support|module|loyalty)\b/i.test(
      text,
    )
  ) {
    return 'functionality';
  }
  return 'other';
}

function extractPhaseLabel(text: string): string | null {
  const lower = text.toLowerCase();
  const explicitNum = lower.match(/\b(?:phase|stage|version|release)\s*(\d+)\b/);
  if (explicitNum?.[1]) return `phase_${explicitNum[1]}`;
  const vNum = lower.match(/\bv(\d+)\b/);
  if (vNum?.[1]) return `phase_${vNum[1]}`;
  if (/\b(phase\s*one|first\s+phase|initial\s+launch|initial\s+release|mvp)\b/.test(lower)) {
    return 'phase_1';
  }
  if (
    /\b(phase\s*two|second\s+phase|later\s+phase|future\s+phase|next\s+phase|second\s+release|post[- ]launch)\b/.test(
      lower,
    )
  ) {
    return 'phase_2';
  }
  if (/\b(phase\s*three|third\s+phase)\b/.test(lower)) {
    return 'phase_3';
  }
  return null;
}

/**
 * Rule D: Statements describing different project phases (e.g., Phase 1 vs Phase 2)
 * must NOT be flagged as direct contradictions.
 */
export function isMultiPhaseNonConflict(
  quotationA: string,
  quotationB: string,
  statementA = '',
  statementB = '',
): boolean {
  const phaseA = extractPhaseLabel(`${quotationA} ${statementA}`);
  const phaseB = extractPhaseLabel(`${quotationB} ${statementB}`);
  if (phaseA && phaseB && phaseA !== phaseB) {
    return true;
  }
  return false;
}

const REVISION_OR_AMBIGUOUS_UPDATE_CUE_REGEX =
  /\b(actually|instead|update\s*:|correction\s*:|revision\s*:|changed\s+(?:our|my)\s+mind|on\s+second\s+thought|or\s+should\s+we|replace|supersedes?|ignore\s+(?:my|the)\s+earlier|disregard\s+(?:my|the)\s+earlier)\b/i;

const EXPLICIT_REPLACEMENT_REGEX =
  /\b(update\s*:|correction\s*:|revision\s*:|supersedes?|replaces?\s+.+\s+with|replace\s+.+\s+with|please\s+ignore\s+(?:my|the)\s+earlier|ignore\s+(?:my|the)\s+earlier|disregard\s+(?:my|the)\s+earlier|scratch\s+that|instead\s+of\s+.+,\s*(?:use|build|make|keep|go\s+with|switch\s+to|deliver)|change\s+(?:the\s+)?(?:earlier|previous|deadline|timeline|budget|platform|scope)\s+from\s+.+\s+to)\b/i;

const AMBIGUITY_UNCERTAINTY_REGEX =
  /\b(maybe|might|could|perhaps|possibly|not\s+sure|if\s+possible|what\s+about|let'?s\s+see|or\s+should|wonder)\b|\?/i;

/**
 * Rule D: Purely conditional/optional/tentative statements (e.g. "maybe", "if possible",
 * "nice to have") must NOT be flagged as direct contradictions unless they represent
 * an ambiguous update/reversal cue on an existing requirement.
 */
export function isConditionalNonConflict(
  quotationA: string,
  quotationB: string,
  statementA = '',
  statementB = '',
): boolean {
  const combinedA = `${quotationA} ${statementA}`.trim();
  const combinedB = `${quotationB} ${statementB}`.trim();
  const condA = detectConditionalLanguage(combinedA);
  const condB = detectConditionalLanguage(combinedB);
  if (!condA.isConditional && !condB.isConditional) {
    return false;
  }

  // If one side contains a revision/reversal cue (e.g., "Actually, maybe 60 days instead?"),
  // treat it as an ambiguous update requiring clarification under Rule E rather than suppressing it.
  if (
    REVISION_OR_AMBIGUOUS_UPDATE_CUE_REGEX.test(combinedA) ||
    REVISION_OR_AMBIGUOUS_UPDATE_CUE_REGEX.test(combinedB)
  ) {
    return false;
  }

  return true;
}

/**
 * Rule E: Detects whether a pair represents an unambiguous chronological replacement
 * (later instruction explicitly supersedes an earlier one).
 */
export function detectExplicitRevision(
  originalRequest: string,
  quotationA: string,
  quotationB: string,
  statementA: string,
  statementB: string,
): {
  isExplicitRevision: boolean;
  earlierStatement: string;
  earlierQuotation: string;
  updatedStatement: string;
  updatedQuotation: string;
  explanation: string;
} {
  const qATrimmed = quotationA.trim();
  const qBTrimmed = quotationB.trim();
  const idxA = qATrimmed ? originalRequest.indexOf(qATrimmed) : -1;
  const idxB = qBTrimmed ? originalRequest.indexOf(qBTrimmed) : -1;

  const bIsLater = idxA >= 0 && idxB >= 0 ? idxB >= idxA : true;
  const earlierStatement = bIsLater ? statementA : statementB;
  const earlierQuotation = bIsLater ? quotationA : quotationB;
  const updatedStatement = bIsLater ? statementB : statementA;
  const updatedQuotation = bIsLater ? quotationB : quotationA;

  const hasExplicitDirective =
    EXPLICIT_REPLACEMENT_REGEX.test(updatedQuotation) ||
    EXPLICIT_REPLACEMENT_REGEX.test(updatedStatement);
  const hasAmbiguity = AMBIGUITY_UNCERTAINTY_REGEX.test(updatedQuotation);

  if (hasExplicitDirective && !hasAmbiguity) {
    return {
      isExplicitRevision: true,
      earlierStatement,
      earlierQuotation,
      updatedStatement,
      updatedQuotation,
      explanation:
        'Client explicitly stated that the later instruction replaces the earlier instruction; earlier statement is preserved as history.',
    };
  }

  return {
    isExplicitRevision: false,
    earlierStatement,
    earlierQuotation,
    updatedStatement,
    updatedQuotation,
    explanation: '',
  };
}

interface SentenceSpan {
  text: string;
  start: number;
}

function splitExactSentences(text: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  const regex = /[^.!?\n]+[.!?]?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const offset = raw.indexOf(trimmed);
    spans.push({
      text: trimmed,
      start: match.index + (offset >= 0 ? offset : 0),
    });
  }
  return spans;
}

const POSITIVE_REQUIREMENT_REGEX =
  /\b(must\s+(?:support|include|have|provide|be\s+delivered|deliver)|is\s+required|are\s+required|required\s+to|require\s+|needs?\s+to\s+(?:support|include|have)|should\s+(?:support|include)|have\s+to\s+include|build\s+for)\b/i;

const NEGATIVE_EXCLUSION_REGEX =
  /\b(do\s+not\s+include|don't\s+include|must\s+not\s+include|must\s+not\s+be\s+included|should\s+not\s+include|do\s+not\s+need|don't\s+need|no\s+need\s+for|never\s+include|exclude|excluding|without|not\s+required|not\s+included|must\s+not\s+support|no\s+online\s+payments)\b/i;

function extractBudgetValues(sentence: string): number[] {
  if (
    !/\b(budget|cost|price|cap|maximum|approved|spend|funding)\b/i.test(sentence)
  ) {
    return [];
  }
  const values: number[] = [];
  const pattern =
    /(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*([\d,]+(?:\.\d+)?)\s*(k|lakh|lakhs|crore|m|million)?\b|\b([\d,]+(?:\.\d+)?)\s*(inr|usd|rupees?|dollars?|euros?)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(sentence)) !== null) {
    const numStr = (match[1] || match[3] || '').replace(/,/g, '');
    const parsed = Number.parseFloat(numStr);
    if (!Number.isFinite(parsed) || parsed <= 0) continue;
    const suffix = (match[2] || '').toLowerCase();
    let multiplier = 1;
    if (suffix === 'k') multiplier = 1_000;
    else if (suffix === 'lakh' || suffix === 'lakhs') multiplier = 100_000;
    else if (suffix === 'crore') multiplier = 10_000_000;
    else if (suffix === 'm' || suffix === 'million') multiplier = 1_000_000;
    values.push(parsed * multiplier);
  }
  return values;
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fourteen: 14,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fortyfive: 45,
  sixty: 60,
  ninety: 90,
};

function extractTimelineDays(sentence: string): number[] {
  if (
    !/\b(timeline|deadline|launch|deliver(?:y|ed)?|complete(?:d)?|go[- ]live|finish|ready)\b/i.test(
      sentence,
    )
  ) {
    return [];
  }
  // Ignore range expressions like "between 2 and 4 weeks" or "2 to 4 weeks"
  if (/\b(?:between\s+\d+\s+and\s+\d+|\d+\s*(?:to|-)\s*\d+)\s*(?:days?|weeks?|months?)\b/i.test(sentence)) {
    return [];
  }
  const days: number[] = [];
  const regex =
    /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|fifteen|twenty|thirty|sixty|ninety)[-\s]*(days?|weeks?|months?)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(sentence)) !== null) {
    const rawNum = match[1].toLowerCase();
    const numeric = /^\d+$/.test(rawNum) ? Number.parseInt(rawNum, 10) : WORD_NUMBERS[rawNum];
    if (!numeric || !Number.isFinite(numeric)) continue;
    const unit = match[2].toLowerCase();
    const factor = unit.startsWith('month') ? 30 : unit.startsWith('week') ? 7 : 1;
    days.push(numeric * factor);
  }
  return days;
}

type PlatformScopeTag = 'multi_mobile' | 'android_only' | 'ios_only' | 'web_only' | 'mobile_and_web';

function detectPlatformScope(sentence: string): PlatformScopeTag | null {
  const lower = sentence.toLowerCase();
  if (/\bandroid[-\s]*only\b|\bonly\s+(?:for\s+)?android\b/.test(lower)) return 'android_only';
  if (/\bios[-\s]*only\b|\bonly\s+(?:for\s+)?ios\b/.test(lower)) return 'ios_only';
  if (/\bweb[-\s]*only\b|\bonly\s+(?:a\s+)?web(?:site|\s+app)?\b/.test(lower)) return 'web_only';
  if (
    /\b(both\s+android\s+and\s+ios|android\s+and\s+ios|ios\s+and\s+android|cross[- ]platform)\b/.test(
      lower,
    )
  ) {
    return 'multi_mobile';
  }
  if (/\b(web\s+and\s+mobile|mobile\s+and\s+web)\b/.test(lower)) {
    return 'mobile_and_web';
  }
  return null;
}

interface CandidateContradiction {
  id: string;
  firstStatement: string;
  firstEvidenceQuotation: string;
  secondStatement: string;
  secondEvidenceQuotation: string;
  category?: ContradictionCategory;
  explanation: string;
  clarificationQuestion: string;
}

/**
 * Conservative deterministic contradiction detector covering Rules A, B, and C
 * to supplement AI extraction without creating false positives on normal briefs.
 */
function detectDeterministicContradictions(originalRequest: string): CandidateContradiction[] {
  const sentences = splitExactSentences(originalRequest);
  if (sentences.length < 2) return [];

  const candidates: CandidateContradiction[] = [];
  let seq = 1;

  for (let i = 0; i < sentences.length; i++) {
    for (let j = i + 1; j < sentences.length; j++) {
      const a = sentences[i].text;
      const b = sentences[j].text;

      if (isMultiPhaseNonConflict(a, b)) continue;
      if (isConditionalNonConflict(a, b)) continue;

      // Rule B: Platform scope contradiction
      const platA = detectPlatformScope(a);
      const platB = detectPlatformScope(b);
      if (platA && platB && platA !== platB) {
        const incompatible =
          (platA === 'multi_mobile' && (platB === 'android_only' || platB === 'ios_only' || platB === 'web_only')) ||
          (platB === 'multi_mobile' && (platA === 'android_only' || platA === 'ios_only' || platA === 'web_only')) ||
          (platA === 'mobile_and_web' && (platB === 'web_only' || platB === 'android_only' || platB === 'ios_only')) ||
          (platB === 'mobile_and_web' && (platA === 'web_only' || platA === 'android_only' || platA === 'ios_only')) ||
          (platA === 'android_only' && (platB === 'ios_only' || platB === 'web_only')) ||
          (platB === 'android_only' && (platA === 'ios_only' || platA === 'web_only')) ||
          (platA === 'ios_only' && platB === 'web_only') ||
          (platB === 'ios_only' && platA === 'web_only');

        if (incompatible) {
          candidates.push({
            id: `CON-AUTO-${seq++}`,
            firstStatement: a,
            firstEvidenceQuotation: a,
            secondStatement: b,
            secondEvidenceQuotation: b,
            category: 'platform',
            explanation:
              'Client statements specify conflicting target platform scopes (e.g., multi-platform vs single-platform restriction).',
            clarificationQuestion:
              'Which target platform scope should apply for this project?',
          });
          continue;
        }
      }

      // Rule C: Budget contradiction
      const budgetsA = extractBudgetValues(a);
      const budgetsB = extractBudgetValues(b);
      if (budgetsA.length === 1 && budgetsB.length === 1 && budgetsA[0] !== budgetsB[0]) {
        candidates.push({
          id: `CON-AUTO-${seq++}`,
          firstStatement: a,
          firstEvidenceQuotation: a,
          secondStatement: b,
          secondEvidenceQuotation: b,
          category: 'budget',
          explanation:
            'Client statements specify conflicting budget amounts for the project without reconciling which budget applies.',
          clarificationQuestion:
            'Which approved budget figure should be used for scoping this project?',
        });
        continue;
      }

      // Rule C: Timeline contradiction (also capture explicit revision sentences mentioning old & new values)
      const daysA = extractTimelineDays(a);
      const daysB = extractTimelineDays(b);
      const bIsExplicitRevision =
        EXPLICIT_REPLACEMENT_REGEX.test(b) && !AMBIGUITY_UNCERTAINTY_REGEX.test(b);
      if (
        (daysA.length === 1 && daysB.length === 1 && daysA[0] !== daysB[0]) ||
        (bIsExplicitRevision && daysA.length >= 1 && daysB.some((d) => !daysA.includes(d)))
      ) {
        candidates.push({
          id: `CON-AUTO-${seq++}`,
          firstStatement: a,
          firstEvidenceQuotation: a,
          secondStatement: b,
          secondEvidenceQuotation: b,
          category: 'timeline',
          explanation:
            'Client statements specify incompatible delivery timelines for the same project milestone.',
          clarificationQuestion:
            'Which delivery deadline is authoritative, or did the second timeline replace the first?',
        });
        continue;
      }

      if (
        bIsExplicitRevision &&
        ((budgetsA.length >= 1 && budgetsB.some((val) => !budgetsA.includes(val))) ||
          (() => {
            const tokensA = extractDomainTokens(a, false);
            const tokensB = extractDomainTokens(b, false);
            let shared = 0;
            for (const token of tokensA) {
              if (tokensB.has(token)) shared++;
            }
            return shared >= 1;
          })())
      ) {
        candidates.push({
          id: `CON-AUTO-${seq++}`,
          firstStatement: a,
          firstEvidenceQuotation: a,
          secondStatement: b,
          secondEvidenceQuotation: b,
          category: inferContradictionCategory(undefined, `${a} ${b}`),
          explanation:
            'Later client instruction explicitly updates or replaces an earlier project instruction.',
          clarificationQuestion: 'Please confirm that the updated instruction replaces the earlier one.',
        });
        continue;
      }

      // Rule A: Direct functionality inclusion vs exclusion
      const aPositive = POSITIVE_REQUIREMENT_REGEX.test(a) && !NEGATIVE_EXCLUSION_REGEX.test(a);
      const bPositive = POSITIVE_REQUIREMENT_REGEX.test(b) && !NEGATIVE_EXCLUSION_REGEX.test(b);
      const aNegative = NEGATIVE_EXCLUSION_REGEX.test(a);
      const bNegative = NEGATIVE_EXCLUSION_REGEX.test(b);

      if ((aPositive && bNegative) || (bPositive && aNegative)) {
        const tokensA = extractDomainTokens(a, false);
        const tokensB = extractDomainTokens(b, false);
        let shared = 0;
        for (const token of tokensA) {
          if (tokensB.has(token)) shared++;
        }
        if (shared >= 1) {
          const category = inferContradictionCategory(undefined, `${a} ${b}`);
          candidates.push({
            id: `CON-AUTO-${seq++}`,
            firstStatement: a,
            firstEvidenceQuotation: a,
            secondStatement: b,
            secondEvidenceQuotation: b,
            category,
            explanation:
              'One client statement requires a capability while another statement explicitly excludes the same capability.',
            clarificationQuestion:
              'Please clarify whether this capability must be included or excluded from the project.',
          });
        }
      }
    }
  }

  return candidates;
}

function buildPairSignature(a: string, b: string): string {
  const normA = normalizeComparableText(a);
  const normB = normalizeComparableText(b);
  return normA <= normB ? `${normA}||${normB}` : `${normB}||${normA}`;
}

function computeTokenJaccard(a: string, b: string): number {
  const setA = extractDomainTokens(a, true);
  const setB = extractDomainTokens(b, true);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function areContradictionsDuplicate(
  existing: ContradictionItem,
  candidate: ContradictionItem,
): boolean {
  const sigExistingQuotes = buildPairSignature(
    existing.firstEvidenceQuotation || existing.firstStatement,
    existing.secondEvidenceQuotation || existing.secondStatement,
  );
  const sigCandidateQuotes = buildPairSignature(
    candidate.firstEvidenceQuotation || candidate.firstStatement,
    candidate.secondEvidenceQuotation || candidate.secondStatement,
  );
  if (sigExistingQuotes === sigCandidateQuotes) {
    return true;
  }

  const sigExistingStmts = buildPairSignature(existing.firstStatement, existing.secondStatement);
  const sigCandidateStmts = buildPairSignature(candidate.firstStatement, candidate.secondStatement);
  if (sigExistingStmts === sigCandidateStmts) {
    return true;
  }

  const simAA = Math.max(
    computeTokenJaccard(existing.firstEvidenceQuotation || existing.firstStatement, candidate.firstEvidenceQuotation || candidate.firstStatement),
    computeTokenJaccard(existing.firstStatement, candidate.firstStatement),
  );
  const simBB = Math.max(
    computeTokenJaccard(existing.secondEvidenceQuotation || existing.secondStatement, candidate.secondEvidenceQuotation || candidate.secondStatement),
    computeTokenJaccard(existing.secondStatement, candidate.secondStatement),
  );
  if (simAA >= 0.7 && simBB >= 0.7) return true;

  const simAB = Math.max(
    computeTokenJaccard(existing.firstEvidenceQuotation || existing.firstStatement, candidate.secondEvidenceQuotation || candidate.secondStatement),
    computeTokenJaccard(existing.firstStatement, candidate.secondStatement),
  );
  const simBA = Math.max(
    computeTokenJaccard(existing.secondEvidenceQuotation || existing.secondStatement, candidate.firstEvidenceQuotation || candidate.firstStatement),
    computeTokenJaccard(existing.secondStatement, candidate.firstStatement),
  );
  if (simAB >= 0.7 && simBA >= 0.7) return true;

  return false;
}

/**
 * Enforces ClarityFlow's core verification invariants on raw AI analysis output:
 * 1. Preserves original client source text and exact AI-selected quotations without rewriting.
 * 2. Unique IDs across requirements, contradictions, deliverables, and questions.
 * 3. Exact quotation match check against original client text (VERIFIED vs UNVERIFIED).
 * 4. Separates quotation authenticity from semantic support (never claims semantic verification solely from a quote match).
 * 5. Unsupported or mismatched CONFIRMED requirements are downgraded to UNCLEAR.
 * 6. Conditional or future-tentative requirements can NEVER be marked CONFIRMED.
 * 7. Both sides of every contradiction are verified independently (Rule F) and filtered for Rule D/E + deduplicated.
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

  const rawCandidates: CandidateContradiction[] = raw.contradictions.map((c) => ({
    id: c.id,
    firstStatement: c.firstStatement,
    firstEvidenceQuotation: c.firstEvidenceQuotation,
    secondStatement: c.secondStatement,
    secondEvidenceQuotation: c.secondEvidenceQuotation,
    category: c.category,
    explanation: c.explanation,
    clarificationQuestion: c.clarificationQuestion,
  }));

  const deterministicCandidates = detectDeterministicContradictions(originalRequest);
  const allCandidates = [...rawCandidates, ...deterministicCandidates];

  const contradictions: ContradictionItem[] = [];
  const revisionsDetected: ExplicitRevisionItem[] = [];
  const usedIds = new Set<string>();
  const revisionSignatures = new Set<string>();
  let nextSeq = 1;

  for (const c of allCandidates) {
    // Rule D: Never flag multi-phase differences or non-reversal conditional options as contradictions
    if (
      isMultiPhaseNonConflict(
        c.firstEvidenceQuotation,
        c.secondEvidenceQuotation,
        c.firstStatement,
        c.secondStatement,
      ) ||
      isConditionalNonConflict(
        c.firstEvidenceQuotation,
        c.secondEvidenceQuotation,
        c.firstStatement,
        c.secondStatement,
      )
    ) {
      continue;
    }

    const firstQuoteVerified = verifyExactQuotation(originalRequest, c.firstEvidenceQuotation);
    const secondQuoteVerified = verifyExactQuotation(originalRequest, c.secondEvidenceQuotation);
    const sourceQuotesVerified = firstQuoteVerified && secondQuoteVerified;
    const category = inferContradictionCategory(
      c.category,
      `${c.firstStatement} ${c.secondStatement} ${c.firstEvidenceQuotation} ${c.secondEvidenceQuotation} ${c.explanation}`,
    );

    // Rule E: Unambiguous explicit replacement becomes preserved history rather than unresolved conflict
    if (sourceQuotesVerified) {
      const revisionCheck = detectExplicitRevision(
        originalRequest,
        c.firstEvidenceQuotation,
        c.secondEvidenceQuotation,
        c.firstStatement,
        c.secondStatement,
      );
      if (revisionCheck.isExplicitRevision) {
        const revSig = buildPairSignature(
          revisionCheck.earlierQuotation || revisionCheck.earlierStatement,
          revisionCheck.updatedQuotation || revisionCheck.updatedStatement,
        );
        if (!revisionSignatures.has(revSig)) {
          revisionSignatures.add(revSig);
          revisionsDetected.push({
            id: `REV-${revisionsDetected.length + 1}`,
            earlierStatement: revisionCheck.earlierStatement,
            earlierQuotation: revisionCheck.earlierQuotation,
            earlierQuoteVerified: verifyExactQuotation(
              originalRequest,
              revisionCheck.earlierQuotation,
            ),
            updatedStatement: revisionCheck.updatedStatement,
            updatedQuotation: revisionCheck.updatedQuotation,
            updatedQuoteVerified: verifyExactQuotation(
              originalRequest,
              revisionCheck.updatedQuotation,
            ),
            category,
            explanation: revisionCheck.explanation,
            preservedAsHistory: true,
          });
        }
        continue;
      }
    }

    const evidenceStatusA = toVerificationStatus(firstQuoteVerified);
    const evidenceStatusB = toVerificationStatus(secondQuoteVerified);
    const status: ContradictionStatus = sourceQuotesVerified ? 'OPEN' : 'NEEDS_REVIEW';
    const explanation = sourceQuotesVerified
      ? c.explanation
      : `${c.explanation} [Evidence review required: one or both supporting quotations could not be verified verbatim in the original client request.]`;

    let candidateId = c.id.startsWith('CON-AUTO-') ? '' : c.id;
    while (!candidateId || usedIds.has(candidateId.toLowerCase())) {
      candidateId = `CON-${nextSeq++}`;
    }

    const item: ContradictionItem = {
      id: candidateId,
      firstStatement: c.firstStatement,
      firstEvidenceQuotation: c.firstEvidenceQuotation,
      firstQuoteVerified,
      secondStatement: c.secondStatement,
      secondEvidenceQuotation: c.secondEvidenceQuotation,
      secondQuoteVerified,
      sourceQuotesVerified,
      explanation,
      clarificationQuestion: c.clarificationQuestion,
      statementA: c.firstStatement,
      statementB: c.secondStatement,
      quotationA: c.firstEvidenceQuotation,
      quotationB: c.secondEvidenceQuotation,
      evidenceStatusA,
      evidenceStatusB,
      category,
      status,
      resolution: null,
    };

    const duplicateIndex = contradictions.findIndex((existing) =>
      areContradictionsDuplicate(existing, item),
    );
    if (duplicateIndex >= 0) {
      // Prefer verified AI entry over unverified/auto duplicate
      if (!contradictions[duplicateIndex].sourceQuotesVerified && item.sourceQuotesVerified) {
        item.id = contradictions[duplicateIndex].id;
        contradictions[duplicateIndex] = item;
      }
      continue;
    }

    usedIds.add(candidateId.toLowerCase());
    contradictions.push(item);
  }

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

  const baseAnalysis: StructuredAnalysis = {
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
    revisionsDetected,
    requestedDeliverables,
    knownConstraints: raw.knownConstraints.map((item) =>
      verifyEvidenceTextItem(originalRequest, item),
    ),
    unresolvedDecisions: raw.unresolvedDecisions,
    clarificationQuestions: Array.isArray(raw.clarificationQuestions)
      ? raw.clarificationQuestions.map((q) => ({
          id: q.id,
          questionText: q.questionText,
          reason: q.reason,
          relatedRequirementId: q.relatedRequirementId,
          priority: q.priority,
          relatedUncertainty: q.relatedUncertainty,
          consequenceIfUnanswered: q.consequenceIfUnanswered,
          blocksDependentDecision: q.blocksDependentDecision,
        }))
      : [],
    prioritizationModel: CLARIFICATION_SCORING_MODEL,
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

  return {
    ...baseAnalysis,
    clarificationQuestions: prioritizeClarificationQuestions(baseAnalysis),
  };
}

/**
 * Safely normalizes incomplete or partially malformed AI JSON payloads into a
 * valid RawAnalysisOutput structure and enforces all Task 1, Task 2, and Task 3 safeguards.
 */
export function sanitizePartialAiAnalysis(
  originalRequest: string,
  rawInput: unknown,
): StructuredAnalysis {
  const safeOriginal =
    typeof originalRequest === 'string' && originalRequest.trim().length > 0
      ? originalRequest
      : 'Client request context was unavailable.';
  const obj =
    rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)
      ? (rawInput as Record<string, unknown>)
      : {};

  const asString = (val: unknown, fallback = ''): string =>
    typeof val === 'string' ? val : fallback;
  const asArray = (val: unknown): unknown[] => (Array.isArray(val) ? val : []);

  const ensureUniqueId = (
    rawId: unknown,
    prefix: string,
    index: number,
    used: Set<string>,
  ): string => {
    const trimmed = typeof rawId === 'string' ? rawId.trim() : '';
    let candidate = trimmed || `${prefix}-${index + 1}`;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${prefix}-${index + 1}-${used.size + 1}`;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  };

  const overviewObj =
    obj.projectOverview && typeof obj.projectOverview === 'object'
      ? (obj.projectOverview as Record<string, unknown>)
      : {};

  const reqIds = new Set<string>();
  const requirements = asArray(obj.requirements)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const clsRaw = asString(item.classification).toUpperCase();
      const classification: 'CONFIRMED' | 'UNCLEAR' | 'MISSING' =
        clsRaw === 'CONFIRMED' || clsRaw === 'UNCLEAR' || clsRaw === 'MISSING'
          ? clsRaw
          : 'UNCLEAR';
      return {
        id: ensureUniqueId(item.id, 'REQ', idx, reqIds),
        description: asString(item.description, 'Unspecified requirement'),
        classification,
        evidenceQuotation: asString(item.evidenceQuotation, ''),
        isConditional: Boolean(item.isConditional),
        explanation: asString(item.explanation, 'Requires verification against source brief.'),
      };
    });

  const missingCategoryMap = new Map<string, MissingInfoItem['category']>([
    ['project goals', 'Project goals'],
    ['target audience', 'Target audience'],
    ['features', 'Features'],
    ['budget', 'Budget'],
    ['timeline', 'Timeline'],
    ['platform', 'Platform'],
    ['technical requirements', 'Technical requirements'],
    ['design expectations', 'Design expectations'],
    ['design/content', 'Design expectations'],
    ['integrations', 'Integrations'],
    ['acceptance criteria', 'Acceptance criteria'],
    ['success criteria', 'Acceptance criteria'],
    ['other', 'Technical requirements'],
  ]);
  const missingInformation = asArray(obj.missingInformation)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const cat = asString(item.category, 'Technical requirements').trim().toLowerCase();
      const category = missingCategoryMap.get(cat) ?? 'Technical requirements';
      return {
        category,
        description: asString(item.description, 'Missing project detail'),
        whyItMatters: asString(item.whyItMatters, 'Needed to size project scope accurately.'),
      };
    });

  const conIds = new Set<string>();
  const validCategories = new Set([
    'functionality',
    'platform',
    'budget',
    'timeline',
    'scope',
    'dependency',
    'other',
  ]);
  const contradictions = asArray(obj.contradictions)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const cat = asString(item.category, 'other').toLowerCase();
      const category = (validCategories.has(cat) ? cat : 'other') as ContradictionCategory;
      return {
        id: ensureUniqueId(item.id, 'CON', idx, conIds),
        firstStatement: asString(item.firstStatement, ''),
        firstEvidenceQuotation: asString(item.firstEvidenceQuotation, ''),
        secondStatement: asString(item.secondStatement, ''),
        secondEvidenceQuotation: asString(item.secondEvidenceQuotation, ''),
        category,
        explanation: asString(item.explanation, 'Potential conflict between client statements.'),
        clarificationQuestion: asString(
          item.clarificationQuestion,
          'Which of the conflicting statements reflects your requirement?',
        ),
      };
    })
    .filter((c) => c.firstStatement.trim() && c.secondStatement.trim());

  const delIds = new Set<string>();
  const requestedDeliverables = asArray(obj.requestedDeliverables)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const rawStatus = asString(item.status).toUpperCase();
      const status: 'CONFIRMED' | 'UNCLEAR' | 'CONDITIONAL' =
        rawStatus === 'CONFIRMED' || rawStatus === 'CONDITIONAL' ? rawStatus : 'UNCLEAR';
      return {
        id: ensureUniqueId(item.id, 'DEL', idx, delIds),
        name: asString(item.name, 'Deliverable'),
        description: asString(item.description, 'Deliverable details require clarification.'),
        supportingEvidence: asString(item.supportingEvidence, ''),
        status,
      };
    });

  const qIds = new Set<string>();
  const clarificationQuestions = asArray(obj.clarificationQuestions)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const qText = asString(item.questionText, '').trim();
      const rawPri = asString(item.priority).toUpperCase();
      const priority: QuestionPriority =
        rawPri === 'HIGH' || rawPri === 'MEDIUM' || rawPri === 'LOW' ? rawPri : 'MEDIUM';
      return {
        id: ensureUniqueId(item.id, 'Q', idx, qIds),
        questionText: qText,
        reason: asString(item.reason, 'Clarification needed to finalize scope and delivery decisions.'),
        relatedRequirementId: asString(item.relatedRequirementId, 'GENERAL'),
        priority,
        relatedUncertainty:
          typeof item.relatedUncertainty === 'string' ? item.relatedUncertainty : undefined,
        consequenceIfUnanswered:
          typeof item.consequenceIfUnanswered === 'string'
            ? item.consequenceIfUnanswered
            : undefined,
        blocksDependentDecision:
          typeof item.blocksDependentDecision === 'boolean'
            ? item.blocksDependentDecision
            : undefined,
      };
    })
    .filter((q) => q.questionText.length > 0);

  const normalizedRaw: RawAnalysisOutput = {
    projectOverview: {
      summary: asString(overviewObj.summary, 'Project brief summary unavailable; review client request.'),
      supportingEvidence: asString(overviewObj.supportingEvidence, ''),
    },
    clientObjectives: asArray(obj.clientObjectives)
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        text: asString(item.text, ''),
        supportingEvidence: asString(item.supportingEvidence, ''),
      }))
      .filter((item) => item.text.trim().length > 0),
    requirements,
    missingInformation,
    contradictions,
    requestedDeliverables,
    knownConstraints: asArray(obj.knownConstraints)
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        text: asString(item.text, ''),
        supportingEvidence: asString(item.supportingEvidence, ''),
      }))
      .filter((item) => item.text.trim().length > 0),
    unresolvedDecisions: asArray(obj.unresolvedDecisions).filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    ),
    clarificationQuestions,
  };

  return sanitizeAndVerifyAnalysis(safeOriginal, normalizedRaw);
}

/**
 * Documented, transparent 5-dimension impact scoring model for clarification questions.
 * Normalized 0-100 decision-support score:
 *   impactScore = Math.round(
 *     (scopeImpact * 24 + functionalityImpact * 22 + budgetImpact * 22 + timelineImpact * 18 + dependencyImpact * 14) / 3
 *   )
 * Thresholds:
 *   HIGH:   impactScore >= 65
 *   MEDIUM: 35 <= impactScore < 65
 *   LOW:    impactScore < 35
 */
export const CLARIFICATION_SCORING_MODEL: PrioritizationModelMetadata = {
  scale: {
    min: 0,
    max: 3,
    labels: {
      0: 'No meaningful impact',
      1: 'Low impact',
      2: 'Moderate impact',
      3: 'High impact',
    },
  },
  weights: {
    scopeImpact: 24,
    functionalityImpact: 22,
    budgetImpact: 22,
    timelineImpact: 18,
    dependencyImpact: 14,
  },
  thresholds: {
    highMinScore: 65,
    mediumMinScore: 35,
  },
  decisionSupportDisclaimer:
    'Explainable decision-support score derived from scope, budget, timeline, functionality, and dependency impact signals; not a statistical prediction.',
};

export function computeWeightedImpactScore(scores: QuestionImpactBreakdown): number {
  const { weights } = CLARIFICATION_SCORING_MODEL;
  const raw =
    (scores.scopeImpact * weights.scopeImpact +
      scores.functionalityImpact * weights.functionalityImpact +
      scores.budgetImpact * weights.budgetImpact +
      scores.timelineImpact * weights.timelineImpact +
      scores.dependencyImpact * weights.dependencyImpact) /
    3;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function classifyPriorityFromScore(impactScore: number): QuestionPriority {
  if (impactScore >= CLARIFICATION_SCORING_MODEL.thresholds.highMinScore) return 'HIGH';
  if (impactScore >= CLARIFICATION_SCORING_MODEL.thresholds.mediumMinScore) return 'MEDIUM';
  return 'LOW';
}

type QuestionTopic =
  | 'payment'
  | 'database'
  | 'roles'
  | 'budget'
  | 'timeline'
  | 'platform'
  | 'realtime'
  | 'notifications'
  | 'visual'
  | 'general';

function detectQuestionTopic(text: string): QuestionTopic {
  const lower = text.toLowerCase();
  if (
    /\b(colou?rs?|palettes?|fonts?|typography|themes?|dark\s+mode|light\s+mode|spacing|button\s+styles?|icon\s+styles?|favicons?|visual\s+preferences?)\b/.test(
      lower,
    ) &&
    !/\b(payments?|databases?|apis?|deadlines?|budgets?|roles?|integrations?|contradict)\b/.test(
      lower,
    )
  ) {
    return 'visual';
  }
  if (
    /\b(payments?|gateways?|stripe|razorpay|paypal|upi|credit\s*cards?|debit\s*cards?|checkout|billing|refunds?)\b/.test(
      lower,
    )
  ) {
    return 'payment';
  }
  if (
    /\b(databases?|existing\s+(?:company\s+)?systems?|legacy\s+systems?|erps?|crms?|third[- ]party\s+apis?|external\s+apis?|data\s+migration|sso|oauth|webhooks?|schemas?)\b/.test(
      lower,
    )
  ) {
    return 'database';
  }
  if (
    /\b(user\s+roles?|permissions?|rbac|access\s+control|how\s+many\s+roles|admin\s+roles?|role[- ]based)\b/.test(
      lower,
    )
  ) {
    return 'roles';
  }
  if (
    /\b(budgets?|costs?|pricing|fees?|spend|financial\s+caps?|maximum\s+budgets?|approved\s+budgets?)\b/.test(
      lower,
    )
  ) {
    return 'budget';
  }
  if (
    /\b(deadlines?|timelines?|delivery\s+dates?|launch\s+dates?|target\s+dates?|timeframes?|schedules?|milestones?|due\s+dates?|weeks?|days?)\b/.test(
      lower,
    )
  ) {
    return 'timeline';
  }
  if (/\b(android|ios|mobile\s+apps?|web[- ]only|cross[- ]platform|platforms?)\b/.test(lower)) {
    return 'platform';
  }
  if (/\b(real[- ]time|realtime|live\s+tracking|gps|websockets?|live\s+location)\b/.test(lower)) {
    return 'realtime';
  }
  if (/\b(sms|whatsapp|push\s+notifications?|email\s+alerts?|notifications?|reminders?)\b/.test(lower)) {
    return 'notifications';
  }
  return 'general';
}

const VAGUE_FILLER_QUESTION_REGEX =
  /^(?:can you |could you |please )?(?:explain|tell us|tell me|share|provide)\s+(?:more|additional\s+details|anything\s+else)\s+(?:about\s+)?(?:the\s+project|your\s+project|your\s+requirements|this)\b/i;

function isVagueFillerQuestion(questionText: string): boolean {
  const trimmed = questionText.trim();
  if (!trimmed || trimmed.length < 10) return true;
  if (VAGUE_FILLER_QUESTION_REGEX.test(trimmed)) return true;
  return false;
}

function hasHighComplexityContext(
  originalRequest: string,
  requirements: ReadonlyArray<ExtractedRequirement>,
): boolean {
  const lower = originalRequest.toLowerCase();
  const complexSignalRegex =
    /\b(payment|stripe|razorpay|paypal|database|erp|crm|integration|api|android|ios|mobile\s+app|real[- ]time|multi[- ]region|roles?|authentication|portal|dashboard)\b/i;
  const confirmedOrUnclearCount = requirements.filter((r) => r.classification !== 'MISSING').length;
  return complexSignalRegex.test(lower) || confirmedOrUnclearCount >= 3;
}

function clampImpact(val: number): ImpactLevel {
  if (val >= 3) return 3;
  if (val === 2) return 2;
  if (val === 1) return 1;
  return 0;
}

function formatDimensionList(scores: QuestionImpactBreakdown): string {
  const labels: Array<[keyof QuestionImpactBreakdown, string]> = [
    ['scopeImpact', 'Scope'],
    ['budgetImpact', 'Budget'],
    ['timelineImpact', 'Timeline'],
    ['functionalityImpact', 'Functionality'],
    ['dependencyImpact', 'Dependency'],
  ];
  return labels.map(([k, label]) => `${label}=${scores[k]}/3`).join(', ');
}

export interface EvaluatedQuestionImpact {
  scores: QuestionImpactBreakdown;
  impactScore: number;
  priority: QuestionPriority;
  blocksDependentDecision: boolean;
  priorityExplanation: string;
  consequenceIfUnanswered: string;
}

export function evaluateQuestionImpact(params: {
  questionText: string;
  reason: string;
  relatedRequirements: ReadonlyArray<ExtractedRequirement>;
  relatedContradiction?: ContradictionItem | null;
  originalRequest: string;
  allRequirements: ReadonlyArray<ExtractedRequirement>;
  hintBlocksDependentDecision?: boolean;
  hintConsequenceIfUnanswered?: string;
}): EvaluatedQuestionImpact {
  const {
    questionText,
    reason,
    relatedRequirements,
    relatedContradiction,
    originalRequest,
    allRequirements,
    hintBlocksDependentDecision,
    hintConsequenceIfUnanswered,
  } = params;

  const combined = `${questionText} ${reason}`.trim();
  const topic = detectQuestionTopic(combined);
  const complexProject = hasHighComplexityContext(originalRequest, allRequirements);
  const multiReqBonus = relatedRequirements.length >= 2 ? 1 : 0;
  const requestLower = originalRequest.toLowerCase();

  let scopeImpact: ImpactLevel = 1;
  let budgetImpact: ImpactLevel = 1;
  let timelineImpact: ImpactLevel = 1;
  let functionalityImpact: ImpactLevel = 1;
  let dependencyImpact: ImpactLevel = 0;
  let blocksDependentDecision = Boolean(hintBlocksDependentDecision);
  let consequenceIfUnanswered = hintConsequenceIfUnanswered?.trim() || '';
  let contextReason = '';

  if (relatedContradiction) {
    blocksDependentDecision = true;
    const cat = relatedContradiction.category ?? 'other';
    if (cat === 'functionality' || cat === 'dependency') {
      const hasExternalOrPayment =
        /\b(payment|stripe|razorpay|erp|crm|database|api|sms)\b/i.test(
          `${relatedContradiction.firstStatement} ${relatedContradiction.secondStatement}`,
        );
      scopeImpact = 3;
      budgetImpact = hasExternalOrPayment ? 3 : 2;
      timelineImpact = 2;
      functionalityImpact = 3;
      dependencyImpact = hasExternalOrPayment ? 3 : 2;
      contextReason = `Resolves an open ${cat} contradiction between conflicting client statements.`;
      consequenceIfUnanswered ||=
        'Engineering cannot build or exclude the conflicting capability without risking rework or scope disputes.';
    } else if (cat === 'platform' || cat === 'scope') {
      scopeImpact = 3;
      budgetImpact = 3;
      timelineImpact = 3;
      functionalityImpact = 2;
      dependencyImpact = 2;
      contextReason = `Resolves an open ${cat} contradiction affecting target architecture and effort.`;
      consequenceIfUnanswered ||=
        'Architecture, platform build targets, and sprint estimates remain blocked until one scope is confirmed.';
    } else if (cat === 'budget') {
      scopeImpact = 3;
      budgetImpact = 3;
      timelineImpact = 2;
      functionalityImpact = 2;
      dependencyImpact = 2;
      contextReason = 'Resolves conflicting budget figures before commitments or integrations are scoped.';
      consequenceIfUnanswered ||=
        'Commercial pricing, feature trade-offs, and paid third-party selections cannot be finalized.';
    } else if (cat === 'timeline') {
      scopeImpact = 2;
      budgetImpact = 2;
      timelineImpact = 3;
      functionalityImpact = 2;
      dependencyImpact = 2;
      contextReason = 'Resolves incompatible delivery timelines for project milestones.';
      consequenceIfUnanswered ||=
        'Delivery schedule, staffing, and milestone sign-off dates remain ambiguous.';
    } else {
      scopeImpact = 2;
      budgetImpact = 2;
      timelineImpact = 2;
      functionalityImpact = 2;
      dependencyImpact = 2;
      contextReason = 'Resolves an open contradiction between two client statements.';
      consequenceIfUnanswered ||=
        'Conflicting expectations may lead to delivery disputes if left unresolved.';
    }
  } else if (topic === 'visual') {
    scopeImpact = 0;
    budgetImpact = 0;
    timelineImpact = 0;
    functionalityImpact = 0;
    dependencyImpact = 0;
    blocksDependentDecision = false;
    contextReason =
      'Visual styling preference can be applied late without changing architecture, integrations, or core functionality.';
    consequenceIfUnanswered ||=
      'Default brand-neutral styling can be used temporarily until final visual preferences are provided.';
  } else if (topic === 'payment') {
    scopeImpact = clampImpact(2 + multiReqBonus);
    budgetImpact = 3;
    timelineImpact = /\b(urgent|asap|two weeks|2 weeks|tight)\b/i.test(requestLower) ? 3 : 2;
    functionalityImpact = 3;
    dependencyImpact = 3;
    blocksDependentDecision = true;
    contextReason =
      'Payment provider selection directly drives transaction fees, checkout behavior, compliance, and third-party API integration.';
    consequenceIfUnanswered ||=
      'Checkout flows, gateway SDK integration, fee handling, and account onboarding cannot proceed.';
  } else if (topic === 'database') {
    scopeImpact = clampImpact(2 + multiReqBonus);
    budgetImpact = complexProject ? 3 : 2;
    timelineImpact = 2;
    functionalityImpact = 2;
    dependencyImpact = 3;
    blocksDependentDecision = true;
    contextReason =
      'External database or legacy API connectivity creates hard architectural, security, and data-schema dependencies.';
    consequenceIfUnanswered ||=
      'Data modeling, authentication, and backend integration estimates remain blocked or inaccurate.';
  } else if (topic === 'roles') {
    scopeImpact = 3;
    budgetImpact = 2;
    timelineImpact = 2;
    functionalityImpact = 3;
    dependencyImpact = 2;
    blocksDependentDecision = true;
    contextReason =
      'User roles and permissions define authorization boundaries, dashboards, and access workflows across the application.';
    consequenceIfUnanswered ||=
      'Authentication rules, role-specific screens, and security boundaries cannot be finalized.';
  } else if (topic === 'budget') {
    scopeImpact = complexProject ? 2 : 1;
    budgetImpact = 3;
    timelineImpact = complexProject ? 2 : 1;
    functionalityImpact = complexProject ? 1 : 0;
    dependencyImpact = complexProject ? 2 : 0;
    blocksDependentDecision = complexProject;
    contextReason = complexProject
      ? 'Project includes complex integrations or multi-module capabilities whose feasibility depends directly on available budget.'
      : 'Clarifies financial boundaries for a straightforward brief with limited technical complexity.';
    consequenceIfUnanswered ||= complexProject
      ? 'Paid third-party services and feature scope cannot be safely sized or quoted.'
      : 'Final pricing and optional enhancements remain to be confirmed in the quote.';
  } else if (topic === 'timeline') {
    scopeImpact = complexProject ? 2 : 1;
    budgetImpact = complexProject ? 2 : 1;
    timelineImpact = 3;
    functionalityImpact = complexProject ? 1 : 0;
    dependencyImpact = complexProject ? 2 : 1;
    blocksDependentDecision = complexProject;
    contextReason = complexProject
      ? 'Target delivery deadline governs milestone phasing, integration sequencing, and launch readiness.'
      : 'Establishes the target delivery schedule and milestone expectations.';
    consequenceIfUnanswered ||=
      'Milestone dates, sprint capacity, and release expectations cannot be committed reliably.';
  } else if (topic === 'platform') {
    scopeImpact = 3;
    budgetImpact = 3;
    timelineImpact = 2;
    functionalityImpact = 2;
    dependencyImpact = 2;
    blocksDependentDecision = true;
    contextReason =
      'Target platform choice (web, iOS, Android, or cross-platform) determines codebase strategy, effort, and release pipeline.';
    consequenceIfUnanswered ||=
      'Framework selection, effort estimation, and app store or browser deployment steps are blocked.';
  } else if (topic === 'realtime') {
    const isCoreTrackingDomain =
      /\b(fleet|driver|courier|logistics|dispatch|live\s+tracking|real[- ]time\s+tracking|delivery\s+tracking)\b/i.test(
        requestLower,
      ) &&
      !relatedRequirements.some((r) => r.isConditional);
    if (isCoreTrackingDomain) {
      scopeImpact = 3;
      budgetImpact = 3;
      timelineImpact = 2;
      functionalityImpact = 3;
      dependencyImpact = 3;
      blocksDependentDecision = true;
      contextReason =
        'Real-time tracking is tied to core delivery operations and requires persistent socket/location infrastructure.';
      consequenceIfUnanswered ||=
        'Backend streaming architecture, mobile location permissions, and infrastructure cost cannot be scoped.';
    } else {
      scopeImpact = 2;
      budgetImpact = 2;
      timelineImpact = 1;
      functionalityImpact = 2;
      dependencyImpact = 2;
      blocksDependentDecision = false;
      contextReason =
        'Evaluated conservatively based on brief context: real-time updates add complexity, but periodic updates may suffice unless confirmed as core.';
      consequenceIfUnanswered ||=
        'Team cannot determine whether lightweight polling or persistent real-time infrastructure is needed.';
    }
  } else if (topic === 'notifications') {
    const hasPaidChannel = /\b(sms|whatsapp|twilio)\b/i.test(combined);
    scopeImpact = clampImpact(1 + multiReqBonus);
    budgetImpact = hasPaidChannel ? 2 : 1;
    timelineImpact = 1;
    functionalityImpact = 2;
    dependencyImpact = hasPaidChannel ? 2 : 1;
    blocksDependentDecision = false;
    contextReason = hasPaidChannel
      ? 'SMS/messaging requires external provider setup and per-message cost confirmation.'
      : 'Clarifies supporting user notification behavior without blocking core architecture.';
    consequenceIfUnanswered ||=
      'Notification trigger rules and messaging provider configuration remain deferred.';
  } else {
    // General or insufficient context (Rule E: preserve uncertainty honestly)
    const hasVerifiedEvidence = relatedRequirements.some((r) => r.evidenceVerified);
    const hasUnverifiedClaim = relatedRequirements.some((r) => !r.evidenceVerified);
    if (relatedRequirements.length === 0 && !originalRequest.trim()) {
      scopeImpact = 1;
      budgetImpact = 0;
      timelineImpact = 1;
      functionalityImpact = 1;
      dependencyImpact = 0;
      blocksDependentDecision = false;
      contextReason =
        'Insufficient project context available to verify downstream impact; assigned conservative priority until clarified.';
    } else {
      scopeImpact = clampImpact((hasUnverifiedClaim ? 2 : 1) + multiReqBonus);
      budgetImpact = complexProject && hasUnverifiedClaim ? 2 : 1;
      timelineImpact = 1;
      functionalityImpact = hasVerifiedEvidence || hasUnverifiedClaim ? 2 : 1;
      dependencyImpact = /\b(api|integration|connect|external|auth|sync)\b/i.test(combined) ? 2 : 0;
      blocksDependentDecision = blocksDependentDecision || (scopeImpact >= 2 && dependencyImpact >= 2);
      contextReason = hasUnverifiedClaim
        ? 'Clarifies an unverified or conditional item so unconfirmed AI assumptions do not enter project scope.'
        : 'Clarifies ambiguous client wording based on available project context.';
    }
    consequenceIfUnanswered ||=
      'Requirement boundary remains ambiguous and cannot be safely promoted to confirmed scope.';
  }

  const scores: QuestionImpactBreakdown = {
    scopeImpact,
    budgetImpact,
    timelineImpact,
    functionalityImpact,
    dependencyImpact,
  };
  const impactScore = computeWeightedImpactScore(scores);
  const priority = classifyPriorityFromScore(impactScore);

  const priorityExplanation = `${priority} priority (score ${impactScore}/100; ${formatDimensionList(scores)}). ${contextReason}`;

  return {
    scores,
    impactScore,
    priority,
    blocksDependentDecision,
    priorityExplanation,
    consequenceIfUnanswered,
  };
}

function areQuestionsOverlapping(
  a: { questionText: string; topic: QuestionTopic; relatedContradictionId?: string | null },
  b: { questionText: string; topic: QuestionTopic; relatedContradictionId?: string | null },
): boolean {
  // Preserve distinct contradictions unless both reference the exact same contradiction
  if (
    a.relatedContradictionId &&
    b.relatedContradictionId &&
    a.relatedContradictionId !== b.relatedContradictionId
  ) {
    return false;
  }

  if (normalizeComparableText(a.questionText) === normalizeComparableText(b.questionText)) {
    return true;
  }

  // Never merge different explicit decision topics
  if (a.topic !== b.topic && a.topic !== 'general' && b.topic !== 'general') {
    return false;
  }

  if (
    a.topic === b.topic &&
    (a.topic === 'payment' ||
      a.topic === 'budget' ||
      a.topic === 'timeline' ||
      a.topic === 'database' ||
      a.topic === 'roles' ||
      a.topic === 'platform' ||
      a.topic === 'visual')
  ) {
    return true;
  }

  const jaccard = computeTokenJaccard(a.questionText, b.questionText);
  return jaccard >= 0.55;
}

function isAlreadyExplicitlyConfirmed(
  questionText: string,
  relatedRequirementIds: ReadonlyArray<string>,
  requirements: ReadonlyArray<ExtractedRequirement>,
  knownConstraints: ReadonlyArray<EvidenceTextItem>,
  contradictions: ReadonlyArray<ContradictionItem>,
): boolean {
  const topic = detectQuestionTopic(questionText);

  // Never suppress if an open contradiction touches this topic or requirement
  const touchesContradiction = contradictions.some((c) => {
    if (c.status === 'RESOLVED') return false;
    const cTopic = inferContradictionCategory(
      c.category,
      `${c.firstStatement} ${c.secondStatement}`,
    );
    if (topic === 'budget' && cTopic === 'budget') return true;
    if (topic === 'timeline' && cTopic === 'timeline') return true;
    if (topic === 'platform' && cTopic === 'platform') return true;
    return computeTokenJaccard(questionText, `${c.firstStatement} ${c.secondStatement}`) >= 0.25;
  });
  if (touchesContradiction) return false;

  // Never suppress if linked to an UNCLEAR/MISSING/unverified/conditional requirement
  const linkedReqs = requirements.filter((r) => relatedRequirementIds.includes(r.id));
  if (
    linkedReqs.some(
      (r) =>
        r.classification !== 'CONFIRMED' ||
        !r.evidenceVerified ||
        r.isConditional ||
        r.semanticSupportStatus === 'MISMATCH_SUSPECTED',
    )
  ) {
    return false;
  }

  // If explicitly linked ONLY to CONFIRMED + VERIFIED + non-conditional requirements
  if (linkedReqs.length > 0 && linkedReqs.every((r) => r.classification === 'CONFIRMED' && r.evidenceVerified && !r.isConditional)) {
    return true;
  }

  // Check if knownConstraints already explicitly verify budget/timeline
  const verifiedConstraintTexts = knownConstraints
    .filter((k) => k.evidenceVerified)
    .map((k) => k.supportingEvidence || k.text);

  if (topic === 'budget') {
    const hasVerifiedBudget =
      verifiedConstraintTexts.some((t) => extractBudgetValues(t).length > 0) ||
      requirements.some(
        (r) =>
          r.classification === 'CONFIRMED' &&
          r.evidenceVerified &&
          !r.isConditional &&
          extractBudgetValues(r.evidenceQuotation).length > 0,
      );
    if (hasVerifiedBudget) return true;
  }

  if (topic === 'timeline') {
    const hasVerifiedTimeline =
      verifiedConstraintTexts.some((t) => extractTimelineDays(t).length > 0) ||
      requirements.some(
        (r) =>
          r.classification === 'CONFIRMED' &&
          r.evidenceVerified &&
          !r.isConditional &&
          extractTimelineDays(r.evidenceQuotation).length > 0,
      );
    if (hasVerifiedTimeline) return true;
  }

  // Check if question closely matches a CONFIRMED & VERIFIED requirement while having zero overlap with UNCLEAR/MISSING items
  const confirmedVerified = requirements.filter(
    (r) =>
      r.classification === 'CONFIRMED' &&
      r.evidenceVerified &&
      !r.isConditional &&
      r.semanticSupportStatus !== 'MISMATCH_SUSPECTED',
  );
  const unclearOrMissing = requirements.filter(
    (r) => r.classification !== 'CONFIRMED' || !r.evidenceVerified || r.isConditional,
  );

  const matchesConfirmed = confirmedVerified.some(
    (r) =>
      computeTokenJaccard(questionText, `${r.description} ${r.evidenceQuotation}`) >= 0.45,
  );
  const matchesUnclear = unclearOrMissing.some(
    (r) => computeTokenJaccard(questionText, `${r.description} ${r.evidenceQuotation}`) >= 0.25,
  );

  if (matchesConfirmed && !matchesUnclear) {
    return true;
  }

  return false;
}

function buildFallbackQuestionForMissingInfo(item: MissingInfoItem, seq: number): ClarificationQuestion {
  const cat = item.category;
  let questionText = `Could you clarify the ${cat.toLowerCase()} expectations (${item.description})?`;
  if (cat === 'Budget') {
    questionText = 'What is the target project budget range so features and integrations can be scoped accurately?';
  } else if (cat === 'Timeline') {
    questionText = 'What is the target launch or delivery deadline for this project?';
  } else if (cat === 'Integrations') {
    questionText = `Which external services or APIs need to be integrated (${item.description})?`;
  } else if (cat === 'Platform') {
    questionText = 'Which target platforms should the first release support (web, iOS, Android, or both)?';
  }

  return {
    id: `Q-MISS-${seq}`,
    questionText,
    reason: item.whyItMatters,
    relatedRequirementId: `MISSING:${cat}`,
    priority: 'MEDIUM',
    relatedUncertainty: `${cat}: ${item.description}`,
  };
}

/**
 * Rule-aware, explainable Task 3 clarification question engine:
 * - Respects Task 1 verification results and Task 2 contradictions.
 * - Integrates unresolved contradiction clarification questions automatically.
 * - Suppresses unnecessary questions on explicitly verified/confirmed details and vague filler.
 * - Consolidates overlapping questions while preserving multi-requirement traceability.
 * - Evaluates all 5 impact dimensions, assigns consistent score + priority, and sorts deterministically.
 */
export function prioritizeClarificationQuestions(
  analysis: StructuredAnalysis,
): ClarificationQuestion[] {
  const originalRequest = analysis.sourceText ?? '';
  const requirements = Array.isArray(analysis.requirements) ? analysis.requirements : [];
  const contradictions = Array.isArray(analysis.contradictions) ? analysis.contradictions : [];
  const missingInformation = Array.isArray(analysis.missingInformation)
    ? analysis.missingInformation
    : [];
  const knownConstraints = Array.isArray(analysis.knownConstraints) ? analysis.knownConstraints : [];
  const rawQuestions = Array.isArray(analysis.clarificationQuestions)
    ? analysis.clarificationQuestions
    : [];

  interface CandidateQuestion {
    id: string;
    questionText: string;
    reason: string;
    relatedRequirementIds: string[];
    relatedContradictionId: string | null;
    relatedUncertainty?: string;
    originalEvidence: string | null;
    topic: QuestionTopic;
    hintBlocksDependentDecision?: boolean;
    hintConsequenceIfUnanswered?: string;
    status: 'OPEN' | 'ANSWERED';
    clientAnswer: string | null;
    answeredAt: string | null;
    consolidatedFromIds: string[];
  }

  const candidates: CandidateQuestion[] = [];

  for (const rawQ of rawQuestions) {
    if (!rawQ || typeof rawQ.questionText !== 'string') continue;
    const text = rawQ.questionText.trim();
    if (!text || isVagueFillerQuestion(text)) continue;

    const reqIds = Array.isArray(rawQ.relatedRequirementIds) && rawQ.relatedRequirementIds.length > 0
      ? [...new Set(rawQ.relatedRequirementIds.map((id) => id.trim()).filter(Boolean))]
      : rawQ.relatedRequirementId && rawQ.relatedRequirementId.trim()
        ? [rawQ.relatedRequirementId.trim()]
        : [];

    if (
      isAlreadyExplicitlyConfirmed(
        text,
        reqIds,
        requirements,
        knownConstraints,
        contradictions,
      )
    ) {
      continue;
    }

    const linkedReqs = requirements.filter((r) => reqIds.includes(r.id));
    const verifiedEvidence = linkedReqs
      .filter((r) => r.evidenceVerified && r.evidenceQuotation.trim().length > 0)
      .map((r) => r.evidenceQuotation.trim());

    const matchedContradiction = rawQ.relatedContradictionId
      ? contradictions.find((c) => c.id === rawQ.relatedContradictionId) ?? null
      : contradictions.find(
          (c) =>
            c.status !== 'RESOLVED' &&
            (reqIds.includes(c.id) ||
              computeTokenJaccard(text, c.clarificationQuestion) >= 0.45),
        ) ?? null;

    candidates.push({
      id: rawQ.id || `Q-${candidates.length + 1}`,
      questionText: text,
      reason: (rawQ.reason || 'Clarification needed to finalize project scope.').trim(),
      relatedRequirementIds: reqIds,
      relatedContradictionId: matchedContradiction?.id ?? rawQ.relatedContradictionId ?? null,
      relatedUncertainty: rawQ.relatedUncertainty,
      originalEvidence:
        rawQ.originalEvidence ??
        (verifiedEvidence.length > 0
          ? verifiedEvidence.join(' | ')
          : matchedContradiction
            ? `A: "${matchedContradiction.firstEvidenceQuotation}" | B: "${matchedContradiction.secondEvidenceQuotation}"`
            : null),
      topic: detectQuestionTopic(`${text} ${rawQ.reason ?? ''}`),
      hintBlocksDependentDecision: rawQ.blocksDependentDecision,
      hintConsequenceIfUnanswered: rawQ.consequenceIfUnanswered,
      status: rawQ.status === 'ANSWERED' && rawQ.clientAnswer ? 'ANSWERED' : 'OPEN',
      clientAnswer: rawQ.clientAnswer ?? null,
      answeredAt: rawQ.answeredAt ?? null,
      consolidatedFromIds: Array.isArray(rawQ.consolidatedFromIds)
        ? [...rawQ.consolidatedFromIds]
        : [],
    });
  }

  // Rule B: Ensure every unresolved Task 2 contradiction has a prioritized clarification question
  for (const c of contradictions) {
    if (c.status === 'RESOLVED') continue;
    const alreadyPresent = candidates.some(
      (cand) =>
        cand.relatedContradictionId === c.id ||
        computeTokenJaccard(cand.questionText, c.clarificationQuestion) >= 0.45,
    );
    if (!alreadyPresent) {
      candidates.push({
        id: `Q-${c.id}`,
        questionText: c.clarificationQuestion,
        reason: c.explanation,
        relatedRequirementIds: [c.id],
        relatedContradictionId: c.id,
        relatedUncertainty: `Contradiction (${c.category ?? 'other'}): ${c.firstStatement} vs. ${c.secondStatement}`,
        originalEvidence: `A: "${c.firstEvidenceQuotation}" | B: "${c.secondEvidenceQuotation}"`,
        topic: detectQuestionTopic(`${c.clarificationQuestion} ${c.firstStatement} ${c.secondStatement}`),
        hintBlocksDependentDecision: true,
        status: 'OPEN',
        clientAnswer: null,
        answeredAt: null,
        consolidatedFromIds: [],
      });
    }
  }

  // Safe fallback for missing/sparse AI questions:
  // Always surface genuine uncovered missingInformation items and unverified/UNCLEAR requirements
  // (deduplication & confirmation suppression will merge/skip any already-covered items).
  let missSeq = 1;
  for (const m of missingInformation) {
    const fb = buildFallbackQuestionForMissingInfo(m, missSeq++);
    if (
      !isAlreadyExplicitlyConfirmed(
        fb.questionText,
        [],
        requirements,
        knownConstraints,
        contradictions,
      )
    ) {
      const fbTopic = detectQuestionTopic(`${fb.questionText} ${fb.reason}`);
      const alreadyCovered = candidates.some((cand) =>
        areQuestionsOverlapping(
          { questionText: cand.questionText, topic: cand.topic, relatedContradictionId: cand.relatedContradictionId },
          { questionText: fb.questionText, topic: fbTopic, relatedContradictionId: null },
        ),
      );
      if (!alreadyCovered) {
        candidates.push({
          id: fb.id,
          questionText: fb.questionText,
          reason: fb.reason,
          relatedRequirementIds: [fb.relatedRequirementId],
          relatedContradictionId: null,
          relatedUncertainty: fb.relatedUncertainty,
          originalEvidence: null,
          topic: fbTopic,
          status: 'OPEN',
          clientAnswer: null,
          answeredAt: null,
          consolidatedFromIds: [],
        });
      }
    }
  }

  for (const req of requirements) {
    if (req.classification === 'CONFIRMED' && req.evidenceVerified && !req.isConditional) continue;
    const reqTopic = detectQuestionTopic(req.description);
    const alreadyCovered = candidates.some(
      (cand) =>
        cand.relatedRequirementIds.includes(req.id) ||
        computeTokenJaccard(cand.questionText, req.description) >= 0.4 ||
        (reqTopic !== 'general' && cand.topic === reqTopic),
    );
    if (alreadyCovered) continue;

    // Only auto-generate per-requirement fallback when AI gave no questions OR requirement was downgraded/unverified
    if (candidates.length > 0 && req.evidenceVerified && req.classification === 'UNCLEAR' && !req.isConditional) {
      continue;
    }

    const qText = req.isConditional
      ? `Should "${req.description}" be included in the initial scope or deferred as optional?`
      : `Should "${req.description}" be included as a confirmed requirement, and what specific criteria apply?`;

    candidates.push({
      id: `Q-${req.id}`,
      questionText: qText,
      reason: req.explanation,
      relatedRequirementIds: [req.id],
      relatedContradictionId: null,
      relatedUncertainty: req.description,
      originalEvidence: req.evidenceVerified ? req.evidenceQuotation : null,
      topic: detectQuestionTopic(`${qText} ${req.description}`),
      status: 'OPEN',
      clientAnswer: null,
      answeredAt: null,
      consolidatedFromIds: [],
    });
  }

  // Rule C: Consolidate overlapping/duplicate questions while preserving traceability to all affected requirements
  const consolidated: CandidateQuestion[] = [];
  for (const cand of candidates) {
    const existingIdx = consolidated.findIndex((kept) => areQuestionsOverlapping(kept, cand));
    if (existingIdx < 0) {
      consolidated.push(cand);
      continue;
    }

    const kept = consolidated[existingIdx];
    const mergedReqIds = Array.from(
      new Set([...kept.relatedRequirementIds, ...cand.relatedRequirementIds]),
    );
    const mergedEvidence =
      kept.originalEvidence && cand.originalEvidence && kept.originalEvidence !== cand.originalEvidence
        ? `${kept.originalEvidence} | ${cand.originalEvidence}`
        : kept.originalEvidence || cand.originalEvidence;
    const preferCandidateText = cand.questionText.length > kept.questionText.length;

    consolidated[existingIdx] = {
      ...kept,
      questionText: preferCandidateText ? cand.questionText : kept.questionText,
      reason: kept.reason.length >= cand.reason.length ? kept.reason : cand.reason,
      relatedRequirementIds: mergedReqIds,
      relatedContradictionId: kept.relatedContradictionId ?? cand.relatedContradictionId,
      relatedUncertainty: kept.relatedUncertainty || cand.relatedUncertainty,
      originalEvidence: mergedEvidence,
      hintBlocksDependentDecision:
        Boolean(kept.hintBlocksDependentDecision) || Boolean(cand.hintBlocksDependentDecision),
      hintConsequenceIfUnanswered:
        kept.hintConsequenceIfUnanswered || cand.hintConsequenceIfUnanswered,
      consolidatedFromIds: Array.from(
        new Set([
          ...kept.consolidatedFromIds,
          ...(kept.id !== cand.id ? [cand.id] : []),
          ...cand.consolidatedFromIds,
        ]),
      ),
    };
  }

  // Evaluate 5 dimensions & score every consolidated question
  const scored: ClarificationQuestion[] = consolidated.map((item) => {
    const relatedReqs = requirements.filter((r) => item.relatedRequirementIds.includes(r.id));
    const relatedContradiction = item.relatedContradictionId
      ? contradictions.find((c) => c.id === item.relatedContradictionId) ?? null
      : null;

    const evaluated = evaluateQuestionImpact({
      questionText: item.questionText,
      reason: item.reason,
      relatedRequirements: relatedReqs,
      relatedContradiction,
      originalRequest,
      allRequirements: requirements,
      hintBlocksDependentDecision: item.hintBlocksDependentDecision,
      hintConsequenceIfUnanswered: item.hintConsequenceIfUnanswered,
    });

    const primaryReqId = item.relatedRequirementIds[0] || item.relatedContradictionId || 'GENERAL';
    const relatedUncertainty =
      item.relatedUncertainty ||
      (relatedContradiction
        ? `Contradiction (${relatedContradiction.category ?? 'other'}): ${relatedContradiction.firstStatement} vs. ${relatedContradiction.secondStatement}`
        : relatedReqs.length > 0
          ? relatedReqs.map((r) => `${r.id}: ${r.description}`).join('; ')
          : item.reason);

    return {
      id: item.id,
      questionText: item.questionText,
      reason: item.reason,
      relatedRequirementId: primaryReqId,
      relatedRequirementIds: item.relatedRequirementIds,
      relatedContradictionId: item.relatedContradictionId,
      relatedUncertainty,
      originalEvidence: item.originalEvidence,
      priority: evaluated.priority,
      impactScores: evaluated.scores,
      scopeImpact: evaluated.scores.scopeImpact,
      budgetImpact: evaluated.scores.budgetImpact,
      timelineImpact: evaluated.scores.timelineImpact,
      functionalityImpact: evaluated.scores.functionalityImpact,
      dependencyImpact: evaluated.scores.dependencyImpact,
      impactScore: evaluated.impactScore,
      priorityExplanation: evaluated.priorityExplanation,
      consequenceIfUnanswered: evaluated.consequenceIfUnanswered,
      blocksDependentDecision: evaluated.blocksDependentDecision,
      status: item.status,
      clientAnswer: item.clientAnswer,
      answeredAt: item.answeredAt,
      consolidatedFromIds: item.consolidatedFromIds,
    };
  });

  // Sort deterministically:
  // 1. Highest overall impactScore
  // 2. Blocks a dependent decision
  // 3. Number / significance of affected requirements (+ contradiction weight)
  // 4. Deterministic alphabetical tie-breakers (questionText, then id)
  scored.sort((a, b) => {
    const scoreDiff = (b.impactScore ?? 0) - (a.impactScore ?? 0);
    if (scoreDiff !== 0) return scoreDiff;

    const blockDiff =
      Number(Boolean(b.blocksDependentDecision)) - Number(Boolean(a.blocksDependentDecision));
    if (blockDiff !== 0) return blockDiff;

    const sigA =
      (a.relatedRequirementIds?.length ?? 0) + (a.relatedContradictionId ? 1 : 0);
    const sigB =
      (b.relatedRequirementIds?.length ?? 0) + (b.relatedContradictionId ? 1 : 0);
    if (sigB !== sigA) return sigB - sigA;

    const textCmp = a.questionText.toLowerCase().localeCompare(b.questionText.toLowerCase());
    if (textCmp !== 0) return textCmp;

    return a.id.localeCompare(b.id);
  });

  return scored;
}

export interface AnswerClarificationQuestionInput {
  questionId: string;
  answerText: string;
  answeredByClient?: boolean;
  originalTranscript?: string;
  followUpHistory?: Array<{
    followUpQuestion: string;
    answerText: string;
    askedAt: string;
  }>;
}

export interface AnswerClarificationQuestionResult {
  analysis: StructuredAnalysis;
  answeredQuestion: ClarificationQuestion;
}

/**
 * Records a client's answer on a clarification question while preserving the original
 * question text, evidence, and impact breakdown untouched.
 */
export function answerClarificationQuestion(
  analysis: StructuredAnalysis,
  input: AnswerClarificationQuestionInput,
): AnswerClarificationQuestionResult {
  const trimmedAnswer = typeof input.answerText === 'string' ? input.answerText.trim() : '';
  if (!trimmedAnswer) {
    throw new Error('A non-empty answer is required to mark a clarification question as answered.');
  }

  const targetId = typeof input.questionId === 'string' ? input.questionId.trim() : '';
  const idx = analysis.clarificationQuestions.findIndex((q) => q.id === targetId);
  if (idx < 0) {
    throw new Error(`Clarification question "${targetId}" was not found in this analysis.`);
  }

  const existing = analysis.clarificationQuestions[idx];
  const trimmedTranscript =
    typeof input.originalTranscript === 'string' ? input.originalTranscript.trim() : '';
  const answeredQuestion: ClarificationQuestion = {
    ...existing,
    status: 'ANSWERED',
    clientAnswer: trimmedAnswer,
    answeredAt: new Date().toISOString(),
    ...(trimmedTranscript
      ? { originalTranscript: existing.originalTranscript ?? trimmedTranscript }
      : {}),
    ...(Array.isArray(input.followUpHistory) && input.followUpHistory.length > 0
      ? { followUpHistory: input.followUpHistory }
      : {}),
  };

  const nextQuestions = analysis.clarificationQuestions.map((q, i) =>
    i === idx ? answeredQuestion : q,
  );

  return {
    analysis: {
      ...analysis,
      clarificationQuestions: nextQuestions,
    },
    answeredQuestion,
  };
}

export interface ResolveContradictionInput {
  contradictionId: string;
  chosenOption: 'A' | 'B' | 'CUSTOM';
  clarificationText: string;
  resolvedByClient: boolean;
}

export interface ResolveContradictionResult {
  analysis: StructuredAnalysis;
  resolvedContradiction: ContradictionItem;
}

/**
 * Resolves a detected contradiction ONLY when valid, non-empty client clarification
 * is explicitly supplied. Preserves both original statements and both exact supporting
 * quotations verbatim in history.
 */
export function resolveContradictionWithClarification(
  analysis: StructuredAnalysis,
  input: ResolveContradictionInput,
): ResolveContradictionResult {
  if (input.resolvedByClient !== true) {
    throw new Error(
      'Contradictions cannot be automatically resolved by AI; explicit client clarification is required.',
    );
  }

  const trimmedClarification =
    typeof input.clarificationText === 'string' ? input.clarificationText.trim() : '';
  if (trimmedClarification.length < 2) {
    throw new Error('A valid non-empty client clarification is required to resolve a contradiction.');
  }

  const targetId = typeof input.contradictionId === 'string' ? input.contradictionId.trim() : '';
  const idx = analysis.contradictions.findIndex((c) => c.id === targetId);
  if (idx < 0) {
    throw new Error(`Contradiction "${targetId}" was not found in this analysis.`);
  }

  const existing = analysis.contradictions[idx];
  const resolvedAt = new Date().toISOString();

  let clarifiedInstructionSummary = `Client clarified: ${trimmedClarification}`;
  if (input.chosenOption === 'A') {
    clarifiedInstructionSummary = `Client confirmed Statement A ("${existing.firstStatement}"): ${trimmedClarification}`;
  } else if (input.chosenOption === 'B') {
    clarifiedInstructionSummary = `Client confirmed Statement B ("${existing.secondStatement}"): ${trimmedClarification}`;
  }

  const resolvedContradiction: ContradictionItem = {
    ...existing,
    // Explicitly preserve original statements and quotations untouched
    firstStatement: existing.firstStatement,
    statementA: existing.statementA ?? existing.firstStatement,
    firstEvidenceQuotation: existing.firstEvidenceQuotation,
    quotationA: existing.quotationA ?? existing.firstEvidenceQuotation,
    secondStatement: existing.secondStatement,
    statementB: existing.statementB ?? existing.secondStatement,
    secondEvidenceQuotation: existing.secondEvidenceQuotation,
    quotationB: existing.quotationB ?? existing.secondEvidenceQuotation,
    status: 'RESOLVED',
    resolution: {
      resolvedByClient: true,
      chosenOption: input.chosenOption,
      clarificationText: trimmedClarification,
      clarifiedInstructionSummary,
      resolvedAt,
    },
  };

  const nextContradictions = analysis.contradictions.map((item, i) =>
    i === idx ? resolvedContradiction : item,
  );

  return {
    analysis: {
      ...analysis,
      contradictions: nextContradictions,
    },
    resolvedContradiction,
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
