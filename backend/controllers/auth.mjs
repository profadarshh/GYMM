import { tx } from '../database.mjs'
import { prod, origin, turnstileSecret } from '../config.mjs'
import { authenticate } from '../models/accounts.mjs'
export async function signIn(req, res) {
  if (req.params.op === 'forgot') {
    const token = String(req.body?.turnstileToken || '')
    check(turnstileSecret && token, 'Complete the CAPTCHA first.', 400)
    const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: turnstileSecret, response: token, remoteip: req.ip }),
    })
    const result = await verify.json().catch(() => ({}))
    check(result.success === true, 'CAPTCHA verification failed. Please try again.', 400)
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
