import { test, expect } from '@playwright/test'
import { PrismaClient } from '@prisma/client'

// ADR-0005 phase A — verifies that every report mutation writes a matching
// row to report_audit_log, in the same transaction. If the mutation fails,
// no audit row must exist. Payload shape: { before, after, metadata }, with
// before/after restricted to changed fields only.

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

async function getAuditRows(reportId: string) {
  return prisma.reportAuditLog.findMany({
    where: { reportId },
    orderBy: { createdAt: 'asc' },
  })
}

test('writes audit rows for the full mutation lifecycle (CREATED → UPDATED → PERIOD_CHANGED → PUBLISHED → UNPUBLISHED → SOFT_DELETED → RESTORED)', async ({ page }) => {
  const { user, client, project, request } = await loginAndPrep(page)
  const month = 4
  const year = 2034
  await cleanReport(user.id, client.id, project.id, month, year)
  // Also clean any restored row that may share the key (different year used
  // for the period-change step below).
  await cleanReport(user.id, client.id, project.id, 5, year)

  // ----- CREATED -----
  const createRes = await request.post('/api/reports', {
    data: { clientId: client.id, projectId: project.id, month, year, supportTypes: ['REMOTO'] },
  })
  expect(createRes.status(), 'CREATED create returns 201').toBe(201)
  const created = await createRes.json()
  const reportId: string = created.id

  let rows = await getAuditRows(reportId)
  expect(rows, 'one audit row after create').toHaveLength(1)
  expect(rows[0].action).toBe('CREATED')
  expect(rows[0].userId).toBe(user.id)
  const createdPayload = rows[0].payload as { before: unknown; after: Record<string, unknown> }
  expect(createdPayload.before).toBeNull()
  expect(createdPayload.after).toMatchObject({
    clientId: client.id,
    projectId: project.id,
    consultantId: user.id,
    month,
    year,
  })

  // ----- UPDATED (DRAFT only — observations diff) -----
  const updateRes = await request.put(`/api/reports/${reportId}`, {
    data: { observations: 'first edit' },
  })
  expect(updateRes.status()).toBe(200)
  rows = await getAuditRows(reportId)
  expect(rows).toHaveLength(2)
  expect(rows[1].action).toBe('UPDATED')
  const updatedPayload = rows[1].payload as { before: Record<string, unknown>; after: Record<string, unknown> }
  expect(updatedPayload.before).toEqual({ observations: null })
  expect(updatedPayload.after).toEqual({ observations: 'first edit' })

  // No-op PUT (same observations) must not write a new audit row.
  const noopRes = await request.put(`/api/reports/${reportId}`, {
    data: { observations: 'first edit' },
  })
  expect(noopRes.status()).toBe(200)
  rows = await getAuditRows(reportId)
  expect(rows, 'no audit row on no-op PUT').toHaveLength(2)

  // ----- PERIOD_CHANGED -----
  const periodRes = await request.put(`/api/reports/${reportId}`, {
    data: { month: 5, year },
  })
  expect(periodRes.status()).toBe(200)
  rows = await getAuditRows(reportId)
  expect(rows).toHaveLength(3)
  expect(rows[2].action).toBe('PERIOD_CHANGED')
  const periodPayload = rows[2].payload as { before: Record<string, unknown>; after: Record<string, unknown> }
  expect(periodPayload.before).toMatchObject({ month, year })
  expect(periodPayload.after).toMatchObject({ month: 5, year })

  // Add an activity so we can publish.
  await prisma.activity.create({
    data: {
      monthlyReportId: reportId,
      day: 10,
      description: 'Audit test activity',
      contactName: 'Tester',
      hours: 1,
    },
  })

  // ----- PUBLISHED -----
  const publishRes = await request.post(`/api/reports/${reportId}/publish`)
  expect(publishRes.status()).toBe(200)
  rows = await getAuditRows(reportId)
  expect(rows).toHaveLength(4)
  expect(rows[3].action).toBe('PUBLISHED')
  const pubPayload = rows[3].payload as { before: Record<string, unknown>; after: Record<string, unknown> }
  expect(pubPayload.before).toEqual({ status: 'DRAFT' })
  expect(pubPayload.after).toMatchObject({ status: 'PUBLISHED' })
  expect(pubPayload.after.publishedAt).toBeTruthy()

  // ----- UNPUBLISHED -----
  const unpubRes = await request.post(`/api/reports/${reportId}/unpublish`)
  expect(unpubRes.status()).toBe(200)
  rows = await getAuditRows(reportId)
  expect(rows).toHaveLength(5)
  expect(rows[4].action).toBe('UNPUBLISHED')
  const unpubPayload = rows[4].payload as { before: Record<string, unknown>; after: Record<string, unknown> }
  expect(unpubPayload.before).toMatchObject({ status: 'PUBLISHED' })
  expect(unpubPayload.before.publishedAt).toBeTruthy()
  expect(unpubPayload.after).toEqual({ status: 'DRAFT', publishedAt: null })

  // ----- SOFT_DELETED -----
  const delRes = await request.delete(`/api/reports/${reportId}`)
  expect(delRes.status()).toBe(200)
  rows = await getAuditRows(reportId)
  expect(rows).toHaveLength(6)
  expect(rows[5].action).toBe('SOFT_DELETED')
  const delPayload = rows[5].payload as { before: Record<string, unknown>; after: Record<string, unknown> }
  expect(delPayload.before).toMatchObject({ deletedAt: null, status: 'DRAFT' })
  expect(delPayload.after.deletedAt).toBeTruthy()

  // ----- RESTORED (re-create at the same (consultant, client, project, month, year) key) -----
  const restoreRes = await request.post('/api/reports', {
    data: { clientId: client.id, projectId: project.id, month: 5, year, supportTypes: ['REMOTO'] },
  })
  expect(restoreRes.status(), 'restore returns 200').toBe(200)
  const restored = await restoreRes.json()
  expect(restored.id, 'restored row is the soft-deleted row').toBe(reportId)

  rows = await getAuditRows(reportId)
  expect(rows).toHaveLength(7)
  expect(rows[6].action).toBe('RESTORED')
  const restoredPayload = rows[6].payload as {
    before: Record<string, unknown>
    after: Record<string, unknown>
    metadata: Record<string, unknown>
  }
  expect(restoredPayload.before.status).toBe('DRAFT')
  expect(restoredPayload.after).toEqual({ status: 'DRAFT', deletedAt: null })
  expect(restoredPayload.metadata.originalDeletedAt).toBeTruthy()

  // ----- cleanup -----
  await prisma.reportAuditLog.deleteMany({ where: { reportId } })
  await prisma.activity.deleteMany({ where: { monthlyReportId: reportId } })
  await prisma.monthlyReport.delete({ where: { id: reportId } })
})

