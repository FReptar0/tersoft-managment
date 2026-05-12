import { test, expect } from '@playwright/test'
import { PrismaClient } from '@prisma/client'

// Regression tests for issue #18 (ADR-0003 — strict freeze).
//
// Publishing freezes the report: PUT /api/reports/[id] must return 403 when
// the report status is PUBLISHED, regardless of which non-period field is
// being mutated. Unpublishing returns the report to DRAFT and edits work
// again — the "fix a published report" workflow is unpublish → edit → publish.

const EMAIL = process.env.E2E_TEST_USER_EMAIL!
const PASSWORD = process.env.E2E_TEST_USER_PASSWORD!

const CLIENT_NAME = 'E2E Test Client'
const PROJECT_NAME = 'E2E Test Project'

const prisma = new PrismaClient()

test.afterAll(async () => {
  await prisma.$disconnect()
})

async function loginAndPrep(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.locator('#email').fill(EMAIL)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: /iniciar sesión|sign in|entrar/i }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 15_000 })

  const user = await prisma.user.findFirst({ where: { email: EMAIL } })
  if (!user) throw new Error('E2E user not seeded')

  const client =
    (await prisma.client.findFirst({ where: { name: CLIENT_NAME, deletedAt: null } })) ??
    (await prisma.client.create({ data: { name: CLIENT_NAME, type: 'INDIVIDUAL' } }))

  const project =
    (await prisma.project.findFirst({
      where: { name: PROJECT_NAME, clientId: client.id, deletedAt: null },
    })) ??
    (await prisma.project.create({
      data: {
        name: PROJECT_NAME,
        clientId: client.id,
        responsibleId: user.id,
        type: 'INTERNAL',
        status: 'ACTIVE',
      },
    }))

  return { user, client, project, request: page.context().request }
}

async function freshPublishedReport(user: { id: string }, client: { id: string }, project: { id: string }) {
  const month = 3
  const year = 2032

  const existing = await prisma.monthlyReport.findFirst({
    where: { consultantId: user.id, clientId: client.id, projectId: project.id, month, year },
  })
  if (existing) {
    await prisma.activity.deleteMany({ where: { monthlyReportId: existing.id } })
    await prisma.monthlyReport.delete({ where: { id: existing.id } })
  }

  const report = await prisma.monthlyReport.create({
    data: {
      consultantId: user.id,
      clientId: client.id,
      projectId: project.id,
      month,
      year,
      period: `mar-${year.toString().slice(-2)}`,
      supportTypes: ['REMOTO'],
      status: 'PUBLISHED',
      publishedAt: new Date(),
      observations: 'original observations',
    },
  })

  // One activity so the report looks realistic.
  await prisma.activity.create({
    data: {
      monthlyReportId: report.id,
      day: 10,
      description: 'Published-state activity',
      contactName: 'Tester',
      hours: 1,
    },
  })

  return report
}

test('PUT rejects observations edit on PUBLISHED report with 403', async ({ page }) => {
  const { user, client, project, request } = await loginAndPrep(page)
  const report = await freshPublishedReport(user, client, project)

  const res = await request.put(`/api/reports/${report.id}`, {
    data: { observations: 'edited after publish' },
  })

  expect(res.status(), 'returns 403').toBe(403)
  const body = await res.json()
  expect(body.error).toMatch(/no se puede editar un reporte publicado/i)

  // Sanity: the original observations remain.
  const after = await prisma.monthlyReport.findUnique({ where: { id: report.id } })
  expect(after?.observations).toBe('original observations')

  // Cleanup.
  await prisma.activity.deleteMany({ where: { monthlyReportId: report.id } })
  await prisma.monthlyReport.delete({ where: { id: report.id } })
})

test('PUT rejects supportTypes edit on PUBLISHED report with 403', async ({ page }) => {
  const { user, client, project, request } = await loginAndPrep(page)
  const report = await freshPublishedReport(user, client, project)

  const res = await request.put(`/api/reports/${report.id}`, {
    data: { supportTypes: ['EN_SITIO'] },
  })

  expect(res.status(), 'returns 403').toBe(403)

  // Sanity: original supportTypes preserved.
  const after = await prisma.monthlyReport.findUnique({ where: { id: report.id } })
  expect(after?.supportTypes).toEqual(['REMOTO'])

  // Cleanup.
  await prisma.activity.deleteMany({ where: { monthlyReportId: report.id } })
  await prisma.monthlyReport.delete({ where: { id: report.id } })
})

test('PUT still allows non-period edits on DRAFT reports (regression)', async ({ page }) => {
  const { user, client, project, request } = await loginAndPrep(page)
  const report = await freshPublishedReport(user, client, project)

  // Unpublish via direct Prisma write (no endpoint dependency).
  await prisma.monthlyReport.update({
    where: { id: report.id },
    data: { status: 'DRAFT', publishedAt: null },
  })

  const res = await request.put(`/api/reports/${report.id}`, {
    data: { observations: 'edited after unpublish' },
  })

  expect(res.status(), 'returns 200 when DRAFT').toBe(200)

  const after = await prisma.monthlyReport.findUnique({ where: { id: report.id } })
  expect(after?.observations).toBe('edited after unpublish')

  // Cleanup.
  await prisma.activity.deleteMany({ where: { monthlyReportId: report.id } })
  await prisma.monthlyReport.delete({ where: { id: report.id } })
})
