<!--
Thanks for opening a PR! Please fill in the sections below.

The deploy pipeline auto-applies migrations and triggers a Vercel deploy
on merge to `main`, so the integrity checklist below is the single human
gate. Reviewers will not approve a PR that leaves boxes unchecked.

See docs/INTEGRITY-CHECKLIST.md for the full rules and failure protocol.
-->

## Summary

<!-- What changed, in 1-3 bullets. -->

## Why

<!-- The problem this solves. Link to issue if applicable (e.g. "Closes #123"). -->

## How to verify

<!-- The commands or steps a reviewer can run. For UI: include a screenshot or
     short loom if behavior is visual. -->

## Integrity checklist

<!-- Tick every box, or write N/A inline with a brief reason. -->

- [ ] `npx tsc --noEmit` passes
- [ ] `npm run lint` passes (or pre-existing errors are not in scope and unchanged)
- [ ] `npx prisma validate` passes
- [ ] If Prisma migration in this PR:
  - [ ] Migration is **additive-only** (new tables, nullable columns, additive indexes, partial unique indexes via raw SQL)
  - [ ] OR migration contains `-- destructive: ack <reason>` at the top, with the rollback plan documented in the PR body
  - [ ] Migration applies cleanly against a fresh DB (`npx prisma migrate reset --force && npx prisma migrate deploy`)
- [ ] If functional code change:
  - [ ] At least one Playwright E2E test exercises the new path
  - [ ] `npm run test:e2e` passes locally
- [ ] No secrets / credentials in the diff (`git diff origin/main...HEAD | grep -iE 'password|secret|database_url=|postgresql://'` is empty)
- [ ] No `prisma db push` was used anywhere during development
- [ ] PR description states what / why / how to verify

## Expand/contract (migrations only)

<!-- Pick one. -->

- [ ] This is an **additive (expand)** migration. Old code keeps working post-merge.
- [ ] This is a **contract** migration. The corresponding expand shipped in PR #___ and has been live in production for at least ___ hours / days.
- [ ] Not applicable (no migration in this PR).
