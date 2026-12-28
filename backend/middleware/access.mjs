import { env, prod, lan, origin } from '../config.mjs'
import { digest } from '../security.mjs'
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
  const allowed = lan && req.secure ? lan : origin
  if (req.method !== 'GET' && (req.get('origin') !== allowed || !req.is('json'))) return res.sendStatus(403)
  req.sid = digest(req.headers.cookie?.match(/(?:^|; )gym=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
  next()
}
export function errors(e, req, res, next) {
  if (!e.codeHTTP && e.code !== '23505') console.error('Request failed', e.code)
  res
    .status(e.codeHTTP || (e.code === '23505' ? 409 : 400))
    .json({
      error: e.codeHTTP
        ? e.message
        : e.code === '23505'
          ? 'Already recorded. Check for a duplicate.'
          : 'Unable to complete request. Check the details.',
    })
}
