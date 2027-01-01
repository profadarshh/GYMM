import { test, expect } from '@playwright/test'

test('owner invites a standalone employee and staff login shows only assigned tools', async ({
  page,
}, info) => {
  test.setTimeout(90000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const fits = async () =>
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('dialog[open]')].every((d) => d.scrollWidth <= d.clientWidth + 1),
      ),
    ).toBe(true)
  let role = 'admin',
    team = [],
    sent,
    login
  await page.route('https://challenges.cloudflare.com/**', (r) =>
    r.fulfill({
      contentType: 'application/javascript',
      body: "window.turnstile={render(el,p){p.callback('fixture');return 'test'},remove(){}}",
    }),
  )
  await page.route('**/api/**', (r) => {
    const req = r.request(),
      path = new URL(req.url()).pathname
    const send = (json) => r.fulfill({ json })
    if (path === '/api/public-config') return send({ turnstileSiteKey: 'fixture' })
    if (path === '/api/health') return send({ signedIn: !!role })
    if (path === '/api/auth/login') {
      login = req.postDataJSON()
      role = login.role
      return send({})
    }
    if (path === '/api/state') {
      if (!role) return r.fulfill({ status: 401, json: {} })
      return send({
        a: { id: role, role, name: 'Test Employee' },
        gym: { name: 'Studio', today: '2027-01-01' },
        members: [],
        visits: [],
        notes: [],
        plans: [],
        history: [],
        ads: [],
        staff: role === 'staff' ? team[0] : undefined,
      })
    }
    if (path === '/api/staff') {
      if (req.method() === 'GET') return send({ team })
      sent = req.postDataJSON()
      team = [{ ...sent, account_id: 'staff', role: 'staff', status: 'pending' }]
    }
    if (path === '/api/business')
      return send({ methods: [], plans: [], visitors: 4, visits: 5, joined: 0, renewals: 0 })
    return send({})
  })
  await page.goto('/owner')
  if (page.viewportSize().width <= 800) await button('More').click()
  await button('Staff management').click()
  await button('Add staff').click()
  const dialog = page.getByRole('dialog')
  await expect(button('Close')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByLabel('Full name')).toBeFocused()
  await dialog.getByLabel('Full name').fill('Test Employee')
  await dialog.getByLabel('Email address').fill('staff@example.test')
  await dialog.getByLabel('Phone').fill('9876543210')
  await expect(button('Send invitation')).toBeDisabled()
  await dialog.getByLabel('Reception').selectOption('true')
  await fits()
  await page.screenshot({ path: info.outputPath('staff-invite.png') })
  await button('Send invitation').click()
  await expect(page.getByText('Invited · Reception')).toBeVisible()
  expect(sent).toEqual({
    name: 'Test Employee',
    email: 'staff@example.test',
    phone: '9876543210',
    action: 'create',
    reception: true,
    reporting: false,
  })
  await fits()
  await page.getByText('Invited · Reception').click()
  await button('Disable login').click()
  await expect(button('Confirm disable')).toBeVisible()
  await button('Cancel').click()
  await button('Close').click()
  role = null
  await page.goto('/?portal=staff#activation=example')
  await page.locator('input[name=temp]').fill('temporary-example')
  await page.locator('input[name=password]').fill('test-only-value')
  await button('Save password').click()
  await expect(button('Sign in as staff')).toBeVisible()
  await page.goto('/login')
  await button('Staff').click()
  await page.locator('input[name=email]').fill('staff@example.test')
  await page.locator('input[name=password]').fill('test-only-value')
  await fits()
  await button('Sign in as staff').click()
  await expect(page.getByText('Your tools')).toBeVisible()
  expect(login.role).toBe('staff')
  expect(login.turnstileToken).toBe('fixture')
  await expect(page).toHaveURL(/\/staff$/)
  await expect(button('Billing')).toHaveCount(0)
  await expect(button('My plan')).toHaveCount(0)
  await page.getByText('Scan member QR codes').click()
  await expect(button('Scan member QR')).toBeVisible()
  await fits()
  await page.goto('/staff/business')
  await expect(page.getByText('Your tools')).toBeVisible()
  team[0] = { reception: false, reporting: true }
  await page.goto('/staff')
  await page.getByText('View activity and payment totals').click()
  await expect(page.getByText('Peak hour', { exact: false })).toBeVisible()
  await button('Dark mode').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await fits()
  await page.screenshot({ path: info.outputPath('staff-summary.png') })
  await page.goto('/staff/reception')
  await expect(page.getByText('Your tools')).toBeVisible()
  await expect(button('Scan member QR')).toHaveCount(0)
  expect(errors).toEqual([])
})