test('writes no audit row when the mutation fails', async ({ page }) => {
  const { user, client, project, request } = await loginAndPrep(page)
  const month = 6
  const year = 2034
  await cleanReport(user.id, client.id, project.id, month, year)

  // Create a DRAFT report with NO activities → publish must 400.
  const createRes = await request.post('/api/reports', {
    data: { clientId: client.id, projectId: project.id, month, year, supportTypes: ['REMOTO'] },
  })
  expect(createRes.status()).toBe(201)
  const report = await createRes.json()
  const reportId: string = report.id

  // Exactly one audit row from the CREATE.
  let rows = await getAuditRows(reportId)
  expect(rows).toHaveLength(1)
  expect(rows[0].action).toBe('CREATED')

  // Publish without activities → 400.
  const publishRes = await request.post(`/api/reports/${reportId}/publish`)
  expect(publishRes.status()).toBe(400)

  // Audit row count must NOT have increased — failed mutations leave the
  // audit log alone (transaction rollback).
  rows = await getAuditRows(reportId)
  expect(rows, 'no PUBLISHED row after failed publish').toHaveLength(1)

  // ----- cleanup -----
  await prisma.reportAuditLog.deleteMany({ where: { reportId } })
  await prisma.monthlyReport.delete({ where: { id: reportId } })
})
