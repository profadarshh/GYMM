import { createHash, createHmac, randomUUID } from 'node:crypto'
import { env, prod } from '../config.mjs'

const configured = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL']
function ready() { return configured.every(key => String(env[key] || '').trim()) }
function hash(value) { return createHash('sha256').update(value).digest('hex') }
function hmac(key, value, encoding) { return createHmac('sha256', key).update(value).digest(encoding) }
function encodePath(value) { return value.split('/').map(encodeURIComponent).join('/') }

export async function storeImage(dataUrl) {
  if (!ready()) {
    if (prod) throw Error('Cloudflare R2 image storage is not configured')
    return dataUrl
  }
  const match = String(dataUrl).match(/^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/)
  if (!match) throw Error('Profile image is invalid')
  const [, contentType, encoded] = match
  const body = Buffer.from(encoded, 'base64')
  const key = `avatars/${randomUUID()}.webp`
  const host = `${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
  const path = `/${env.R2_BUCKET}/${encodePath(key)}`
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const date = amzDate.slice(0, 8)
  const payloadHash = hash(body)
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date'
  const canonical = ['PUT', path, '', canonicalHeaders, signedHeaders, payloadHash].join('\n')
  const scope = `${date}/auto/s3/aws4_request`
  const signingKey = hmac(hmac(hmac(hmac('AWS4' + env.R2_SECRET_ACCESS_KEY, date), 'auto'), 's3'), 'aws4_request')
  const signature = hmac(signingKey, `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${hash(canonical)}`, 'hex')
  const response = await fetch(`https://${host}${path}`, {
    method: 'PUT',
    headers: {
      host,
      'content-type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      authorization: `AWS4-HMAC-SHA256 Credential=${env.R2_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body,
  })
  if (!response.ok) throw Error('Unable to store profile image')
  return `${String(env.R2_PUBLIC_URL).replace(/\/$/, '')}/${key}`
}
