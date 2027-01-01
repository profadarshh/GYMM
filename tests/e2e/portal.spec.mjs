import { test, expect } from '@playwright/test'

const gym = { name: 'Atlas Gym', today: '2026-12-31', radius_m: 50, accuracy: 75, reminders: '3,7' }
const member = {
  name: 'Sam Riley',
  role: 'member',
  status: 'active',
  code: 'TEST-1',
  email: 'test@example.test',
  id: 'member1',
  plan: 'Monthly',
  plan_id: 'plan1',
  expires_on: '2027-01-10',
  validity: 'Expiring soon',
  created_at: '2026-11-15',
}
const data = {
  gym,
  members: [member],
  plans: [{ id: 'plan1', name: 'Monthly', months: 1, price_paise: 100000 }],
  visits: [
    {
      id: 'visit1',
      member_id: member.id,
      gym_date: gym.today,
      checked_in_at: '2026-12-31T09:00Z',
      method: 'manual',
    },
  ],
  notes: [],
  history: [],
  ads: [],
  qr: { created_at: gym.today },
}
async function fixture(page, failures = 0) {
  await page.route('https://challenges.cloudflare.com/**', (route) => {
    if (failures-- > 0) return route.abort()
    return route.fulfill({
      contentType: 'application/javascript',
      body: `
      window.turnstile={
        render(box,params){
          box.dataset.size=params.size
          window.challenge=params
          params.callback(params.action === 'login' ? 'login-token' : 'fresh')
          return 'test'
        },
        remove(){delete window.challenge}
      }`,
    })
  })

  let account
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/login') {
      const { role, turnstileToken } = route.request().postDataJSON()
      expect(turnstileToken).toBe('login-token')
      account = role === 'admin' ? { ...member, id: 'admin1', role: 'admin', name: 'Gym Owner' } : member
    }
    if (path === '/api/logout') account = undefined
    if (path === '/api/visits') return route.fulfill({json:{visits:data.visits}})
    if (path === '/api/state')
      return account
        ? route.fulfill({ json: { ...data, a: account } })
        : route.fulfill({ status: 401, json: {} })
    if (path === '/api/public-config') return route.fulfill({ json: { turnstileSiteKey: 'fixture' } })
    if (path === '/api/qr/png')
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"/>',
      })
    return route.fulfill({ json: {} })
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/login')
  await expect(page.locator('#app:not([inert])')).toBeVisible()
}

async function fits(page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0)
}

