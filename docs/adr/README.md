# Architecture Decision Records (ADRs)

This directory tracks architecturally significant decisions for Tersoft Management (Nexwork).

## What goes here

An ADR documents a decision that:

- Affects how the system works at runtime (auth, data model, deployment, migrations, audit).
- Affects how the team works (PR process, CI gates, ban on certain commands).
- Will be referenced by future engineers asking "why was X done this way?"

Bug fixes, refactors, and feature work do NOT need an ADR.

## Format

Each file is named `NNNN-short-title.md` where `NNNN` is a zero-padded sequence. Sections:

1. **Status** — `Proposed | Accepted | Superseded by NNNN | Rejected`
2. **Context** — what problem are we solving and why now
3. **Decision** — the chosen approach
4. **Alternatives considered** — what we evaluated and why we rejected them
5. **Consequences** — what changes after we ship this (good and bad)
6. **Implementation plan** — files, atomic steps
7. **Tests / validation** — how we know it works
8. **Rollback plan** — how to undo

## Index

| ADR | Title | Status |
|---|---|---|
| [0001](./0001-tier-1-cleanup-and-playwright-bootstrap.md) | Tier 1 — Post-iter-1 cleanup + Playwright bootstrap | Proposed |
| [0002](./0002-activity-day-coherence.md) | Tier 2A — Activity.day coherence (T1 + T4) | Proposed |
| [0003](./0003-published-report-edit-guard.md) | Tier 2B — PUBLISHED report edit guard | Pending product decision |
| [0004](./0004-pipeline-iter-2-hardening.md) | Tier 3 — Pipeline iter 2 hardening | Proposed |
| [0005](./0005-report-mutation-audit-log.md) | Tier 4 — Report mutation audit log | Proposed (phase A first) |

## Related

- `docs/INTEGRITY-CHECKLIST.md` — pre-/post-merge gates every PR must pass
- `SETUP.md` — local dev setup
- `CLAUDE.md` — project conventions and development rules
