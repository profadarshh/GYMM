import { tx } from '../database.mjs'
import { prod, origin, turnstileSecret } from '../config.mjs'
import { authenticate } from '../models/accounts.mjs'
import { check } from '../security.mjs'
export async function signIn(req, res) {
  if (['login', 'forgot'].includes(req.params.op)) {
    const token = req.body?.turnstileToken
    check(turnstileSecret?.trim(), 'Security verification is unavailable. Contact the gym owner.', 503)
    check(typeof token === 'string' && token.trim() && token.length <= 2048, 'Complete the CAPTCHA first.', 400)
    let verify
    try {
      verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ secret: turnstileSecret.trim(), response: token }),
        signal: AbortSignal.timeout(10000),
      })
    } catch { check(false, 'The security verification service is temporarily unavailable. Please try again shortly.', 503, 'CAPTCHA_UNAVAILABLE') }
    const result = await verify.json().catch(() => ({}))
    check(verify.ok && result?.success === true && result.action === req.params.op &&
      result.hostname === new URL(origin).hostname, 'CAPTCHA verification failed. Please try again.', 400)
  }
  const result = await tx((q) => authenticate(q, req.body, req.params.op, req.sid))
  if (result.activation) res.clearCookie('gym')
  if (result.session) {
    const key = result.session,
      remember = req.body.remember
    res.cookie('gym', key, {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure || prod || origin.startsWith('https://'),
      maxAge: remember ? 2592000000 : undefined,
    })
    return res.json({})
  }
  res.json(result)
}
