export const env = process.env,
  prod = env.NODE_ENV === 'production',
  configuredOrigin = env.APP_URL,
  origin = configuredOrigin && !/^[a-z][a-z0-9+.-]*:\/\//i.test(configuredOrigin)
    ? 'https://' + configuredOrigin
    : configuredOrigin
if (prod && configuredOrigin && origin !== configuredOrigin)
  console.warn('APP_URL had no scheme. Using HTTPS for ' + origin)
export const lan = env.NODE_ENV === 'test' ? '' : env.LAN_ORIGIN || ''
if (
  lan &&
  (prod ||
    origin !== 'http://127.0.0.1:4174' ||
    new URL(lan).origin !== lan ||
    !/^https:\/\/(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+:4444$/.test(lan))
)
  throw Error('Check private LAN origin')
export const linkOrigin = lan || origin
export const internalApiSecret = env.INTERNAL_API_SECRET || ''
export const redisUrl = env.REDIS_URL || ''
export const transport = env.EMAIL_TRANSPORT || (prod ? 'brevo' : 'mailpit')
if (!['brevo', 'mailpit'].includes(transport) || (prod && transport !== 'brevo'))
  throw Error('Check EMAIL_TRANSPORT')
if (transport === 'brevo' && (!env.BREVO_API_KEY || !env.SENDER_EMAIL))
  throw Error('Brevo key and sender email are required')
export function mockAddress(email) {
  return /(?:@|\.)(?:example\.(?:com|org|net)|test|invalid|example|localhost)$/i.test(email)
}
export function webConfig(config) {
  if (config.PUSH_ENABLED !== 'true') return null
  let web = {}
  if (config.FIREBASE_WEB) {
    try {
      web = JSON.parse(config.FIREBASE_WEB)
    } catch {
      throw Error('Invalid FIREBASE_WEB JSON')
    }
  }
  const result = {}
  for (const key of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) {
    const name = 'FIREBASE_' + key.replace(/[A-Z]/g, (c) => '_' + c).toUpperCase()
    const value = config[name] || web?.[key]
    if (typeof value === 'string' && value.trim()) result[key] = value.trim()
  }
  if (
    !result.apiKey ||
    !result.projectId ||
    !result.messagingSenderId ||
    !result.appId ||
    !config.VAPID_PUBLIC
  )
    throw Error('Missing Firebase web app or VAPID public configuration')
  return result
}
export const firebase = webConfig(env)
export const turnstileSiteKey = env.TURNSTILE_SITE_KEY || ''
export const turnstileSecret = env.TURNSTILE_SECRET_KEY || ''
if (
  !env.DATABASE_URL ||
  !origin ||
  new URL(origin).origin !== origin ||
  (prod && (!origin.startsWith('https://') || !internalApiSecret || !redisUrl))
)
  throw Error('Check DATABASE_URL, APP_URL, INTERNAL_API_SECRET and REDIS_URL')
