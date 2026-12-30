import jsQR from 'jsqr'
import sharp from 'sharp'
import test from 'node:test'
import assert from 'node:assert/strict'
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:5432/test'
process.env.APP_URL = 'http://127.0.0.1:4174'
process.env.EMAIL_TRANSPORT = 'mailpit'
const { createMemberQr } = await import('../backend/models/member-qr.mjs')
const { digest } = await import('../backend/security.mjs')

test('member QR generation stores only a digest and encodes the token in the QR image', async () => {
  const calls = []
  const q = async (sql, ...args) => {
    calls.push({ sql, args })
    if (sql.startsWith('select id from accounts')) return [{ id: args[0] }]
    return [{ expires_at: 'expiry' }]
  }
  const result = await createMemberQr(q, 'member-id')
  assert.equal(result.member_id, 'member-id')
  assert.equal(result.expires_at, 'expiry')
  assert.equal(result.token, undefined)
  const {data, info} = await sharp(Buffer.from(result.image.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const token = jsQR(new Uint8ClampedArray(data), info.width, info.height).data
  assert.match(token, /^[a-f0-9]{64}$/)
  const insert = calls.find(call => call.sql.startsWith('insert into member_qr_codes'))
  assert.ok(insert)
  assert.equal(insert.args[0], 'member-id')
  assert.equal(insert.args[1], digest(token))
  assert.notEqual(insert.args[1], token)
})
