import { test, expect } from '@playwright/test'
import sharp from 'sharp'

test('edit a profile photo, crop and preview an ad, then zoom the published image', async ({
  page,
}, info) => {
  test.setTimeout(90000)
  const photo = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#165657' } })
    .composite([
      {
        input: Buffer.from(
          '<svg width="640" height="480"><circle cx="320" cy="240" r="145" fill="#ffcd24"/></svg>',
        ),
      },
    ])
    .png()
    .toBuffer()
  let ad,
    savedPhoto,
    published = false
  const a = { id: 'owner', role: 'admin', name: 'Owner', phone: '9876543210', email: 'owner@example.test' }
  // Capture the actual encoded blob before transport. WebKit omits file bodies in intercepted requests.
  if (info.project.name === 'webkit-desktop')
    await page.addInitScript(() => {
      const send = window.fetch.bind(window)
      window.fetch = async (url, options) => {
        if (url === '/api/popup-upload' && options?.body instanceof Blob) {
          window.poster = Array.from(new Uint8Array(await options.body.arrayBuffer()))
        }
        return send(url, options)
      }
    })
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const { pathname, searchParams } = new URL(req.url())
    if (pathname === '/api/state')
      return route.fulfill({
        json: {
          a,
          gym: { name: 'Fit', today: '2026-12-31' },
          members: [],
          notes: [],
          ads: [],
          logs: [],
          jobs: [],
          plans: [],
          history: [],
          visits: [],
        },
      })
    if (pathname === '/api/profile') savedPhoto = req.postDataJSON().avatar
    if (pathname === '/api/popup-upload') {
      const body = req.postDataBuffer()
      ad = body?.length ? body : Buffer.from(await page.evaluate(() => window.poster))
    }
    if (pathname === '/api/popup') {
      if (searchParams.has('image')) return route.fulfill({ body: ad, contentType: 'image/webp' })
      if (req.method() === 'POST') published = true
      return route.fulfill({
        json: {
          popup: ad ? { id: 'draft', publication: published ? 'live' : null, active: published } : null,
        },
      })
    }
    return route.fulfill({ json: {} })
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const upload = () =>
    page
      .locator('.cropTools input[type=file]')
      .setInputFiles({ name: 'gym.png', mimeType: 'image/png', buffer: photo })
  const capture = async (name) => {
    const dialog = page.locator('dialog[open]').last()
    await expect.poll(() => dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    if (info.project.name === 'chromium-mobile') await page.screenshot({ path: 'artifacts-' + name + '.png' })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: 19.8021, longitude: 72.7477, accuracy: 12 })
  for (const path of [
    '/manifest.webmanifest',
    '/.well-known/assetlinks.json',
    '/gym-192.png',
    '/gym-512.png',
  ]) {
    const result = await page.request.get(path)
    expect(result.status(), path).toBe(200)
    if (path.includes('assetlinks'))
      expect((await result.json())[0].target.package_name).toBe('com.algions.gym.portal')
  }
  await page.goto('/owner/profile')
  await page.getByText('Install app', { exact: true }).click()
  await expect(page.getByText('iPhone or iPad')).toBeVisible()
  await button('Close').click()
  await button('Edit profile').click()
  await upload()
  await page.getByRole('slider', { name: 'Zoom' }).fill('2')
  await button('Rotate 90°').click()
  await button('Preview photo').click()
  await expect(page.getByRole('dialog', { name: 'Photo preview' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Photo preview' }).getByRole('button', { name: 'Continue editing' }).click()
  await capture('profile-edit')
  await button('Save profile').click()
  await expect.poll(() => savedPhoto).toMatch(/^data:image\/jpeg;base64,/)
  expect((await sharp(Buffer.from(savedPhoto.split(',')[1], 'base64')).metadata()).width).toBe(256)
  await page.goto('/owner/settings')
  await page.getByText('Check-in radius', { exact: false }).click()
  await button('Use current location').click()
  await expect(page.locator('input[name=lat]')).toHaveValue('19.802100')
  await expect(page.locator('input[name=lon]')).toHaveValue('72.747700')
  await expect(page.locator('.locationTools')).toContainText('Location found')
  await page.getByRole('dialog', { name: 'Gym settings' }).getByRole('button', { name: 'Close' }).click()
  await page.getByText('Manage popup', { exact: true }).click()
  await expect(page.getByText('No image', { exact: true })).toBeVisible()
  await upload()
  await button('Portrait').click()
  await capture('poster-crop')
  await button('Preview advertisement').click()
  await capture('poster-preview')
  await button('Desktop').click()
  await page
    .getByRole('dialog', { name: 'Advertisement preview' })
    .getByRole('button', { name: 'Close' })
    .click()
  await button('Save draft').click()
  await button('Publish').click()
  await expect(button('Deactivate')).toBeVisible()
  const { width, height } = await sharp(ad).metadata()
  expect(width / height).toBeCloseTo(0.8)
  await page.reload()
  await button('Zoom in').click()
  await expect(page.locator('.adViewport')).toHaveClass(/enlarged/)
  await button('Fit image').click()
  await capture('poster-open')
  await button('Close advertisement').click()
  await expect(page.locator('#app:not([inert])')).toBeVisible()
})
