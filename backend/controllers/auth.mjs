import { tx } from '../database.mjs'
import { prod, origin } from '../config.mjs'
import { authenticate } from '../models/accounts.mjs'
export async function signIn(req, res) {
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
