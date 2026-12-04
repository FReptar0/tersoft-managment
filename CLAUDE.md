# CLAUDE.md — Tersoft Management (Nexwork)

## Project Identity
- **Internal name**: Nexwork / Tersoft Management
- **Stack**: Next.js 16 App Router · Prisma 5 · PostgreSQL · NextAuth v5 · Tailwind v4 · TypeScript 5.9
- **UI lib**: shadcn/ui (Radix primitives) + custom Badge/Alert variants · Lucide icons · Sileo toasts
- **Deployed**: Vercel (production) + separate demo schema

## Development Rules
- **Never co-author commits** — no `Co-Authored-By` line ever
- Run `npx tsc --noEmit` before committing to catch type errors
- Use `npx prisma migrate deploy` (not `migrate dev`) in non-interactive environments
- Both `role` (legacy enum) AND `roleId` (FK) must be set when creating users
- Badge variants: only `default`, `success`, `warning`, `error`, `info`, `purple` — no `secondary`, `outline`

## Architecture
- **Permissions**: cached in JWT at login as `Record<"module:action", PermissionScope>`
- **Role hierarchy**: `level` field (SuperAdmin=100, Admin=80, Supervisor=60, Consultant=40, Client=10)
- **Client filter**: `getClientFilter()` in `lib/permissions/check.ts`
- **API tokens**: `requirePermission`/`requireAuth` fall back to `Authorization: Bearer terp_…` when there is no session (`getRequestSession()`); token management is session-only
- **Demo mode**: `DEMO_MODE=true` env var → uses `schema=demo` PostgreSQL schema
- **Email rate limiter**: `lib/email-rate-limiter.ts` — 500ms min delay, 3 retries, exponential backoff

## Key Files
```
lib/permissions/
  constants.ts    — MODULES, ACTIONS, MODULE_ACTIONS
  check.ts        — requirePermission(), hasPermission(), getPermissionScope(), canManageUser()
  resolve.ts      — resolveUserRole(), resolveUserPermissions() (used at login)
  types.ts        — PermissionsMap, SessionUserPermissions
lib/hooks/use-permissions.ts  — client-side hook: can(), scopeFor(), canManage()
lib/api-tokens.ts             — personal API tokens (Bearer auth for bots, see docs/api-tokens.md)
components/dashboard-nav.tsx  — sidebar navigation
components/dashboard-layout-client.tsx  — layout shell + mobile sidebar
app/dashboard/layout.tsx      — server layout wrapper
app/dashboard/roles/[id]/page.tsx  — permission matrix editor
prisma/seeds/permissions-seed.ts   — 5 roles, 43 permissions, 215 entries
```

## UI Conventions
- Use `text-primary` / `bg-primary` — never hardcode `text-blue-600` or `bg-blue-600`
- Use `text-destructive` — never hardcode `text-red-600`
- Status colors for tasks: defined in `STATUS_DOT_COLORS` in team-workload, use those
- Dates: always use `toLocaleDateString("es-ES", {...})` with explicit locale
- Always use `cn()` from `@/lib/utils` — never string concatenation for classnames
- Sidebar active state: `bg-primary text-primary-foreground` (not blue)
- Logo/branding color: `text-primary` (not hardcoded blue)

## Cron Jobs
- `app/api/cron/daily-task-reminders/` — daily 9AM
- `app/api/cron/weekly-summary/` — Mondays 9AM
- `app/api/cron/executive-summary/` — Mondays 9AM (roles with `receivesWeeklySummary=true`)

## Active Work
- See `.private/ui-ux-tracker.md` for the ongoing UI/UX improvement plan
- 130+ issues identified across 6 areas; working through critical → high → medium priority
