import { test, expect } from '@playwright/test'
import { PrismaClient } from '@prisma/client'

// Regression test for issue #20.
//
// Sequence:
//   1. Log in as the seeded E2E user.
//   2. Create (or upsert) a client and project the user has access to.
//   3. POST /api/reports → create a DRAFT report.
//   4. Add an activity, then POST /api/reports/[id]/publish → publish it.
//   5. Mutate publishedAt / pdfPath / clientAuthorization / totalHours
//      directly so the post-restore assertions are meaningful regardless of
//      what the publish flow itself wrote.
//   6. DELETE /api/reports/[id] → soft-delete it.
//   7. POST /api/reports with the same (consultant, client, project, month,
//      year) → must succeed and return the *restored* row.
//   8. Assert the restored row has publishedAt=null, pdfPath=null,
//      clientAuthorization=null, observations=null, totalHours=0,
//      autoCreated=false, status='DRAFT', deletedAt=null.

const EMAIL = process.env.E2E_TEST_USER_EMAIL!
const PASSWORD = process.env.E2E_TEST_USER_PASSWORD!

// Client/project IDs are Prisma-generated CUIDs. The createReportSchema
// validates clientId / projectId as cuid(), so we can't hardcode an id and
// must look up these fixtures by name.
const E2E_CLIENT_NAME = 'E2E Test Client'
const E2E_PROJECT_NAME = 'E2E Test Project'

const prisma = new PrismaClient()

test.afterAll(async () => {
  await prisma.$disconnect()
})

test('restored report from soft-delete has no stale published-state fields', async ({ page }) => {
  // ----- login (cookie-based) -----
  await page.goto('/login')
  await page.locator('#email').fill(EMAIL)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: /iniciar sesión|sign in|entrar/i }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 15_000 })

  // Reuse session cookies for direct API requests.
  const request = page.context().request

  // ----- test data setup: client + project owned/accessible to the test user -----
  const user = await prisma.user.findFirst({ where: { email: EMAIL } })
  expect(user, 'seeded E2E user must exist').not.toBeNull()
  if (!user) return

  // INDIVIDUAL clients don't need contacts, avoiding the COMPANY-with-no-contacts
  // 400 in POST /api/reports. Find-or-create by name keeps the test idempotent
  // without relying on a deterministic id (Prisma generates CUIDs).
  const client =
    (await prisma.client.findFirst({ where: { name: E2E_CLIENT_NAME, deletedAt: null } })) ??
    (await prisma.client.create({ data: { name: E2E_CLIENT_NAME, type: 'INDIVIDUAL' } }))

  const project =
    (await prisma.project.findFirst({
      where: { name: E2E_PROJECT_NAME, clientId: client.id, deletedAt: null },
    })) ??
    (await prisma.project.create({
      data: {
        name: E2E_PROJECT_NAME,
        clientId: client.id,
        responsibleId: user.id,
        type: 'INTERNAL',
        status: 'ACTIVE',
      },
    }))

  const month = 1
  const year = 2030 // avoid collision with real data

  // Clean any prior test state.
  const existingReport = await prisma.monthlyReport.findFirst({
    where: { consultantId: user.id, clientId: client.id, projectId: project.id, month, year },
  })
  if (existingReport) {
    await prisma.activity.deleteMany({ where: { monthlyReportId: existingReport.id } })
    await prisma.monthlyReport.delete({ where: { id: existingReport.id } })
  }

  // ----- step 1: create initial report -----
  const createRes = await request.post('/api/reports', {
    data: { clientId: client.id, projectId: project.id, month, year, supportTypes: ['REMOTO'] },
  })
  expect(createRes.status(), 'first create returns 201').toBe(201)
  const created = await createRes.json()

  // Add one activity so we can publish.
  await prisma.activity.create({
    data: {
      monthlyReportId: created.id,
      day: 15,
      description: 'E2E test activity',
      contactName: 'E2E Contact',
      hours: 1,
    },
  })

  // ----- step 2: publish -----
  const publishRes = await request.post(`/api/reports/${created.id}/publish`)
  expect(publishRes.status(), 'publish returns 200').toBe(200)

  // Force values into stale-relevant fields so the post-restore assertions
  // detect any field the restore branch forgets to clear.
  await prisma.monthlyReport.update({
    where: { id: created.id },
    data: {
      pdfPath: '/stale/path.pdf',
      clientAuthorization: 'stale-auth-token',
      observations: 'stale observations',
      totalHours: 99,
      autoCreated: true,
    },
  })

  // ----- step 3: soft-delete -----
  const deleteRes = await request.delete(`/api/reports/${created.id}`)
  expect([200, 204].includes(deleteRes.status()), 'soft-delete returns 200 or 204').toBe(true)

  // Confirm soft-deleted (still in DB, deletedAt set).
  const deleted = await prisma.monthlyReport.findUnique({ where: { id: created.id } })
  expect(deleted?.deletedAt, 'row remains with deletedAt set').not.toBeNull()

  // ----- step 4: recreate with same key → must restore -----
  const restoreRes = await request.post('/api/reports', {
    data: { clientId: client.id, projectId: project.id, month, year, supportTypes: ['REMOTO'] },
  })
  expect(restoreRes.status(), 'restore returns 200').toBe(200)
  const restored = await restoreRes.json()
  expect(restored.id, 'restored row is the same row, not a new one').toBe(created.id)

  // ----- step 5: assert stale fields cleared -----
  expect(restored.publishedAt, 'publishedAt cleared').toBeNull()
  expect(restored.pdfPath, 'pdfPath cleared').toBeNull()
  expect(restored.clientAuthorization, 'clientAuthorization cleared').toBeNull()
  expect(restored.observations, 'observations cleared').toBeNull()
  expect(restored.totalHours, 'totalHours reset to 0').toBe(0)
  expect(restored.autoCreated, 'autoCreated reset to false').toBe(false)
  expect(restored.status, 'status is DRAFT').toBe('DRAFT')
  expect(restored.deletedAt, 'deletedAt cleared').toBeNull()

  // ----- cleanup -----
  await prisma.activity.deleteMany({ where: { monthlyReportId: created.id } })
  await prisma.monthlyReport.delete({ where: { id: created.id } })
})
