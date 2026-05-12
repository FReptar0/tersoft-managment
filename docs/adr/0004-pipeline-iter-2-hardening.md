# ADR-0004 — Tier 3: Pipeline iter 2 hardening

**Status**: Proposed (3 sub-PRs)

## Context

Iter 1 of the deploy pipeline (closed issue #21) shipped:

- `.github/workflows/deploy-prod.yml` runs on push to main, applies migrations, triggers Vercel deploy hook.
- `vercel.json` has `git.deploymentEnabled.main: false` blocking auto-deploys on main (cutover).
- Tested end-to-end across PRs #22, #25, #26.

Iter 2 follow-ups still pending:

1. **No pre-merge defense for migrations.** Any developer could push a destructive migration; nothing in CI catches it before merge.
2. **No pre-migration backup.** A bad migration would force a recovery from RDS PITR (5-minute RPO is fine, but it would be nice to have an explicit pre-deploy snapshot for catastrophic cases).
3. **No structured PR process for expand/contract.** Engineers can submit destructive migrations without thinking through forward-compatibility.
4. **No deploy notifications.** Failures are visible only by checking GHA manually.
5. **No documented rule against `prisma db push`.** The drift from before iter 1 (T6 in #21's closing comment) proves this matters.
6. **No banner in `prisma/schema.prisma` reminding the rule.**

## Decision

Split iter 2 into **3 sequenced PRs** to keep each reviewable:

### PR T3.1 — Pre-merge defense (highest value, ship first)

New file: `.github/workflows/migrations-lint.yml`

- Trigger: `pull_request` with paths `prisma/**`, `.github/workflows/migrations-lint.yml`.
- Runs:
  1. Spin up Postgres 16 service container.
  2. `npx prisma migrate deploy` from `origin/main`'s migrations folder (baseline).
  3. `npx prisma migrate deploy` from PR's migrations folder (overlay).
  4. `npx prisma migrate diff --from-schema-datasource $DATABASE_URL --to-schema-datamodel prisma/schema.prisma` — must produce empty diff or fail (catches drift introduced by hand-edits to schema.prisma).
  5. `npx prisma validate`.
  6. Destructive-op lint: grep for `DROP COLUMN|ALTER COLUMN ... NOT NULL|DROP TABLE|RENAME COLUMN` in any new migration file. If found, require the file to start with `-- destructive: ack <reason>`.

New file: `.github/pull_request_template.md`

```markdown
## Summary
<what changed, in 1-3 bullets>

## Why
<problem this solves, link to issue if applicable>

## How to verify
<commands or steps a reviewer can run>

## Integrity checklist
- [ ] `npx tsc --noEmit` clean
- [ ] `npm run lint` clean
- [ ] `npx prisma validate` clean
- [ ] If migration: additive only, OR `-- destructive: ack` with reason
- [ ] If functional change: Playwright test added/updated, `npm run test:e2e` passes
- [ ] No secrets in diff (`git diff origin/main...HEAD | grep -iE 'password|secret|database_url='` → empty)
- [ ] PR description states what / why / how to verify

## Expand/contract (for migrations only)
- [ ] This is an additive (expand) migration. Old code keeps working.
- [ ] This is a contract migration. The corresponding expand shipped in PR #___ and has been live in production for at least ___ hours.
- [ ] Neither applies (no migration).
```

New file: `CONTRIBUTING.md`

Documents the workflow:

- Local dev: `npm run dev`, modify `prisma/schema.prisma`, run `npx prisma migrate dev --name short_description`.
- Never `prisma db push` against shared environments.
- PRs trigger `migrations-lint.yml` if Prisma files change.
- Merge to `main` triggers `deploy-prod.yml` which applies the migration to production + demo.
- Failure protocol: see `docs/INTEGRITY-CHECKLIST.md`.

Banner in `prisma/schema.prisma`:

```prisma
// ════════════════════════════════════════════════════════════════════════════
// ⚠️  NEVER run `prisma db push` against shared databases (dev shared / demo / prod).
//
// Schema changes must go through `prisma migrate dev --name <description>`.
// The migration is reviewed in a PR, validated by `.github/workflows/migrations-lint.yml`,
// and applied to production by `.github/workflows/deploy-prod.yml` on merge.
//
// See CONTRIBUTING.md and docs/INTEGRITY-CHECKLIST.md for full process.
// ════════════════════════════════════════════════════════════════════════════
```

### PR T3.2 — Observability (notifications)

Modify `.github/workflows/deploy-prod.yml`:

- New optional secret: `DISCORD_WEBHOOK_URL` (or Slack equivalent — user decides).
- New step at the end of the job:

```yaml
- name: Notify
  if: always() && env.DISCORD_WEBHOOK_URL != ''
  env:
    DISCORD_WEBHOOK_URL: ${{ secrets.DISCORD_WEBHOOK_URL }}
    STATUS: ${{ job.status }}
    ACTOR: ${{ github.actor }}
    COMMIT: ${{ github.sha }}
    RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
  run: |
    color=$([ "$STATUS" = "success" ] && echo 3066993 || echo 15158332)
    payload=$(jq -n \
      --arg title "Deploy Production — $STATUS" \
      --arg actor "$ACTOR" \
      --arg commit "${COMMIT:0:7}" \
      --arg run_url "$RUN_URL" \
      --argjson color $color \
      '{embeds: [{title: $title, color: $color, fields: [
        {name: "Actor", value: $actor, inline: true},
        {name: "Commit", value: $commit, inline: true},
        {name: "Run", value: $run_url}
      ]}]}')
    curl -fsS -X POST -H "Content-Type: application/json" -d "$payload" "$DISCORD_WEBHOOK_URL"
```

If `DISCORD_WEBHOOK_URL` is unset, the step is a no-op (`env.DISCORD_WEBHOOK_URL != ''` check).

### PR T3.3 — Safety net (RDS snapshot)

**Blocked on**: confirming AWS access for the team and verifying `BackupRetentionPeriod >= 7` on the RDS instance.

Modify `.github/workflows/deploy-prod.yml`:

- New secret: `AWS_ROLE_TO_ASSUME` (IAM role ARN; OIDC trust to GitHub Actions).
- New step before `Apply migrations to public schema`:

```yaml
- name: Configure AWS credentials
  if: env.AWS_ROLE_TO_ASSUME != ''
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: ${{ secrets.AWS_ROLE_TO_ASSUME }}
    aws-region: us-east-2

- name: Snapshot production DB
  if: env.AWS_ROLE_TO_ASSUME != ''
  env:
    DB_INSTANCE_ID: ${{ secrets.RDS_DB_INSTANCE_ID }}
  run: |
    snapshot_id="pre-deploy-$(date +%Y%m%d-%H%M%S)-${GITHUB_SHA:0:7}"
    aws rds create-db-snapshot \
      --db-instance-identifier "$DB_INSTANCE_ID" \
      --db-snapshot-identifier "$snapshot_id"
    aws rds wait db-snapshot-completed --db-snapshot-identifier "$snapshot_id"
    echo "snapshot_id=$snapshot_id" >> "$GITHUB_OUTPUT"
```

If `AWS_ROLE_TO_ASSUME` is unset, the step is a no-op — workflow falls back to PITR-only protection.

Required IAM permissions on the role: `rds:CreateDBSnapshot`, `rds:DescribeDBSnapshots`, `rds:DescribeDBInstances`.

OIDC trust policy on the IAM role: scoped to `repo:FReptar0/tersoft-managment:ref:refs/heads/main` (only the deploy workflow on main can assume).

## Alternatives considered

- **One mega-PR for iter 2.** Rejected: 5-6 distinct moving parts; review fatigue + revertability suffer.
- **Snapshot via `pg_dump` in workflow** (provider-agnostic). Rejected: slow on any DB > 1 GB, doesn't integrate with RDS's native restore UX.
- **Always require manual snapshot ack** before merging migrations. Rejected: adds friction for additive migrations that don't need it.
- **Use Slack only** (not Discord). User can pick at T3.2 implementation time.

## Consequences

After T3.1: PRs that touch Prisma get an automatic gate. Destructive ops blocked without explicit ack. Drift introduced via direct schema.prisma edits caught.

After T3.2: any deploy success or failure pings the channel. Faster incident response.

After T3.3: a documented pre-deploy snapshot exists for every production deploy, restore is faster than PITR for full-table corruption.

Trade-offs:
- T3.1 adds ~30s to PR CI time. Acceptable.
- T3.2 needs a webhook secret that someone has to maintain. Low-touch.
- T3.3 costs AWS snapshot storage (incremental, cheap) + adds 30-120s to each deploy.

## Implementation plan

Each sub-PR follows its own integrity checklist run. Order: T3.1 → T3.2 → T3.3.

T3.1 can ship without T3.2/T3.3.

T3.3 may be deferred indefinitely if AWS access is the blocker.

## Tests / validation

T3.1:

- Open a test PR with a `-- destructive: ack: removing legacy column` migration. CI passes.
- Open a test PR with `DROP COLUMN` and no ack. CI fails on the lint step.
- Open a test PR with edits to `prisma/schema.prisma` but no migration. CI fails on `migrate diff`.

T3.2:

- `gh workflow run deploy-prod.yml --ref main` — Discord channel receives one success message.
- Temporarily break the workflow (e.g., bad SQL), re-run. Channel receives a failure message.

T3.3:

- Run a deploy. Inspect `aws rds describe-db-snapshots` and confirm a snapshot with the expected name exists.
- Simulate failure: in a test environment, restore from the snapshot, verify schema matches the pre-deploy state.

## Rollback plan

- T3.1: revert workflow + template files. CI gate is gone, but no functional impact.
- T3.2: revert workflow step. Notifications stop. No functional impact.
- T3.3: revert workflow step + clean up IAM role. Snapshots remain (manual cleanup if desired).
