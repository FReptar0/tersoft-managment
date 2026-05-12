import { test, expect } from '@playwright/test'
import { PrismaClient } from '@prisma/client'

// Regression tests for issue #17 (ADR-0002):
//   T1: POST /api/activities and PUT /api/activities/[id] reject `day` values
//       that don't exist in the parent report's month (e.g. day=31 in Feb).
//   T4: POST /api/reports/[id]/publish rejects publishing when any activity
//       is out of the report's month range. Belt-and-suspenders for cases
//       where T1 was bypassed (legacy data, race) or for activities mutated
//       directly via prisma.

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

async function freshFebReport(user: { id: string }, client: { id: string }, project: { id: string }) {
  const month = 2 // February — 28 days in 2031
  const year = 2031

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
      period: `feb-${year.toString().slice(-2)}`,
      supportTypes: ['REMOTO'],
      status: 'DRAFT',
    },
  })

  return { report, month, year }
}

test('POST /api/activities rejects day=31 against a Feb report (T1)', async ({ page }) => {
  const { user, client, project, request } = await loginAndPrep(page)
  const { report } = await freshFebReport(user, client, project)

  const res = await request.post('/api/activities', {
    data: {
      monthlyReportId: report.id,
      day: 31,
      description: 'Out-of-range activity',
      contactName: 'Tester',
      hours: 1,
    },
  })

  expect(res.status(), 'returns 422').toBe(422)
  const body = await res.json()
  expect(body.code).toBe('ACTIVITY_DAY_OUT_OF_RANGE')
  expect(body.reportMonth).toBe(2)
  expect(body.reportYear).toBe(2031)
  expect(body.maxDayInReportMonth).toBe(28)
  expect(body.providedDay).toBe(31)

  // Cleanup.
  await prisma.activity.deleteMany({ where: { monthlyReportId: report.id } })
  await prisma.monthlyReport.delete({ where: { id: report.id } })
})

test('PUT /api/activities/[id] rejects day=30 against a Feb report (T1)', async ({ page }) => {
  const { user, client, project, request } = await loginAndPrep(page)
  const { report } = await freshFebReport(user, client, project)

  // Create with valid day=15 first.
  const activity = await prisma.activity.create({
    data: {
      monthlyReportId: report.id,
      day: 15,
      description: 'Valid day',
      contactName: 'Tester',
      hours: 1,
    },
  })

  // Try to mutate to day=30 (invalid for Feb 2031).
  const res = await request.put(`/api/activities/${activity.id}`, {
    data: {
      day: 30,
      description: 'Valid day',
      contactName: 'Tester',
      hours: 1,
      status: 'EN_PROCESO',
    },
  })

  expect(res.status(), 'returns 422').toBe(422)
  const body = await res.json()
  expect(body.code).toBe('ACTIVITY_DAY_OUT_OF_RANGE')
  expect(body.maxDayInReportMonth).toBe(28)
  expect(body.providedDay).toBe(30)

  // Sanity: the activity row was NOT mutated.
  const after = await prisma.activity.findUnique({ where: { id: activity.id } })
  expect(after?.day).toBe(15)

  // Cleanup.
  await prisma.activity.deleteMany({ where: { monthlyReportId: report.id } })
  await prisma.monthlyReport.delete({ where: { id: report.id } })
})

test('POST /api/reports/[id]/publish rejects when an activity is out of range (T4)', async ({ page }) => {
  const { user, client, project, request } = await loginAndPrep(page)
  const { report } = await freshFebReport(user, client, project)

  // Bypass T1 by writing day=31 directly via Prisma — simulating legacy data
  // or a hypothetical app-code path that skipped the validation.
  const outOfRangeActivity = await prisma.activity.create({
    data: {
      monthlyReportId: report.id,
      day: 31,
      description: 'Sneaky activity',
      contactName: 'Legacy',
      hours: 2,
    },
  })

  const res = await request.post(`/api/reports/${report.id}/publish`)

  expect(res.status(), 'returns 422').toBe(422)
  const body = await res.json()
  expect(body.code).toBe('ACTIVITY_DAY_OUT_OF_RANGE')
  expect(body.maxDayInReportMonth).toBe(28)
  expect(Array.isArray(body.conflictingActivities)).toBe(true)
  expect(body.conflictingActivities[0].id).toBe(outOfRangeActivity.id)
  expect(body.conflictingActivities[0].day).toBe(31)

  // Sanity: report stays DRAFT.
  const after = await prisma.monthlyReport.findUnique({ where: { id: report.id } })
  expect(after?.status).toBe('DRAFT')

  // Cleanup.
  await prisma.activity.deleteMany({ where: { monthlyReportId: report.id } })
  await prisma.monthlyReport.delete({ where: { id: report.id } })
})
