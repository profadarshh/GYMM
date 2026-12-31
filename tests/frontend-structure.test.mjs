import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'

test('Next App Router is the only active frontend entrypoint', async () => {
  await access(new URL('../frontend/package.json', import.meta.url))
  await assert.rejects(access(new URL('../app/layout.tsx', import.meta.url)))
  for (const file of ['../frontend/app/layout.tsx', '../frontend/app/page.tsx', '../frontend/app/components/GymApp.tsx', '../frontend/app/reference.css'])
    await access(new URL(file, import.meta.url))
  await assert.rejects(access(new URL('../frontend/app.js', import.meta.url)))
  const app = await readFile(new URL('../frontend/app/components/GymApp.tsx', import.meta.url), 'utf8')
  const attendance = await readFile(new URL('../backend/models/attendance.mjs', import.meta.url), 'utf8')
  const memberQr = await readFile(new URL('../backend/models/member-qr.mjs', import.meta.url), 'utf8')
  assert.match(app, /PortalShell/)
  assert.match(app, /OwnerViews/)
  assert.match(app, /MemberViews/)
  assert.match(app, /LoginScreen/)
  assert.match(attendance, /verified: true/)
  assert.match(memberQr, /expires_at/)
  assert.match(memberQr, /digest\(token\)/)
  const splash = await readFile(new URL('../frontend/app/components/StartupSplash.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(app, /gym-runtime\.js/)
  const provider = await readFile(new URL('../frontend/app/components/PortalProvider.tsx', import.meta.url), 'utf8')
  assert.match(provider, /aria-busy/)
  assert.match(splash, /className="barbell"/)
  assert.match(splash, /prefers-reduced-motion/)
  await assert.rejects(access(new URL('../frontend/public/gym-runtime.js', import.meta.url)))
  for (const file of [app, splash]) {
    assert.doesNotMatch(file, /Muscle Factory|Algions Gym|GYMM/)
  }
})
