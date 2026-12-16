import type { ExtractedRequirement, StructuredAnalysis } from '../shared/types';

export type BriefWorkflowStepId = 1 | 2 | 3 | 4 | 5;

export interface BriefWorkflowStepDef {
  id: BriefWorkflowStepId;
  title: string;
  shortTitle: string;
  actionSummary: string;
}

export const BRIEF_WORKFLOW_STEPS: readonly BriefWorkflowStepDef[] = [
  {
    id: 1,
    title: 'Add Client Request',
    shortTitle: 'Add Request',
    actionSummary: 'Paste raw client messages or fill out the structured intake form, then analyze.',
  },
  {
    id: 2,
    title: 'Review Requirements',
    shortTitle: 'Requirements',
    actionSummary: 'Verify each extracted requirement against its exact client quote and check meaning.',
  },
  {
    id: 3,
    title: 'Resolve Contradictions',
    shortTitle: 'Contradictions',
    actionSummary: 'Compare conflicting client statements side by side and record client clarification.',
  },
  {
    id: 4,
    title: 'Answer Important Questions',
    shortTitle: 'Clarifications',
    actionSummary: 'Prioritize HIGH, MEDIUM, and LOW impact questions and record client answers.',
  },
  {
    id: 5,
    title: 'Review Final Brief',
    shortTitle: 'Final Brief',
    actionSummary: 'Confirm verified scope items, review unresolved warnings, export PDF, or lock scope.',
  },
] as const;

export const CONTRADICTION_RESOLUTION_PREFIX = 'contradiction:';

export function getContradictionResolutionKey(contradictionId: string): string {
  return `${CONTRADICTION_RESOLUTION_PREFIX}${contradictionId}`;
}

export function isContradictionResolved(resolvedIds: string[], contradictionId: string): boolean {
  return resolvedIds.includes(getContradictionResolutionKey(contradictionId));
}

export function countResolvedQuestions(
  analysis: StructuredAnalysis | null,
  resolvedIds: string[],
): number {
  if (!analysis) return 0;
  return analysis.clarificationQuestions.filter(
    (q) => q.status === 'ANSWERED' || resolvedIds.includes(q.id),
  ).length;
}

export function countResolvedContradictions(
  analysis: StructuredAnalysis | null,
  resolvedIds: string[],
): number {
  if (!analysis) return 0;
  return analysis.contradictions.filter(
    (c) => c.status === 'RESOLVED' || isContradictionResolved(resolvedIds, c.id),
  ).length;
}

export interface BriefWorkflowStateInput {
  currentStep: BriefWorkflowStepId;
  hasSavedAnalysis: boolean;
  confirmedSteps: ReadonlySet<BriefWorkflowStepId> | readonly BriefWorkflowStepId[];
  analysis: StructuredAnalysis | null;
  resolvedIds: string[];
  hasApprovedScope: boolean;
  hasFinalizedInSession?: boolean;
}

export type BriefStepVisualState = 'completed' | 'current' | 'available' | 'locked';

export interface BriefStepStatus {
  id: BriefWorkflowStepId;
  title: string;
  shortTitle: string;
  actionSummary: string;
  state: BriefStepVisualState;
  completed: boolean;
  canNavigate: boolean;
}

export interface BriefWorkflowGuidance {
  steps: BriefStepStatus[];
  currentStep: BriefStepStatus;
  completedCount: number;
  totalCount: number;
  canGoBack: boolean;
  previousStep: BriefStepStatus | null;
  nextStep: BriefStepStatus | null;
  nextActionText: string;
}

