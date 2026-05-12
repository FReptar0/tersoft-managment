// Idempotent seed for E2E tests.
//
// Creates one SuperAdmin-level user (or upserts if it already exists). The
// password is hashed with bcrypt. Reads credentials from env so test runs do
// not embed secrets in the repo.
//
// Required env vars:
//   E2E_TEST_USER_EMAIL
//   E2E_TEST_USER_PASSWORD
//
// Also requires baseline data (roles, permissions). Run the regular `npm run
// db:seed` first, then this script.

import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const email = process.env.E2E_TEST_USER_EMAIL
  const password = process.env.E2E_TEST_USER_PASSWORD

  if (!email || !password) {
    throw new Error(
      'E2E_TEST_USER_EMAIL and E2E_TEST_USER_PASSWORD must be set in the environment.',
    )
  }

  if (!process.env.DATABASE_URL?.includes('localhost') && !process.env.CI) {
    throw new Error(
      'seed-e2e refuses to run against a non-localhost DATABASE_URL outside CI. ' +
        'This seed mutates a SuperAdmin user; do not run it against shared databases.',
    )
  }

  const role = await prisma.role.findFirst({
    where: { OR: [{ name: 'SuperAdmin' }, { level: 100 }] },
    orderBy: { level: 'desc' },
  })

  if (!role) {
    throw new Error('No SuperAdmin-level role found. Run the baseline seed first.')
  }

  const passwordHash = await bcrypt.hash(password, 10)

  // User.email is not @unique (removed in migration 20251202200147), so we
  // can't use upsert here. Look up by email and choose create-vs-update.
  const existing = await prisma.user.findFirst({ where: { email } })

  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          password: passwordHash,
          role: 'SUPERADMIN',
          roleId: role.id,
          mustChangePassword: false,
        },
      })
    : await prisma.user.create({
        data: {
          email,
          name: 'E2E Test User',
          password: passwordHash,
          role: 'SUPERADMIN',
          roleId: role.id,
          mustChangePassword: false,
        },
      })

  console.log(`[seed-e2e] ${existing ? 'Updated' : 'Created'} user ${user.email} (id=${user.id}, role=${role.name})`)
}

main()
  .catch((err) => {
    console.error('[seed-e2e] Failed:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
