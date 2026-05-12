# ADR-0002 — Tier 2A: Activity.day coherence (T1 + T4)

**Status**: Proposed

## Context

PR #16 introduced the ability to change a DRAFT report's `month`/`year`. Inside the period-change transaction, the system pre-checks that all existing activities' `day` values fit the target month (e.g., a Feb report cannot have day=31 activities). If any activity is out of range, the API returns 422 with `code: "ACTIVITY_DAY_OUT_OF_RANGE"` and the conflicting activities listed.

Two gaps remain (tracked in issue #17):

**T1 — Activity write endpoints don't validate day vs the parent report's month.**

`POST /api/activities` and `PUT /api/activities/[id]` accept `day: 1..31` (validated by Zod). They do not load the parent report and check `day <= daysInMonth(report.year, report.month)`. Consequence:

1. A user with a February report can create an activity with `day = 31`. Inconsistent state at rest.
2. Worse, this defeats PR #16's period-change defense. Sequence:
   - User has report for May (31 days), activities with day=31.
   - User initiates "change to April (30 days)". Pre-check loads existing activities, sees day=31, returns 422. User edits the activities to day=30.
   - In parallel, in another browser tab or rapid request, another activity is created with day=31 against the still-May report.
   - User re-tries the period change. Pre-check loads, sees only day=30 (the new activity isn't in the snapshot). Passes. Transaction commits, report is now April. The day=31 activity now belongs to April.

Result: exactly the inconsistency PR #16 was designed to prevent, reached from the activity side.

**T4 — Publish endpoint does not re-validate day coherence.**

`POST /api/reports/[id]/publish` only checks: report exists, status is DRAFT, ≥1 activity, ≥1 supportType. It does not check that all activities fit the report's month. If T1 leaves the system in an inconsistent state, the report can publish, and PUBLISHED reports are exposed to clients via the portal and PDF.

## Decision

Implement both T1 and T4 in the **same PR**. They are the same defense at two layers, share helpers (`daysInMonth` in `lib/utils.ts`), and share error shape (`code: "ACTIVITY_DAY_OUT_OF_RANGE"`). The UI for the conflict list already exists from PR #16; reusing it cuts UI work to zero in this ADR.

### T1 — Activity write endpoints

In `POST /api/activities` and `PUT /api/activities/[id]`, after authentication and Zod validation:

1. Open a `prisma.$transaction` block.
2. Inside the transaction, lock the parent report row: `SELECT id FROM "monthly_reports" WHERE id = $1 FOR UPDATE`. This serializes against period-change transactions.
3. Load the report (`tx.monthlyReport.findUnique({ where: { id, deletedAt: null } })`).
4. If `day` is provided and `day > daysInMonth(report.year, report.month)`: throw `ActivityDayOutOfRangeError(report.month, report.year, maxDay, day)`.
5. Continue with the existing create/update logic inside the same transaction.
6. Catch the custom error outside the transaction and return:

   ```json
   {
     "error": "El día no existe en el mes del reporte",
     "code": "ACTIVITY_DAY_OUT_OF_RANGE",
     "reportMonth": 2,
     "reportYear": 2026,
     "maxDayInReportMonth": 28,
     "providedDay": 31
   }
   ```

   with status 422.

### T4 — Publish endpoint

In `POST /api/reports/[id]/publish`, after the existing DRAFT/activity-count/supportType checks:

1. Compute `maxDay = daysInMonth(report.year, report.month)`.
2. Find activities of the report where `day > maxDay`:

   ```ts
   const outOfRange = await prisma.activity.findMany({
     where: { monthlyReportId: id, deletedAt: null, day: { gt: maxDay } },
     select: { id: true, day: true, description: true, contactName: true, hours: true },
     orderBy: { day: 'asc' },
   })
   ```

3. If `outOfRange.length > 0`, return 422 with the same shape as the period-change endpoint:

   ```json
   {
     "error": "Algunas actividades tienen un día que no existe en el mes del reporte",
     "code": "ACTIVITY_DAY_OUT_OF_RANGE",
     "targetMonth": 2,
     "targetYear": 2026,
     "maxDayInTargetMonth": 28,
     "conflictingActivities": [ ... ]
   }
   ```

4. Otherwise, proceed with the existing publish update.

## Alternatives considered

- **Validate in the Zod schema** with a `.refine()` that calls the DB. Rejected: Zod schemas should be DB-agnostic. Cross-cutting validation that needs context belongs in the route handler.
- **DB-level CHECK constraint** computed from `report.month/year`. Rejected: Postgres doesn't allow CHECK constraints to reference other tables. Would require a trigger, which is opaque, hard to test, and silently mutates app contracts.
- **Validate only in T1, skip T4.** Rejected: T4 is the belt-and-suspenders defense. A buggy code path (now or in the future) that bypasses T1 should still be caught before reaching PUBLISHED, which is the user-facing state.
- **Validate only in T4, skip T1.** Rejected: catches the bad state too late. The inconsistency would persist in DRAFT and only surface at publish time, which is confusing UX.

## Consequences

After this PR ships:

- A user cannot create or update an activity with `day` outside the parent report's month.
- A report cannot be published if any activity is out of range (defense for legacy data created before T1).
- The race condition between period change and activity create is closed — both endpoints now lock the report row.

Trade-off: every activity write now takes a row lock on the report. For reports with very high concurrent activity creation (unlikely in this product's use case), this could serialize writes. Performance impact is negligible for the current scale.

## Implementation plan

Files to modify:

- `app/api/activities/route.ts` (POST)
- `app/api/activities/[id]/route.ts` (PUT)
- `app/api/reports/[id]/publish/route.ts`

Helper used (no change): `daysInMonth(year, month)` in `lib/utils.ts`.

Pattern — POST /api/activities:

```ts
class ActivityDayOutOfRangeError extends Error {
  constructor(
    public reportMonth: number,
    public reportYear: number,
    public maxDay: number,
    public providedDay: number
  ) { super('ACTIVITY_DAY_OUT_OF_RANGE') }
}

try {
  const activity = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM "monthly_reports" WHERE id = ${monthlyReportId} FOR UPDATE`
    const report = await tx.monthlyReport.findUnique({ where: { id: monthlyReportId, deletedAt: null } })
    if (!report) throw new ReportNotFoundError()
    // OWN-scope auth check stays here
    if (day != null && day > daysInMonth(report.year, report.month)) {
      throw new ActivityDayOutOfRangeError(report.month, report.year, daysInMonth(report.year, report.month), day)
    }
    return tx.activity.create({ data: { ... } })
  })
  // total-hours recalc as today
  return NextResponse.json(activity, { status: 201 })
} catch (err) {
  if (err instanceof ActivityDayOutOfRangeError) {
    return NextResponse.json({
      error: 'El día no existe en el mes del reporte',
      code: 'ACTIVITY_DAY_OUT_OF_RANGE',
      reportMonth: err.reportMonth,
      reportYear: err.reportYear,
      maxDayInReportMonth: err.maxDay,
      providedDay: err.providedDay,
    }, { status: 422 })
  }
  // re-throw or existing handler
}
```

PUT /api/activities/[id] follows the same pattern, loading the report via the activity's `monthlyReportId`.

Publish endpoint adds the new check after the existing DRAFT/empty/supportType checks. No transaction needed for the check itself — only for the eventual UPDATE.

UI: no changes. The PR #16 dialog already renders the conflict list when `code === 'ACTIVITY_DAY_OUT_OF_RANGE'`. The new endpoints surface the same code shape, so the existing component handles them.

## Tests / validation

E2E (Playwright):

- `e2e/activity-day-validation.spec.ts`:
  - Create a Feb DRAFT report. Try to create an activity with day=31 → expect 422 with the code.
  - Create a Feb report with day=28 activity. Edit the activity to day=30 → expect 422 (Feb has 28 or 29 days).
  - Create a May report with day=31 activity (legal). Edit the report's month to Feb → expect 422 with conflict list.
- `e2e/publish-day-validation.spec.ts`:
  - Manufacture an inconsistent state via direct DB write in test setup (using prisma client). Try to publish → expect 422 with conflict list.

Type / lint / schema:

- `npx tsc --noEmit` clean.
- `npm run lint` clean.
- `npx prisma validate` clean (no schema change here, but check anyway).

Manual smoke:

- Log in, create a Feb DRAFT report, attempt to add a day=31 activity via the dialog. Confirm inline error (or toast) with the right message.

## Rollback plan

- Revert PR. No schema change → safe to revert without DB action.
- After revert, the bug class returns. Note: any data created post-this-PR that depended on the validation succeeding doesn't get rolled back — the activity rows stay, just the validation guard is gone.
- If issues are found post-merge but the fix is small: forward-fix preferred. Revert if the issue is more than a few lines.
