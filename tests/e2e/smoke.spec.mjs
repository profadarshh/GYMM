import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('startup renders a usable shell and does not expose a branded default', async ({ page }) => {
  await page.route('https://challenges.cloudflare.com/**', route => route.abort())
  const consoleErrors = []
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('#app:not([inert])')).toBeVisible()
  await expect(page.getByRole('button',{name:'Sign in as owner'})).toBeVisible()
  await expect(page.locator('#app')).toBeVisible()
  const name = 'Gym Portal'
  await expect(page.locator('.authPic .brand span')).toHaveText(name)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
  expect(consoleErrors.filter(error => !/failed to fetch|network|backend|failed to load resource/i.test(error))).toEqual([])
})
