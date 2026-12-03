# Security Specification & Dirty Dozen Test Matrix

## 1. Data Invariants
1. Every document in `/projects/{projectId}` MUST have a valid `ownerId` matching `request.auth.uid` on creation, and `ownerId` + `createdAt` are immutable after creation.
2. All string fields (`projectName`, `projectCode`, `responsibleUnit`, `fiscalYear`, `financeReceivedDate`, and nested step `date`/`note`) have strict `.size()` bounds.
3. All financial numeric fields (`budgetAmount`, `submittedFinanceAmount`) MUST be numeric (`int` or `float`) and bounded between `0` and `10,000,000,000`.
4. All workflow step maps (`step3_projectApproval` through `step11_financialSummary`) MUST contain exact keys `['status', 'date', 'note']` with `status` strictly in `['pending', 'in_progress', 'completed', 'returned']`.
5. Server timestamps (`request.time`) are enforced on `createdAt` (create) and `updatedAt` (create & update).
6. Once `overallStatus == 'archived'`, non-admin updates and deletes are strictly rejected (Terminal State Locking).
7. List queries MUST enforce `resource.data.ownerId == request.auth.uid || isAdmin()` at the rule layer.
8. Only email-verified authenticated users (`request.auth.token.email_verified == true`) can read or write `/projects/{projectId}`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Create project with `request.auth == null` -> `PERMISSION_DENIED`
2. **Unverified Email Spoof**: User with `email_verified: false` (even matching admin email) reads/writes -> `PERMISSION_DENIED`
3. **Identity Spoofing on Create**: User A sets `ownerId: "userB"` on create -> `PERMISSION_DENIED`
4. **Shadow / Ghost Field Injection**: Payload includes extra key `isApprovedBySystem: true` -> `PERMISSION_DENIED`
5. **ID Poisoning**: Document ID contains `/` or >128 chars or invalid chars (`"../admin"`) -> `PERMISSION_DENIED`
6. **Oversized String Exhaustion**: `projectName` > 300 chars or step `note` > 300 chars -> `PERMISSION_DENIED`
7. **Negative / Invalid Budget**: `budgetAmount: -5000` or `budgetAmount: "1000"` -> `PERMISSION_DENIED`
8. **Invalid Step Map Shape**: `step4_finance` missing `note` or containing extra key `override: true` -> `PERMISSION_DENIED`
9. **Client Timestamp Forgery**: `createdAt` or `updatedAt` set to past/future client timestamp instead of `request.time` -> `PERMISSION_DENIED`
10. **Immutable Owner / CreatedAt Mutation**: Owner attempts to update `ownerId` or `createdAt` -> `PERMISSION_DENIED`
11. **Terminal State Bypass**: Non-admin attempts to update a project after `overallStatus == 'archived'` -> `PERMISSION_DENIED`
12. **Blanket Query / Cross-Tenant Read**: User B lists `/projects` without owner match or reads User A's project -> `PERMISSION_DENIED`
