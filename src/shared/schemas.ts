import { z } from 'zod';

export const RequirementClassificationSchema = z.enum(['CONFIRMED', 'UNCLEAR', 'MISSING']);
export const DeliverableStatusSchema = z.enum(['CONFIRMED', 'UNCLEAR', 'CONDITIONAL']);
export const QuestionPrioritySchema = z.enum(['HIGH', 'MEDIUM', 'LOW']);
export const ScopeChangeClassificationSchema = z.enum([
  'IN_SCOPE',
  'NEW_SCOPE',
  'UNCLEAR',
  'POTENTIAL_CONFLICT',
]);

export const MissingCategorySchema = z.enum([
  'Project goals',
  'Target audience',
  'Features',
  'Budget',
  'Timeline',
  'Platform',
  'Technical requirements',
  'Design expectations',
  'Integrations',
  'Acceptance criteria',
]);

export const RawAnalysisSchema = z.object({
  projectOverview: z.object({
    summary: z.string().min(1).max(4000),
    supportingEvidence: z.string().max(1500),
  }),
  clientObjectives: z
    .array(
      z.object({
        text: z.string().min(1).max(600),
        supportingEvidence: z.string().max(1000),
      }),
    )
    .max(25),
  requirements: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        description: z.string().min(1).max(1000),
        classification: RequirementClassificationSchema,
        evidenceQuotation: z.string().max(1200),
        isConditional: z.boolean(),
        explanation: z.string().min(1).max(1200),
      }),
    )
    .max(60),
  missingInformation: z
    .array(
      z.object({
        category: MissingCategorySchema,
        description: z.string().min(1).max(600),
        whyItMatters: z.string().min(1).max(600),
      }),
    )
    .max(20),
  contradictions: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        firstStatement: z.string().min(1).max(800),
        firstEvidenceQuotation: z.string().max(1000),
        secondStatement: z.string().min(1).max(800),
        secondEvidenceQuotation: z.string().max(1000),
        explanation: z.string().min(1).max(1000),
        clarificationQuestion: z.string().min(1).max(600),
      }),
    )
    .max(20),
  requestedDeliverables: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        name: z.string().min(1).max(200),
        description: z.string().min(1).max(800),
        supportingEvidence: z.string().max(1000),
        status: DeliverableStatusSchema,
      }),
    )
    .max(40),
  knownConstraints: z
    .array(
      z.object({
        text: z.string().min(1).max(600),
        supportingEvidence: z.string().max(1000),
      }),
    )
    .max(25),
  unresolvedDecisions: z.array(z.string().min(1).max(500)).max(25),
  clarificationQuestions: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        questionText: z.string().min(1).max(600),
        reason: z.string().min(1).max(600),
        relatedRequirementId: z.string().max(60),
        priority: QuestionPrioritySchema,
      }),
    )
    .max(40),
});

export type RawAnalysisOutput = z.infer<typeof RawAnalysisSchema>;

export const AnalyzeBriefRequestSchema = z.object({
  projectName: z.string().trim().max(160).optional(),
  originalClientRequest: z
    .string()
    .trim()
    .min(10, 'Client request must be at least 10 characters.')
    .max(35000, 'Client request exceeds the 35,000-character limit.'),
});

export const ScopeItemSchema = z.object({
  id: z.string().min(1).max(60),
  title: z.string().min(1).max(240),
  description: z.string().min(1).max(1200),
  sourceRequirementId: z.string().max(60).optional(),
  evidenceQuotation: z.string().max(1200).optional(),
});

export const ScopeGuardRequestSchema = z.object({
  projectName: z.string().trim().max(160).optional(),
  approvedScope: z
    .array(ScopeItemSchema)
    .min(1, 'At least one approved scope item is required.')
    .max(100),
  newClientRequest: z
    .string()
    .trim()
    .min(5, 'New client request must be at least 5 characters.')
    .max(20000, 'New client request exceeds the 20,000-character limit.'),
});

export const RawScopeGuardSchema = z.object({
  detectedChanges: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        summary: z.string().min(1).max(400),
        newRequestQuotation: z.string().max(1000),
        relatedApprovedScopeItem: z.string().max(300).nullable(),
        reason: z.string().min(1).max(1000),
        classification: ScopeChangeClassificationSchema,
        suggestedClarificationQuestion: z.string().min(1).max(600),
      }),
    )
    .max(50),
});

export type RawScopeGuardOutput = z.infer<typeof RawScopeGuardSchema>;

export const DraftProposalRequestSchema = z.object({
  projectName: z.string().trim().min(1).max(160),
  clientName: z.string().trim().min(1).max(120),
  overviewSummary: z.string().trim().max(4000).optional(),
  confirmedScope: z.array(z.string().max(800)).max(100),
  deliverables: z.array(z.string().max(800)).max(100),
  unresolvedDecisions: z.array(z.string().max(500)).max(30).optional(),
});

export const RawDraftProposalSchema = z.object({
  overview: z.string().min(1).max(6000),
  exclusions: z.array(z.string().min(1).max(500)).max(30),
  assumptions: z.array(z.string().min(1).max(500)).max(30),
  acceptanceTerms: z.string().min(1).max(2000),
});
