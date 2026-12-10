import type {
  DraftProposalOutput,
  ScopeGuardEvaluation,
  ScopeItem,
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

export async function requestBriefAnalysis(payload: {
  projectName?: string;
  originalClientRequest: string;
}): Promise<StructuredAnalysis> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/analyze-brief', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as { analysis?: StructuredAnalysis; error?: string };
  if (!res.ok || !data.analysis) {
    throw new Error(data.error || 'Unable to analyze project brief.');
  }
  return data.analysis;
}

export async function requestScopeGuardEvaluation(payload: {
  projectName?: string;
  approvedScope: ScopeItem[];
  newClientRequest: string;
}): Promise<ScopeGuardEvaluation> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/scope-guard', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as { evaluation?: ScopeGuardEvaluation; error?: string };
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
  const res = await fetch('/api/ai/draft-proposal', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as { draft?: DraftProposalOutput; error?: string };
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
  const res = await fetch('/api/ai/draft-mail', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as {
    draft?: { subject: string; body: string };
    error?: string;
  };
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
  const res = await fetch('/api/mail/send', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    deliveredExternally?: boolean;
    provider?: 'portal_and_mailto' | 'resend_api';
    message?: string;
    error?: string;
  };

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
