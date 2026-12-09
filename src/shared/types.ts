export type RequirementClassification = 'CONFIRMED' | 'UNCLEAR' | 'MISSING';
export type DeliverableStatus = 'CONFIRMED' | 'UNCLEAR' | 'CONDITIONAL';
export type QuestionPriority = 'HIGH' | 'MEDIUM' | 'LOW';
export type ProjectStatus = 'draft' | 'analyzing' | 'clarifying' | 'approved' | 'archived';
export type ScopeChangeClassification =
  | 'IN_SCOPE'
  | 'NEW_SCOPE'
  | 'UNCLEAR'
  | 'POTENTIAL_CONFLICT';
export type FreelancerDecision =
  | 'pending'
  | 'approved_new_version'
  | 'declined'
  | 'clarification_requested';

export type PlanId = 'starter' | 'professional' | 'agency';
export type AccountType = 'freelancer' | 'agency' | 'consultant';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  profileImage?: string;
  accountType: AccountType;
  plan: PlanId;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClientRecord {
  clientId: string;
  ownerUid: string;
  name: string;
  company?: string;
  email?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectRecord {
  projectId: string;
  ownerUid: string;
  projectName: string;
  clientId?: string;
  clientName: string;
  clientEmail?: string;
  projectDescription: string;
  projectStatus: ProjectStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EvidenceTextItem {
  text: string;
  supportingEvidence: string;
  evidenceVerified: boolean;
}

export interface ExtractedRequirement {
  id: string;
  description: string;
  classification: RequirementClassification;
  evidenceQuotation: string;
  evidenceVerified: boolean;
  evidenceNote: string;
  isConditional: boolean;
  conditionalTrigger: string | null;
  explanation: string;
}

export interface ContradictionItem {
  id: string;
  firstStatement: string;
  firstEvidenceQuotation: string;
  firstQuoteVerified: boolean;
  secondStatement: string;
  secondEvidenceQuotation: string;
  secondQuoteVerified: boolean;
  sourceQuotesVerified: boolean;
  explanation: string;
  clarificationQuestion: string;
}

export interface MissingInfoItem {
  category:
    | 'Project goals'
    | 'Target audience'
    | 'Features'
    | 'Budget'
    | 'Timeline'
    | 'Platform'
    | 'Technical requirements'
    | 'Design expectations'
    | 'Integrations'
    | 'Acceptance criteria';
  description: string;
  whyItMatters: string;
}

export interface ClarificationQuestion {
  id: string;
  questionText: string;
  reason: string;
  relatedRequirementId: string;
  priority: QuestionPriority;
}

export interface DeliverableItem {
  id: string;
  name: string;
  description: string;
  supportingEvidence: string;
  evidenceVerified: boolean;
  status: DeliverableStatus;
}

export interface StructuredAnalysis {
  projectOverview: {
    summary: string;
    supportingEvidence: string;
    evidenceVerified: boolean;
  };
  clientObjectives: EvidenceTextItem[];
  requirements: ExtractedRequirement[];
  missingInformation: MissingInfoItem[];
  contradictions: ContradictionItem[];
  requestedDeliverables: DeliverableItem[];
  knownConstraints: EvidenceTextItem[];
  unresolvedDecisions: string[];
  clarificationQuestions: ClarificationQuestion[];
  promptInjectionGuard: {
    untrustedInputIsolated: boolean;
    embeddedInstructionsIgnored: boolean;
  };
  analyzedAt: string;
}

export interface AnalysisRecord {
  analysisId: string;
  ownerUid: string;
  projectId: string;
  originalClientRequest: string;
  structuredAnalysis: StructuredAnalysis;
  internalNotes?: string;
  resolvedQuestionIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScopeItem {
  id: string;
  title: string;
  description: string;
  sourceRequirementId?: string;
  evidenceQuotation?: string;
}

export interface ScopeVersionRecord {
  versionId: string;
  ownerUid: string;
  projectId: string;
  versionNumber: number;
  approvedScope: ScopeItem[];
  approvalStatus: 'approved' | 'superseded';
  notes?: string;
  approvedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DetectedScopeChange {
  id: string;
  summary: string;
  newRequestQuotation: string;
  quoteVerified: boolean;
  relatedApprovedScopeItem: string | null;
  reason: string;
  classification: ScopeChangeClassification;
  suggestedClarificationQuestion: string;
}

export interface ChangeRequestRecord {
  changeRequestId: string;
  ownerUid: string;
  projectId: string;
  scopeVersionId: string;
  originalRequest: string;
  detectedChanges: DetectedScopeChange[];
  status: 'pending_review' | 'reviewed' | 'resolved';
  freelancerDecision: FreelancerDecision;
  decisionNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProposalMilestone {
  id: string;
  title: string;
  deliverablesSummary: string;
  targetDate: string;
}

export interface ProposalRecord {
  proposalId: string;
  ownerUid: string;
  projectId: string;
  title: string;
  overview: string;
  confirmedScope: string[];
  deliverables: string[];
  exclusions: string[];
  assumptions: string[];
  milestones: ProposalMilestone[];
  revisionPolicy: string;
  price: string;
  paymentTerms: string;
  timeline: string;
  acceptanceTerms: string;
  status: 'draft' | 'ready';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IntakeLinkRecord {
  linkId: string;
  ownerUid: string;
  projectId: string;
  tokenHash: string;
  label: string;
  revoked: boolean;
  expiresAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScopeGuardEvaluation {
  detectedChanges: DetectedScopeChange[];
  autoApproved: false;
  baselineModified: false;
  requiresFreelancerDecision: true;
  evaluatedAt: string;
}

export interface DraftProposalOutput {
  overview: string;
  exclusions: string[];
  assumptions: string[];
  acceptanceTerms: string;
}
