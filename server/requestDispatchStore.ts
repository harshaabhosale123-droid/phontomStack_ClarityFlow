import crypto from 'node:crypto';
import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseServerConfig } from './auth.ts';
import type {
  ClientRequestDispatch,
  FreelancerNotification,
  SharedClarificationQuestion,
  StructuredAnalysis,
} from '../src/shared/types.ts';

export class MarketplaceUnavailableError extends Error {
  statusCode = 503;

  constructor(message: string) {
    super(message);
    this.name = 'MarketplaceUnavailableError';
  }
}

interface ClientRequestRow {
  request_id: string;
  client_uid: string;
  client_name: string;
  client_email: string;
  company_name: string;
  project_title: string;
  raw_request: string;
  clarified_summary: string;
  target_category: string;
  budget_hint: string;
  timeline_hint: string;
  confirmed_scope: string[];
  deliverables: string[];
  clarification_questions: SharedClarificationQuestion[];
  client_answers: Record<string, string>;
  structured_analysis: StructuredAnalysis;
  status: 'open' | 'accepted' | 'cancelled';
  accepted_by_uid: string | null;
  accepted_by_name: string;
  accepted_by_email: string;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
}

interface NotificationRow {
  notification_id: string;
  recipient_uid: string;
  request_id: string;
  project_title: string;
  type: 'proposal_expired' | 'new_request';
  title: string;
  message: string;
  accepted_by_name: string;
  read: boolean;
  created_at: string;
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function createUserScopedClient(accessToken: string): SupabaseClient {
  const { url, anonKey, apiKey } = getSupabaseServerConfig();
  const keyToUse = anonKey || apiKey;
  if (!url || !keyToUse || !accessToken) {
    throw new MarketplaceUnavailableError(
      'Marketplace Supabase persistence is not configured on this server.',
    );
  }

  return createClient(url, keyToUse, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

function createOptionalServiceRoleClient(): SupabaseClient | null {
  const { url, serviceRoleKey } = getSupabaseServerConfig();
  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function isSchemaMissingError(error: PostgrestError | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const message = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`;
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    /does not exist|could not find the (table|function)|schema cache/i.test(message)
  );
}

function mapSupabaseFailure(error: PostgrestError, context: string): Error {
  if (isSchemaMissingError(error)) {
    return new MarketplaceUnavailableError(
      'Client request marketplace database migration (002_client_requests_marketplace.sql) is not applied or reachable on Supabase.',
    );
  }
  const err = new MarketplaceUnavailableError(`${context}: ${error.message}`);
  return err;
}

function mapClientRequestRow(row: ClientRequestRow): ClientRequestDispatch {
  return {
    requestId: row.request_id,
    clientUid: row.client_uid,
    clientName: row.client_name,
    clientEmail: row.client_email,
    companyName: row.company_name || undefined,
    projectTitle: row.project_title,
    rawRequest: row.raw_request,
    clarifiedSummary: row.clarified_summary,
    targetCategory: row.target_category,
    budgetHint: row.budget_hint,
    timelineHint: row.timeline_hint,
    confirmedScope: Array.isArray(row.confirmed_scope) ? row.confirmed_scope : [],
    deliverables: Array.isArray(row.deliverables) ? row.deliverables : [],
    clarificationQuestions: Array.isArray(row.clarification_questions)
      ? row.clarification_questions
      : [],
    clientAnswers:
      row.client_answers && typeof row.client_answers === 'object' ? row.client_answers : {},
    structuredAnalysis: row.structured_analysis,
    status: row.status,
    acceptedByUid: row.accepted_by_uid || undefined,
    acceptedByName: row.accepted_by_name || undefined,
    acceptedByEmail: row.accepted_by_email || undefined,
    acceptedAt: row.accepted_at || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapNotificationRow(row: NotificationRow): FreelancerNotification {
  return {
    notificationId: row.notification_id,
    recipientUid: row.recipient_uid,
    requestId: row.request_id,
    projectTitle: row.project_title,
    type: row.type,
    title: row.title,
    message: row.message,
    acceptedByName: row.accepted_by_name || undefined,
    read: Boolean(row.read),
    createdAt: row.created_at,
  };
}

export async function listClientRequestsForUser(user: {
  uid: string;
  email?: string;
  name?: string;
  role?: 'client' | 'freelancer';
  accessToken: string;
}): Promise<ClientRequestDispatch[]> {
  const client = createUserScopedClient(user.accessToken);
  let query = client
    .from('client_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (user.role === 'client') {
    query = query.eq('client_uid', user.uid);
  }

  const { data, error } = await query;
  if (error) {
    throw mapSupabaseFailure(error, 'Unable to load client requests from Supabase');
  }

  return ((data || []) as ClientRequestRow[]).map(mapClientRequestRow);
}

export async function createClientRequestDispatch(input: {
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
  accessToken: string;
}): Promise<ClientRequestDispatch> {
  const client = createUserScopedClient(input.accessToken);
  const requestId = makeId('creq');

  const insertPayload = {
    request_id: requestId,
    client_uid: input.clientUid,
    client_name: input.clientName.slice(0, 120),
    client_email: input.clientEmail.trim().toLowerCase().slice(0, 200),
    company_name: (input.companyName || '').slice(0, 120),
    project_title: input.projectTitle.slice(0, 160),
    raw_request: input.rawRequest,
    clarified_summary: input.clarifiedSummary,
    target_category: (input.targetCategory || 'General Project').slice(0, 120),
    budget_hint: (input.budgetHint || 'To be quoted').slice(0, 120),
    timeline_hint: (input.timelineHint || 'To be confirmed').slice(0, 120),
    confirmed_scope: input.confirmedScope,
    deliverables: input.deliverables,
    clarification_questions: input.clarificationQuestions,
    client_answers: input.clientAnswers,
    structured_analysis: input.structuredAnalysis,
    status: 'open',
  };

  const { data, error } = await client
    .from('client_requests')
    .insert(insertPayload)
    .select('*')
    .single();

  if (error || !data) {
    if (error) {
      throw mapSupabaseFailure(error, 'Unable to store client request in Supabase');
    }
    throw new MarketplaceUnavailableError('Unable to store client request in Supabase.');
  }

  const record = mapClientRequestRow(data as ClientRequestRow);

  // Best-effort fan-out notifications only when server holds a verified service role key
  const serviceClient = createOptionalServiceRoleClient();
  if (serviceClient) {
    try {
      const { data: freelancers } = await serviceClient
        .from('users')
        .select('uid, portal_role')
        .neq('uid', input.clientUid);

      const recipients = (freelancers || []).filter(
        (u: { uid: string; portal_role?: string | null }) =>
          !u.portal_role || u.portal_role === 'freelancer',
      );

      if (recipients.length > 0) {
        await serviceClient.from('freelancer_notifications').insert(
          recipients.map((u: { uid: string }) => ({
            notification_id: makeId('ntf'),
            recipient_uid: u.uid,
            request_id: record.requestId,
            project_title: record.projectTitle,
            type: 'new_request',
            title: `New AI-Clarified Request: ${record.projectTitle}`,
            message: `${record.clientName} submitted a clarified project brief (${record.targetCategory}). Review the structured scope and accept before another freelancer claims it.`,
            accepted_by_name: '',
            read: false,
          })),
        );
      }
    } catch {
      // Non-fatal: request row itself is already persisted in Supabase
    }
  }

  return record;
}

export type AcceptRequestOutcome =
  | { ok: true; request: ClientRequestDispatch; notifiedCount: number }
  | { ok: false; code: 404 | 409; message: string; request?: ClientRequestDispatch };

export async function acceptClientRequestAtomically(input: {
  requestId: string;
  freelancerUid: string;
  freelancerName: string;
  freelancerEmail: string;
  accessToken: string;
}): Promise<AcceptRequestOutcome> {
  const client = createUserScopedClient(input.accessToken);
  const { data, error } = await client.rpc('accept_client_request', {
    p_request_id: input.requestId,
    p_freelancer_name: input.freelancerName,
    p_freelancer_email: input.freelancerEmail,
  });

  if (error) {
    if (isSchemaMissingError(error)) {
      throw new MarketplaceUnavailableError(
        'Client request marketplace database migration (002_client_requests_marketplace.sql) is not applied or reachable on Supabase.',
      );
    }

    const msg = error.message || '';
    if (/Client request not found/i.test(msg)) {
      return {
        ok: false,
        code: 404,
        message: 'Client project request not found.',
      };
    }

    if (/Proposal Expired|already been accepted/i.test(msg)) {
      const { data: currentRow } = await client
        .from('client_requests')
        .select('*')
        .eq('request_id', input.requestId)
        .maybeSingle();

      return {
        ok: false,
        code: 409,
        message: msg,
        request: currentRow ? mapClientRequestRow(currentRow as ClientRequestRow) : undefined,
      };
    }

    throw mapSupabaseFailure(error, 'Unable to accept client request in Supabase');
  }

  const row = Array.isArray(data)
    ? (data[0] as ClientRequestRow | undefined)
    : (data as ClientRequestRow | null);

  if (!row) {
    throw new MarketplaceUnavailableError(
      'Supabase accept_client_request returned an empty response.',
    );
  }

  let notifiedCount = 0;
  const serviceClient = createOptionalServiceRoleClient();
  if (serviceClient) {
    try {
      const { count } = await serviceClient
        .from('freelancer_notifications')
        .select('notification_id', { count: 'exact', head: true })
        .eq('request_id', row.request_id)
        .eq('type', 'proposal_expired');
      notifiedCount = count ?? 0;
    } catch {
      notifiedCount = 0;
    }
  }

  return {
    ok: true,
    request: mapClientRequestRow(row),
    notifiedCount,
  };
}

export async function listFreelancerNotifications(user: {
  uid: string;
  email?: string;
  name?: string;
  accessToken: string;
}): Promise<FreelancerNotification[]> {
  const client = createUserScopedClient(user.accessToken);
  const { data, error } = await client
    .from('freelancer_notifications')
    .select('*')
    .eq('recipient_uid', user.uid)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    throw mapSupabaseFailure(error, 'Unable to load notifications from Supabase');
  }

  return ((data || []) as NotificationRow[]).map(mapNotificationRow);
}

export async function markFreelancerNotificationRead(
  uid: string,
  notificationId: string,
  accessToken: string,
): Promise<boolean> {
  const client = createUserScopedClient(accessToken);
  const { data, error } = await client
    .from('freelancer_notifications')
    .update({ read: true })
    .eq('notification_id', notificationId)
    .eq('recipient_uid', uid)
    .select('notification_id');

  if (error) {
    throw mapSupabaseFailure(error, 'Unable to update notification in Supabase');
  }

  return Array.isArray(data) && data.length > 0;
}

export async function markAllFreelancerNotificationsRead(
  uid: string,
  accessToken: string,
): Promise<number> {
  const client = createUserScopedClient(accessToken);
  const { data, error } = await client
    .from('freelancer_notifications')
    .update({ read: true })
    .eq('recipient_uid', uid)
    .eq('read', false)
    .select('notification_id');

  if (error) {
    throw mapSupabaseFailure(error, 'Unable to mark notifications read in Supabase');
  }

  return Array.isArray(data) ? data.length : 0;
}
