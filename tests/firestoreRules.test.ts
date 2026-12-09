import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST;

function parseHostPort(hostPort: string | undefined): { host: string; port: number } {
  if (!hostPort) return { host: '127.0.0.1', port: 8080 };
  const [host, rawPort] = hostPort.split(':');
  return { host: host || '127.0.0.1', port: Number(rawPort) || 8080 };
}

const describeWithEmulator = EMULATOR_HOST ? describe : describe.skip;

describeWithEmulator('ClarityFlow Firestore Security Rules (Emulator)', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const { host, port } = parseHostPort(EMULATOR_HOST);
    testEnv = await initializeTestEnvironment({
      projectId: 'clarityflow-rules-test',
      firestore: {
        rules: fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8'),
        host,
        port,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  function ownerDb(uid = 'owner_a', email = 'owner@studio.com') {
    return testEnv.authenticatedContext(uid, { email, email_verified: true }).firestore();
  }

  function otherUserDb(uid = 'user_b', email = 'other@studio.com') {
    return testEnv.authenticatedContext(uid, { email, email_verified: true }).firestore();
  }

  function unverifiedUserDb(uid = 'unverified_u', email = 'unverified@studio.com') {
    return testEnv.authenticatedContext(uid, { email, email_verified: false }).firestore();
  }

  async function seedOwnerProject(projectId = 'prj_a', ownerUid = 'owner_a') {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'projects', projectId), {
        projectId,
        ownerUid,
        projectName: 'Seeded Project',
        clientName: 'Acme Corp',
        clientEmail: 'client@acme.com',
        projectDescription: 'Seed project baseline',
        projectStatus: 'draft',
        latestScopeVersionNumber: 0,
        activeScopeVersionId: '',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });
  }

  it('denies unauthenticated and unverified access across protected collections', async () => {
    await seedOwnerProject('prj_a', 'owner_a');
    const anonDb = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(anonDb, 'users', 'owner_a')));
    await assertFails(getDoc(doc(anonDb, 'projects', 'prj_a')));
    await assertFails(getDocs(query(collection(anonDb, 'projects'), where('ownerUid', '==', 'owner_a'))));
    await assertFails(
      setDoc(doc(anonDb, 'projects', 'prj_anon'), {
        projectId: 'prj_anon',
        ownerUid: 'anon',
        projectName: 'Anon',
        clientName: 'Client',
        projectDescription: '',
        projectStatus: 'draft',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    const unverified = unverifiedUserDb();
    await assertFails(
      setDoc(doc(unverified, 'users', 'unverified_u'), {
        uid: 'unverified_u',
        fullName: 'Unverified',
        email: 'unverified@studio.com',
        accountType: 'freelancer',
        plan: 'starter',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      setDoc(doc(unverified, 'projects', 'prj_unverified'), {
        projectId: 'prj_unverified',
        ownerUid: 'unverified_u',
        projectName: 'Test',
        clientName: 'Client',
        projectDescription: '',
        projectStatus: 'draft',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('denies cross-user reads, lists, updates, and deletes', async () => {
    await seedOwnerProject('prj_a', 'owner_a');
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'clients', 'cli_a'), {
        clientId: 'cli_a',
        ownerUid: 'owner_a',
        name: 'Acme',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'intakeLinks', 'lnk_a'), {
        linkId: 'lnk_a',
        ownerUid: 'owner_a',
        projectId: 'prj_a',
        tokenHash: 'a'.repeat(64),
        label: 'Discovery',
        revoked: false,
        expiresAt: Timestamp.fromMillis(Date.now() + 86400_000),
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });

    const userB = otherUserDb();
    await assertFails(getDoc(doc(userB, 'projects', 'prj_a')));
    await assertFails(getDocs(query(collection(userB, 'projects'), where('ownerUid', '==', 'owner_a'))));
    await assertFails(updateDoc(doc(userB, 'projects', 'prj_a'), { projectName: 'Hijacked', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(userB, 'projects', 'prj_a')));
    await assertFails(getDoc(doc(userB, 'clients', 'cli_a')));
    await assertFails(getDoc(doc(userB, 'intakeLinks', 'lnk_a')));
  });

  it('prevents ownership spoofing across user, project, shared brief, and mail records', async () => {
    await seedOwnerProject('prj_a', 'owner_a');
    const userB = otherUserDb();

    await assertFails(
      setDoc(doc(userB, 'users', 'owner_a'), {
        uid: 'owner_a',
        fullName: 'Spoofed',
        email: 'other@studio.com',
        accountType: 'freelancer',
        plan: 'starter',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await assertFails(
      setDoc(doc(userB, 'projects', 'prj_spoof'), {
        projectId: 'prj_spoof',
        ownerUid: 'owner_a',
        projectName: 'Spoofed Project',
        clientName: 'Client',
        projectDescription: '',
        projectStatus: 'draft',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await assertFails(
      setDoc(doc(userB, 'sharedClientBriefs', 'shb_spoof'), {
        shareId: 'shb_spoof',
        freelancerUid: 'owner_a',
        freelancerName: 'Owner A',
        projectId: 'prj_a',
        projectName: 'Seeded Project',
        clientName: 'Acme',
        clientEmail: 'client@acme.com',
        overviewSummary: 'Overview',
        confirmedScope: [],
        deliverables: [],
        clarificationQuestions: [],
        clientAnswers: {},
        status: 'sent',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('prevents orphan child record creation for nonexistent or non-owned projects', async () => {
    await seedOwnerProject('prj_b', 'user_b');
    const userA = ownerDb('owner_a', 'owner@studio.com');

    await assertFails(
      setDoc(doc(userA, 'analyses', 'anl_orphan_missing'), {
        analysisId: 'anl_orphan_missing',
        ownerUid: 'owner_a',
        projectId: 'prj_does_not_exist',
        originalClientRequest: 'Build an app.',
        structuredAnalysis: {
          projectOverview: { summary: 'App', supportingEvidence: 'Build an app.', evidenceVerified: true },
          requirements: [],
          contradictions: [],
          clarificationQuestions: [],
          requestedDeliverables: [],
        },
        resolvedQuestionIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await assertFails(
      setDoc(doc(userA, 'scopeVersions', 'scp_orphan_other_owner'), {
        versionId: 'scp_orphan_other_owner',
        ownerUid: 'owner_a',
        projectId: 'prj_b',
        versionNumber: 1,
        approvedScope: [{ id: 'REQ-1', title: 'Page', description: 'One page' }],
        approvalStatus: 'approved',
        approvedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await assertFails(
      setDoc(doc(userA, 'intakeLinks', 'lnk_orphan'), {
        linkId: 'lnk_orphan',
        ownerUid: 'owner_a',
        projectId: 'prj_does_not_exist',
        tokenHash: 'b'.repeat(64),
        label: 'Orphan Link',
        revoked: false,
        expiresAt: Timestamp.fromMillis(Date.now() + 86400_000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('rejects shadow field injection, privilege escalation, and timestamp forgery', async () => {
    const userA = ownerDb('owner_a', 'owner@studio.com');

    // Shadow field on user creation
    await assertFails(
      setDoc(doc(userA, 'users', 'owner_a'), {
        uid: 'owner_a',
        fullName: 'Owner A',
        email: 'owner@studio.com',
        accountType: 'freelancer',
        plan: 'starter',
        isAdmin: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // Non-starter plan escalation on creation
    await assertFails(
      setDoc(doc(userA, 'users', 'owner_a'), {
        uid: 'owner_a',
        fullName: 'Owner A',
        email: 'owner@studio.com',
        accountType: 'freelancer',
        plan: 'agency',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // Forged past createdAt timestamp on project creation
    await assertFails(
      setDoc(doc(userA, 'projects', 'prj_forged_time'), {
        projectId: 'prj_forged_time',
        ownerUid: 'owner_a',
        projectName: 'Forged Time',
        clientName: 'Client',
        projectDescription: '',
        projectStatus: 'draft',
        createdAt: Timestamp.fromMillis(1000),
        updatedAt: serverTimestamp(),
      }),
    );

    // Shadow field on project creation
    await assertFails(
      setDoc(doc(userA, 'projects', 'prj_shadow'), {
        projectId: 'prj_shadow',
        ownerUid: 'owner_a',
        projectName: 'Shadow',
        clientName: 'Client',
        projectDescription: '',
        projectStatus: 'draft',
        shadowRole: 'superadmin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('allows valid owner CRUD, atomic scope version transitions, verified client portal response, and cascade delete', async () => {
    const userA = ownerDb('owner_a', 'owner@studio.com');
    const clientUser = otherUserDb('client_u', 'client@acme.com');

    await assertSucceeds(
      setDoc(doc(userA, 'users', 'owner_a'), {
        uid: 'owner_a',
        fullName: 'Owner A',
        email: 'owner@studio.com',
        accountType: 'freelancer',
        portalRole: 'freelancer',
        plan: 'starter',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await assertSucceeds(
      setDoc(doc(userA, 'projects', 'prj_a'), {
        projectId: 'prj_a',
        ownerUid: 'owner_a',
        projectName: 'Website Build',
        clientName: 'Acme Corp',
        clientEmail: 'client@acme.com',
        projectDescription: 'Five page marketing website',
        projectStatus: 'draft',
        latestScopeVersionNumber: 0,
        activeScopeVersionId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await assertSucceeds(
      setDoc(doc(userA, 'analyses', 'anl_a'), {
        analysisId: 'anl_a',
        ownerUid: 'owner_a',
        projectId: 'prj_a',
        originalClientRequest: 'Build a five page marketing website.',
        structuredAnalysis: {
          projectOverview: {
            summary: 'Five page site',
            supportingEvidence: 'Build a five page marketing website.',
            evidenceVerified: true,
          },
          requirements: [],
          contradictions: [],
          clarificationQuestions: [],
          requestedDeliverables: [],
          inputBoundary: {
            serializedAsJson: true,
            systemInstructionsSeparated: true,
            promptInjectionGuaranteedBlocked: false,
          },
        },
        resolvedQuestionIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // Approve Scope v1
    await assertSucceeds(
      runTransaction(userA, async (tx) => {
        tx.set(doc(userA, 'scopeVersions', 'scp_1'), {
          versionId: 'scp_1',
          ownerUid: 'owner_a',
          projectId: 'prj_a',
          versionNumber: 1,
          approvedScope: [{ id: 'REQ-1', title: '5 pages', description: 'Build five pages' }],
          approvalStatus: 'approved',
          notes: 'v1',
          approvedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(doc(userA, 'projects', 'prj_a'), {
          projectStatus: 'approved',
          latestScopeVersionNumber: 1,
          activeScopeVersionId: 'scp_1',
          updatedAt: serverTimestamp(),
        });
      }),
    );

    // Create Change Request and atomically approve Scope v2 while resolving Change Request
    await assertSucceeds(
      setDoc(doc(userA, 'changeRequests', 'chg_1'), {
        changeRequestId: 'chg_1',
        ownerUid: 'owner_a',
        projectId: 'prj_a',
        scopeVersionId: 'scp_1',
        originalRequest: 'Add blog section.',
        detectedChanges: [],
        status: 'pending_review',
        freelancerDecision: 'pending',
        decisionNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await assertSucceeds(
      runTransaction(userA, async (tx) => {
        tx.update(doc(userA, 'scopeVersions', 'scp_1'), {
          approvalStatus: 'superseded',
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(userA, 'scopeVersions', 'scp_2'), {
          versionId: 'scp_2',
          ownerUid: 'owner_a',
          projectId: 'prj_a',
          versionNumber: 2,
          approvedScope: [
            { id: 'REQ-1', title: '5 pages', description: 'Build five pages' },
            { id: 'CHG-1', title: 'Blog', description: 'Add blog section' },
          ],
          approvalStatus: 'approved',
          notes: 'v2',
          approvedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(doc(userA, 'projects', 'prj_a'), {
          projectStatus: 'approved',
          latestScopeVersionNumber: 2,
          activeScopeVersionId: 'scp_2',
          updatedAt: serverTimestamp(),
        });
        tx.update(doc(userA, 'changeRequests', 'chg_1'), {
          status: 'resolved',
          freelancerDecision: 'approved_new_version',
          decisionNotes: 'Approved v2',
          updatedAt: serverTimestamp(),
        });
      }),
    );

    // Verified client portal sharing & response
    await assertSucceeds(
      setDoc(doc(userA, 'sharedClientBriefs', 'shb_1'), {
        shareId: 'shb_1',
        freelancerUid: 'owner_a',
        freelancerName: 'Owner A',
        projectId: 'prj_a',
        projectName: 'Website Build',
        clientName: 'Acme Corp',
        clientEmail: 'client@acme.com',
        overviewSummary: 'Five page marketing site',
        confirmedScope: ['5 pages'],
        deliverables: ['Website'],
        clarificationQuestions: [{ id: 'Q-1', questionText: 'Brand colors?', priority: 'HIGH' }],
        clientAnswers: {},
        clientFeedback: '',
        status: 'sent',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await assertSucceeds(
      updateDoc(doc(clientUser, 'sharedClientBriefs', 'shb_1'), {
        clientAnswers: { 'Q-1': 'Cyan and dark navy' },
        clientFeedback: 'Approved!',
        status: 'approved',
        updatedAt: serverTimestamp(),
      }),
    );

    // Atomic cascading delete of child docs + parent project
    const cascadeBatch = writeBatch(userA);
    cascadeBatch.delete(doc(userA, 'analyses', 'anl_a'));
    cascadeBatch.delete(doc(userA, 'scopeVersions', 'scp_1'));
    cascadeBatch.delete(doc(userA, 'scopeVersions', 'scp_2'));
    cascadeBatch.delete(doc(userA, 'changeRequests', 'chg_1'));
    cascadeBatch.delete(doc(userA, 'sharedClientBriefs', 'shb_1'));
    cascadeBatch.delete(doc(userA, 'projects', 'prj_a'));
    await assertSucceeds(cascadeBatch.commit());
  });
});
