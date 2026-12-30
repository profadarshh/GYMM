import { timingSafeEqual } from 'node:crypto'
import { createClient } from 'redis'
import { env, prod, lan, origin, internalApiSecret, redisUrl } from '../config.mjs'
import { digest } from '../security.mjs'
const buckets = new Map()
let redis
let redisPromise
async function sharedLimit(name, key, capacity, windowMs) {
  if (!redis && redisUrl) {
    redis = createClient({ url: redisUrl })
    redis.on('error', () => {})
  }
  if (!redis) return null
  redisPromise ??= redis.connect().catch(error => { redisPromise = undefined; throw error })
  await redisPromise
  const redisKey = `gym:rate:${name}:${key}`
  const count = await redis.incr(redisKey)
  if (count === 1) await redis.pExpire(redisKey, windowMs)
  return { count, retryAfter: Math.ceil(windowMs / 1000) }
}
export function bucketLimit({ capacity, refillPerSecond, name = 'global' }) {
  const windowMs = Math.max(1000, Math.ceil((capacity / refillPerSecond) * 1000))
  return async (req, res, next) => {
    const now = Date.now(), key = req.ip || req.socket.remoteAddress || 'unknown'
    try {
      const shared = await sharedLimit(name, key, capacity, windowMs)
      if (shared && shared.count > capacity) {
        res.set('Retry-After', String(shared.retryAfter)).status(429).json({ error: 'Too many requests. Please try again shortly.' })
        return
      }
      if (shared) return next()
    } catch (error) {
      if (prod) {
        console.error('Rate limiter unavailable', error.code || error.message)
        res.status(503).json({ code: 'RATE_LIMITER_UNAVAILABLE', error: 'Temporarily unavailable. Please try again shortly.' })
        return
      }
    }
    const bucketKey = name + ':' + key
    let b = buckets.get(bucketKey)
    if (!b) b = { tokens: capacity, at: now }
    b.tokens = Math.min(capacity, b.tokens + ((now - b.at) / 1000) * refillPerSecond)
    b.at = now
    if (buckets.size > 10000) buckets.delete(buckets.keys().next().value)
    if (b.tokens < 1) {
      const retry = Math.max(1, Math.ceil((1 - b.tokens) / refillPerSecond))
      res.set('Retry-After', String(retry)).status(429).json({ error: 'Too many requests. Please try again shortly.' })
      return
    }
    b.tokens -= 1
    buckets.set(bucketKey, b)
    next()
  }
}
// The LAN listener is bound to the laptop's private address in the LAN compose override.
// Never infer access from forwarded headers or a location supplied in the scan body.
export const lanTest = !!lan && !prod && env.LAN_TEST_CHECKIN === 'true'
export const localScan = (req) => lanTest && req.socket.encrypted === true && req.socket.localPort === 4444
export function checkHost(req, res, next) {
  if (lan && req.get('host') !== new URL(req.secure ? lan : origin).host) return res.sendStatus(403)
  next()
}
export function apiAccess(req, res, next) {
  res.set('Cache-Control', 'no-store')
  const supplied = req.get('x-internal-api-secret') || ''
  const expectedBytes = Buffer.from(internalApiSecret), suppliedBytes = Buffer.from(supplied)
  const serviceAuthorized = expectedBytes.length > 0 && expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes)
  if (prod && !serviceAuthorized)
    return res.status(403).json({ code: 'SERVICE_AUTH_REQUIRED', error: 'Service authorization required' })
  const allowed = lan && req.secure ? lan : origin
  if (req.method !== 'GET' && (req.get('origin') !== allowed || !req.is(req.path === '/popup-upload' ? 'application/octet-stream' : 'json'))) return res.sendStatus(403)
  req.sid = digest(req.headers.cookie?.match(/(?:^|; )gym=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
  next()
}
export function errors(e, req, res, next) {
  if (e.type === 'entity.too.large') return res.status(413).json({error:'Upload exceeds size limit'})
  if (!e.codeHTTP && e.code !== '23505') console.error('Request failed', e.code)
  res
    .status(e.codeHTTP || (e.code === '23505' ? 409 : 400))
    .json({
      code: e.errorCode || (e.code === '23505' ? 'CONFLICT' : 'REQUEST_FAILED'),
      error: e.codeHTTP
        ? e.message
        : e.code === '23505'
          ? 'Already recorded. Check for a duplicate.'
          : 'Unable to complete request. Check the details.',
      ...(e.details ? { details: e.details } : {}),
    })
}
