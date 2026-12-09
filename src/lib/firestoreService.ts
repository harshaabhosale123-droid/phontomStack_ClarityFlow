import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AccountType,
  AnalysisRecord,
  ChangeRequestRecord,
  ClientRecord,
  DetectedScopeChange,
  FreelancerDecision,
  IntakeLinkRecord,
  ProjectRecord,
  ProjectStatus,
  ProposalMilestone,
  ProposalRecord,
  ScopeItem,
  ScopeVersionRecord,
  StructuredAnalysis,
  UserProfile,
} from '../shared/types';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';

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

export function formatFirestoreDate(value: unknown): string {
  if (!value) return 'Just now';
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleDateString(undefined, {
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

export async function getOrCreateUserProfile(input: {
  uid: string;
  fullName: string;
  email: string;
  profileImage?: string;
}): Promise<UserProfile> {
  const path = `users/${input.uid}`;
  const ref = doc(db, 'users', input.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    return existingSnap.data() as UserProfile;
  }

  const profile: UserProfile = {
    uid: input.uid,
    fullName: clampString(input.fullName || input.email.split('@')[0] || 'Freelancer', 120),
    email: clampString(input.email, 200),
    profileImage: clampString(input.profileImage, 500),
    accountType: 'freelancer',
    plan: 'starter',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, profile);
    const createdSnap = await getDoc(ref);
    return (createdSnap.data() as UserProfile) || profile;
  } catch (error) {
    // Handle a rare concurrent tab creation gracefully if the document now exists
    try {
      const retrySnap = await getDoc(ref);
      if (retrySnap.exists()) {
        return retrySnap.data() as UserProfile;
      }
    } catch {
      // Fall through to structured error reporting
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { fullName: string; accountType: AccountType; profileImage?: string },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: clampString(updates.fullName, 120) || 'Freelancer',
      accountType: updates.accountType,
      profileImage: clampString(updates.profileImage, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// CLIENTS
export async function listClients(ownerUid: string): Promise<ClientRecord[]> {
  try {
    const q = query(
      collection(db, 'clients'),
      where('ownerUid', '==', ownerUid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClientRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clients');
  }
}

export async function createClient(
  ownerUid: string,
  data: { name: string; company?: string; email?: string; notes?: string },
): Promise<ClientRecord> {
  const clientId = createId('cli');
  const path = `clients/${clientId}`;
  try {
    const payload: ClientRecord = {
      clientId,
      ownerUid,
      name: clampString(data.name, 120),
      company: clampString(data.company, 120),
      email: clampString(data.email, 200),
      notes: clampString(data.notes, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'clients', clientId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClient(
  clientId: string,
  data: { name: string; company?: string; email?: string; notes?: string },
): Promise<void> {
  const path = `clients/${clientId}`;
  try {
    await updateDoc(doc(db, 'clients', clientId), {
      name: clampString(data.name, 120),
      company: clampString(data.company, 120),
      email: clampString(data.email, 200),
      notes: clampString(data.notes, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClient(clientId: string): Promise<void> {
  const path = `clients/${clientId}`;
  try {
    await deleteDoc(doc(db, 'clients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// PROJECTS
export async function listProjects(ownerUid: string): Promise<ProjectRecord[]> {
  try {
    const q = query(
      collection(db, 'projects'),
      where('ownerUid', '==', ownerUid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProjectRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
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
  const projectId = createId('prj');
  const path = `projects/${projectId}`;
  try {
    const payload: ProjectRecord = {
      projectId,
      ownerUid,
      projectName: clampString(data.projectName, 160),
      clientId: clampString(data.clientId, 128),
      clientName: clampString(data.clientName, 120),
      clientEmail: clampString(data.clientEmail, 200),
      projectDescription: clampString(data.projectDescription, 15000),
      projectStatus: data.projectStatus || 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'projects', projectId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
  const path = `projects/${projectId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (data.projectName !== undefined) updatePayload.projectName = clampString(data.projectName, 160);
    if (data.clientId !== undefined) updatePayload.clientId = clampString(data.clientId, 128);
    if (data.clientName !== undefined) updatePayload.clientName = clampString(data.clientName, 120);
    if (data.clientEmail !== undefined) updatePayload.clientEmail = clampString(data.clientEmail, 200);
    if (data.projectDescription !== undefined) {
      updatePayload.projectDescription = clampString(data.projectDescription, 15000);
    }
    if (data.projectStatus !== undefined) updatePayload.projectStatus = data.projectStatus;

    await updateDoc(doc(db, 'projects', projectId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ANALYSES
export async function listAnalyses(ownerUid: string, projectId?: string): Promise<AnalysisRecord[]> {
  try {
    const constraints = [where('ownerUid', '==', ownerUid)];
    if (projectId) {
      constraints.push(where('projectId', '==', projectId));
    }
    const q = query(collection(db, 'analyses'), ...constraints, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AnalysisRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'analyses');
  }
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
  const analysisId = createId('anl');
  const path = `analyses/${analysisId}`;
  try {
    const payload: AnalysisRecord = {
      analysisId,
      ownerUid,
      projectId: clampString(data.projectId, 128),
      originalClientRequest: clampString(data.originalClientRequest, 35000),
      structuredAnalysis: data.structuredAnalysis,
      internalNotes: clampString(data.internalNotes, 10000),
      resolvedQuestionIds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'analyses', analysisId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnalysis(
  analysisId: string,
  data: {
    structuredAnalysis?: StructuredAnalysis;
    internalNotes?: string;
    resolvedQuestionIds?: string[];
  },
): Promise<void> {
  const path = `analyses/${analysisId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (data.structuredAnalysis !== undefined) payload.structuredAnalysis = data.structuredAnalysis;
    if (data.internalNotes !== undefined) payload.internalNotes = clampString(data.internalNotes, 10000);
    if (data.resolvedQuestionIds !== undefined) {
      payload.resolvedQuestionIds = data.resolvedQuestionIds.slice(0, 100);
    }
    await updateDoc(doc(db, 'analyses', analysisId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// SCOPE VERSIONS
export async function listScopeVersions(
  ownerUid: string,
  projectId?: string,
): Promise<ScopeVersionRecord[]> {
  try {
    const constraints = [where('ownerUid', '==', ownerUid)];
    if (projectId) {
      constraints.push(where('projectId', '==', projectId));
    }
    const q = query(collection(db, 'scopeVersions'), ...constraints, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ScopeVersionRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'scopeVersions');
  }
}

export async function approveNewScopeVersion(
  ownerUid: string,
  data: {
    projectId: string;
    approvedScope: ScopeItem[];
    notes?: string;
    existingApprovedVersions: ScopeVersionRecord[];
  },
): Promise<ScopeVersionRecord> {
  const versionId = createId('scp');
  const path = `scopeVersions/${versionId}`;
  try {
    const nextVersionNumber =
      data.existingApprovedVersions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

    const batch = writeBatch(db);
    for (const prev of data.existingApprovedVersions) {
      if (prev.approvalStatus === 'approved') {
        batch.update(doc(db, 'scopeVersions', prev.versionId), {
          approvalStatus: 'superseded',
          updatedAt: serverTimestamp(),
        });
      }
    }

    const newVersion: ScopeVersionRecord = {
      versionId,
      ownerUid,
      projectId: clampString(data.projectId, 128),
      versionNumber: nextVersionNumber,
      approvedScope: data.approvedScope.slice(0, 100),
      approvalStatus: 'approved',
      notes: clampString(data.notes, 3000),
      approvedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'scopeVersions', versionId), newVersion);
    batch.update(doc(db, 'projects', data.projectId), {
      projectStatus: 'approved',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return newVersion;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// CHANGE REQUESTS (SCOPE GUARD)
export async function listChangeRequests(
  ownerUid: string,
  projectId?: string,
): Promise<ChangeRequestRecord[]> {
  try {
    const constraints = [where('ownerUid', '==', ownerUid)];
    if (projectId) {
      constraints.push(where('projectId', '==', projectId));
    }
    const q = query(collection(db, 'changeRequests'), ...constraints, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ChangeRequestRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'changeRequests');
  }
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
  const changeRequestId = createId('chg');
  const path = `changeRequests/${changeRequestId}`;
  try {
    const payload: ChangeRequestRecord = {
      changeRequestId,
      ownerUid,
      projectId: clampString(data.projectId, 128),
      scopeVersionId: clampString(data.scopeVersionId, 128),
      originalRequest: clampString(data.originalRequest, 20000),
      detectedChanges: data.detectedChanges.slice(0, 50),
      status: 'pending_review',
      freelancerDecision: 'pending',
      decisionNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'changeRequests', changeRequestId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChangeRequestDecision(
  changeRequestId: string,
  data: {
    status: 'pending_review' | 'reviewed' | 'resolved';
    freelancerDecision: FreelancerDecision;
    decisionNotes?: string;
  },
): Promise<void> {
  const path = `changeRequests/${changeRequestId}`;
  try {
    await updateDoc(doc(db, 'changeRequests', changeRequestId), {
      status: data.status,
      freelancerDecision: data.freelancerDecision,
      decisionNotes: clampString(data.decisionNotes, 3000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// PROPOSALS
export async function listProposals(ownerUid: string): Promise<ProposalRecord[]> {
  try {
    const q = query(
      collection(db, 'proposals'),
      where('ownerUid', '==', ownerUid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProposalRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'proposals');
  }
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
  const proposalId = data.proposalId || createId('prp');
  const path = `proposals/${proposalId}`;
  try {
    if (data.proposalId) {
      await updateDoc(doc(db, 'proposals', proposalId), {
        title: clampString(data.title, 200),
        overview: clampString(data.overview, 8000),
        confirmedScope: data.confirmedScope.slice(0, 100),
        deliverables: data.deliverables.slice(0, 100),
        exclusions: data.exclusions.slice(0, 50),
        assumptions: data.assumptions.slice(0, 50),
        milestones: data.milestones.slice(0, 30),
        revisionPolicy: clampString(data.revisionPolicy, 2000),
        price: clampString(data.price, 200),
        paymentTerms: clampString(data.paymentTerms, 1000),
        timeline: clampString(data.timeline, 1000),
        acceptanceTerms: clampString(data.acceptanceTerms, 2000),
        status: data.status,
        updatedAt: serverTimestamp(),
      });
      return {
        ...data,
        proposalId,
        ownerUid,
      };
    }

    const payload: ProposalRecord = {
      proposalId,
      ownerUid,
      projectId: clampString(data.projectId, 128),
      title: clampString(data.title, 200),
      overview: clampString(data.overview, 8000),
      confirmedScope: data.confirmedScope.slice(0, 100),
      deliverables: data.deliverables.slice(0, 100),
      exclusions: data.exclusions.slice(0, 50),
      assumptions: data.assumptions.slice(0, 50),
      milestones: data.milestones.slice(0, 30),
      revisionPolicy: clampString(data.revisionPolicy, 2000),
      price: clampString(data.price, 200),
      paymentTerms: clampString(data.paymentTerms, 1000),
      timeline: clampString(data.timeline, 1000),
      acceptanceTerms: clampString(data.acceptanceTerms, 2000),
      status: data.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'proposals', proposalId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProposal(proposalId: string): Promise<void> {
  const path = `proposals/${proposalId}`;
  try {
    await deleteDoc(doc(db, 'proposals', proposalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// INTAKE LINKS (Token Hash Metadata Only — Public Endpoint Pending Service Account)
export async function listIntakeLinks(
  ownerUid: string,
  projectId?: string,
): Promise<IntakeLinkRecord[]> {
  try {
    const constraints = [where('ownerUid', '==', ownerUid)];
    if (projectId) constraints.push(where('projectId', '==', projectId));
    const q = query(collection(db, 'intakeLinks'), ...constraints, limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as IntakeLinkRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'intakeLinks');
  }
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
  const linkId = createId('lnk');
  const path = `intakeLinks/${linkId}`;
  try {
    const randomBytes = new Uint8Array(24);
    crypto.getRandomValues(randomBytes);
    const rawToken = Array.from(randomBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const tokenHash = await sha256Hex(rawToken);
    const expiresDate = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    const record: IntakeLinkRecord = {
      linkId,
      ownerUid,
      projectId: clampString(projectId, 128),
      tokenHash,
      label: clampString(label, 120) || 'Client Intake Token',
      revoked: false,
      expiresAt: Timestamp.fromDate(expiresDate),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'intakeLinks', linkId), record);
    return { record, rawToken };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeIntakeLink(linkId: string): Promise<void> {
  const path = `intakeLinks/${linkId}`;
  try {
    await updateDoc(doc(db, 'intakeLinks', linkId), {
      revoked: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
