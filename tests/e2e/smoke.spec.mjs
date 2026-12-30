import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('startup renders a usable shell and does not expose a branded default', async ({ page }) => {
  const consoleErrors = []
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('body')).toBeVisible()
  await expect(page.locator('#app')).toBeVisible()
  await expect(page.locator('text=Muscle Factory')).toHaveCount(0)
  await expect(page.locator('text=Algions Gym')).toHaveCount(0)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([])
  expect(consoleErrors.filter(error => !/failed to fetch|network|backend|failed to load resource/i.test(error))).toEqual([])
})