for (const role of ['Owner', 'Member']) {
  test(role + ' signs in, navigates the V3 portal and signs out', async ({ page }) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await fixture(page)
    await fits(page)
    await page.getByRole('button', { name: role, exact: true }).click()
    await page.locator('[name="email"]').fill(member.email)
    await page.locator('[name="password"]').fill('fixture')
    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(page.locator('[name=password]')).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Sign in as ' + role.toLowerCase() }).click()
    await expect(page.locator('.ironMetric .counter')).toHaveText('1')
    await expect(page.locator('.lifts .liftDay')).toHaveCount(7)
    await page.getByRole('button', { name: 'Previous seven days' }).click()
    await expect(page.locator('.weekHead small')).toHaveText('0 visits')
    await page.getByRole('button', { name: 'Dark mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await fits(page)
    const mobile = page.viewportSize().width <= 800
    const nav = page.locator(mobile ? '.bottom' : 'aside nav')
    await nav
      .getByText(role === 'Owner' ? 'Members' : mobile ? 'My plan' : 'Membership', { exact: true })
      .click()
    await expect(page.locator(role === 'Owner' ? '.memberLine.row' : '.cardFace')).toContainText(member.name)
    await fits(page)
    await nav.getByText('Attendance', { exact: true }).click()
    await page.getByRole('button', { name: 'Calendar', exact: true }).click()
    await page.locator('.week button.current').click()
    await expect(page.locator('.attendGrid')).toContainText('Manual')
    await fits(page)
    if (mobile) await nav.getByText('More', { exact: true }).click()
    else await page.locator('.account').click()
    await page.getByText('Sign out', { exact: true }).click()
    await expect(page.locator('.authForm')).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('recovery retries script failures, fits a phone and discards spent tokens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await fixture(page, 3)
  await page.getByText('Retry security check').click()
  await expect(page.getByText('Security check complete.')).toBeVisible()
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await expect(page.locator('.turnstileBox')).toHaveAttribute('data-size', 'compact')
  await fits(page)
  await page.locator('input[name=email]').fill(member.email)
  await page.evaluate(() => window.challenge['expired-callback']())
  const submit = page.getByText('Send recovery email')
  await expect(submit).toBeDisabled()
  await page.getByText('Retry security check').click()
  await expect(submit).toBeEnabled()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.turnstileBox')).toHaveAttribute('data-size', 'flexible')
  const request = page.waitForRequest('**/api/auth/forgot')
  await submit.click()
  expect((await request).postDataJSON()).toEqual({ email: member.email, turnstileToken: 'fresh' })
  await expect(page.locator('.authForm')).toContainText('recovery instructions')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await expect(page.locator('.turnstileBox')).toHaveAttribute('data-size', 'flexible')
})

test('mobile login reconnects, invalidates expired tokens and retries after a rejected login', async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 915 })
  await fixture(page, 1)
  const submit = page.getByRole('button', { name: 'Sign in as owner' })
  await expect(submit).toBeDisabled()
  await expect(submit).toBeEnabled({ timeout: 10000 })
  await expect(page.locator('.turnstileBox')).toHaveAttribute('data-size', 'compact')
  await page.evaluate(() => window.challenge['expired-callback']())
  await expect(submit).toBeDisabled()
  await page.getByText('Retry security check').click()
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({ status: 401, json: { error: 'Invalid sign-in' } }),
  )
  await page.locator('[name=email]').fill(member.email)
  await page.locator('[name=password]').fill('fixture')
  await submit.click()
  await expect(page.locator('.authForm [role=alert]')).toContainText('Invalid sign-in')
  await expect(submit).toBeEnabled()
  for (const width of [280, 320, 360, 390, 412, 760, 800, 1024]) {
    await page.setViewportSize({ width, height: 640 })
    await fits(page)
  }
})

test('disconnect clears verification and reconnect restores it without losing form data', async ({
  page,
  context,
}) => {
  await fixture(page)
  const email = page.locator('[name=email]')
  const submit = page.getByRole('button', { name: 'Sign in as owner' })
  await email.fill(member.email)
  await expect(submit).toBeEnabled()
  await context.setOffline(true)
  try {
    await expect(page.locator('.verification')).toContainText('You are offline')
    await expect(submit).toBeDisabled()
  } finally {
    await context.setOffline(false)
  }
  await expect(submit).toBeEnabled()
  await expect(email).toHaveValue(member.email)
  await page.evaluate(() => window.challenge['error-callback']('200100'))
  await expect(page.locator('.verification')).toContainText('date and time')
  await expect(submit).toBeDisabled()
})

test('a stalled check offers a retry and ignores the old widget callback', async ({page}) => {
  await fixture(page)
  const submit = page.getByRole('button', { name: 'Sign in as owner' })
  await expect(submit).toBeEnabled()
  await page.evaluate(() => {
    window.turnstile.render = (box, options) => {
      window.stale ||= options
      return 'waiting'
    }
    window.challenge['expired-callback']()
  })
  const retry = page.getByText('Retry security check')
  await retry.click()
  await expect(submit).toBeDisabled()
  await expect(retry).toBeVisible({timeout: 18000})
  await retry.click()
  await page.evaluate(() => window.stale.callback('old-token'))
  await expect(submit).toBeDisabled()
})

