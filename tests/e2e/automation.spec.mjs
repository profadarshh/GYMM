import { test, expect } from '@playwright/test'
test('paged directory, staff permissions, reminders and renewal history', async ({ page }, info) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const people = Array.from({ length: 51 }, (_, i) => ({
    id: String(i),
    name: 'Test Person ' + i,
    code: 'MF' + i,
    status: 'active',
    validity: 'Active',
    email: 'm' + i + '@example.test',
    expires_on: '2027-01-15',
  }))
  const acc = people[50]
  let owner = true,
    enabled = false,
    team = []
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/api/**', (route) => {
    const req = route.request(),
      { pathname, searchParams: p } = new URL(req.url())
    const send = (json) => route.fulfill({ json })
    if (pathname === '/api/state') {
      const slim = owner && p.has('slim')
      return send({
        a: owner ? { id: 'o', name: 'Owner', role: 'admin' } : { ...acc, role: 'member' },
        staff: team[0],
        gym: { today: '2026-12-30', name: 'Studio' },
        members: owner ? (slim ? [] : people) : [acc],
        counts: slim ? { total: 51, active: 51, expiring: 0 } : undefined,
        visits: [],
        notes: [],
        plans: [],
        history: [],
        ads: [],
      })
    }
    if (pathname === '/api/directory') {
      const off = Number(p.get('offset'))
      const matches = people.filter(
        (m) => m.name.includes(p.get('search') || '') && (!p.has('id') || m.id === p.get('id')),
      )
      return send({ rows: matches.slice(off, off + 50), total: matches.length })
    }
    if (pathname === '/api/business')
      return send({
        methods: [{ method: 'Cash', total: 160000 }],
        plans: [{ plan: 'Monthly', total: 51 }],
        peak: 7,
        minutes: 45,
        joined: 2,
        renewals: 1,
        visits: 5,
        visitors: 4,
      })
    if (pathname === '/api/insights')
      return send({
        months: [],
        retained: 1,
        cohort: 3,
        collected: 160000,
        outstanding: 0,
        occupancy: 0,
        inside: [],
      })
    if (pathname === '/api/attention')
      return send({ enabled, team, list: [{ ...acc, category: 'Inactive', days: 8, total: 1 }] })
    if (pathname === '/api/followups') enabled = req.postDataJSON().enabled
    if (pathname === '/api/staff' && req.method() === 'GET') return send({ team })
    if (pathname === '/api/staff')
      team = [{ ...req.postDataJSON(), account_id: acc.id, name: acc.name, code: acc.code }]
    if (pathname === '/api/visits') return send({ visits: [] })
    if (pathname === '/api/renewals')
      return send({
        rows: [
          {
            id: 'r',
            member_id: acc.id,
            plan_name: 'Gold Plus',
            renewed: '2026-12-25',
            expires_on: '2027-02-02',
          },
        ],
      })
    return send({})
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const fits = async () =>
    expect(
      await page.evaluate(() =>
        Math.max(
          ...[document.documentElement, ...document.querySelectorAll('dialog[open]')].map(
            (e) => e.scrollWidth - e.clientWidth,
          ),
        ),
      ),
    ).toBeLessThanOrEqual(1)
  await page.goto('/owner/members')
  await button('Show more members').click()
  await expect(page.locator('.memberLine.row')).toHaveCount(51)
  await page.getByLabel('Find a member').fill(acc.name)
  await expect(page.locator('.memberLine.row')).toHaveCount(1)
  await page.locator('.memberLine.row').click()
  await expect(page.locator('dialog[open]')).toContainText(acc.name)
  await fits()
  await page.goto('/owner/insights')
  await button('Enable reminders').click()
  await expect(button('Disable reminders')).toBeVisible()
  await page.goto('/owner/staff')
  await button('Link existing member').click()
  await page.getByLabel('Find active account').fill(acc.name)
  await page.locator('dialog .row').click()
  await page.getByRole('combobox', { name: 'Reception' }).selectOption('true')
  await page.getByRole('combobox', { name: 'Reporting' }).selectOption('true')
  await fits()
  await button('Save access').click()
  await expect(page.getByText('MF50 · Reception · Reporting')).toBeVisible()
  await fits()
  await page.getByText('Staff access', { exact: true }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('team.png') })
  await page.goto('/owner/reports')
  await page.locator('select').first().selectOption('Renewals')
  await expect(page.locator('.reportLine.row').filter({ hasText: 'Gold Plus' }).first()).toBeVisible()
  await page.locator('select').first().selectOption('Expirations')
  await expect(page.getByText('51 records')).toBeVisible()
  owner = false
  await page.goto('/member/reception')
  await expect(button('Scan member QR')).toBeVisible()
  await page.goto('/member/business')
  await expect(page.getByText('45 min')).toBeVisible()
  await expect(button('Add staff')).toHaveCount(0)
  await fits()
  expect(errors).toEqual([])
})
