// Preloaded only in the spawned integration server. Keep production verification intact.
import assert from 'node:assert/strict'
assert.equal(process.env.GYM_TEST_DB, 'local')
assert.equal(process.env.TURNSTILE_SECRET_KEY, 'fixture')
const request = globalThis.fetch
globalThis.fetch = async (url, options) => {
  if (url !== 'https://challenges.cloudflare.com/turnstile/v0/siteverify') return request(url, options)
  assert.equal(options.method, 'POST')
  assert.equal(options.body.get('secret'), 'fixture')
  const token = options.body.get('response')
  if (token === 'unavailable') throw Error('offline')
  return Response.json({
    success: token !== 'invalid',
    action: token === 'recovery' ? 'forgot' : 'login',
    hostname: token === 'elsewhere' ? 'other.test' : new URL(process.env.APP_URL).hostname,
  })
}
