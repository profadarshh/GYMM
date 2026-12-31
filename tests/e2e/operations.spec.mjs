import { test, expect } from '@playwright/test'

test('gym map, collection insights and owner and member invoices', async ({ page }, info) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const visitor = { role: 'member', id: 'm', name: 'Maya', code: 'MF01' }
  let a = { role: 'admin', name: 'Owner', id: 'o' }
  const invoices = []
  const settings = new Map()
  const failures = []
  page.on('response', (r) => {
    if (r.url().includes('/v3/') && !r.ok()) failures.push(r.status())
  })
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
    }),
  )
  await page.route('**/api/**', (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname
    const send = (json) => route.fulfill({ json })
    if (path === '/api/preferences') {
      const { account, ...settingsForUser } = req.postDataJSON()
      settings.set(account, settingsForUser)
      return send({})
    }
    if (path === '/api/state')
      return send({
        a,
        gym: { name: 'Fit', latitude: 19, longitude: 73, radius_m: 120, accuracy: 35, today: '2026-12-30' },
        preferences: settings.get(a.id) || {
          dark: a.role === 'member',
          accent: 'cobalt',
          alerts: true,
          still: true,
        },
        members: [visitor],
        notes: [],
        ads: [],
        logs: [],
        jobs: [],
        plans: [],
        history: [],
        visits: [],
      })
    if (path === '/api/insights')
      return send({
        months: [{ label: 'Dec', total: 50000 }],
        collected: 50000,
        outstanding: 20000,
        inside: [],
        retained: 5,
        cohort: 10,
        occupancy: 0,
      })
    if (path === '/api/billing') return send({ invoices, more: false })
    if (path === '/api/invoice')
      invoices.push({
        ...req.postDataJSON(),
        id: '1',
        member_name: 'Maya',
        gym_name: 'Fit',
        member_code: 'MF01',
        issued_at: new Date().toISOString(),
        due_on: '2026-12-30',
        paid: 0,
        receipts: [],
      })
    if (path === '/api/payment') {
      const p = req.postDataJSON()
      invoices[0].paid += p.amount
      invoices[0].receipts.push({ ...p, id: '2', date: new Date().toISOString() })
    }
    return send({})
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  async function check(name) {
    await page.evaluate(() => document.fonts.ready.then(() => true))
    expect(
      await page.evaluate(() =>
        Math.max(
          ...[document.documentElement, ...document.querySelectorAll('dialog[open]')].map(
            (el) => el.scrollWidth - el.clientWidth,
          ),
        ),
      ),
    ).toBeLessThanOrEqual(1)
    if (info.project.name.startsWith('chromium-'))
      await page.screenshot({ path: info.outputPath(name + '.png') })
  }
  await page.goto('/owner/settings?gym=1')
  await button('Show map').click()
  await expect(page.locator('.gymPin')).toBeVisible()
  await page.locator('.gymMap').click({ position: { x: 120, y: 80 } })
  await expect(page.locator('input[name=lat]')).not.toHaveValue('19')
  await check('map')
  await button('Close').click()
  await page.getByText('Violet', { exact: true }).click()
  await expect.poll(() => settings.get('o')?.accent).toBe('violet')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/owner/insights')
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'violet')
  await expect(page.getByText('Visitor retention')).toBeVisible()
  await check('insights')
  await page.goto('/owner/billing')
  await button('New invoice').click()
  await page.locator('select[name=member]').selectOption('m')
  await page.locator('input[name=description]').fill('Membership')
  await page.locator('input[name=amount]').fill('700')
  await button('Issue invoice').click()
  await page.getByText('#1 · Maya').click()
  await page.locator('input[name=amount]').fill('500')
  await button('Record payment').click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  expect(invoices[0].paid).toBe(50000)
  a = visitor
  await page.goto('/member/billing')
  await page.getByText('#1 · Maya').click()
  await expect(page.locator('.invoicePaper')).toContainText('Cash')
  await expect(button('Record payment')).toHaveCount(0)
  await expect(button('New invoice')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await check('invoice')
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'cobalt')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.invoicePaper')).toBeVisible()
  await expect(page.locator('.invoicePaper')).toContainText('₹200')
  await expect(button('Print or save PDF')).toBeHidden()
  expect(failures).toEqual([])
})
