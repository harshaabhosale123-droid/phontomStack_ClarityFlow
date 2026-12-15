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
export const ContradictionCategorySchema = z.enum([
  'functionality',
  'platform',
  'budget',
  'timeline',
  'scope',
  'dependency',
  'other',
]);
export const ContradictionStatusSchema = z.enum(['OPEN', 'RESOLVED', 'NEEDS_REVIEW']);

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

function addDuplicateIdIssues(
  items: ReadonlyArray<{ id: string }>,
  ctx: z.RefinementCtx,
  fieldPath: string,
) {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    const normalized = item.id.trim().toLowerCase();
    if (seen.has(normalized)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [fieldPath, index, 'id'],
        message: `Duplicate ID "${item.id}" in ${fieldPath}. Item IDs must be unique.`,
      });
    }
    seen.add(normalized);
  });
}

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
        category: ContradictionCategorySchema.optional(),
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
        relatedUncertainty: z.string().max(400).optional(),
        consequenceIfUnanswered: z.string().max(600).optional(),
        blocksDependentDecision: z.boolean().optional(),
      }),
    )
    .max(40),
}).superRefine((data, ctx) => {
  addDuplicateIdIssues(data.requirements, ctx, 'requirements');
  addDuplicateIdIssues(data.contradictions, ctx, 'contradictions');
  addDuplicateIdIssues(data.requestedDeliverables, ctx, 'requestedDeliverables');
  addDuplicateIdIssues(data.clarificationQuestions, ctx, 'clarificationQuestions');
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

export const ScopeGuardRequestSchema = z
  .object({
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
  })
  .superRefine((data, ctx) => {
    addDuplicateIdIssues(data.approvedScope, ctx, 'approvedScope');
  });

export const RawScopeGuardSchema = z
  .object({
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
  })
  .superRefine((data, ctx) => {
    addDuplicateIdIssues(data.detectedChanges, ctx, 'detectedChanges');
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

export const ClarityChatPerspectiveSchema = z.enum(['freelancer', 'client', 'joint']);

export const ClarityChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(2000),
});

export const ClarityChatRequestSchema = z.object({
  perspective: ClarityChatPerspectiveSchema.optional().default('joint'),
  history: z.array(ClarityChatMessageSchema).max(10).optional().default([]),
  message: z
    .string()
    .trim()
    .min(2, 'Please enter at least 2 characters.')
    .max(1200, 'Message exceeds the 1,200-character limit.'),
});

export type ClarityChatPerspective = z.infer<typeof ClarityChatPerspectiveSchema>;
export type ClarityChatRequest = z.infer<typeof ClarityChatRequestSchema>;

export const MailCategorySchema = z.enum([
  'clarification',
  'proposal',
  'scope_notice',
  'client_reply',
  'general',
]);

export const DraftMailRequestSchema = z.object({
  projectName: z.string().trim().min(1).max(160),
  clientName: z.string().trim().min(1).max(120),
  freelancerName: z.string().trim().max(120).optional(),
  category: MailCategorySchema,
  overviewSummary: z.string().trim().max(3000).optional(),
  openQuestions: z.array(z.string().trim().max(500)).max(25).optional(),
  confirmedScope: z.array(z.string().trim().max(500)).max(50).optional(),
  customContext: z.string().trim().max(2500).optional(),
});

export const RawDraftMailSchema = z.object({
  subject: z.string().trim().min(3).max(200),
  body: z.string().trim().min(10).max(5000),
});

export const SendMailRequestSchema = z.object({
  recipientEmail: z.string().trim().email('Valid recipient email is required.').max(200),
  recipientName: z.string().trim().min(1).max(120),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(8000),
});

export const ClarifyClientRequestSchema = z.object({
  projectTitle: z.string().trim().max(160).optional(),
  rawRequest: z
    .string()
    .trim()
    .min(15, 'Please describe your project request in at least 15 characters.')
    .max(25000, 'Project request exceeds the 25,000-character limit.'),
  budgetHint: z.string().trim().max(120).optional(),
  timelineHint: z.string().trim().max(120).optional(),
  clientAnswers: z.record(z.string(), z.string().max(1000)).optional(),
});

export const PublishClientRequestSchema = z.object({
  clientName: z.string().trim().min(1).max(120),
  clientEmail: z.string().trim().email('Valid client email is required.').max(200),
  companyName: z.string().trim().max(120).optional(),
  projectTitle: z.string().trim().min(2).max(160),
  rawRequest: z.string().trim().min(15).max(25000),
  clarifiedSummary: z.string().trim().min(5).max(8000),
  targetCategory: z.string().trim().max(120).optional().default('General Project'),
  budgetHint: z.string().trim().max(120).optional().default('To be quoted'),
  timelineHint: z.string().trim().max(120).optional().default('To be confirmed'),
  confirmedScope: z.array(z.string().trim().min(1).max(800)).max(100),
  deliverables: z.array(z.string().trim().min(1).max(800)).max(100),
  clarificationQuestions: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        questionText: z.string().min(1).max(600),
        priority: QuestionPrioritySchema,
      }),
    )
    .max(40),
  clientAnswers: z.record(z.string(), z.string().max(1000)).default({}),
  structuredAnalysis: z.record(z.string(), z.unknown()),
});

export const ResolveContradictionRequestSchema = z.object({
  contradictionId: z.string().trim().min(1, 'Contradiction ID is required.').max(60),
  chosenOption: z.enum(['A', 'B', 'CUSTOM']),
  clarificationText: z
    .string()
    .trim()
    .min(2, 'Client clarification text is required to resolve a contradiction.')
    .max(2000, 'Client clarification exceeds the 2,000-character limit.'),
  resolvedByClient: z.literal(true),
  analysis: z.record(z.string(), z.unknown()),
});

export const ClarificationFollowUpTurnSchema = z.object({
  followUpQuestion: z.string().trim().min(1).max(600),
  answerText: z.string().trim().max(2000),
  askedAt: z.string().trim().min(1).max(80),
});

export const AnswerClarificationQuestionRequestSchema = z.object({
  questionId: z.string().trim().min(1, 'Question ID is required.').max(60),
  answerText: z
    .string()
    .trim()
    .min(1, 'A non-empty answer is required to mark a clarification question as answered.')
    .max(2000, 'Answer exceeds the 2,000-character limit.'),
  answeredByClient: z.literal(true).optional().default(true),
  originalTranscript: z.string().trim().max(2000).optional(),
  followUpHistory: z.array(ClarificationFollowUpTurnSchema).max(10).optional(),
  analysis: z.record(z.string(), z.unknown()),
});

export const VoiceFollowUpRequestSchema = z.object({
  questionText: z.string().trim().min(1).max(600),
  reason: z.string().trim().max(600).optional().default(''),
  relatedRequirementText: z.string().trim().max(600).optional().default(''),
  verifiedEvidence: z.string().trim().max(800).optional().default(''),
  clientTranscript: z.string().trim().min(1).max(2000),
  contradictionStatements: z
    .object({
      statementA: z.string().trim().max(600),
      statementB: z.string().trim().max(600),
    })
    .optional(),
});


