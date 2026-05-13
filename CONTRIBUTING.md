# Contributing to Tersoft Management (Nexwork)

This document captures the rules a contributor needs to know before opening a PR. For deeper context see:

- `CLAUDE.md` — project conventions and code style.
- `docs/INTEGRITY-CHECKLIST.md` — pre/post-merge gates every PR must clear.
- `docs/adr/` — Architecture Decision Records explaining significant design choices.

## Local setup

1. `docker compose up -d` — starts a local Postgres on port 5432 (see `docker-compose.yml`).
2. Copy `.env.example` to `.env` and fill in the values. For E2E testing, also see `.env.test.local.example`.
3. `npm install`
4. `npx prisma migrate deploy` (or `prisma migrate dev` if you're authoring a new migration — see "Database changes" below).
5. `npm run db:seed` — baseline users + sample data.
6. `npx tsx prisma/seeds/permissions-seed.ts` — Role + Permission tables.
7. `npm run dev` — Next.js dev server on http://localhost:3000.

## Database changes — the hard rules

These are non-negotiable. Violating any of them earns a comment + immediate revert if merged.

### Always

- **Use `prisma migrate dev`** to generate migrations when you change `prisma/schema.prisma`. Commit both the schema change and the generated migration file in the same PR.
- **Migrations are immutable once merged.** If a migration is wrong after the merge to main, ship a fix-forward migration in a new PR. Never edit a migration file that has been applied anywhere.
- **Use partial unique indexes for soft-deleted models.** When uniqueness needs to ignore `deletedAt`, write the index as raw SQL inside the migration and leave a comment in `schema.prisma` pointing to it. See `prisma/migrations/20260505000000_partial_unique_active_monthly_reports` for the canonical example.

### Never

- **Never** run `prisma db push` against any shared database — local development against your own Docker postgres is the only acceptable use, and even then `migrate dev` is preferred so changes are versioned. Historical use of `db push` against shared envs is what created the drift tracked in issue #21 (T6) and issue #29.
- **Never** commit credentials of any kind. `.env*` is gitignored except for `*.example` files. If a credential leaks, rotate it immediately.
- **Never** run `prisma migrate deploy` manually against production. The `.github/workflows/deploy-prod.yml` workflow applies migrations on every push to `main`. The manual command would race the workflow and produce inconsistent state.

## Destructive migrations

A migration is destructive when it removes or narrows production state — typically `DROP COLUMN`, `DROP TABLE`, `ALTER COLUMN ... NOT NULL` without a default, type changes that lose precision, or renames (which Prisma emits as drop + create).

Destructive migrations require:

1. An `-- destructive: ack <reason>` marker as the **first line** of the migration SQL file. The reason should be a one-line explanation of why the destructive op is intentional.
2. A documented rollback plan in the PR body. If rollback requires data restoration, state where the backup comes from (RDS PITR window, manual snapshot ID, etc.).
3. The change should be split into expand + contract phases:
   - **Expand PR**: adds the new state (nullable column, new table, alternative index) without removing the old.
   - **Code rollout**: dual-write or migration code that backfills.
   - **Contract PR**: removes the old state. Only after expand has been live in production for long enough to confirm the rollout worked.

`.github/workflows/migrations-lint.yml` will fail any PR that contains a destructive SQL statement without the `-- destructive: ack` marker.

## E2E tests

PRs with functional changes must include a Playwright test. See `e2e/` for examples. To run locally:

```
docker compose up -d
# (apply migrations + seeds — see Local setup above)
npm run test:e2e:install   # first time only — installs Chromium
npm run test:e2e:seed      # creates the E2E test user
npm run test:e2e
```

CI runs the same test suite against an ephemeral Postgres on every PR (`.github/workflows/tests.yml`).

## PR template

Use the auto-loaded template (`.github/pull_request_template.md`). Tick every checklist box, or replace it with `N/A — <brief reason>`.

## Failure protocols

For what to do when a pre- or post-merge gate fails, see `docs/INTEGRITY-CHECKLIST.md`.
