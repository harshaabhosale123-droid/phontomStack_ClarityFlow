import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ClientRequestDispatch,
  FreelancerNotification,
  SharedClarificationQuestion,
  StructuredAnalysis,
} from '../src/shared/types.ts';

interface KnownFreelancerRecord {
  uid: string;
  email: string;
  name: string;
  lastSeenAt: string;
}

interface DispatchStoreState {
  requests: ClientRequestDispatch[];
  notifications: FreelancerNotification[];
  knownFreelancers: Record<string, KnownFreelancerRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), '.clarityflow-data');
const STORE_FILE = path.join(DATA_DIR, 'dispatch-store.json');

const globalStore = globalThis as typeof globalThis & {
  __clarityFlowDispatchStore?: DispatchStoreState;
};

function loadStoreFromDisk(): DispatchStoreState {
  if (globalStore.__clarityFlowDispatchStore) {
    return globalStore.__clarityFlowDispatchStore;
  }

  let initial: DispatchStoreState = {
    requests: [],
    notifications: [],
    knownFreelancers: {},
  };

  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DispatchStoreState>;
      initial = {
        requests: Array.isArray(parsed.requests) ? parsed.requests : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        knownFreelancers:
          parsed.knownFreelancers && typeof parsed.knownFreelancers === 'object'
            ? parsed.knownFreelancers
            : {},
      };
    }
  } catch {
    // Start with clean store if file is unreadable
  }

  globalStore.__clarityFlowDispatchStore = initial;
  return initial;
}

