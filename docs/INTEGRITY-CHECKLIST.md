# Integrity Checklist

Every PR going to `main` must pass this checklist before merge. The deploy pipeline (`.github/workflows/deploy-prod.yml`) auto-applies migrations and triggers a Vercel deploy on merge — there is no second human gate after merge. So the checklist matters.

## Pre-merge gate

Run by the PR author. Reviewer confirms in the PR description.

### Always

- [ ] `npx tsc --noEmit` passes (no TypeScript errors).
- [ ] `npm run lint` passes (no ESLint errors).
- [ ] `npx prisma validate` passes (schema is valid).
- [ ] PR description states **what**, **why**, and **how to verify**.
- [ ] No secrets / credentials / DB URLs in the diff:
      `git diff origin/main...HEAD | grep -iE 'password|secret|database_url=|postgresql://' || echo OK`
- [ ] No `prisma db push` was used anywhere during development. Schema changes go through `prisma migrate dev`.

### If the PR contains a Prisma migration

- [ ] The migration is **additive-only** (new tables, new nullable columns, new indexes, partial unique indexes via raw SQL).
      OR
- [ ] The migration is destructive (DROP COLUMN, ALTER TYPE with data loss, NOT NULL without DEFAULT, etc.) AND:
  - [ ] The migration file starts with the marker comment `-- destructive: ack <reason>`.
  - [ ] The expand counterpart shipped in a previous PR, and this PR is the contract.
  - [ ] A rollback plan is documented in the PR body.
- [ ] The migration applies cleanly against a fresh DB:
      `npx prisma migrate reset --force && npx prisma migrate deploy`
- [ ] If using soft-delete: the migration considers `deletedAt` (e.g., partial unique indexes filter `WHERE "deletedAt" IS NULL`).

### If the PR contains functional code changes

- [ ] At least one Playwright E2E test exercises the new / changed code path.
- [ ] `npm run test:e2e` passes locally.
- [ ] Manual smoke: start `npm run dev`, log in, exercise the affected flow.
- [ ] If the change touches auth or permissions: tested with at least two role tiers (e.g., Consultant and SuperAdmin).

### If the PR is dependency / tooling only (docs, CI, scripts)

- [ ] `npm run build` still succeeds (catches accidental Next.js breakage).
- [ ] If touching `.github/workflows/`: validate locally with `actionlint` or push to a draft branch and observe one run.

## Post-merge verification

Run by the PR author within 10 minutes of merge. If you can't, ask someone else.

- [ ] `gh run watch <run-id>` is green for the merge commit's `Deploy Production` workflow.
- [ ] Vercel production deploy is `READY` (check via `mcp__plugin_vercel_vercel__list_deployments` or the Vercel dashboard).
- [ ] Smoke test the affected feature on the production URL.
- [ ] If a migration shipped: verify production schema state.
      Example:
      ```sql
      SELECT indexname, indexdef FROM pg_indexes WHERE indexname = 'new_index_name';
      SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'changed_table';
      ```
- [ ] If a new guard / validation shipped: explicitly trigger the rejected path and assert the expected error code.

## Failure protocols

### Pre-merge gate fails

Fix before merge. Do not merge a red gate.

### Post-merge: code issue (functional bug)

1. Revert the PR with `gh pr revert <number>`.
2. Confirm the revert deploys (workflow runs, Vercel READY).
3. Open a new PR with the fix forward.
4. Comment on the original PR with a brief postmortem.

### Post-merge: migration issue (DB)

Depends on the failure mode:

| Failure | Recovery |
|---|---|
| `prisma migrate deploy` exits non-zero mid-way (rare; most DDL is transactional in Postgres) | `npx prisma migrate resolve --rolled-back <migration_name>` against prod DB. Forward-fix in a new PR. |
| Migration succeeded but caused data corruption | Restore from RDS PITR (point-in-time recovery) to the timestamp **just before** the merge. Document the data-loss window in the postmortem. |
| Migration succeeded but breaks runtime code that wasn't expand/contract-safe | Forward-fix in a new PR. Code revert without schema rollback is safe **only if** the migration was expand-only — that is the discipline. |

### Post-merge: integration broken (workflow fails to deploy)

1. Disable the workflow temporarily: `gh workflow disable deploy-prod.yml`.
2. Fix the workflow in a PR (validate via `workflow_dispatch` against the feature branch — note that GHA requires the workflow on the default branch for dispatch; if it's already on main, you can dispatch).
3. Re-enable: `gh workflow enable deploy-prod.yml`.

## Permanent rules

These are non-negotiable. Violating any of them earns a comment in the PR + immediate revert if merged.

1. **Never** commit credentials, even briefly. If one leaks, rotate the secret immediately.
2. **Never** use `prisma db push` against any shared database (dev shared / staging / demo / prod). Always go through migrations.
3. **Never** edit a migration file after it's been applied to any shared environment. Add a follow-up migration instead.
4. **Never** force-push to `main`.
5. **Never** skip the workflow with `[skip ci]` or similar markers without explicit approval — the pipeline is the single source of truth for production schema state.
6. **Always** keep this checklist updated when new failure modes are discovered.
