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
export type PortalRole = 'freelancer' | 'client';
export type FreelancerAvailability = 'available' | 'limited' | 'booked';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  profileImage?: string;
  accountType: AccountType;
  portalRole?: PortalRole;
  headline?: string;
  bio?: string;
  specialty?: string;
  skills?: string[];
  location?: string;
  hourlyRate?: string;
  portfolioUrl?: string;
  availability?: FreelancerAvailability;
  companyName?: string;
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
  latestScopeVersionNumber?: number;
  activeScopeVersionId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type EvidenceVerificationStatus = 'VERIFIED' | 'UNVERIFIED';
export type SemanticSupportStatus =
  | 'QUOTE_MATCHES_NEEDS_REVIEW'
  | 'MISMATCH_SUSPECTED'
  | 'UNVERIFIED_QUOTE';

export interface VerificationSummary {
  totalRequirements: number;
  verifiedQuotes: number;
  unverifiedQuotes: number;
  suspectedMismatches: number;
  conditionalRequirements: number;
  semanticVerificationCompleted: false;
}

export interface EvidenceTextItem {
  text: string;
  supportingEvidence: string;
  evidenceVerified: boolean;
  verificationStatus?: EvidenceVerificationStatus;
}

export interface ExtractedRequirement {
  id: string;
  description: string;
  classification: RequirementClassification;
  evidenceQuotation: string;
  evidenceVerified: boolean;
  verificationStatus?: EvidenceVerificationStatus;
  semanticSupportStatus?: SemanticSupportStatus;
  semanticVerified?: boolean;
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
  verificationStatus?: EvidenceVerificationStatus;
  semanticSupportStatus?: SemanticSupportStatus;
  semanticVerified?: boolean;
  status: DeliverableStatus;
}

export interface StructuredAnalysis {
  sourceText?: string;
  projectOverview: {
    summary: string;
    supportingEvidence: string;
    evidenceVerified: boolean;
    verificationStatus?: EvidenceVerificationStatus;
  };
  clientObjectives: EvidenceTextItem[];
  requirements: ExtractedRequirement[];
  missingInformation: MissingInfoItem[];
  contradictions: ContradictionItem[];
  requestedDeliverables: DeliverableItem[];
  knownConstraints: EvidenceTextItem[];
  unresolvedDecisions: string[];
  clarificationQuestions: ClarificationQuestion[];
  verificationSummary?: VerificationSummary;
  inputBoundary: {
    serializedAsJson: boolean;
    systemInstructionsSeparated: boolean;
    promptInjectionGuaranteedBlocked: false;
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

export type SharedBriefStatus = 'sent' | 'clarified' | 'approved' | 'change_requested';

export interface SharedClarificationQuestion {
  id: string;
  questionText: string;
  priority: QuestionPriority;
}

export interface SharedProposalSummary {
  title: string;
  timeline: string;
  price: string;
  paymentTerms: string;
  revisionPolicy: string;
  exclusions: string[];
}

export interface SharedBriefRecord {
  shareId: string;
  freelancerUid: string;
  freelancerName: string;
  freelancerHeadline?: string;
  freelancerSpecialty?: string;
  projectId: string;
  projectName: string;
  clientName: string;
  clientEmail: string;
  overviewSummary: string;
  confirmedScope: string[];
  deliverables: string[];
  clarificationQuestions: SharedClarificationQuestion[];
  clientAnswers: Record<string, string>;
  clientFeedback?: string;
  proposalSummary?: SharedProposalSummary;
  status: SharedBriefStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MailCategory =
  | 'clarification'
  | 'proposal'
  | 'scope_notice'
  | 'client_reply'
  | 'general';

export interface MailDispatchRecord {
  mailId: string;
  freelancerUid: string;
  projectId: string;
  shareId?: string;
  senderUid: string;
  senderName: string;
  senderRole: PortalRole;
  recipientEmail: string;
  recipientName: string;
  clientEmail: string;
  subject: string;
  body: string;
  category: MailCategory;
  deliveryChannel: 'portal_and_mailto' | 'resend_api';
  status: 'sent' | 'read';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DraftMailOutput {
  subject: string;
  body: string;
}

export type ClientRequestStatus = 'open' | 'accepted' | 'cancelled';

export interface ClientRequestClarificationResult {
  suggestedTitle: string;
  clarifiedSummary: string;
  targetCategory: string;
  budgetHint: string;
  timelineHint: string;
  confirmedScope: string[];
  deliverables: string[];
  clarificationQuestions: SharedClarificationQuestion[];
  structuredAnalysis: StructuredAnalysis;
}

export interface ClientRequestDispatch {
  requestId: string;
  clientUid: string;
  clientName: string;
  clientEmail: string;
  companyName?: string;
  projectTitle: string;
  rawRequest: string;
  clarifiedSummary: string;
  targetCategory: string;
  budgetHint: string;
  timelineHint: string;
  confirmedScope: string[];
  deliverables: string[];
  clarificationQuestions: SharedClarificationQuestion[];
  clientAnswers: Record<string, string>;
  structuredAnalysis: StructuredAnalysis;
  status: ClientRequestStatus;
  acceptedByUid?: string;
  acceptedByName?: string;
  acceptedByEmail?: string;
  acceptedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FreelancerNotification {
  notificationId: string;
  recipientUid: string;
  requestId: string;
  projectTitle: string;
  type: 'proposal_expired' | 'new_request';
  title: string;
  message: string;
  acceptedByName?: string;
  read: boolean;
  createdAt: string;
}

