import { test, expect } from '@playwright/test'

const EMAIL = process.env.E2E_TEST_USER_EMAIL!
const PASSWORD = process.env.E2E_TEST_USER_PASSWORD!

test.describe('Authentication', () => {
  test('logs in with seeded credentials and lands on the dashboard', async ({ page }) => {
    await page.goto('/login')

    await page.getByLabel(/correo|email/i).fill(EMAIL)
    await page.getByLabel(/contraseña|password/i).fill(PASSWORD)
    await page.getByRole('button', { name: /iniciar sesión|sign in|entrar/i }).click()

    await page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 15_000 })
    await expect(page).toHaveURL(/\/dashboard/)
  })
})
