import test from 'node:test'
import assert from 'node:assert/strict'

test('login and recovery reject invalid, mismatched and unavailable challenges before authentication', async () => {
  Object.assign(process.env, {
    NODE_ENV: 'test', GYM_TEST_DB: 'local', TURNSTILE_SECRET_KEY: 'fixture',
    APP_URL: 'http://127.0.0.1:4180', DATABASE_URL: 'postgresql://localhost/unused',
  })
  await import('./siteverify.fixture.mjs')
  const { signIn } = await import('../backend/controllers/auth.mjs')
  const submit = (op, turnstileToken) => signIn({ params: { op }, body: { turnstileToken } }, {})
  for (const token of [undefined, 'invalid', 'recovery', 'elsewhere', 'x'.repeat(2049)]) {
    await assert.rejects(submit('login', token), { codeHTTP: 400 })
  }
  await assert.rejects(submit('forgot', 'login'), { codeHTTP: 400 })
  await assert.rejects(submit('login', 'unavailable'), { codeHTTP: 503 })
})