function persistStore(state: DispatchStoreState): void {
  if (process.env.VITEST) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Ignore disk write issues on read-only serverless filesystems
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function registerFreelancerPresence(user: {
  uid: string;
  email?: string;
  name?: string;
}): void {
  if (!user.uid) return;
  const state = loadStoreFromDisk();
  const isNewFreelancer = !state.knownFreelancers[user.uid];
  state.knownFreelancers[user.uid] = {
    uid: user.uid,
    email: (user.email || '').toLowerCase(),
    name: user.name || user.email?.split('@')[0] || 'Freelancer',
    lastSeenAt: new Date().toISOString(),
  };

  // Ensure any recently accepted requests that happened before this freelancer polled
  // still produce a Proposal Expired notification if they didn't receive one yet.
  if (isNewFreelancer) {
    for (const req of state.requests) {
      if (req.status === 'accepted' && req.acceptedByUid && req.acceptedByUid !== user.uid) {
        const alreadyNotified = state.notifications.some(
          (n) => n.recipientUid === user.uid && n.requestId === req.requestId && n.type === 'proposal_expired',
        );
        if (!alreadyNotified) {
          state.notifications.unshift({
            notificationId: makeId('ntf'),
            recipientUid: user.uid,
            requestId: req.requestId,
            projectTitle: req.projectTitle,
            type: 'proposal_expired',
            title: `Proposal Expired: ${req.projectTitle}`,
            message: `Proposal Expired — "${req.projectTitle}" was accepted by ${req.acceptedByName || 'another freelancer'}. This project brief is closed.`,
            acceptedByName: req.acceptedByName,
            read: false,
            createdAt: req.acceptedAt || new Date().toISOString(),
          });
        }
      }
    }
  }

  persistStore(state);
}

export function listClientRequestsForUser(user: {
  uid: string;
  email?: string;
  name?: string;
  role?: 'client' | 'freelancer';
}): ClientRequestDispatch[] {
  const state = loadStoreFromDisk();
  if (user.role !== 'client') {
    registerFreelancerPresence(user);
  }

  const normalizedEmail = (user.email || '').trim().toLowerCase();
  const sorted = [...state.requests].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  if (user.role === 'client') {
    return sorted.filter(
      (req) =>
        req.clientUid === user.uid ||
        (normalizedEmail && req.clientEmail.toLowerCase() === normalizedEmail),
    );
  }

  return sorted;
}

export function createClientRequestDispatch(input: {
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
}): ClientRequestDispatch {
  const state = loadStoreFromDisk();
  const now = new Date().toISOString();

  const record: ClientRequestDispatch = {
    requestId: makeId('creq'),
    clientUid: input.clientUid,
    clientName: input.clientName,
    clientEmail: input.clientEmail.toLowerCase(),
    companyName: input.companyName || '',
    projectTitle: input.projectTitle,
    rawRequest: input.rawRequest,
    clarifiedSummary: input.clarifiedSummary,
    targetCategory: input.targetCategory || 'General Project',
    budgetHint: input.budgetHint || 'To be quoted',
    timelineHint: input.timelineHint || 'To be confirmed',
    confirmedScope: input.confirmedScope,
    deliverables: input.deliverables,
    clarificationQuestions: input.clarificationQuestions,
    clientAnswers: input.clientAnswers,
    structuredAnalysis: input.structuredAnalysis,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };

  state.requests.unshift(record);
  if (state.requests.length > 200) {
    state.requests = state.requests.slice(0, 200);
  }

  // Notify all known freelancers (except if same UID happens to be only sender, still allow multi-freelancer notify)
  for (const freelancer of Object.values(state.knownFreelancers)) {
    if (freelancer.uid !== input.clientUid) {
      state.notifications.unshift({
        notificationId: makeId('ntf'),
        recipientUid: freelancer.uid,
        requestId: record.requestId,
        projectTitle: record.projectTitle,
        type: 'new_request',
        title: `New AI-Clarified Request: ${record.projectTitle}`,
        message: `${record.clientName} submitted a clarified project brief (${record.targetCategory}). Review the structured scope and accept before another freelancer claims it.`,
        read: false,
        createdAt: now,
      });
    }
  }

  if (state.notifications.length > 1000) {
    state.notifications = state.notifications.slice(0, 1000);
  }

  persistStore(state);
  return record;
}

export type AcceptRequestOutcome =
  | { ok: true; request: ClientRequestDispatch; notifiedCount: number }
  | { ok: false; code: 404 | 409; message: string; request?: ClientRequestDispatch };

export function acceptClientRequestAtomically(input: {
  requestId: string;
  freelancerUid: string;
  freelancerName: string;
  freelancerEmail: string;
}): AcceptRequestOutcome {
  const state = loadStoreFromDisk();
  registerFreelancerPresence({
    uid: input.freelancerUid,
    email: input.freelancerEmail,
    name: input.freelancerName,
  });

  const idx = state.requests.findIndex((r) => r.requestId === input.requestId);
  if (idx === -1) {
    return {
      ok: false,
      code: 404,
      message: 'Client project request not found.',
    };
  }

  const target = state.requests[idx];
  if (target.status !== 'open') {
    const claimedBy = target.acceptedByName || 'another freelancer';
    return {
      ok: false,
      code: 409,
      message: `Proposal Expired — "${target.projectTitle}" was already accepted by ${claimedBy}.`,
      request: target,
    };
  }

  const now = new Date().toISOString();
  const updated: ClientRequestDispatch = {
    ...target,
    status: 'accepted',
    acceptedByUid: input.freelancerUid,
    acceptedByName: input.freelancerName,
    acceptedByEmail: input.freelancerEmail.toLowerCase(),
    acceptedAt: now,
    updatedAt: now,
  };

  state.requests[idx] = updated;

  // Notify EVERY other freelancer that the proposal has expired
  let notifiedCount = 0;
  for (const freelancer of Object.values(state.knownFreelancers)) {
    if (freelancer.uid !== input.freelancerUid) {
      state.notifications.unshift({
        notificationId: makeId('ntf'),
        recipientUid: freelancer.uid,
        requestId: updated.requestId,
        projectTitle: updated.projectTitle,
        type: 'proposal_expired',
        title: `Proposal Expired: ${updated.projectTitle}`,
        message: `Proposal Expired — "${updated.projectTitle}" was accepted by ${updated.acceptedByName}. This proposal is now closed for other freelancers.`,
        acceptedByName: updated.acceptedByName,
        read: false,
        createdAt: now,
      });
      notifiedCount++;
    }
  }

  if (state.notifications.length > 1000) {
    state.notifications = state.notifications.slice(0, 1000);
  }

  persistStore(state);
  return { ok: true, request: updated, notifiedCount };
}

export function listFreelancerNotifications(user: {
  uid: string;
  email?: string;
  name?: string;
}): FreelancerNotification[] {
  const state = loadStoreFromDisk();
  registerFreelancerPresence(user);

  // Backfill any accepted request notifications for this freelancer if they haven't seen them yet
  for (const req of state.requests) {
    if (req.status === 'accepted' && req.acceptedByUid && req.acceptedByUid !== user.uid) {
      const exists = state.notifications.some(
        (n) => n.recipientUid === user.uid && n.requestId === req.requestId && n.type === 'proposal_expired',
      );
      if (!exists) {
        state.notifications.unshift({
          notificationId: makeId('ntf'),
          recipientUid: user.uid,
          requestId: req.requestId,
          projectTitle: req.projectTitle,
          type: 'proposal_expired',
          title: `Proposal Expired: ${req.projectTitle}`,
          message: `Proposal Expired — "${req.projectTitle}" was accepted by ${req.acceptedByName || 'another freelancer'}. This project brief is now closed.`,
          acceptedByName: req.acceptedByName,
          read: false,
          createdAt: req.acceptedAt || new Date().toISOString(),
        });
      }
    }
  }

  persistStore(state);

  return state.notifications
    .filter((n) => n.recipientUid === user.uid)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function markFreelancerNotificationRead(uid: string, notificationId: string): boolean {
  const state = loadStoreFromDisk();
  const item = state.notifications.find(
    (n) => n.notificationId === notificationId && n.recipientUid === uid,
  );
  if (!item) return false;
  item.read = true;
  persistStore(state);
  return true;
}

export function markAllFreelancerNotificationsRead(uid: string): number {
  const state = loadStoreFromDisk();
  let count = 0;
  for (const n of state.notifications) {
    if (n.recipientUid === uid && !n.read) {
      n.read = true;
      count++;
    }
  }
  if (count > 0) persistStore(state);
  return count;
}

export function resetDispatchStoreForTests(): void {
  globalStore.__clarityFlowDispatchStore = {
    requests: [],
    notifications: [],
    knownFreelancers: {},
  };
}
