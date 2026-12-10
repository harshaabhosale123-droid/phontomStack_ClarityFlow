import type {
  AccountType,
  AnalysisRecord,
  ChangeRequestRecord,
  ClientRecord,
  DetectedScopeChange,
  FreelancerAvailability,
  FreelancerDecision,
  IntakeLinkRecord,
  MailCategory,
  MailDispatchRecord,
  PortalRole,
  ProjectRecord,
  ProjectStatus,
  ProposalMilestone,
  ProposalRecord,
  ScopeItem,
  ScopeVersionRecord,
  SharedBriefRecord,
  SharedBriefStatus,
  SharedClarificationQuestion,
  SharedProposalSummary,
  StructuredAnalysis,
  UserProfile,
} from '../shared/types';
import { requireSupabaseClient } from './supabase';

function createId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

function clampString(value: string | undefined | null, maxLen: number): string {
  if (!value) return '';
  return value.trim().slice(0, maxLen);
}

export function formatSupabaseDate(value: unknown): string {
  if (!value) return 'Just now';
  if (value instanceof Date) {
    return value.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = Number((value as { seconds: number }).seconds);
    return new Date(secs * 1000).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  if (typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  }
  return 'Recent';
}

type DbRow = Record<string, unknown>;

function mapUserProfile(row: DbRow): UserProfile {
  return {
    uid: String(row.uid || ''),
    fullName: String(row.full_name || ''),
    email: String(row.email || ''),
    profileImage: String(row.profile_image || ''),
    accountType: (row.account_type as AccountType) || 'freelancer',
    portalRole: (row.portal_role as PortalRole) || 'freelancer',
    headline: String(row.headline || ''),
    bio: String(row.bio || ''),
    specialty: String(row.specialty || ''),
    skills: Array.isArray(row.skills) ? (row.skills as string[]) : [],
    location: String(row.location || ''),
    hourlyRate: String(row.hourly_rate || ''),
    portfolioUrl: String(row.portfolio_url || ''),
    availability: (row.availability as FreelancerAvailability) || 'available',
    companyName: String(row.company_name || ''),
    plan: (row.plan as UserProfile['plan']) || 'starter',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapClient(row: DbRow): ClientRecord {
  return {
    clientId: String(row.client_id || ''),
    ownerUid: String(row.owner_uid || ''),
    name: String(row.name || ''),
    company: String(row.company || ''),
    email: String(row.email || ''),
    notes: String(row.notes || ''),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProject(row: DbRow): ProjectRecord {
  return {
    projectId: String(row.project_id || ''),
    ownerUid: String(row.owner_uid || ''),
    projectName: String(row.project_name || ''),
    clientId: String(row.client_id || ''),
    clientName: String(row.client_name || ''),
    clientEmail: String(row.client_email || ''),
    projectDescription: String(row.project_description || ''),
    projectStatus: (row.project_status as ProjectStatus) || 'draft',
    latestScopeVersionNumber: Number(row.latest_scope_version_number ?? 0),
    activeScopeVersionId: String(row.active_scope_version_id || ''),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAnalysis(row: DbRow): AnalysisRecord {
  return {
    analysisId: String(row.analysis_id || ''),
    ownerUid: String(row.owner_uid || ''),
    projectId: String(row.project_id || ''),
    originalClientRequest: String(row.original_client_request || ''),
    structuredAnalysis: row.structured_analysis as StructuredAnalysis,
    internalNotes: String(row.internal_notes || ''),
    resolvedQuestionIds: Array.isArray(row.resolved_question_ids)
      ? (row.resolved_question_ids as string[])
      : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapScopeVersion(row: DbRow): ScopeVersionRecord {
  return {
    versionId: String(row.version_id || ''),
    ownerUid: String(row.owner_uid || ''),
    projectId: String(row.project_id || ''),
    versionNumber: Number(row.version_number ?? 1),
    approvedScope: Array.isArray(row.approved_scope) ? (row.approved_scope as ScopeItem[]) : [],
    approvalStatus: (row.approval_status as ScopeVersionRecord['approvalStatus']) || 'approved',
    notes: String(row.notes || ''),
    approvedAt: row.approved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapChangeRequest(row: DbRow): ChangeRequestRecord {
  return {
    changeRequestId: String(row.change_request_id || ''),
    ownerUid: String(row.owner_uid || ''),
    projectId: String(row.project_id || ''),
    scopeVersionId: String(row.scope_version_id || ''),
    originalRequest: String(row.original_request || ''),
    detectedChanges: Array.isArray(row.detected_changes)
      ? (row.detected_changes as DetectedScopeChange[])
      : [],
    status: (row.status as ChangeRequestRecord['status']) || 'pending_review',
    freelancerDecision: (row.freelancer_decision as FreelancerDecision) || 'pending',
    decisionNotes: String(row.decision_notes || ''),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProposal(row: DbRow): ProposalRecord {
  return {
    proposalId: String(row.proposal_id || ''),
    ownerUid: String(row.owner_uid || ''),
    projectId: String(row.project_id || ''),
    title: String(row.title || ''),
    overview: String(row.overview || ''),
    confirmedScope: Array.isArray(row.confirmed_scope) ? (row.confirmed_scope as string[]) : [],
    deliverables: Array.isArray(row.deliverables) ? (row.deliverables as string[]) : [],
    exclusions: Array.isArray(row.exclusions) ? (row.exclusions as string[]) : [],
    assumptions: Array.isArray(row.assumptions) ? (row.assumptions as string[]) : [],
    milestones: Array.isArray(row.milestones) ? (row.milestones as ProposalMilestone[]) : [],
    revisionPolicy: String(row.revision_policy || ''),
    price: String(row.price || ''),
    paymentTerms: String(row.payment_terms || ''),
    timeline: String(row.timeline || ''),
    acceptanceTerms: String(row.acceptance_terms || ''),
    status: (row.status as ProposalRecord['status']) || 'draft',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapIntakeLink(row: DbRow): IntakeLinkRecord {
  return {
    linkId: String(row.link_id || ''),
    ownerUid: String(row.owner_uid || ''),
    projectId: String(row.project_id || ''),
    tokenHash: String(row.token_hash || ''),
    label: String(row.label || ''),
    revoked: Boolean(row.revoked),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSharedBrief(row: DbRow): SharedBriefRecord {
  return {
    shareId: String(row.share_id || ''),
    freelancerUid: String(row.freelancer_uid || ''),
    freelancerName: String(row.freelancer_name || ''),
    freelancerHeadline: String(row.freelancer_headline || ''),
    freelancerSpecialty: String(row.freelancer_specialty || ''),
    projectId: String(row.project_id || ''),
    projectName: String(row.project_name || ''),
    clientName: String(row.client_name || ''),
    clientEmail: String(row.client_email || ''),
    overviewSummary: String(row.overview_summary || ''),
    confirmedScope: Array.isArray(row.confirmed_scope) ? (row.confirmed_scope as string[]) : [],
    deliverables: Array.isArray(row.deliverables) ? (row.deliverables as string[]) : [],
    clarificationQuestions: Array.isArray(row.clarification_questions)
      ? (row.clarification_questions as SharedClarificationQuestion[])
      : [],
    clientAnswers:
      row.client_answers && typeof row.client_answers === 'object'
        ? (row.client_answers as Record<string, string>)
        : {},
    clientFeedback: String(row.client_feedback || ''),
    proposalSummary: (row.proposal_summary as SharedProposalSummary | undefined) ?? undefined,
    status: (row.status as SharedBriefStatus) || 'sent',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMailDispatch(row: DbRow): MailDispatchRecord {
  return {
    mailId: String(row.mail_id || ''),
    freelancerUid: String(row.freelancer_uid || ''),
    projectId: String(row.project_id || ''),
    shareId: String(row.share_id || ''),
    senderUid: String(row.sender_uid || ''),
    senderName: String(row.sender_name || ''),
    senderRole: (row.sender_role as PortalRole) || 'freelancer',
    recipientEmail: String(row.recipient_email || ''),
    recipientName: String(row.recipient_name || ''),
    clientEmail: String(row.client_email || ''),
    subject: String(row.subject || ''),
    body: String(row.body || ''),
    category: (row.category as MailCategory) || 'general',
    deliveryChannel:
      (row.delivery_channel as MailDispatchRecord['deliveryChannel']) || 'portal_and_mailto',
    status: (row.status as MailDispatchRecord['status']) || 'sent',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getOrCreateUserProfile(input: {
  uid: string;
  fullName: string;
  email: string;
  profileImage?: string;
  preferredRole?: PortalRole;
}): Promise<UserProfile> {
  const supabase = requireSupabaseClient();
  const { data: existing, error: fetchError } = await supabase
    .from('users')
    .select('*')
    .eq('uid', input.uid)
    .maybeSingle();

  if (fetchError) {
    throw new Error(fetchError.message);
  }

  if (existing) {
    const mapped = mapUserProfile(existing as DbRow);
    if (input.preferredRole && mapped.portalRole !== input.preferredRole) {
      const { data: updated, error: updateError } = await supabase
        .from('users')
        .update({ portal_role: input.preferredRole })
        .eq('uid', input.uid)
        .select('*')
        .single();
      if (updateError) throw new Error(updateError.message);
      return mapUserProfile(updated as DbRow);
    }
    return mapped;
  }

  const chosenRole: PortalRole = input.preferredRole || 'freelancer';
  const rowPayload = {
    uid: input.uid,
    full_name: clampString(
      input.fullName || input.email.split('@')[0] || (chosenRole === 'client' ? 'Client' : 'Freelancer'),
      120,
    ),
    email: clampString(input.email, 200),
    profile_image: clampString(input.profileImage, 500),
    account_type: 'freelancer',
    portal_role: chosenRole,
    headline: chosenRole === 'freelancer' ? 'Independent Freelancer & Delivery Partner' : '',
    bio: '',
    specialty: '',
    skills: [],
    location: '',
    hourly_rate: '',
    portfolio_url: '',
    availability: 'available',
    company_name: '',
    plan: 'starter',
  };

  const { data: created, error: insertError } = await supabase
    .from('users')
    .insert(rowPayload)
    .select('*')
    .single();

  if (insertError) {
    const { data: retry } = await supabase
      .from('users')
      .select('*')
      .eq('uid', input.uid)
      .maybeSingle();
    if (retry) {
      return mapUserProfile(retry as DbRow);
    }
    throw new Error(insertError.message);
  }

  return mapUserProfile(created as DbRow);
}

export interface UserProfileUpdateInput {
  fullName?: string;
  accountType?: AccountType;
  portalRole?: PortalRole;
  profileImage?: string;
  headline?: string;
  bio?: string;
  specialty?: string;
  skills?: string[];
  location?: string;
  hourlyRate?: string;
  portfolioUrl?: string;
  availability?: FreelancerAvailability;
  companyName?: string;
}

export async function updateUserProfile(
  uid: string,
  updates: UserProfileUpdateInput,
): Promise<void> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};

  if (updates.fullName !== undefined) {
    payload.full_name = clampString(updates.fullName, 120) || 'ClarityFlow Member';
  }
  if (updates.accountType !== undefined) payload.account_type = updates.accountType;
  if (updates.portalRole !== undefined) payload.portal_role = updates.portalRole;
  if (updates.profileImage !== undefined) payload.profile_image = clampString(updates.profileImage, 500);
  if (updates.headline !== undefined) payload.headline = clampString(updates.headline, 160);
  if (updates.bio !== undefined) payload.bio = clampString(updates.bio, 2000);
  if (updates.specialty !== undefined) payload.specialty = clampString(updates.specialty, 120);
  if (updates.skills !== undefined) {
    payload.skills = updates.skills
      .map((s) => clampString(s, 48))
      .filter(Boolean)
      .slice(0, 20);
  }
  if (updates.location !== undefined) payload.location = clampString(updates.location, 120);
  if (updates.hourlyRate !== undefined) payload.hourly_rate = clampString(updates.hourlyRate, 60);
  if (updates.portfolioUrl !== undefined) payload.portfolio_url = clampString(updates.portfolioUrl, 500);
  if (updates.availability !== undefined) payload.availability = updates.availability;
  if (updates.companyName !== undefined) payload.company_name = clampString(updates.companyName, 120);

  const { error } = await supabase.from('users').update(payload).eq('uid', uid);
  if (error) throw new Error(error.message);
}

// CLIENTS
export async function listClients(ownerUid: string): Promise<ClientRecord[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .eq('owner_uid', ownerUid)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapClient(row as DbRow));
}

export async function createClient(
  ownerUid: string,
  data: { name: string; company?: string; email?: string; notes?: string },
): Promise<ClientRecord> {
  const supabase = requireSupabaseClient();
  const clientId = createId('cli');
  const { data: created, error } = await supabase
    .from('clients')
    .insert({
      client_id: clientId,
      owner_uid: ownerUid,
      name: clampString(data.name, 120),
      company: clampString(data.company, 120),
      email: clampString(data.email, 200),
      notes: clampString(data.notes, 2000),
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapClient(created as DbRow);
}

export async function updateClient(
  clientId: string,
  data: { name: string; company?: string; email?: string; notes?: string },
): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('clients')
    .update({
      name: clampString(data.name, 120),
      company: clampString(data.company, 120),
      email: clampString(data.email, 200),
      notes: clampString(data.notes, 2000),
    })
    .eq('client_id', clientId);
  if (error) throw new Error(error.message);
}

export async function deleteClient(clientId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('clients').delete().eq('client_id', clientId);
  if (error) throw new Error(error.message);
}

// PROJECTS
export async function listProjects(ownerUid: string): Promise<ProjectRecord[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('owner_uid', ownerUid)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapProject(row as DbRow));
}

export async function createProject(
  ownerUid: string,
  data: {
    projectName: string;
    clientId?: string;
    clientName: string;
    clientEmail?: string;
    projectDescription: string;
    projectStatus?: ProjectStatus;
  },
): Promise<ProjectRecord> {
  const supabase = requireSupabaseClient();
  const projectId = createId('prj');
  const { data: created, error } = await supabase
    .from('projects')
    .insert({
      project_id: projectId,
      owner_uid: ownerUid,
      project_name: clampString(data.projectName, 160),
      client_id: clampString(data.clientId, 128),
      client_name: clampString(data.clientName, 120),
      client_email: clampString(data.clientEmail, 200),
      project_description: clampString(data.projectDescription, 15000),
      project_status: data.projectStatus || 'draft',
      latest_scope_version_number: 0,
      active_scope_version_id: '',
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapProject(created as DbRow);
}

export async function updateProject(
  projectId: string,
  data: Partial<{
    projectName: string;
    clientId: string;
    clientName: string;
    clientEmail: string;
    projectDescription: string;
    projectStatus: ProjectStatus;
  }>,
): Promise<void> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (data.projectName !== undefined) payload.project_name = clampString(data.projectName, 160);
  if (data.clientId !== undefined) payload.client_id = clampString(data.clientId, 128);
  if (data.clientName !== undefined) payload.client_name = clampString(data.clientName, 120);
  if (data.clientEmail !== undefined) payload.client_email = clampString(data.clientEmail, 200);
  if (data.projectDescription !== undefined) {
    payload.project_description = clampString(data.projectDescription, 15000);
  }
  if (data.projectStatus !== undefined) payload.project_status = data.projectStatus;

  const { error } = await supabase.from('projects').update(payload).eq('project_id', projectId);
  if (error) throw new Error(error.message);
}

export interface ProjectDependencySummary {
  projectId: string;
  analysesCount: number;
  scopeVersionsCount: number;
  changeRequestsCount: number;
  proposalsCount: number;
  intakeLinksCount: number;
  sharedBriefsCount: number;
  mailDispatchesCount: number;
  totalRelatedCount: number;
}

async function countProjectChildren(
  ownerUid: string,
  projectId: string,
): Promise<ProjectDependencySummary> {
  const supabase = requireSupabaseClient();

  const [analysesRes, versionsRes, changesRes, proposalsRes, linksRes, sharedRes, mailRes] =
    await Promise.all([
      supabase
        .from('analyses')
        .select('analysis_id', { count: 'exact', head: true })
        .eq('owner_uid', ownerUid)
        .eq('project_id', projectId),
      supabase
        .from('scope_versions')
        .select('version_id', { count: 'exact', head: true })
        .eq('owner_uid', ownerUid)
        .eq('project_id', projectId),
      supabase
        .from('change_requests')
        .select('change_request_id', { count: 'exact', head: true })
        .eq('owner_uid', ownerUid)
        .eq('project_id', projectId),
      supabase
        .from('proposals')
        .select('proposal_id', { count: 'exact', head: true })
        .eq('owner_uid', ownerUid)
        .eq('project_id', projectId),
      supabase
        .from('intake_links')
        .select('link_id', { count: 'exact', head: true })
        .eq('owner_uid', ownerUid)
        .eq('project_id', projectId),
      supabase
        .from('shared_client_briefs')
        .select('share_id', { count: 'exact', head: true })
        .eq('freelancer_uid', ownerUid)
        .eq('project_id', projectId),
      supabase
        .from('mail_dispatches')
        .select('mail_id', { count: 'exact', head: true })
        .eq('freelancer_uid', ownerUid)
        .eq('project_id', projectId),
    ]);

  const errors = [analysesRes, versionsRes, changesRes, proposalsRes, linksRes, sharedRes, mailRes]
    .map((r) => r.error)
    .filter(Boolean);
  if (errors.length > 0) {
    throw new Error(errors[0]!.message);
  }

  const analysesCount = analysesRes.count ?? 0;
  const scopeVersionsCount = versionsRes.count ?? 0;
  const changeRequestsCount = changesRes.count ?? 0;
  const proposalsCount = proposalsRes.count ?? 0;
  const intakeLinksCount = linksRes.count ?? 0;
  const sharedBriefsCount = sharedRes.count ?? 0;
  const mailDispatchesCount = mailRes.count ?? 0;

  return {
    projectId,
    analysesCount,
    scopeVersionsCount,
    changeRequestsCount,
    proposalsCount,
    intakeLinksCount,
    sharedBriefsCount,
    mailDispatchesCount,
    totalRelatedCount:
      analysesCount +
      scopeVersionsCount +
      changeRequestsCount +
      proposalsCount +
      intakeLinksCount +
      sharedBriefsCount +
      mailDispatchesCount,
  };
}

export async function inspectProjectDependencies(
  ownerUid: string,
  projectId: string,
): Promise<ProjectDependencySummary> {
  return countProjectChildren(ownerUid, projectId);
}

export async function deleteProjectCascade(
  ownerUid: string,
  projectId: string,
): Promise<ProjectDependencySummary> {
  const supabase = requireSupabaseClient();
  const summary = await countProjectChildren(ownerUid, projectId);
  const { error } = await supabase
    .from('projects')
    .delete()
    .eq('project_id', projectId)
    .eq('owner_uid', ownerUid);
  if (error) throw new Error(error.message);
  return summary;
}

// ANALYSES
export async function listAnalyses(ownerUid: string, projectId?: string): Promise<AnalysisRecord[]> {
  const supabase = requireSupabaseClient();
  let query = supabase
    .from('analyses')
    .select('*')
    .eq('owner_uid', ownerUid)
    .order('created_at', { ascending: false })
    .limit(100);
  if (projectId) {
    query = query.eq('project_id', projectId);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapAnalysis(row as DbRow));
}

export async function createAnalysis(
  ownerUid: string,
  data: {
    projectId: string;
    originalClientRequest: string;
    structuredAnalysis: StructuredAnalysis;
    internalNotes?: string;
  },
): Promise<AnalysisRecord> {
  const supabase = requireSupabaseClient();
  const analysisId = createId('anl');
  const { data: created, error } = await supabase
    .from('analyses')
    .insert({
      analysis_id: analysisId,
      owner_uid: ownerUid,
      project_id: clampString(data.projectId, 128),
      original_client_request: clampString(data.originalClientRequest, 35000),
      structured_analysis: data.structuredAnalysis,
      internal_notes: clampString(data.internalNotes, 10000),
      resolved_question_ids: [],
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapAnalysis(created as DbRow);
}

export async function updateAnalysis(
  analysisId: string,
  data: {
    structuredAnalysis?: StructuredAnalysis;
    internalNotes?: string;
    resolvedQuestionIds?: string[];
  },
): Promise<void> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (data.structuredAnalysis !== undefined) payload.structured_analysis = data.structuredAnalysis;
  if (data.internalNotes !== undefined) payload.internal_notes = clampString(data.internalNotes, 10000);
  if (data.resolvedQuestionIds !== undefined) {
    payload.resolved_question_ids = data.resolvedQuestionIds.slice(0, 100);
  }
  const { error } = await supabase.from('analyses').update(payload).eq('analysis_id', analysisId);
  if (error) throw new Error(error.message);
}

// SCOPE VERSIONS
export async function listScopeVersions(
  ownerUid: string,
  projectId?: string,
): Promise<ScopeVersionRecord[]> {
  const supabase = requireSupabaseClient();
  let query = supabase
    .from('scope_versions')
    .select('*')
    .eq('owner_uid', ownerUid)
    .order('version_number', { ascending: false })
    .limit(100);
  if (projectId) {
    query = query.eq('project_id', projectId);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapScopeVersion(row as DbRow));
}

export async function approveNewScopeVersion(
  _ownerUid: string,
  data: {
    projectId: string;
    approvedScope: ScopeItem[];
    notes?: string;
    existingApprovedVersions: ScopeVersionRecord[];
    expectedVersionNumber?: number;
    resolveChangeRequest?: {
      changeRequestId: string;
      decisionNotes?: string;
    };
  },
): Promise<ScopeVersionRecord> {
  const supabase = requireSupabaseClient();
  const cleanProjectId = clampString(data.projectId, 128);
  const approvedItems = data.approvedScope.slice(0, 100);
  if (approvedItems.length === 0) {
    throw new Error('Select or enter at least one approved scope item before locking a version.');
  }

  const versionId = createId('scp');
  const { data: created, error } = await supabase.rpc('approve_new_scope_version', {
    p_version_id: versionId,
    p_project_id: cleanProjectId,
    p_approved_scope: approvedItems,
    p_notes: clampString(data.notes, 3000),
    p_expected_version_number:
      data.expectedVersionNumber !== undefined ? data.expectedVersionNumber : null,
    p_change_request_id: data.resolveChangeRequest?.changeRequestId || null,
    p_decision_notes: clampString(data.resolveChangeRequest?.decisionNotes, 3000),
  });

  if (error) throw new Error(error.message);
  return mapScopeVersion(created as DbRow);
}

// CHANGE REQUESTS (SCOPE GUARD)
export async function listChangeRequests(
  ownerUid: string,
  projectId?: string,
): Promise<ChangeRequestRecord[]> {
  const supabase = requireSupabaseClient();
  let query = supabase
    .from('change_requests')
    .select('*')
    .eq('owner_uid', ownerUid)
    .order('created_at', { ascending: false })
    .limit(100);
  if (projectId) {
    query = query.eq('project_id', projectId);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapChangeRequest(row as DbRow));
}

export async function createChangeRequest(
  ownerUid: string,
  data: {
    projectId: string;
    scopeVersionId: string;
    originalRequest: string;
    detectedChanges: DetectedScopeChange[];
  },
): Promise<ChangeRequestRecord> {
  const supabase = requireSupabaseClient();
  const changeRequestId = createId('chg');
  const { data: created, error } = await supabase
    .from('change_requests')
    .insert({
      change_request_id: changeRequestId,
      owner_uid: ownerUid,
      project_id: clampString(data.projectId, 128),
      scope_version_id: clampString(data.scopeVersionId, 128),
      original_request: clampString(data.originalRequest, 20000),
      detected_changes: data.detectedChanges.slice(0, 50),
      status: 'pending_review',
      freelancer_decision: 'pending',
      decision_notes: '',
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapChangeRequest(created as DbRow);
}

export async function updateChangeRequestDecision(
  changeRequestId: string,
  data: {
    status: 'pending_review' | 'reviewed' | 'resolved';
    freelancerDecision: FreelancerDecision;
    decisionNotes?: string;
  },
): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('change_requests')
    .update({
      status: data.status,
      freelancer_decision: data.freelancerDecision,
      decision_notes: clampString(data.decisionNotes, 3000),
    })
    .eq('change_request_id', changeRequestId);
  if (error) throw new Error(error.message);
}

// PROPOSALS
export async function listProposals(ownerUid: string): Promise<ProposalRecord[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('proposals')
    .select('*')
    .eq('owner_uid', ownerUid)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapProposal(row as DbRow));
}

export async function saveProposal(
  ownerUid: string,
  data: {
    proposalId?: string;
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
  },
): Promise<ProposalRecord> {
  const supabase = requireSupabaseClient();
  const proposalId = data.proposalId || createId('prp');

  if (data.proposalId) {
    const { data: updated, error } = await supabase
      .from('proposals')
      .update({
        title: clampString(data.title, 200),
        overview: clampString(data.overview, 8000),
        confirmed_scope: data.confirmedScope.slice(0, 100),
        deliverables: data.deliverables.slice(0, 100),
        exclusions: data.exclusions.slice(0, 50),
        assumptions: data.assumptions.slice(0, 50),
        milestones: data.milestones.slice(0, 30),
        revision_policy: clampString(data.revisionPolicy, 2000),
        price: clampString(data.price, 200),
        payment_terms: clampString(data.paymentTerms, 1000),
        timeline: clampString(data.timeline, 1000),
        acceptance_terms: clampString(data.acceptanceTerms, 2000),
        status: data.status,
      })
      .eq('proposal_id', proposalId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapProposal(updated as DbRow);
  }

  const { data: created, error } = await supabase
    .from('proposals')
    .insert({
      proposal_id: proposalId,
      owner_uid: ownerUid,
      project_id: clampString(data.projectId, 128),
      title: clampString(data.title, 200),
      overview: clampString(data.overview, 8000),
      confirmed_scope: data.confirmedScope.slice(0, 100),
      deliverables: data.deliverables.slice(0, 100),
      exclusions: data.exclusions.slice(0, 50),
      assumptions: data.assumptions.slice(0, 50),
      milestones: data.milestones.slice(0, 30),
      revision_policy: clampString(data.revisionPolicy, 2000),
      price: clampString(data.price, 200),
      payment_terms: clampString(data.paymentTerms, 1000),
      timeline: clampString(data.timeline, 1000),
      acceptance_terms: clampString(data.acceptanceTerms, 2000),
      status: data.status,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapProposal(created as DbRow);
}

export async function deleteProposal(proposalId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('proposals').delete().eq('proposal_id', proposalId);
  if (error) throw new Error(error.message);
}

// INTAKE LINKS
export async function listIntakeLinks(
  ownerUid: string,
  projectId?: string,
): Promise<IntakeLinkRecord[]> {
  const supabase = requireSupabaseClient();
  let query = supabase
    .from('intake_links')
    .select('*')
    .eq('owner_uid', ownerUid)
    .order('created_at', { ascending: false })
    .limit(50);
  if (projectId) query = query.eq('project_id', projectId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapIntakeLink(row as DbRow));
}

async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createIntakeLinkRecord(
  ownerUid: string,
  projectId: string,
  label: string,
  expiresInDays = 7,
): Promise<{ record: IntakeLinkRecord; rawToken: string }> {
  const supabase = requireSupabaseClient();
  const linkId = createId('lnk');
  const safeDays = Math.min(30, Math.max(1, Math.floor(expiresInDays)));
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const rawToken = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const tokenHash = await sha256Hex(rawToken);
  const expiresDate = new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000).toISOString();

  const { data: created, error } = await supabase
    .from('intake_links')
    .insert({
      link_id: linkId,
      owner_uid: ownerUid,
      project_id: clampString(projectId, 128),
      token_hash: tokenHash,
      label: clampString(label, 120) || 'Client Intake Token',
      revoked: false,
      expires_at: expiresDate,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return { record: mapIntakeLink(created as DbRow), rawToken };
}

export async function revokeIntakeLink(linkId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('intake_links')
    .update({ revoked: true })
    .eq('link_id', linkId);
  if (error) throw new Error(error.message);
}

// SHARED CLIENT BRIEFS (Client Portal)
export async function listFreelancerSharedBriefs(
  freelancerUid: string,
): Promise<SharedBriefRecord[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('shared_client_briefs')
    .select('*')
    .eq('freelancer_uid', freelancerUid)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapSharedBrief(row as DbRow));
}

export async function listClientSharedBriefs(clientEmail: string): Promise<SharedBriefRecord[]> {
  const normalized = clientEmail.trim().toLowerCase();
  if (!normalized) return [];
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('shared_client_briefs')
    .select('*')
    .eq('client_email', normalized)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapSharedBrief(row as DbRow));
}

export async function shareBriefToClientPortal(
  freelancerUid: string,
  data: {
    existingShareId?: string;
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
    proposalSummary?: SharedProposalSummary;
    status?: SharedBriefStatus;
  },
): Promise<SharedBriefRecord> {
  const supabase = requireSupabaseClient();
  const normalizedEmail = data.clientEmail.trim().toLowerCase().slice(0, 200);
  const shareId = data.existingShareId || createId('shb');

  if (data.existingShareId) {
    const updatePayload: Record<string, unknown> = {
      freelancer_name: clampString(data.freelancerName, 120) || 'Freelancer',
      freelancer_headline: clampString(data.freelancerHeadline, 160),
      freelancer_specialty: clampString(data.freelancerSpecialty, 120),
      project_name: clampString(data.projectName, 160),
      client_name: clampString(data.clientName, 120),
      overview_summary: clampString(data.overviewSummary, 8000),
      confirmed_scope: data.confirmedScope
        .map((s) => clampString(s, 800))
        .filter(Boolean)
        .slice(0, 100),
      deliverables: data.deliverables
        .map((s) => clampString(s, 800))
        .filter(Boolean)
        .slice(0, 100),
      clarification_questions: data.clarificationQuestions.slice(0, 40),
      status: data.status || 'sent',
    };
    if (data.proposalSummary) {
      updatePayload.proposal_summary = data.proposalSummary;
    }

    const { data: updated, error } = await supabase
      .from('shared_client_briefs')
      .update(updatePayload)
      .eq('share_id', shareId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapSharedBrief(updated as DbRow);
  }

  const { data: created, error } = await supabase
    .from('shared_client_briefs')
    .insert({
      share_id: shareId,
      freelancer_uid: freelancerUid,
      freelancer_name: clampString(data.freelancerName, 120) || 'Freelancer',
      freelancer_headline: clampString(data.freelancerHeadline, 160),
      freelancer_specialty: clampString(data.freelancerSpecialty, 120),
      project_id: clampString(data.projectId, 128),
      project_name: clampString(data.projectName, 160),
      client_name: clampString(data.clientName, 120),
      client_email: normalizedEmail,
      overview_summary: clampString(data.overviewSummary, 8000),
      confirmed_scope: data.confirmedScope
        .map((s) => clampString(s, 800))
        .filter(Boolean)
        .slice(0, 100),
      deliverables: data.deliverables
        .map((s) => clampString(s, 800))
        .filter(Boolean)
        .slice(0, 100),
      clarification_questions: data.clarificationQuestions.slice(0, 40),
      client_answers: {},
      client_feedback: '',
      proposal_summary: data.proposalSummary ?? null,
      status: data.status || 'sent',
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapSharedBrief(created as DbRow);
}

export async function submitClientBriefResponse(
  shareId: string,
  data: {
    clientAnswers: Record<string, string>;
    clientFeedback: string;
    status: 'clarified' | 'approved' | 'change_requested';
  },
): Promise<void> {
  const supabase = requireSupabaseClient();
  const cleanedAnswers: Record<string, string> = {};
  for (const [k, v] of Object.entries(data.clientAnswers).slice(0, 50)) {
    if (k && typeof v === 'string' && v.trim()) {
      cleanedAnswers[k.slice(0, 60)] = v.trim().slice(0, 1000);
    }
  }
  const { error } = await supabase
    .from('shared_client_briefs')
    .update({
      client_answers: cleanedAnswers,
      client_feedback: clampString(data.clientFeedback, 4000),
      status: data.status,
    })
    .eq('share_id', shareId);
  if (error) throw new Error(error.message);
}

// MAIL DISPATCHES
export async function listFreelancerMailDispatches(
  freelancerUid: string,
): Promise<MailDispatchRecord[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('mail_dispatches')
    .select('*')
    .eq('freelancer_uid', freelancerUid)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapMailDispatch(row as DbRow));
}

export async function listClientMailDispatches(clientEmail: string): Promise<MailDispatchRecord[]> {
  const normalized = clientEmail.trim().toLowerCase();
  if (!normalized) return [];
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('mail_dispatches')
    .select('*')
    .eq('client_email', normalized)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapMailDispatch(row as DbRow));
}

export async function createMailDispatch(data: {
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
}): Promise<MailDispatchRecord> {
  const supabase = requireSupabaseClient();
  const mailId = createId('mail');
  const { data: created, error } = await supabase
    .from('mail_dispatches')
    .insert({
      mail_id: mailId,
      freelancer_uid: clampString(data.freelancerUid, 128),
      project_id: clampString(data.projectId, 128),
      share_id: clampString(data.shareId, 128),
      sender_uid: clampString(data.senderUid, 128),
      sender_name: clampString(data.senderName, 120) || 'ClarityFlow User',
      sender_role: data.senderRole,
      recipient_email: clampString(data.recipientEmail, 200).toLowerCase(),
      recipient_name: clampString(data.recipientName, 120) || 'Recipient',
      client_email: clampString(data.clientEmail, 200).toLowerCase(),
      subject: clampString(data.subject, 200),
      body: clampString(data.body, 8000),
      category: data.category,
      delivery_channel: data.deliveryChannel,
      status: 'sent',
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapMailDispatch(created as DbRow);
}

export async function markMailDispatchRead(mailId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('mail_dispatches')
    .update({ status: 'read' })
    .eq('mail_id', mailId);
  if (error) throw new Error(error.message);
}
