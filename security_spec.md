# ClarityFlow Firestore Security Specification

## 1. Data Invariants
1. Every document in `users`, `clients`, `projects`, `analyses`, `scopeVersions`, `changeRequests`, `proposals`, and `intakeLinks` is strictly private to a single authenticated and email-verified owner (`ownerUid == request.auth.uid`, or `userId == request.auth.uid` for `users`).
2. Child records (`analyses`, `scopeVersions`, `changeRequests`, `proposals`, `intakeLinks`) cannot be created without an existing parent document in `/projects/{projectId}` owned by the same `request.auth.uid`.
3. `ownerUid`, `projectId`, `createdAt`, and document IDs are immutable after creation.
4. `createdAt` and `updatedAt` must equal `request.time` on creation/update respectively.
5. `users` cannot escalate `plan` directly to paid tiers via arbitrary fields; `users` update only allows `fullName`, `profileImage`, `accountType`, and `updatedAt` (plan stays locked on client writes until billing integration is added).
6. All list queries must enforce `resource.data.ownerUid == request.auth.uid` on the server via security rules.
7. Default-deny catch-all blocks all unmapped paths (including `/test/connection`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or list on `/projects`.
2. Unverified email user (`email_verified == false`) attempting to create `/projects/{id}`.
3. Cross-user read: User A calling `get` on User B's `/projects/{id}` or `/clients/{id}`.
4. Cross-user list query without `where('ownerUid', '==', uid)` or querying another user's `ownerUid`.
5. Identity spoofing on create: User A creating `/projects/{id}` with `ownerUid: UserB`.
6. Ownership hijack on update: User A updating `/projects/{id}` to change `ownerUid` to `UserB`.
7. Orphaned analysis creation: User A creating `/analyses/{id}` referencing a `projectId` owned by `UserB` or a nonexistent `projectId`.
8. Shadow field injection: Adding an undeclared ghost key like `isAdmin: true` or `autoApproved: true` to `/users/{uid}` or `/changeRequests/{id}`.
9. Path ID poisoning: Creating a document with an oversized or invalid ID (`../../etc` or > 128 chars).
10. Timestamp forgery: Setting `createdAt` or `updatedAt` to a client-supplied past/future timestamp instead of `request.time`.
11. Terminal state tampering: Updating `scopeVersions` after `approvalStatus` is `'superseded'`, or altering `approvedScope` items on an already-approved immutable `scopeVersions` record.
12. Unbounded string / array DoS: Submitting a 100KB `projectName` or an array exceeding bounded `.size()` limits.
