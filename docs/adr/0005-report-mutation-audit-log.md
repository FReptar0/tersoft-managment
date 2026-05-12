# ADR-0005 — Tier 4: Report mutation audit log

**Status**: Proposed (Phase A first; UI in Phase B)

## Context

Issue #19. `MonthlyReport` is mutated by 7 distinct API paths:

1. `POST /api/reports` (CREATED branch)
2. `POST /api/reports` (RESTORED branch, soft-delete recovery)
3. `PUT /api/reports/[id]` (period change — added in PR #16)
4. `PUT /api/reports/[id]` (non-period field edit)
5. `POST /api/reports/[id]/publish` (PUBLISHED)
6. `POST /api/reports/[id]/unpublish` (UNPUBLISHED)
7. `DELETE /api/reports/[id]` (SOFT_DELETED)

Today, only `updatedAt` records that a mutation happened. There is no record of who did it, when (vs other updates), or what changed.

Concrete questions the team currently cannot answer:

- "Why did Sandra's April report change from April to May? Who did that?"
- "When was this report unpublished? Why?"
- "We see a `pdfUrl` mismatch — did the report get republished after the PDF was generated?"

This becomes acute now that PR #16 made the report period mutable. A client could legitimately receive the wrong PDF if a consultant changes the period after sending a link.

This is also a compliance signal: if Tersoft Management is used to track billable hours, the auditability of report state is a basic governance requirement.

## Decision

Split into **two phases**:

### Phase A — Foundational data model + write integration (ship now)

New Prisma model:

```prisma
model ReportAuditLog {
  id        String           @id @default(cuid())
  reportId  String
  userId    String
  action    ReportAuditAction
  payload   Json             // { before: <changed fields>, after: <new values>, metadata?: {} }
  createdAt DateTime         @default(now())

  report MonthlyReport @relation(fields: [reportId], references: [id], onDelete: Cascade)
  user   User          @relation(fields: [userId], references: [id])

  @@index([reportId, createdAt])
  @@index([userId])
  @@map("report_audit_log")
}

enum ReportAuditAction {
  CREATED
  RESTORED
  UPDATED
  PERIOD_CHANGED
  PUBLISHED
  UNPUBLISHED
  SOFT_DELETED
}
```

New helper `lib/audit/report.ts`:

```ts
import type { Prisma } from '@prisma/client'

export type ReportAuditWriteInput = {
  reportId: string
  userId: string
  action: 'CREATED' | 'RESTORED' | 'UPDATED' | 'PERIOD_CHANGED' | 'PUBLISHED' | 'UNPUBLISHED' | 'SOFT_DELETED'
  before?: Record<string, unknown>
  after?: Record<string, unknown>
  metadata?: Record<string, unknown>
}

export async function writeReportAudit(
  tx: Prisma.TransactionClient,
  input: ReportAuditWriteInput
) {
  await tx.reportAuditLog.create({
    data: {
      reportId: input.reportId,
      userId: input.userId,
      action: input.action,
      payload: { before: input.before ?? null, after: input.after ?? null, metadata: input.metadata ?? {} },
    },
  })
}
```

Wire into all 7 mutation points. The mutation and the audit write happen **in the same `prisma.$transaction`** so they succeed/fail atomically.

Payload conventions:

- `CREATED`: `before: null`, `after: {clientId, projectId, consultantId, month, year, supportTypes}`.
- `RESTORED`: `before: {deletedAt, status (was)}`, `after: {status: 'DRAFT'}`. Metadata notes the original deletedAt.
- `UPDATED`: `before: {observations?, supportTypes?}`, `after: {observations?, supportTypes?}` — only fields that actually changed.
- `PERIOD_CHANGED`: `before: {month, year, period}`, `after: {month, year, period}`.
- `PUBLISHED`: `before: {status: 'DRAFT'}`, `after: {status: 'PUBLISHED', publishedAt}`.
- `UNPUBLISHED`: `before: {status: 'PUBLISHED', publishedAt}`, `after: {status: 'DRAFT'}`.
- `SOFT_DELETED`: `before: {deletedAt: null, status}`, `after: {deletedAt: <now>}`.

### Phase B — UI + access control (ship in a follow-up PR)

- New page or tab at `/dashboard/reports/[id]/history`.
- New permission `reports:view-audit` (default: assigned to roles with `level >= 60` — Supervisor and up).
- Renders the audit log in reverse-chronological order with: author avatar/name, action badge, before/after diff (collapsible), timestamp (absolute + relative).

Out of scope for Phase A; deferred to its own ADR or PR.

## Alternatives considered

- **Generic polymorphic audit table** (`entity_type`, `entity_id`, ...). Rejected: queries against polymorphic tables are slow without specialized indexes; the JSON payload doesn't compensate. For now, scoping the audit to `MonthlyReport` matches the actual need. If future entities need auditing (`User`, `Activity`, `Task`), each can have its own table.
- **Database triggers**. Rejected: opaque, hard to test, hard to evolve. Soft-deletes complicate trigger logic. App-level audit aligns with the existing transaction patterns.
- **Eventually-consistent audit** (write to a queue, dequeue async). Rejected: gaps between mutation and audit are exactly what we want to prevent. Atomicity > latency.
- **Audit only "critical" actions** (publish, unpublish, delete) and skip CREATED/UPDATED. Rejected: the value of audit is comprehensiveness. Selective audit creates the question "did this not get logged because it didn't happen or because we filter it?".
- **Log to an external system** (Datadog, Sentry events). Rejected for Phase A: those tools are for diagnostics, not durable user-visible history.

## Consequences

After Phase A:

- Every report mutation leaves a database row that can be queried by `reportId`, `userId`, or `action`.
- Mutation transactions are slightly heavier (one extra INSERT per mutation). Negligible.
- The `report_audit_log` table grows with usage. Estimate: ~7-10 rows per report × ~50 reports/month × 12 months = ~6000 rows/year. Tiny.

After Phase B:

- Authorized users can answer "who/when/what changed" without DB access.
- Clients still don't see audit (Phase B scopes to Supervisor+).

Open governance questions deferred:

- Retention. Default = forever. Decide later if regulatory requirements compress this.
- Audit-of-audit. Can someone edit/delete audit rows? Phase A doesn't allow it from the app (no endpoints touch the table). Direct DB writes by an admin remain possible, by design.
- Visibility to clients via portal. Phase B scopes audit to internal roles by default. If client-facing audit is desired, separate ADR.

## Implementation plan (Phase A)

### Step 1 — Schema

- Edit `prisma/schema.prisma`: add `ReportAuditLog` model, `ReportAuditAction` enum, relations on `MonthlyReport` and `User`.
- Run `npx prisma migrate dev --name add_report_audit_log` — generates `prisma/migrations/<ts>_add_report_audit_log/migration.sql`.
- Migration is purely additive (new table, new enum, new FKs). Safe.

### Step 2 — Helper

- New file `lib/audit/report.ts` with the `writeReportAudit` function shown above.
- Unit-test the payload shape via Playwright (not jest — we don't have it; spec runs the actual API and reads the row back).

### Step 3 — Wire into 7 mutation points

Files:

- `app/api/reports/route.ts` (POST — CREATED and RESTORED branches)
- `app/api/reports/[id]/route.ts` (PUT — both branches)
- `app/api/reports/[id]/publish/route.ts` (POST)
- `app/api/reports/[id]/unpublish/route.ts` (POST)
- `app/api/reports/[id]/route.ts` (DELETE)

For each: wrap the mutation in `prisma.$transaction` if not already, and call `writeReportAudit(tx, ...)` after the mutation succeeds. Use `session.user.id` for `userId`.

For PR #16's period-change path, the audit write goes inside the existing transaction. Easy retrofit.

### Step 4 — Tests

New file `e2e/audit-log.spec.ts`:

- For each of the 7 actions, perform the mutation via API, then verify a row exists in `report_audit_log` with the expected `action` and a non-null `payload`.
- Verify the row is missing when the mutation fails (e.g., publishing a report without activities returns 400 → no audit row written).
- Verify `before`/`after` payloads only contain changed fields, not the entire record.

### Step 5 — Smoke

- Manual: perform each action via the UI. Query `report_audit_log` via psql. Verify rows.

## Tests / validation

Pre-merge:

- `npx tsc --noEmit` clean.
- `npm run lint` clean.
- `npx prisma validate` clean.
- `npx prisma migrate reset --force && npx prisma migrate deploy` succeeds on a clean DB.
- `npm run test:e2e` — all audit tests pass.

Post-merge:

- Workflow green, migration applied to public + demo schemas.
- Verify in production:
  ```sql
  SELECT * FROM information_schema.tables WHERE table_name = 'report_audit_log';
  -- Should return one row.
  ```
- Manual smoke: perform one mutation in production (e.g., edit observations on a test report). Verify row appears in `report_audit_log`.

## Rollback plan

Migration is additive. Revert plan:

1. Revert the PR.
2. Write a new migration:
   ```sql
   DROP TABLE IF EXISTS "report_audit_log";
   DROP TYPE IF EXISTS "ReportAuditAction";
   ```
3. Ship via the normal pipeline.

If existing audit rows are valuable (compliance), instead of dropping: leave the table, just revert the code that writes to it. Existing rows preserved, new mutations don't log.

## Phase B preview (out of scope for this PR)

For reference, Phase B will require:

- New permission: `reports:view-audit`.
- Seed update to assign the new permission to relevant roles.
- New page: `app/dashboard/reports/[id]/history/page.tsx`.
- New API endpoint: `GET /api/reports/[id]/audit`.
- New component: audit timeline with before/after diff rendering (probably uses `react-diff-view` or similar).
