import type {
  ClarificationQuestion,
  ClientRequestClarificationResult,
  ClientRequestDispatch,
  ContradictionItem,
  DraftProposalOutput,
  FreelancerNotification,
  ScopeGuardEvaluation,
  ScopeItem,
  SharedClarificationQuestion,
  StructuredAnalysis,
} from '../shared/types';
import { requireSupabaseClient } from './supabase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const supabase = requireSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Please sign in before running AI analysis.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  };
}

const AI_REQUEST_TIMEOUT_MS = 120_000;
const STANDARD_REQUEST_TIMEOUT_MS = 35_000;

async function fetchJsonSafe<T>(
  url: string,
  init: RequestInit,
  timeoutMs = STANDARD_REQUEST_TIMEOUT_MS,
): Promise<{ res: Response; data: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok && !data?.error) {
      if (res.status === 504) {
        (data as { error?: string }).error =
          'AI server timed out before completing. Please retry or shorten your brief.';
      } else if (res.status === 503) {
        (data as { error?: string }).error =
          'AI service is unavailable. Verify GEMINI_API_KEY configuration in server environment.';
      }
    }
    return { res, data };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'AI analysis is taking longer than expected. Please check your connection and retry, or use a shorter brief.',
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestBriefAnalysis(payload: {
  projectName?: string;
  originalClientRequest: string;
}): Promise<StructuredAnalysis> {
  const headers = await getAuthHeaders();
  const { res, data } = await fetchJsonSafe<{ analysis?: StructuredAnalysis; error?: string }>(
    '/api/ai/analyze-brief',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );

  if (!res.ok || !data.analysis) {
    throw new Error(data.error || 'Unable to analyze project brief.');
  }
  return data.analysis;
}

export async function requestContradictionResolution(payload: {
  contradictionId: string;
  chosenOption: 'A' | 'B' | 'CUSTOM';
  clarificationText: string;
  analysis: StructuredAnalysis;
}): Promise<{
  analysis: StructuredAnalysis;
  resolvedContradiction: ContradictionItem;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/analysis/resolve-contradiction', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...payload,
      resolvedByClient: true,
    }),
  });

  const data = (await res.json()) as {
    analysis?: StructuredAnalysis;
    resolvedContradiction?: ContradictionItem;
    error?: string;
  };
  if (!res.ok || !data.analysis || !data.resolvedContradiction) {
    throw new Error(data.error || 'Unable to record contradiction clarification.');
  }
  return {
    analysis: data.analysis,
    resolvedContradiction: data.resolvedContradiction,
  };
}

export async function requestAnswerClarificationQuestion(payload: {
  questionId: string;
  answerText: string;
  analysis: StructuredAnalysis;
  originalTranscript?: string;
  followUpHistory?: Array<{
    followUpQuestion: string;
    answerText: string;
    askedAt: string;
  }>;
}): Promise<{
  analysis: StructuredAnalysis;
  answeredQuestion: ClarificationQuestion;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/analysis/answer-question', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...payload,
      answeredByClient: true,
    }),
  });

  const data = (await res.json()) as {
    analysis?: StructuredAnalysis;
    answeredQuestion?: ClarificationQuestion;
    error?: string;
  };
  if (!res.ok || !data.analysis || !data.answeredQuestion) {
    throw new Error(data.error || 'Unable to record clarification answer.');
  }
  return {
    analysis: data.analysis,
    answeredQuestion: data.answeredQuestion,
  };
}

export async function requestVoiceFollowUpEvaluation(payload: {
  questionText: string;
  reason?: string;
  relatedRequirementText?: string;
  verifiedEvidence?: string;
  clientTranscript: string;
  contradictionStatements?: { statementA: string; statementB: string };
}): Promise<{
  needsFollowUp: boolean;
  uncertaintyReason: string;
  followUpQuestion: string;
}> {
  const headers = await getAuthHeaders();
  const { res, data } = await fetchJsonSafe<{
    evaluation?: {
      needsFollowUp: boolean;
      uncertaintyReason: string;
      followUpQuestion: string;
    };
    error?: string;
  }>(
    '/api/ai/voice-followup',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );

  if (!res.ok || !data.evaluation) {
    throw new Error(data.error || 'Unable to check follow-up question.');
  }
  return data.evaluation;
}

export async function requestScopeGuardEvaluation(payload: {
  projectName?: string;
  approvedScope: ScopeItem[];
  newClientRequest: string;
}): Promise<ScopeGuardEvaluation> {
  const headers = await getAuthHeaders();
  const { res, data } = await fetchJsonSafe<{ evaluation?: ScopeGuardEvaluation; error?: string }>(
    '/api/ai/scope-guard',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );

  if (!res.ok || !data.evaluation) {
    throw new Error(data.error || 'Unable to evaluate scope change.');
  }
  return data.evaluation;
}

