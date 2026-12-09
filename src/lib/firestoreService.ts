import {
  collection,
  deleteDoc,
  doc,
  type DocumentReference,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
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
  preferredRole?: PortalRole;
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
    const existingData = existingSnap.data() as UserProfile;
    if (input.preferredRole && existingData.portalRole !== input.preferredRole) {
      try {
        await updateDoc(ref, {
          portalRole: input.preferredRole,
          updatedAt: serverTimestamp(),
        });
        return {
          ...existingData,
          portalRole: input.preferredRole,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
    return {
      ...existingData,
      portalRole: existingData.portalRole || 'freelancer',
    };
  }

  const chosenRole: PortalRole = input.preferredRole || 'freelancer';
  const profile: UserProfile = {
    uid: input.uid,
    fullName: clampString(
      input.fullName || input.email.split('@')[0] || (chosenRole === 'client' ? 'Client' : 'Freelancer'),
      120,
    ),
    email: clampString(input.email, 200),
    profileImage: clampString(input.profileImage, 500),
    accountType: 'freelancer',
    portalRole: chosenRole,
    headline: chosenRole === 'freelancer' ? 'Independent Freelancer & Delivery Partner' : '',
    bio: '',
    specialty: '',
    skills: [],
    location: '',
    hourlyRate: '',
    portfolioUrl: '',
    availability: 'available',
    companyName: '',
    plan: 'starter',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, profile);
    const createdSnap = await getDoc(ref);
    return (createdSnap.data() as UserProfile) || profile;
  } catch (error) {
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
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.fullName !== undefined) {
      payload.fullName = clampString(updates.fullName, 120) || 'ClarityFlow Member';
    }
    if (updates.accountType !== undefined) payload.accountType = updates.accountType;
    if (updates.portalRole !== undefined) payload.portalRole = updates.portalRole;
    if (updates.profileImage !== undefined) payload.profileImage = clampString(updates.profileImage, 500);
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
    if (updates.hourlyRate !== undefined) payload.hourlyRate = clampString(updates.hourlyRate, 60);
    if (updates.portfolioUrl !== undefined) payload.portfolioUrl = clampString(updates.portfolioUrl, 500);
    if (updates.availability !== undefined) payload.availability = updates.availability;
    if (updates.companyName !== undefined) payload.companyName = clampString(updates.companyName, 120);

    await updateDoc(doc(db, 'users', uid), payload);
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
      latestScopeVersionNumber: 0,
      activeScopeVersionId: '',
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

interface CollectedProjectChildren {
  summary: ProjectDependencySummary;
  childRefs: DocumentReference[];
}

async function collectProjectChildren(
  ownerUid: string,
  projectId: string,
): Promise<CollectedProjectChildren> {
  const ownerQueries = [
    query(collection(db, 'analyses'), where('ownerUid', '==', ownerUid), where('projectId', '==', projectId), limit(500)),
    query(collection(db, 'scopeVersions'), where('ownerUid', '==', ownerUid), where('projectId', '==', projectId), limit(500)),
    query(collection(db, 'changeRequests'), where('ownerUid', '==', ownerUid), where('projectId', '==', projectId), limit(500)),
    query(collection(db, 'proposals'), where('ownerUid', '==', ownerUid), where('projectId', '==', projectId), limit(500)),
    query(collection(db, 'intakeLinks'), where('ownerUid', '==', ownerUid), where('projectId', '==', projectId), limit(500)),
    query(collection(db, 'sharedClientBriefs'), where('freelancerUid', '==', ownerUid), where('projectId', '==', projectId), limit(500)),
    query(collection(db, 'mailDispatches'), where('freelancerUid', '==', ownerUid), where('projectId', '==', projectId), limit(500)),
  ] as const;

  const snaps = await Promise.all(ownerQueries.map((q) => getDocs(q)));
  const [analysesSnap, versionsSnap, changesSnap, proposalsSnap, linksSnap, sharedSnap, mailSnap] = snaps;

  const childRefs: DocumentReference[] = snaps.flatMap((snap) => snap.docs.map((d) => d.ref));
  const summary: ProjectDependencySummary = {
    projectId,
    analysesCount: analysesSnap.size,
    scopeVersionsCount: versionsSnap.size,
    changeRequestsCount: changesSnap.size,
    proposalsCount: proposalsSnap.size,
    intakeLinksCount: linksSnap.size,
    sharedBriefsCount: sharedSnap.size,
    mailDispatchesCount: mailSnap.size,
    totalRelatedCount: childRefs.length,
  };

  return { summary, childRefs };
}

export async function inspectProjectDependencies(
  ownerUid: string,
  projectId: string,
): Promise<ProjectDependencySummary> {
  const path = `projects/${projectId}`;
  try {
    const { summary } = await collectProjectChildren(ownerUid, projectId);
    return summary;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteProjectCascade(
  ownerUid: string,
  projectId: string,
): Promise<ProjectDependencySummary> {
  const path = `projects/${projectId}`;
  const projectRef = doc(db, 'projects', projectId);
  try {
    // Step 1: Mark project as deleting to support resumption/idempotency tracking
    await updateDoc(projectRef, {
      projectStatus: 'archived',
      deletionState: 'deleting',
      updatedAt: serverTimestamp(),
    });

    const { summary, childRefs } = await collectProjectChildren(ownerUid, projectId);
    const BATCH_LIMIT = 400;

    // Step 2: Delete child documents in idempotent batches
    for (let i = 0; i < childRefs.length; i += BATCH_LIMIT) {
      const chunk = childRefs.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    // Step 3: Finally delete the parent project document
    await deleteDoc(projectRef);
    return {
      ...summary,
      totalRelatedCount: childRefs.length,
    };
  } catch (error) {
    // If partial deletion occurred, record remains in 'deleting' state for retry/resumption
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
    expectedVersionNumber?: number;
    resolveChangeRequest?: {
      changeRequestId: string;
      decisionNotes?: string;
    };
  },
): Promise<ScopeVersionRecord> {
  const cleanProjectId = clampString(data.projectId, 128);
  const approvedItems = data.approvedScope.slice(0, 100);
  if (approvedItems.length === 0) {
    throw new Error('Select or enter at least one approved scope item before locking a version.');
  }

  const versionId = createId('scp');
  const path = `scopeVersions/${versionId}`;
  try {
    const activeQuery = query(
      collection(db, 'scopeVersions'),
      where('ownerUid', '==', ownerUid),
      where('projectId', '==', cleanProjectId),
      where('approvalStatus', '==', 'approved'),
      limit(50),
    );
    const activeSnap = await getDocs(activeQuery);
    const preQueriedIds = activeSnap.docs.map((d) => d.id);

    const committedVersion = await runTransaction(db, async (tx) => {
      const projectRef = doc(db, 'projects', cleanProjectId);
      const projectSnap = await tx.get(projectRef);
      if (!projectSnap.exists()) {
        throw new Error('Project not found. It may have been deleted.');
      }

      const projectData = projectSnap.data() as ProjectRecord;
      if (projectData.ownerUid !== ownerUid) {
        throw new Error('Permission denied: you do not own this project.');
      }

      const candidateIds = new Set<string>(preQueriedIds);
      if (projectData.activeScopeVersionId) {
        candidateIds.add(projectData.activeScopeVersionId);
      }
      for (const prev of data.existingApprovedVersions) {
        if (prev.approvalStatus === 'approved' && prev.versionId) {
          candidateIds.add(prev.versionId);
        }
      }

      const versionRefs = Array.from(candidateIds).map((id) => doc(db, 'scopeVersions', id));
      const versionSnaps = await Promise.all(versionRefs.map((ref) => tx.get(ref)));

      let crRef: DocumentReference | null = null;
      if (data.resolveChangeRequest) {
        crRef = doc(db, 'changeRequests', data.resolveChangeRequest.changeRequestId);
        const crSnap = await tx.get(crRef);
        if (!crSnap.exists()) {
          throw new Error('Change request could not be found.');
        }
        const crData = crSnap.data() as ChangeRequestRecord;
        if (crData.ownerUid !== ownerUid || crData.projectId !== cleanProjectId) {
          throw new Error('Change request does not belong to this project.');
        }
        if (crData.status === 'resolved') {
          throw new Error(
            'This change request has already been resolved. Refresh Scope Guard to view the latest baseline.',
          );
        }
      }

      const serverVersionsFromDocs = versionSnaps.reduce((max, snap) => {
        if (!snap.exists()) return max;
        const v = snap.data() as ScopeVersionRecord;
        return Math.max(max, v.versionNumber || 0);
      }, 0);

      const serverLatestVersion = Math.max(
        typeof projectData.latestScopeVersionNumber === 'number'
          ? projectData.latestScopeVersionNumber
          : 0,
        serverVersionsFromDocs,
      );

      if (
        data.expectedVersionNumber !== undefined &&
        serverLatestVersion !== data.expectedVersionNumber
      ) {
        throw new Error(
          `Scope version conflict: project baseline is already at v${serverLatestVersion} (expected v${data.expectedVersionNumber}). Refresh to review the latest scope baseline before approving.`,
        );
      }

      const callerMaxVersion = data.existingApprovedVersions.reduce(
        (max, v) => Math.max(max, v.versionNumber),
        0,
      );
      const nextVersionNumber = Math.max(serverLatestVersion, callerMaxVersion) + 1;

      for (const snap of versionSnaps) {
        if (snap.exists() && (snap.data() as ScopeVersionRecord).approvalStatus === 'approved') {
          tx.update(snap.ref, {
            approvalStatus: 'superseded',
            updatedAt: serverTimestamp(),
          });
        }
      }

      const newVersion: ScopeVersionRecord = {
        versionId,
        ownerUid,
        projectId: cleanProjectId,
        versionNumber: nextVersionNumber,
        approvedScope: approvedItems,
        approvalStatus: 'approved',
        notes: clampString(data.notes, 3000),
        approvedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(doc(db, 'scopeVersions', versionId), newVersion);
      tx.update(projectRef, {
        projectStatus: 'approved',
        latestScopeVersionNumber: nextVersionNumber,
        activeScopeVersionId: versionId,
        updatedAt: serverTimestamp(),
      });

      if (crRef && data.resolveChangeRequest) {
        tx.update(crRef, {
          status: 'resolved',
          freelancerDecision: 'approved_new_version',
          decisionNotes:
            clampString(data.resolveChangeRequest.decisionNotes, 3000) ||
            `Approved into Scope Version v${nextVersionNumber}`,
          updatedAt: serverTimestamp(),
        });
      }

      return newVersion;
    });

    return committedVersion;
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
    const safeDays = Math.min(30, Math.max(1, Math.floor(expiresInDays)));
    const randomBytes = new Uint8Array(32);
    crypto.getRandomValues(randomBytes);
    const rawToken = Array.from(randomBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const tokenHash = await sha256Hex(rawToken);
    const expiresDate = new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000);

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

// SHARED CLIENT BRIEFS (Client Portal)
export async function listFreelancerSharedBriefs(
  freelancerUid: string,
): Promise<SharedBriefRecord[]> {
  try {
    const q = query(
      collection(db, 'sharedClientBriefs'),
      where('freelancerUid', '==', freelancerUid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SharedBriefRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sharedClientBriefs');
  }
}

export async function listClientSharedBriefs(clientEmail: string): Promise<SharedBriefRecord[]> {
  const normalized = clientEmail.trim().toLowerCase();
  if (!normalized) return [];
  try {
    const q = query(
      collection(db, 'sharedClientBriefs'),
      where('clientEmail', '==', normalized),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SharedBriefRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sharedClientBriefs');
  }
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
  const normalizedEmail = data.clientEmail.trim().toLowerCase().slice(0, 200);
  const shareId = data.existingShareId || createId('shb');
  const path = `sharedClientBriefs/${shareId}`;
  try {
    if (data.existingShareId) {
      const updatePayload: Record<string, unknown> = {
        freelancerName: clampString(data.freelancerName, 120) || 'Freelancer',
        freelancerHeadline: clampString(data.freelancerHeadline, 160),
        freelancerSpecialty: clampString(data.freelancerSpecialty, 120),
        projectName: clampString(data.projectName, 160),
        clientName: clampString(data.clientName, 120),
        overviewSummary: clampString(data.overviewSummary, 8000),
        confirmedScope: data.confirmedScope.map((s) => clampString(s, 800)).filter(Boolean).slice(0, 100),
        deliverables: data.deliverables.map((s) => clampString(s, 800)).filter(Boolean).slice(0, 100),
        clarificationQuestions: data.clarificationQuestions.slice(0, 40),
        status: data.status || 'sent',
        updatedAt: serverTimestamp(),
      };
      if (data.proposalSummary) {
        updatePayload.proposalSummary = data.proposalSummary;
      }
      await updateDoc(doc(db, 'sharedClientBriefs', shareId), updatePayload);
      const refreshed = await getDoc(doc(db, 'sharedClientBriefs', shareId));
      return refreshed.data() as SharedBriefRecord;
    }

    const payload: SharedBriefRecord = {
      shareId,
      freelancerUid,
      freelancerName: clampString(data.freelancerName, 120) || 'Freelancer',
      freelancerHeadline: clampString(data.freelancerHeadline, 160),
      freelancerSpecialty: clampString(data.freelancerSpecialty, 120),
      projectId: clampString(data.projectId, 128),
      projectName: clampString(data.projectName, 160),
      clientName: clampString(data.clientName, 120),
      clientEmail: normalizedEmail,
      overviewSummary: clampString(data.overviewSummary, 8000),
      confirmedScope: data.confirmedScope.map((s) => clampString(s, 800)).filter(Boolean).slice(0, 100),
      deliverables: data.deliverables.map((s) => clampString(s, 800)).filter(Boolean).slice(0, 100),
      clarificationQuestions: data.clarificationQuestions.slice(0, 40),
      clientAnswers: {},
      clientFeedback: '',
      ...(data.proposalSummary ? { proposalSummary: data.proposalSummary } : {}),
      status: data.status || 'sent',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'sharedClientBriefs', shareId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitClientBriefResponse(
  shareId: string,
  data: {
    clientAnswers: Record<string, string>;
    clientFeedback: string;
    status: 'clarified' | 'approved' | 'change_requested';
  },
): Promise<void> {
  const path = `sharedClientBriefs/${shareId}`;
  try {
    const cleanedAnswers: Record<string, string> = {};
    for (const [k, v] of Object.entries(data.clientAnswers).slice(0, 50)) {
      if (k && typeof v === 'string' && v.trim()) {
        cleanedAnswers[k.slice(0, 60)] = v.trim().slice(0, 1000);
      }
    }
    await updateDoc(doc(db, 'sharedClientBriefs', shareId), {
      clientAnswers: cleanedAnswers,
      clientFeedback: clampString(data.clientFeedback, 4000),
      status: data.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// MAIL DISPATCHES (Freelancer <-> Client Mail Workflow)
export async function listFreelancerMailDispatches(
  freelancerUid: string,
): Promise<MailDispatchRecord[]> {
  try {
    const q = query(
      collection(db, 'mailDispatches'),
      where('freelancerUid', '==', freelancerUid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MailDispatchRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'mailDispatches');
  }
}

export async function listClientMailDispatches(clientEmail: string): Promise<MailDispatchRecord[]> {
  const normalized = clientEmail.trim().toLowerCase();
  if (!normalized) return [];
  try {
    const q = query(
      collection(db, 'mailDispatches'),
      where('clientEmail', '==', normalized),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MailDispatchRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'mailDispatches');
  }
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
  const mailId = createId('mail');
  const path = `mailDispatches/${mailId}`;
  try {
    const payload: MailDispatchRecord = {
      mailId,
      freelancerUid: clampString(data.freelancerUid, 128),
      projectId: clampString(data.projectId, 128),
      shareId: clampString(data.shareId, 128),
      senderUid: clampString(data.senderUid, 128),
      senderName: clampString(data.senderName, 120) || 'ClarityFlow User',
      senderRole: data.senderRole,
      recipientEmail: clampString(data.recipientEmail, 200).toLowerCase(),
      recipientName: clampString(data.recipientName, 120) || 'Recipient',
      clientEmail: clampString(data.clientEmail, 200).toLowerCase(),
      subject: clampString(data.subject, 200),
      body: clampString(data.body, 8000),
      category: data.category,
      deliveryChannel: data.deliveryChannel,
      status: 'sent',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'mailDispatches', mailId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markMailDispatchRead(mailId: string): Promise<void> {
  const path = `mailDispatches/${mailId}`;
  try {
    await updateDoc(doc(db, 'mailDispatches', mailId), {
      status: 'read',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
