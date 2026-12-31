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
  assert.match(app, /gym-runtime\.js/)
  const adapter = await readFile(new URL('../frontend/ui/production-adapter.js', import.meta.url), 'utf8')
  const attendance = await readFile(new URL('../backend/models/attendance.mjs', import.meta.url), 'utf8')
  const memberQr = await readFile(new URL('../backend/models/member-qr.mjs', import.meta.url), 'utf8')
  assert.match(adapter, /request\('state'\)/)
  assert.match(adapter, /role:loginRole==='owner'\?'admin':'member'/)
  assert.match(adapter, /verifiedLabel.*VERIFIED/)
  assert.match(attendance, /verified: true/)
  assert.match(memberQr, /expires_at/)
  assert.match(memberQr, /digest\(token\)/)
  const splash = await readFile(new URL('../frontend/app/components/StartupSplash.tsx', import.meta.url), 'utf8')
  assert.match(app, /__gymStartup/)
  assert.match(app, /aria-busy/)
  assert.match(splash, /barbellPlate/)
  assert.match(splash, /prefers-reduced-motion|startupSplash/)
  const generated = await readFile(new URL('../frontend/public/gym-runtime.js', import.meta.url), 'utf8')
  assert.match(generated, /__gymStartup\?\.stage\(2\)/)
  assert.doesNotMatch(generated, /if\(hash\)setupForm\(\);else intro\(\)/)
  assert.doesNotMatch(generated, /GymDemo|Muscle Factory|Algions Gym|GYMM/)
  for (const file of [app, splash, adapter, generated]) {
    assert.doesNotMatch(file, /Muscle Factory|Algions Gym|GYMM/)
  }
})
