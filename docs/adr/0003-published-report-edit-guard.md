# ADR-0003 — Tier 2B: PUBLISHED report edit guard

**Status**: Accepted — Option A (strict freeze) — 2026-05-12

## Context

Issue #18. `PUT /api/reports/[id]` currently has two branches:

1. **Period-change branch** (new in PR #16): if `month` or `year` is provided and differs from the current report, gate to `status === 'DRAFT'`. Otherwise return 403 `Solo se puede cambiar la fecha de un reporte en borrador`.
2. **Non-period branch** (pre-existing): updates `supportTypes` and `observations`. **Does not check status.** A PUBLISHED report can have these fields silently mutated.

This is a pre-existing behavior, not introduced by PR #16. It became visible once PR #16 gated the period path explicitly — the asymmetry is now obvious in the diff and in the code.

UX context: PUBLISHED reports are exposed to clients via the portal and may be downloaded as signed PDF. If `observations` or `supportTypes` change post-publish, the printed PDF and the live state diverge, and the client has no signal that the report has been edited.

## Decision

**Option A — Strict freeze.** Publishing freezes the report. Any field-edit attempt on a PUBLISHED report returns 403. To correct a mistake, the consultant must explicitly unpublish (existing endpoint), edit while DRAFT, and republish.

This matches the user-visible contract that publishing is a deliberate, definitive action — and aligns with the period-change gate already in place from PR #16.

## Alternatives considered

- **Option B — Allow with audit.** Observations and supportTypes remain editable post-publish. Document the exception. Requires ADR-0005 (audit log) to be implemented first or in the same PR. *Rejected* because the "publish freezes" semantics are simpler to reason about and clearly communicate to clients receiving the PDF.
- **Option C — Permission-gated override.** Strict freeze, but introduce a `reports:edit-published` permission allowing admins to bypass. *Rejected* because (a) the rare legitimate cases are well-served by unpublish/edit/republish, (b) adding the permission expands the seed surface and requires migration work without proportional value.
- **Status quo (do nothing).** *Rejected* — the asymmetry with the period-change gate confuses future readers and leaves the published-state contract undefined.

## Consequences

After this PR ships:

- A PUT to `/api/reports/[id]` with the report in PUBLISHED returns 403.
- A consultant who wants to fix a PUBLISHED report must:
  1. Click "Unpublish" (already exists; idempotent).
  2. Edit the field.
  3. Click "Publish" again.
  4. The audit log (once ADR-0005 ships) records the unpublish/edit/publish triplet, making the trail clearer than a silent mutation would have been.

UX trade-off: legitimate "I forgot a note" cases now require three clicks instead of one. Acceptable because:

- Unpublishing is fast and reversible.
- It forces a moment of consideration ("am I really changing the canonical record?").
- The previous PDF link should be regenerated on republish (already the case — `pdfUrl` is invalidated and re-generated on download).

## Implementation plan

### File: `app/api/reports/[id]/route.ts`

In the PUT handler, **after** the period-change branch but **before** the non-period update, add:

```ts
// Non-period field edits require DRAFT — publishing freezes the report.
// To correct a PUBLISHED report, unpublish first, edit, then republish.
if (existingReport.status !== 'DRAFT') {
  return NextResponse.json(
    { error: 'No se puede editar un reporte publicado. Despublique el reporte para editarlo.' },
    { status: 403 }
  )
}
```

The check goes at the entry of the non-period path so the existing period-change behavior (which has its own DRAFT check) is unaffected.

### UI verification (no code changes expected)

`app/dashboard/reports/[id]/page.tsx` already gates the "Save changes" / "Guardar cambios" button by `isDraft`. The new server-side guard is defense-in-depth — if the UI ever drifts and exposes the edit form on PUBLISHED, the server will reject the request with a clear message.

Add a regression test (see Tests section) confirming the button is not rendered on PUBLISHED.

### Error message wording

The error explicitly tells the user the workaround ("Despublique el reporte para editarlo.") instead of just refusing — UX over terseness.

## Tests / validation

E2E `e2e/published-edit-guard.spec.ts`:

- Setup: create a DRAFT report with one activity, publish it.
- Test 1: `PUT /api/reports/<id>` with `{ observations: 'edited after publish' }` → expect status 403, body contains the Spanish message.
- Test 2: `PUT /api/reports/<id>` with `{ supportTypes: ['REMOTE'] }` → expect status 403.
- Test 3: in the UI, navigate to the report detail page while PUBLISHED. Assert the "Guardar cambios" button is not present (or is disabled).
- Test 4: unpublish via the API, then `PUT { observations: 'edited' }` → expect 200 and updated value (regression check that DRAFT remains editable).

Type / lint / schema: standard checks per `docs/INTEGRITY-CHECKLIST.md`.

## Rollback plan

- Revert the PR. The 403 guard disappears; pre-existing leniency returns.
- No DB schema change → no migration rollback concern.
- If users have started relying on the "unpublish to edit" workflow, reverting could cause confusion. Mitigation: announce the rollback to the team before merging the revert.
