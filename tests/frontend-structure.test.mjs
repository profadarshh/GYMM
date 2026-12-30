import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'

test('Next App Router is the only active frontend entrypoint', async () => {
  for (const file of ['../app/layout.tsx', '../app/page.tsx', '../app/components/GymApp.tsx', '../app/reference.css'])
    await access(new URL(file, import.meta.url))
  await assert.rejects(access(new URL('../frontend/app.js', import.meta.url)))
  const app = await readFile(new URL('../app/components/GymApp.tsx', import.meta.url), 'utf8')
  assert.match(app, /gym-runtime\.js/)
  const adapter = await readFile(new URL('../ui/production-adapter.js', import.meta.url), 'utf8')
  assert.match(adapter, /request\('state'\)/)
  assert.match(adapter, /role:loginRole==='owner'\?'admin':'member'/)
})
