import { test, expect } from '@playwright/test'
import { PrismaClient } from '@prisma/client'

// ADR-0005 phase B — exercises the /dashboard/reports/[id]/history page
// end-to-end:
//   1. Drive a report through several mutations.
//   2. Visit the history page via the Historial link in the report header.
//   3. Assert each action label renders and the timeline expands to show
//      before/after fields.
//
// The seeded E2E user is SUPERADMIN, so they have reports:view_audit. The
// unauthorized-role case is gated server-side via notFound() and exercised
// indirectly by the permission seed assignments.

const EMAIL = process.env.E2E_TEST_USER_EMAIL!
const PASSWORD = process.env.E2E_TEST_USER_PASSWORD!

const CLIENT_NAME = 'E2E Test Client'
const PROJECT_NAME = 'E2E Test Project'

const prisma = new PrismaClient()

test.afterAll(async () => {
  await prisma.$disconnect()
})

async function login(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.locator('#email').fill(EMAIL)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: /iniciar sesión|sign in|entrar/i }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 15_000 })
}

async function ensureClientAndProject(userId: string) {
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
        responsibleId: userId,
        type: 'INTERNAL',
        status: 'ACTIVE',
      },
    }))

  return { client, project }
}

async function cleanReport(consultantId: string, clientId: string, projectId: string, month: number, year: number) {
  const reports = await prisma.monthlyReport.findMany({
    where: { consultantId, clientId, projectId, month, year },
  })
  for (const r of reports) {
    await prisma.reportAuditLog.deleteMany({ where: { reportId: r.id } })
    await prisma.activity.deleteMany({ where: { monthlyReportId: r.id } })
    await prisma.monthlyReport.delete({ where: { id: r.id } })
  }
}

test('history page renders the audit timeline with each action label', async ({ page }) => {
  await login(page)

  const user = await prisma.user.findFirst({ where: { email: EMAIL } })
  if (!user) throw new Error('E2E user not seeded')

  const { client, project } = await ensureClientAndProject(user.id)

  const month = 7
  const year = 2035
  await cleanReport(user.id, client.id, project.id, month, year)

  const request = page.context().request

  // CREATED
  const createRes = await request.post('/api/reports', {
    data: { clientId: client.id, projectId: project.id, month, year, supportTypes: ['REMOTO'] },
  })
  expect(createRes.status()).toBe(201)
  const report = await createRes.json()
  const reportId: string = report.id

  // UPDATED — change observations.
  const updRes = await request.put(`/api/reports/${reportId}`, {
    data: { observations: 'history-page test obs' },
  })
  expect(updRes.status()).toBe(200)

  // Activity + PUBLISHED so the lifecycle includes both states.
  await prisma.activity.create({
    data: {
      monthlyReportId: reportId,
      day: 12,
      description: 'history-page activity',
      contactName: 'Tester',
      hours: 1,
    },
  })
  const pubRes = await request.post(`/api/reports/${reportId}/publish`)
  expect(pubRes.status()).toBe(200)

  // UNPUBLISHED back to DRAFT so subsequent edits are allowed if needed.
  const unpubRes = await request.post(`/api/reports/${reportId}/unpublish`)
  expect(unpubRes.status()).toBe(200)

  // Navigate from the report detail page through the Historial link so we
  // exercise the nav wiring too.
  await page.goto(`/dashboard/reports/${reportId}`)
  await page.getByRole('link', { name: /historial/i }).click()
  await page.waitForURL(`**/dashboard/reports/${reportId}/history`, { timeout: 10_000 })

  await expect(page.getByRole('heading', { name: /historial de cambios/i })).toBeVisible()

  // The four action badges should all be present.
  await expect(page.getByText('Creado', { exact: true })).toBeVisible()
  await expect(page.getByText('Editado', { exact: true })).toBeVisible()
  await expect(page.getByText('Publicado', { exact: true })).toBeVisible()
  await expect(page.getByText('Despublicado', { exact: true })).toBeVisible()

  // Expand the UPDATED entry → assert the diff renders the observations
  // change. The UPDATED entry sits between CREATED (oldest) and PUBLISHED.
  const updatedRow = page.getByRole('button').filter({ hasText: 'Editado' }).first()
  await updatedRow.click()

  // The before/after for observations should show null → "history-page test obs".
  await expect(page.getByText('Observaciones', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('history-page test obs').first()).toBeVisible()

  // ----- cleanup -----
  await prisma.reportAuditLog.deleteMany({ where: { reportId } })
  await prisma.activity.deleteMany({ where: { monthlyReportId: reportId } })
  await prisma.monthlyReport.delete({ where: { id: reportId } })
})

test('history page 404s when the report does not exist', async ({ page }) => {
  await login(page)

  // Cuid-shaped but non-existent ID. Server should call notFound() before
  // the audit query runs.
  const res = await page.goto('/dashboard/reports/clx0000000000000000000001/history')
  expect(res?.status()).toBe(404)
})
