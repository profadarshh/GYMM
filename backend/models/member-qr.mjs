import QR from 'qrcode'
import { check, digest, secret } from '../security.mjs'

export async function createMemberQr(q, memberId, admin = false) {
  const [member] = await q("select id from accounts where id=$1 and role='member' and status in ('active','pending') for update", memberId)
  check(member, 'Member not found', 404)
  const token = secret()
  const rows = await q(`insert into member_qr_codes(member_id,token_hash,expires_at)
    values($1,$2,now()+interval '90 days')
    on conflict(member_id) do update set token_hash=excluded.token_hash,
      created_at=now(), expires_at=excluded.expires_at, revoked_at=null
    where $3 or member_qr_codes.revoked_at is null returning expires_at`, memberId, digest(token), admin)
  check(rows.length, 'QR access revoked. Ask the owner to issue a new code.', 403)
  return { member_id: memberId, image: await QR.toDataURL(token, { width: 640 }), expires_at: rows[0].expires_at }
}

export async function revokeMemberQr(q, memberId) {
  const result = await q('update member_qr_codes set revoked_at=now() where member_id=$1 and revoked_at is null returning member_id', memberId)
  check(result.length, 'Member QR not found', 404)
}