export function computeBriefWorkflowGuidance(
  input: BriefWorkflowStateInput,
): BriefWorkflowGuidance {
  const confirmed =
    input.confirmedSteps instanceof Set ? input.confirmedSteps : new Set(input.confirmedSteps);
  const { hasSavedAnalysis, analysis, resolvedIds, hasApprovedScope, hasFinalizedInSession } =
    input;

  const contradictionCount = analysis?.contradictions.length ?? 0;
  const resolvedContradictionCount = countResolvedContradictions(analysis, resolvedIds);
  const questionCount = analysis?.clarificationQuestions.length ?? 0;
  const resolvedQuestionCount = countResolvedQuestions(analysis, resolvedIds);

  const isCompletedById: Record<BriefWorkflowStepId, boolean> = {
    1: hasSavedAnalysis,
    2: hasSavedAnalysis && (confirmed.has(2) || hasApprovedScope),
    3:
      hasSavedAnalysis &&
      (confirmed.has(3) ||
        (contradictionCount > 0 && resolvedContradictionCount >= contradictionCount)),
    4:
      hasSavedAnalysis &&
      (confirmed.has(4) || (questionCount > 0 && resolvedQuestionCount >= questionCount)),
    5: hasSavedAnalysis && (hasApprovedScope || Boolean(hasFinalizedInSession)),
  };

  const steps: BriefStepStatus[] = BRIEF_WORKFLOW_STEPS.map((def) => {
    const completed = isCompletedById[def.id];
    const canNavigate = def.id === 1 ? true : hasSavedAnalysis;

    let state: BriefStepVisualState;
    if (input.currentStep === def.id) {
      state = 'current';
    } else if (!canNavigate) {
      state = 'locked';
    } else if (completed) {
      state = 'completed';
    } else {
      state = 'available';
    }

    return {
      ...def,
      state,
      completed,
      canNavigate,
    };
  });

  const currentStep = steps.find((s) => s.id === input.currentStep) ?? steps[0];
  const previousStep =
    currentStep.id > 1 ? steps.find((s) => s.id === currentStep.id - 1) ?? null : null;
  const nextStep =
    currentStep.id < 5 ? steps.find((s) => s.id === currentStep.id + 1) ?? null : null;

  let nextActionText = currentStep.actionSummary;
  if (currentStep.id === 1 && !hasSavedAnalysis) {
    nextActionText =
      'Paste or enter the client request below, then click "Analyze Client Request" to extract and verify requirements.';
  } else if (currentStep.id === 1 && hasSavedAnalysis) {
    nextActionText =
      'Client request analyzed. Re-analyze updated text below or click "Review Extracted Requirements" to continue.';
  } else if (currentStep.id === 2 && analysis) {
    const unverifiedCount = analysis.requirements.filter(
      (r) => r.verificationStatus === 'UNVERIFIED' || !r.evidenceVerified,
    ).length;
    const mismatchCount = analysis.requirements.filter(
      (r) => r.semanticSupportStatus === 'MISMATCH_SUSPECTED',
    ).length;
    if (unverifiedCount > 0 || mismatchCount > 0) {
      nextActionText = `Check ${unverifiedCount + mismatchCount} flagged requirement(s) with unverified or mismatched quotes before selecting confirmed scope, then click "Continue to Next Step".`;
    } else {
      nextActionText =
        'Confirm requirement wording and select items for the scope baseline, then click "Continue to Next Step".';
    }
  } else if (currentStep.id === 3 && analysis) {
    if (contradictionCount === 0) {
      nextActionText =
        'No contradictions were found in this client request. Click "Continue to Next Step" to review clarification questions.';
    } else {
      nextActionText = `${resolvedContradictionCount} of ${contradictionCount} contradiction(s) marked resolved. Review each pair of statements, then click "Continue to Next Step".`;
    }
  } else if (currentStep.id === 4 && analysis) {
    if (questionCount === 0) {
      nextActionText =
        'No open clarification questions remain. Review missing information or add private notes, then click "Generate Project Brief".';
    } else {
      nextActionText = `${resolvedQuestionCount} of ${questionCount} question(s) marked answered. Check off answered items or add notes, then click "Generate Project Brief".`;
    }
  } else if (currentStep.id === 5) {
    nextActionText = hasApprovedScope
      ? 'Scope baseline is locked. Save any final edits, export the client PDF, or send via Client Mail.'
      : 'Review the full brief and warnings below, save your changes, lock an approved scope baseline, and export a PDF.';
  }

  return {
    steps,
    currentStep,
    completedCount: steps.filter((s) => s.completed).length,
    totalCount: steps.length,
    canGoBack: Boolean(previousStep && previousStep.canNavigate),
    previousStep,
    nextStep,
    nextActionText,
  };
}

export interface RequirementVerificationDisplay {
  quoteLabel: string;
  quoteTone: 'cyan' | 'rose';
  quoteTooltip: string;
  semanticWarningLabel: string | null;
  semanticWarningTooltip: string | null;
}

export function describeRequirementVerification(
  req: ExtractedRequirement,
): RequirementVerificationDisplay {
  const isVerified = req.verificationStatus === 'VERIFIED' || req.evidenceVerified;
  const quoteLabel = isVerified ? 'QUOTE VERIFIED' : 'UNVERIFIED QUOTE';
  const quoteTooltip = isVerified
    ? 'This quotation appears verbatim in the original client text.'
    : 'This quotation could not be matched verbatim in the client text and cannot remain CONFIRMED.';

  let semanticWarningLabel: string | null = null;
  let semanticWarningTooltip: string | null = null;

  if (req.semanticSupportStatus === 'MISMATCH_SUSPECTED') {
    semanticWarningLabel = 'MISMATCH SUSPECTED';
    semanticWarningTooltip =
      'The quote exists in the source text, but its wording may not actually support this requirement. Review carefully before confirming.';
  } else if (!isVerified && req.semanticSupportStatus === 'UNVERIFIED_QUOTE') {
    semanticWarningLabel = 'NEEDS SOURCE EVIDENCE';
    semanticWarningTooltip =
      'No verified client quotation supports this item yet. Clarify with the client before adding to approved scope.';
  }

  return {
    quoteLabel,
    quoteTone: isVerified ? 'cyan' : 'rose',
    quoteTooltip,
    semanticWarningLabel,
    semanticWarningTooltip,
  };
}