test('persistent script blocking keeps login locked and offers recovery', async ({ page }) => {
  await fixture(page, 3)
  const submit = page.getByRole('button', { name: 'Sign in as owner' })
  await expect(page.locator('.verification')).toContainText('challenges.cloudflare.com', { timeout: 15000 })
  await expect(submit).toBeDisabled()
  await page.getByText('Retry security check').click()
  await expect(submit).toBeEnabled()
  await expect(page.locator('script[src*="challenges.cloudflare.com"]')).toHaveCount(1)
})

test('a pending login completes activation before requesting a session', async ({ page }) => {
  await fixture(page)
  await page.route('**/api/auth/login', (route) => route.fulfill({ json: { activation: 'setup-token' } }))
  await page.locator('[name=email]').fill(member.email)
  await page.locator('[name=password]').fill('fixture')
  await page.getByRole('button', { name: 'Sign in as owner' }).click()
  await expect(page.getByRole('heading', { name: 'Set your password' })).toBeVisible()
  await page.locator('[name=temp]').fill('fixture')
  await page.locator('[name=password]').fill('temporary test value')
  const request = page.waitForRequest('**/api/auth/setup')
  await page.getByText('Save password').click()
  expect((await request).postDataJSON().token).toBe('setup-token')
  await expect(page.locator('.authForm')).toContainText('Password updated')
})

test('an unavailable API leaves a usable login and keyboard focus', async ({ page }) => {
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 503, json: { error: 'Gateway unavailable' } }),
  )
  await page.goto('/login')
  // The real intro self-dismisses after 2.2s. Assert recovery without relying on a click racing it.
  await expect(page.locator('.intro')).toHaveCount(0, { timeout: 10000 })
  await expect(page.locator('#app:not([inert])')).toBeVisible()
  const email = page.locator('[name=email]')
  await email.focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('[name=password]')).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'iron')
  await fits(page)
})

test('public name appears before login from owner settings', async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { name: 'Test Studio' } }))
  await page.route('**/api/state', (route) => route.fulfill({ status: 401, json: {} }))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/login')
  const expected = 'Test Studio'
  await expect(page.locator('.authPic .brand span')).toHaveText(expected)
  await expect(page).toHaveTitle('Sign in · ' + expected)
})

test('owner controls member checkout on home and attendance details', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  let owner=true,enabled=false,checkout=false
  await page.route('**/api/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname
    const send=json=>route.fulfill({json})
    const visits=[{...data.visits[0],checked_out_at:checkout?'2026-12-31T10:00Z':null}]
    if(path==='/api/state')return send({...data,visits,gym:{...gym,member_checkout:enabled},a:owner?{role:'admin',name:'Owner',id:'owner'}:member})
    if(path==='/api/settings')enabled=req.postDataJSON().member_checkout
    if(path==='/api/visits')return send({visits})
    if(path==='/api/checkout'){
      expect(req.postDataJSON().id).toBe('visit1')
      expect(enabled).toBe(true)
      checkout=true
    }
    return send({})
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  owner=false
  await page.goto('/member')
  await expect(button('Scan to check in')).toBeVisible()
  await expect(button('Check out')).toHaveCount(0)
  await page.goto('/member/attendance')
  await page.getByText('Manual check-in',{exact:true}).click()
  await expect(page.locator('dialog[open]')).toBeVisible()
  await expect(button('Check out')).toHaveCount(0)
  owner=true
  await page.goto('/owner/settings?gym=1')
  await page.locator('select[name=member_checkout]').selectOption('true')
  await button('Save changes').click()
  await expect.poll(()=>enabled).toBe(true)
  owner=false
  await page.goto('/member/attendance')
  await page.getByText('Manual check-in',{exact:true}).click()
  await expect(button('Check out')).toBeVisible()
  await page.goto('/member')
  await button('Check out').click()
  await expect(page.getByText('Checked out today')).toBeVisible()
  await expect(button('Scan to check in')).toBeVisible()
  await expect(button('Check out')).toHaveCount(0)
})
