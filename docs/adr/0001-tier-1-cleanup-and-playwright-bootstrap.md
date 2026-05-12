# ADR-0001 — Tier 1: Post-iter-1 cleanup + Playwright bootstrap

**Status**: Proposed

## Context

After iter 1 of the deploy pipeline (PRs #22, #25, #26) shipped, four small items remained as cleanup:

1. **Issue #20** — `POST /api/reports` restore-on-soft-delete branch only resets 4 fields (`deletedAt`, `status`, `supportTypes`, `period`). Other fields can carry stale data from the previously-published row: `publishedAt`, `pdfUrl`, `signedPdfPath`, `totalHours`, `observations`. After restore, a DRAFT report could have a non-null `publishedAt` and a `pdfUrl` pointing to a stale PDF.

2. **Issue #23** — `actions/checkout@v4` and `actions/setup-node@v4` in `.github/workflows/deploy-prod.yml` emit Node 20 deprecation warnings on every run. GHA will force Node 24 by default on 2026-06-02 and remove Node 20 on 2026-09-16.

3. **SETUP.md** still contains a manual "Apply Migrations to Production" section that is now obsolete — the deploy workflow automates this.

4. **Tests infrastructure** — `@playwright/test` is a devDependency in `package.json`, but there is no Playwright config, no test files, no `test:e2e` script. Subsequent ADRs (0002, 0005) require a working test harness for their integrity checklist.

These four items are all low-risk, low-effort, and thematically tied to "finishing iter 1 properly". Bundling them reduces PR churn.

## Decision

Ship **one PR** with four atomic commits:

1. `fix(reports): clear stale fields on soft-delete restore` (#20).
2. `chore(ci): bump GHA actions to v5 (Node 24)` (#23).
3. `docs: remove obsolete manual migration section from SETUP.md`.
4. `chore(test): bootstrap Playwright config + smoke tests`.

The Playwright bootstrap is opportunistic — Tier 1 is the natural place to introduce it because every subsequent tier will rely on it for the integrity checklist.

## Alternatives considered

- **Four separate PRs.** Rejected: ~30 lines of total changes; PR overhead outweighs review clarity. The PR template requirement is satisfied via the commit titles.
- **Skip Playwright bootstrap until Tier 2.** Rejected: that PR would mix functional change with test infra setup, hurting reviewability.
- **Defer Issue #20 to a fixer-only PR.** Rejected: the fix is 4 lines and the same auth + permissions context as the rest of the cleanup.

## Consequences

After this PR ships:

- Restoring a soft-deleted report produces a clean DRAFT, no stale references to old PDFs.
- The deploy workflow runs without deprecation warnings.
- SETUP.md reflects the current automated flow.
- Future PRs can write Playwright tests against a working config.

Trade-off: bundling means a single revert affects all four. If one of them turns out to be wrong, we revert all. Given each is trivial and independently verifiable, this is acceptable.

## Implementation plan

### Commit 1 — Fix stale fields on restore (#20)

File: `app/api/reports/route.ts`

In the `existing && existing.deletedAt !== null` branch (the restore path), expand the `data` block:

```ts
data: {
  deletedAt: null,
  status: "DRAFT",
  supportTypes: supportTypes || [],
  period,
  publishedAt: null,
  pdfUrl: null,
  signedPdfPath: null,
  totalHours: 0,
  observations: null,
  autoCreated: false,
},
```

Open question to verify: when restoring, what happens to activities of the previously-deleted report? They remain in the DB linked via FK. Behavior to decide:

- **Option A (chosen)**: keep them. The restored report inherits the prior activities. User can edit/delete as needed.
- **Option B**: hard-delete them. Treats restore as fresh start.

Option A preserves user data and matches the spirit of "restore". The `totalHours` reset to 0 will get recomputed on the next activity mutation via the existing aggregate logic.

### Commit 2 — Bump GHA actions (#23)

File: `.github/workflows/deploy-prod.yml`

```diff
-      - name: Checkout
-        uses: actions/checkout@v4
+      - name: Checkout
+        uses: actions/checkout@v5

-      - name: Setup Node
-        uses: actions/setup-node@v4
+      - name: Setup Node
+        uses: actions/setup-node@v5
         with:
           node-version: '20'
           cache: 'npm'
```

Note: `setup-node@v5` still supports `node-version: '20'` for the runtime; the deprecation was about the action's own runtime (Node 20 → Node 24), not the Node version installed for the workflow.

### Commit 3 — SETUP.md cleanup

File: `SETUP.md`

Remove the "Apply Migrations to Production" section. Replace with a short note:

```markdown
### Production migrations

Production migrations are applied automatically by `.github/workflows/deploy-prod.yml`
on every push to `main`. Do not run `prisma migrate deploy` against production by hand.

If a migration fails in the workflow, see `docs/INTEGRITY-CHECKLIST.md` for the failure
protocol.
```

Keep the "Manual / Partial Indexes" section — that guidance still applies.

### Commit 4 — Playwright bootstrap

New file `playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test'

const PORT = process.env.PORT || '3000'
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://localhost:${PORT}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'npm run dev',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
})
```

New file `e2e/auth.spec.ts` — smoke test for login (uses a seeded test account via env vars `E2E_TEST_USER_EMAIL` and `E2E_TEST_USER_PASSWORD`).

New file `e2e/reports.spec.ts` — smoke test for "create report → publish → soft-delete → recreate" flow, which directly validates Issue #20's fix.

Update `package.json`:

```json
{
  "scripts": {
    "test:e2e": "playwright test",
    "test:e2e:install": "playwright install --with-deps chromium",
    "test:e2e:ui": "playwright test --ui"
  }
}
```

Add `e2e-results/`, `playwright-report/`, `test-results/` to `.gitignore`.

## Tests / validation

Pre-merge:

- `npx tsc --noEmit` clean.
- `npm run lint` clean.
- `npx prisma validate` clean.
- `npm run test:e2e:install` then `npm run test:e2e` — auth and reports smoke tests both pass.
- Manual: log in, create a report, publish it, soft-delete it, then create another report with the same (consultant, client, project, month, year). Verify the new report has `publishedAt = null`, no `pdfUrl` link, `totalHours = 0`.

Post-merge:

- `Deploy Production` workflow run is green, no Node 20 deprecation annotation.
- Smoke test the production URL (login + create one test report, then delete it).

## Rollback plan

- Revert PR. Each commit is independent, so partial revert is also valid (`git revert <sha>`).
- No DB migration in this PR → no schema rollback concern.
- If the Playwright bootstrap breaks something unexpectedly (unlikely — it's only added files + a script), revert commit 4 only.
