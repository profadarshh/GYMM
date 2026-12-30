import QR from 'qrcode'
import { query } from '../database.mjs'
import { auth } from './accounts.mjs'
import { check, digest, secret } from '../security.mjs'

export async function memberQr(req, res) {
  const account = await auth(query, req.sid)
  const memberId = req.params.id
  check(account.role === 'admin' || account.id === memberId, 'You are not authorized to view this QR code', 403, 'FORBIDDEN')
  const [member] = await query("select id from accounts where id=$1 and role='member' and status in ('active','pending')", memberId)
  check(member, 'Member not found', 404)
  const token = secret()
  await query('update member_qr_codes set revoked_at=now() where member_id=$1 and revoked_at is null', memberId)
  await query('insert into member_qr_codes(member_id,token_hash,expires_at) values($1,$2,now()+interval \'90 days\')', memberId, digest(token))
  const format = req.params.format
  check(['png', 'svg'].includes(format), 'Unsupported QR format')
  res.attachment(`member-${memberId}.${format}`)
  if (format === 'png') return res.send(await QR.toBuffer(token, { width: 1200 }))
  return res.send(await QR.toString(token, { type: 'svg' }))
}

export async function createMemberQr(q, memberId, rotate = false) {
  const [member] = await q("select id from accounts where id=$1 and role='member'", memberId)
  check(member, 'Member not found', 404)
  if (rotate) await q('update member_qr_codes set revoked_at=now() where member_id=$1 and revoked_at is null', memberId)
  const token = secret()
  await q('insert into member_qr_codes(member_id,token_hash,expires_at) values($1,$2,now()+interval \'90 days\')', memberId, digest(token))
  return { member_id: memberId, token, expires_in_days: 90 }
}

export async function revokeMemberQr(q, memberId) {
  const result = await q('update member_qr_codes set revoked_at=now() where member_id=$1 and revoked_at is null returning member_id', memberId)
  check(result.length, 'Member QR not found', 404)
}