export async function requestProposalDraft(payload: {
  projectName: string;
  clientName: string;
  overviewSummary?: string;
  confirmedScope: string[];
  deliverables: string[];
  unresolvedDecisions?: string[];
}): Promise<DraftProposalOutput> {
  const headers = await getAuthHeaders();
  const { res, data } = await fetchJsonSafe<{ draft?: DraftProposalOutput; error?: string }>(
    '/api/ai/draft-proposal',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );

  if (!res.ok || !data.draft) {
    throw new Error(data.error || 'Unable to generate proposal structure.');
  }
  return data.draft;
}

export async function requestMailDraft(payload: {
  projectName: string;
  clientName: string;
  freelancerName?: string;
  category: 'clarification' | 'proposal' | 'scope_notice' | 'client_reply' | 'general';
  overviewSummary?: string;
  openQuestions?: string[];
  confirmedScope?: string[];
  customContext?: string;
}): Promise<{ subject: string; body: string }> {
  const headers = await getAuthHeaders();
  const { res, data } = await fetchJsonSafe<{
    draft?: { subject: string; body: string };
    error?: string;
  }>(
    '/api/ai/draft-mail',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );

  if (!res.ok || !data.draft) {
    throw new Error(data.error || 'Unable to draft coordination email.');
  }
  return data.draft;
}

export async function sendServerMailDispatch(payload: {
  recipientEmail: string;
  recipientName: string;
  subject: string;
  body: string;
}): Promise<{
  ok: boolean;
  deliveredExternally: boolean;
  provider: 'portal_and_mailto' | 'resend_api';
  message: string;
}> {
  const headers = await getAuthHeaders();
  const { res, data } = await fetchJsonSafe<{
    ok?: boolean;
    deliveredExternally?: boolean;
    provider?: 'portal_and_mailto' | 'resend_api';
    message?: string;
    error?: string;
  }>(
    '/api/mail/send',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    STANDARD_REQUEST_TIMEOUT_MS,
  );

  if (!res.ok) {
    throw new Error(data.error || 'Unable to dispatch email notification.');
  }

  return {
    ok: Boolean(data.ok),
    deliveredExternally: Boolean(data.deliveredExternally),
    provider: data.provider || 'portal_and_mailto',
    message: data.message || 'Dispatched to ClarityFlow Portal Mail.',
  };
}

export async function requestClientBriefClarification(payload: {
  projectTitle?: string;
  rawRequest: string;
  budgetHint?: string;
  timelineHint?: string;
  clientAnswers?: Record<string, string>;
}): Promise<ClientRequestClarificationResult> {
  const headers = await getAuthHeaders();
  const { res, data } = await fetchJsonSafe<{
    clarification?: ClientRequestClarificationResult;
    error?: string;
  }>(
    '/api/ai/clarify-client-request',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    AI_REQUEST_TIMEOUT_MS,
  );

  if (!res.ok || !data.clarification) {
    throw new Error(data.error || 'Unable to clarify project request with AI.');
  }
  return data.clarification;
}

export async function publishClarifiedClientRequest(payload: {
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
}): Promise<ClientRequestDispatch> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/requests', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as { request?: ClientRequestDispatch; error?: string };
  if (!res.ok || !data.request) {
    throw new Error(data.error || 'Unable to send clarified request to freelancers.');
  }
  return data.request;
}

export async function fetchClientRequestsFeed(
  role: 'client' | 'freelancer',
): Promise<ClientRequestDispatch[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/requests?role=${role}`, {
    method: 'GET',
    headers,
  });

  const data = (await res.json()) as { requests?: ClientRequestDispatch[]; error?: string };
  if (!res.ok || !Array.isArray(data.requests)) {
    throw new Error(data.error || 'Unable to load client request feed.');
  }
  return data.requests;
}

export async function acceptDispatchedClientRequest(
  requestId: string,
  freelancerName: string,
): Promise<{
  request: ClientRequestDispatch;
  notifiedCount: number;
  message: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/accept`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ freelancerName }),
  });

  const data = (await res.json()) as {
    request?: ClientRequestDispatch;
    notifiedCount?: number;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.request) {
    throw new Error(data.error || 'Unable to accept this client request.');
  }
  return {
    request: data.request,
    notifiedCount: Number(data.notifiedCount ?? 0),
    message: data.message || 'Project accepted.',
  };
}

export async function fetchFreelancerNotifications(): Promise<FreelancerNotification[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/notifications', {
    method: 'GET',
    headers,
  });

  const data = (await res.json()) as {
    notifications?: FreelancerNotification[];
    error?: string;
  };
  if (!res.ok || !Array.isArray(data.notifications)) {
    throw new Error(data.error || 'Unable to load notifications.');
  }
  return data.notifications;
}

export async function markNotificationAsRead(notificationId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Unable to mark notification as read.');
  }
}

export async function markAllNotificationsAsRead(): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/notifications/read-all', {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Unable to mark all notifications as read.');
  }
}

