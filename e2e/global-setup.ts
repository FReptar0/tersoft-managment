import { execSync } from 'node:child_process'

// Runs once before all Playwright tests.
//
// Responsibilities:
//   1. Apply Prisma migrations to the test DB (DATABASE_URL must point at the
//      local Docker Postgres or a CI service container).
//   2. Seed the E2E test user via prisma/seed-e2e.ts.
//
// CI workflows that bring their own Postgres should run these steps explicitly
// instead of relying on this file (CI runs `prisma migrate deploy` + the seed
// before `playwright test` is invoked).
async function globalSetup() {
  if (process.env.CI) {
    // CI environments orchestrate migrate + seed themselves.
    return
  }

  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for E2E tests (see .env.test.local.example).')
  }

  if (!process.env.DATABASE_URL.includes('localhost')) {
    throw new Error(
      'E2E global-setup refuses to run against a non-localhost DATABASE_URL. ' +
        'Set DATABASE_URL to your local Docker Postgres URL.',
    )
  }

  console.log('[e2e:global-setup] Applying migrations...')
  execSync('npx prisma migrate deploy', { stdio: 'inherit' })

  console.log('[e2e:global-setup] Seeding E2E user...')
  execSync('npx tsx prisma/seed-e2e.ts', { stdio: 'inherit' })
}

export default globalSetup
