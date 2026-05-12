# ADR-0003 — Tier 2B: PUBLISHED report edit guard

**Status**: Pending product decision (see §Decision)

## Context

Issue #18. `PUT /api/reports/[id]` currently has two branches:

1. **Period-change branch** (new in PR #16): if `month` or `year` is provided and differs from the current report, gate to `status === 'DRAFT'`. Otherwise return 403 `Solo se puede cambiar la fecha de un reporte en borrador`.
2. **Non-period branch** (pre-existing): updates `supportTypes` and `observations`. **Does not check status.** A PUBLISHED report can have these fields silently mutated.

This is a pre-existing behavior, not introduced by PR #16. It became visible once PR #16 gated the period path explicitly — the asymmetry is now obvious in the diff and in the code.

UX context: PUBLISHED reports are exposed to clients via the portal and may be downloaded as signed PDF. If `observations` or `supportTypes` change post-publish, the printed PDF and the live state diverge, and the client has no signal that the report has been edited.

## Decision

**PENDING USER (product) DECISION**. Two coherent positions:

### Option A — Strict freeze (chosen if user picks this)

Publishing freezes the report. Any field-edit attempt on a PUBLISHED report returns 403.

Implementation: add at the top of the non-period branch in `PUT /api/reports/[id]`:

```ts
if (existingReport.status !== 'DRAFT') {
  return NextResponse.json(
    { error: 'No se puede editar un reporte publicado' },
    { status: 403 }
  )
}
```

### Option B — Allow with audit

Observations and supportTypes remain editable post-publish. Document the exception, and **require ADR-0005 (audit log) to be implemented first or in the same PR**, so post-publish edits leave a trail.

Implementation: no code change, but a comment in the route explaining the deliberate exception, and a clear note in the audit log payload distinguishing pre- vs post-publish edits.

### Option C — Strict freeze with override permission

Like A, but introduce a new permission `reports:edit-published` (Admin-only by default) that allows the edit. The 403 only fires if the user lacks that permission. Adds a permission row to the DB seed.

This is the "compromise" position. More code, more surface area, but matches the existing permission model.

## Alternatives considered

- **Status quo (do nothing).** Rejected: the asymmetry with period-change confuses future engineers reading the code. Even if Option B is chosen, we should document the choice.

## Consequences (per option)

| | Strictness | Recovery if mistake | Effort |
|---|---|---|---|
| A — Strict | Highest | Requires unpublishing the report (existing endpoint), edit, republish | Lowest |
| B — Allow with audit | Lowest | Edit directly; audit shows the change | Medium (requires ADR-0005) |
| C — Permission-gated | Medium | Admin edits; consultant cannot | Highest |

UX trade-off:
- A makes legitimate "I forgot to add a note" cases painful: the consultant must unpublish, edit, republish.
- B makes those cases easy but loses the "publish = canonical" guarantee.
- C is the most operationally sensible but adds code surface.

## Implementation plan

**Will be filled in once the user decides A / B / C.**

The PR for this ADR will start with an `AskUserQuestion` invocation surfacing the three options with rationale. The choice is recorded in the ADR's Status field (Accepted) and the PR description.

## Tests / validation

For Option A:

- E2E `e2e/published-edit-guard.spec.ts`:
  - Create + publish a report. Try to PUT `{observations: 'x'}` → expect 403.
  - Try to PUT `{supportTypes: ['REMOTE']}` → expect 403.
  - Verify the UI doesn't expose the edit button on PUBLISHED reports (regression check).

For Option B:

- E2E that successfully edits observations on a PUBLISHED report.
- E2E that asserts an audit log row was written (depends on ADR-0005).

For Option C:

- E2E with a consultant user editing PUBLISHED → 403.
- E2E with an Admin user editing PUBLISHED → 200.
- E2E with an Admin user lacking `reports:edit-published` → 403.

Type / lint / schema: standard.

## Rollback plan

- Option A: revert PR. Edit guard removed. Pre-existing leniency returns.
- Option B: revert PR. Original behavior unchanged (this option doesn't change code).
- Option C: revert PR + revert seed migration that adds the permission. If the permission was assigned to roles, those assignments stay until cleaned up — write a follow-up migration to drop them.
