import { test, expect, request, type APIRequestContext, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import { createHash, randomBytes } from 'node:crypto'

// Personal API tokens (docs/api-tokens.md):
//   - A valid token authenticates a request with no browser session and acts
//     as its owner: it can create a report and an activity.
//   - Revoked, expired and unknown tokens get 401.
//   - OWN scope is respected: a Consultant token cannot write to someone
//     else's report and only lists its own reports.
//   - Token management itself requires a browser session.

const EMAIL = process.env.E2E_TEST_USER_EMAIL!
const PASSWORD = process.env.E2E_TEST_USER_PASSWORD!

const CLIENT_NAME = 'E2E Test Client'
const PROJECT_NAME = 'E2E Test Project'
const CONSULTANT_EMAIL = 'e2e-api-token-consultant@tersoft.test'

const prisma = new PrismaClient()

test.afterAll(async () => {
  await prisma.$disconnect()
})

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex')

async function login(page: Page) {
  await page.goto('/login')
  await page.locator('#email').fill(EMAIL)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: /iniciar sesión|sign in|entrar/i }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 15_000 })
}

async function fixtures() {
  const user = await prisma.user.findFirst({ where: { email: EMAIL, deletedAt: null } })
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

  return { user, client, project }
}

/** Removes every report (and its activities / audit rows) for a key. */
async function dropReports(where: { consultantId: string; projectId: string; month: number; year: number }) {
  const reports = await prisma.monthlyReport.findMany({ where })
  for (const r of reports) {
    await prisma.activity.deleteMany({ where: { monthlyReportId: r.id } })
    await prisma.monthlyReport.delete({ where: { id: r.id } })
  }
}

/** Inserts a token row directly, the way the API would store it. */
async function insertToken(userId: string, data: { expiresAt?: Date; revokedAt?: Date } = {}) {
  const token = 'terp_' + randomBytes(32).toString('base64url')
  const row = await prisma.apiToken.create({
    data: {
      userId,
      name: 'e2e direct token',
      tokenHash: sha256(token),
      prefix: token.slice(0, 13),
      ...data,
    },
  })
  return { token, row }
}

/** A request context with no cookies: only the bearer token authenticates it. */
async function bearerContext(baseURL: string | undefined, token: string): Promise<APIRequestContext> {
  return request.newContext({
    baseURL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  })
}

test('a valid token creates a report and an activity without a browser session', async ({ page, baseURL }) => {
  await login(page)
  const { user, client, project } = await fixtures()
  const month = 3
  const year = 2032
  await dropReports({ consultantId: user.id, projectId: project.id, month, year })

  // Create the token through the session-only management endpoint.
  const created = await page.context().request.post('/api/profile/api-tokens', {
    data: { name: 'E2E bot', expiresInDays: 1 },
  })
  expect(created.status()).toBe(201)
  const { token, apiToken } = await created.json()
  expect(token).toMatch(/^terp_/)
  expect(apiToken.prefix).toBe(token.slice(0, apiToken.prefix.length))
  expect(apiToken).not.toHaveProperty('tokenHash')

  // Only the hash is stored.
  const stored = await prisma.apiToken.findUniqueOrThrow({ where: { id: apiToken.id } })
  expect(stored.tokenHash).toBe(sha256(token))
  expect(stored.lastUsedAt).toBeNull()

  const bot = await bearerContext(baseURL, token)
  try {
    // Lookup endpoints the bot uses to find IDs.
    expect((await bot.get('/api/clients')).status()).toBe(200)
    expect((await bot.get('/api/projects')).status()).toBe(200)
    expect((await bot.get(`/api/projects/${project.id}/tasks`)).status()).toBe(200)

    const reportRes = await bot.post('/api/reports', {
      data: { clientId: client.id, projectId: project.id, month, year, supportTypes: ['REMOTO'] },
    })
    expect(reportRes.status()).toBe(201)
    const report = await reportRes.json()
    expect(report.consultantId).toBe(user.id)

    const activityRes = await bot.post('/api/activities', {
      data: {
        monthlyReportId: report.id,
        day: 10,
        description: 'Created by API token',
        contactName: 'Bot',
        hours: 2,
      },
    })
    expect(activityRes.status()).toBe(201)
    const activity = await activityRes.json()

    const updateRes = await bot.put(`/api/activities/${activity.id}`, {
      data: { day: 11, description: 'Edited by API token', contactName: 'Bot', hours: 3, status: 'EN_PROCESO' },
    })
    expect(updateRes.status()).toBe(200)

    const detail = await bot.get(`/api/reports/${report.id}`)
    expect(detail.status()).toBe(200)
    const detailBody = await detail.json()
    expect(detailBody.activities.map((a: { id: string }) => a.id)).toContain(activity.id)

    const used = await prisma.apiToken.findUniqueOrThrow({ where: { id: apiToken.id } })
    expect(used.lastUsedAt).not.toBeNull()

    // The token cannot manage tokens: management requires a browser session.
    expect((await bot.get('/api/profile/api-tokens')).status()).toBe(401)
    expect((await bot.post('/api/profile/api-tokens', { data: { name: 'nope' } })).status()).toBe(401)
  } finally {
    await bot.dispose()
    await dropReports({ consultantId: user.id, projectId: project.id, month, year })
    await prisma.apiToken.delete({ where: { id: apiToken.id } })
  }
})

