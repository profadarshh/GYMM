import { createHash, createHmac, randomUUID } from 'node:crypto'
import { env, prod } from '../config.mjs'
import sharp from 'sharp'

const configured = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']
function ready() { return configured.every(key => String(env[key] || '').trim()) }
function hash(value) { return createHash('sha256').update(value).digest('hex') }
function hmac(key, value, encoding) { return createHmac('sha256', key).update(value).digest(encoding) }
function encodePath(value) { return value.split('/').map(encodeURIComponent).join('/') }
function endpoint(key) {
  const host = `${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
  return { host, path: `/${env.R2_BUCKET}/${encodePath(key)}` }
}
async function signedRequest(method, key, body, contentType = '') {
  const { host, path } = endpoint(key)
  const now = new Date(), amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ''), date = amzDate.slice(0, 8)
  const payloadHash = hash(body || '')
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date'
  const canonical = [method, path, '', canonicalHeaders, signedHeaders, payloadHash].join('\n')
  const scope = `${date}/auto/s3/aws4_request`
  const signingKey = hmac(hmac(hmac(hmac('AWS4' + env.R2_SECRET_ACCESS_KEY, date), 'auto'), 's3'), 'aws4_request')
  const signature = hmac(signingKey, `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${hash(canonical)}`, 'hex')
  return fetch(`https://${host}${path}`, { method, headers: { host, ...(contentType ? { 'content-type': contentType } : {}), 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate, authorization: `AWS4-HMAC-SHA256 Credential=${env.R2_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}` }, body: body || undefined, signal: AbortSignal.timeout(15000) })
}

export async function storeImage(dataUrl) {
  if (!ready()) {
    if (prod) throw Error('Cloudflare R2 image storage is not configured')
    return dataUrl
  }
  const match = String(dataUrl).match(/^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/)
  if (!match) throw Error('Profile image is invalid')
  const [, , encoded] = match
  const source = Buffer.from(encoded, 'base64')
  if (source.length > 8 * 1024 * 1024) throw Error('Profile image must be smaller than 8 MB')
  let body
  try { body = await sharp(source, { failOn: 'error' }).rotate().resize(512, 512, { fit: 'cover', withoutEnlargement: true }).webp({ quality: 82, effort: 4 }).toBuffer() }
  catch { throw Error('Profile image is invalid or corrupted') }
  const key = `avatars/${randomUUID()}.webp`
  const response = await signedRequest('PUT', key, body, 'image/webp')
  if (!response.ok) throw Error('Unable to store profile image')
  return `r2:${key}`
}
export async function storePopup(body) {
  if (!ready()) return 'data:image/webp;base64,' + body.toString('base64')
  const key = 'advertisements/' + randomUUID() + '.webp'
  if (!(await signedRequest('PUT', key, body, 'image/webp')).ok) throw Error('Popup storage failed')
  return 'r2:' + key
}
export async function removeImage(value) {
  if (ready() && String(value || '').startsWith('r2:') && !(await signedRequest('DELETE', value.slice(3), null)).ok)
    throw Error('Image cleanup failed')
}
export async function readImage(value) {
  if (!ready() || !String(value || '').startsWith('r2:')) return null
  const response = await signedRequest('GET', String(value).slice(3), null)
  return response.ok ? response : null
}
