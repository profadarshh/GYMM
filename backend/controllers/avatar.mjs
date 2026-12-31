import { query } from '../database.mjs'
import { auth } from '../models/accounts.mjs'
import { check } from '../security.mjs'
import { readImage } from '../services/r2.mjs'

export async function avatar(req, res) {
  const account = await auth(query, req.sid)
  const id = req.params.id
  const allowed=account.role==='admin'||account.id===id|| (await query("select 1 from staff_access s join attendance t on s.account_id=t.actor_id where s.account_id=$1 and reception and t.member_id=$2 and t.checked_in_at>now()-interval '2 minutes'",account.id,id)).length
  check(allowed, 'You are not authorized to view this image', 403, 'FORBIDDEN')
  const [row] = await query('select avatar from accounts where id=$1 and (role=\'member\' or id=$2)', id, account.id)
  check(row?.avatar, 'Profile image not found', 404, 'IMAGE_NOT_FOUND')
  if (row.avatar.startsWith('r2:')) {
    const object = await readImage(row.avatar)
    check(object, 'Profile image is temporarily unavailable', 503, 'IMAGE_UNAVAILABLE')
    res.set('Cache-Control', 'private, no-store')
    res.set('Content-Type', object.headers.get('content-type') || 'image/webp')
    // The object is fetched from the configured private image store after authorization.
    // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
    return res.send(Buffer.from(await object.arrayBuffer()))
  }
  const match = row.avatar.match(/^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/)
  check(match, 'Profile image is unavailable', 404, 'IMAGE_NOT_FOUND')
  res.set('Cache-Control', 'private, no-store')
  // The data URL is allowlisted to image MIME types and validated as base64 above.
  // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
  res.type(match[1]).send(Buffer.from(match[2], 'base64'))
}