test('revoked, expired and unknown tokens get 401', async ({ page, baseURL }) => {
  await login(page)
  const { user } = await fixtures()

  // Revoke through the API, as the Profile page does.
  const created = await page.context().request.post('/api/profile/api-tokens', {
    data: { name: 'E2E revoke me' },
  })
  expect(created.status()).toBe(201)
  const { token: revokedToken, apiToken } = await created.json()
  const revoke = await page.context().request.delete(`/api/profile/api-tokens/${apiToken.id}`)
  expect(revoke.status()).toBe(200)
  expect((await revoke.json()).revokedAt).not.toBeNull()

  const expired = await insertToken(user.id, { expiresAt: new Date(Date.now() - 60_000) })

  const cases: Array<[string, string]> = [
    ['revoked', revokedToken],
    ['expired', expired.token],
    ['unknown', 'terp_' + randomBytes(32).toString('base64url')],
    ['malformed', 'not-a-token'],
  ]

  try {
    for (const [label, token] of cases) {
      const bot = await bearerContext(baseURL, token)
      try {
        const res = await bot.get('/api/reports')
        expect(res.status(), `${label} token on GET /api/reports`).toBe(401)
        const post = await bot.post('/api/activities', {
          data: { monthlyReportId: 'cjld2cjxh0000qzrmn831i7rn', description: 'x', contactName: 'x', hours: 1 },
        })
        expect(post.status(), `${label} token on POST /api/activities`).toBe(401)
      } finally {
        await bot.dispose()
      }
    }

    // No header at all.
    const anon = await request.newContext({ baseURL })
    expect((await anon.get('/api/reports')).status()).toBe(401)
    await anon.dispose()
  } finally {
    await prisma.apiToken.deleteMany({ where: { id: { in: [apiToken.id, expired.row.id] } } })
  }
})

test('a Consultant token respects OWN scope', async ({ baseURL }) => {
  const { user: admin, client, project } = await fixtures()
  const consultantRole = await prisma.role.findFirst({ where: { slug: 'consultant' } })
  if (!consultantRole) throw new Error('Consultant role not seeded')

  const existing = await prisma.user.findFirst({ where: { email: CONSULTANT_EMAIL } })
  const consultant =
    existing ??
    (await prisma.user.create({
      data: {
        email: CONSULTANT_EMAIL,
        name: 'E2E API Token Consultant',
        // Never logs in: random, non-bcrypt value so no password matches.
        password: randomBytes(32).toString('hex'),
        role: 'CONSULTANT',
        roleId: consultantRole.id,
      },
    }))

  const month = 4
  const year = 2032
  await dropReports({ consultantId: admin.id, projectId: project.id, month, year })
  await dropReports({ consultantId: consultant.id, projectId: project.id, month, year })

  const base = { clientId: client.id, projectId: project.id, month, year, period: 'apr-32', status: 'DRAFT' as const }
  const adminReport = await prisma.monthlyReport.create({ data: { ...base, consultantId: admin.id } })
  const ownReport = await prisma.monthlyReport.create({ data: { ...base, consultantId: consultant.id } })

  const { token } = await insertToken(consultant.id)
  const bot = await bearerContext(baseURL, token)
  try {
    const activity = { day: 5, description: 'Scope check', contactName: 'Bot', hours: 1 }

    const foreign = await bot.post('/api/activities', {
      data: { ...activity, monthlyReportId: adminReport.id },
    })
    expect(foreign.status(), "OWN scope blocks someone else's report").toBe(403)
    expect(await prisma.activity.count({ where: { monthlyReportId: adminReport.id } })).toBe(0)

    const own = await bot.post('/api/activities', {
      data: { ...activity, monthlyReportId: ownReport.id },
    })
    expect(own.status()).toBe(201)

    const list = await bot.get(`/api/reports?limit=100&projectIds=${project.id}`)
    expect(list.status()).toBe(200)
    const body = await list.json()
    const reports: Array<{ id: string; consultantId: string }> = body.reports
    const ids = reports.map((r) => r.id)
    expect(ids).toContain(ownReport.id)
    expect(ids).not.toContain(adminReport.id)

    expect((await bot.get(`/api/reports/${adminReport.id}`)).status()).toBe(403)

    // Consultant role has no users:view — the token does not widen permissions.
    expect((await bot.get('/api/users')).status()).toBe(403)
  } finally {
    await bot.dispose()
    await dropReports({ consultantId: admin.id, projectId: project.id, month, year })
    await dropReports({ consultantId: consultant.id, projectId: project.id, month, year })
    // Tokens cascade with the user.
    await prisma.reportAuditLog.deleteMany({ where: { userId: consultant.id } })
    await prisma.user.delete({ where: { id: consultant.id } })
  }
})

test('Profile page shows a new token once and can revoke it', async ({ page }) => {
  await login(page)
  await page.goto('/dashboard/profile')

  const name = `E2E UI token ${Date.now()}`
  await page.locator('#apiTokenName').fill(name)
  await page.getByRole('button', { name: 'Crear token' }).click()

  const shown = page.getByTestId('new-api-token')
  await expect(shown).toHaveValue(/^terp_/)
  const token = await shown.inputValue()

  const row = page.getByTestId('api-token-list').locator('li', { hasText: name })
  await expect(row).toContainText(token.slice(0, 13))
  await expect(row).toContainText('Activo')

  // After reload the plaintext is gone; only the prefix remains.
  await page.reload()
  await expect(page.getByTestId('new-api-token')).toHaveCount(0)
  await expect(page.getByText(token)).toHaveCount(0)

  await page.getByTestId('api-token-list').locator('li', { hasText: name }).getByRole('button', { name: 'Revocar' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revocar' }).click()
  await expect(page.getByTestId('api-token-list').locator('li', { hasText: name })).toContainText('Revocado')

  await prisma.apiToken.deleteMany({ where: { name } })
})
