import { check } from '../security.mjs'
import { notify } from './notifications.mjs'
export function distance(g, b) {
  const { lat, lon, accuracy, time } = b
  check(g.latitude != null && g.longitude != null, 'Gym location needs setup')
  check(
    [lat, lon, accuracy, time].every(Number.isFinite) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180 &&
      accuracy > 0 &&
      accuracy <= g.accuracy &&
      Math.abs(Date.now() - time) < 30000,
    'Location is stale or inaccurate. Retry outdoors.',
  )
  const r = Math.PI / 180
  return (
    12742000 *
    Math.asin(
      Math.sqrt(
        Math.sin(((lat - g.latitude) * r) / 2) ** 2 +
          Math.cos(lat * r) * Math.cos(g.latitude * r) * Math.sin(((lon - g.longitude) * r) / 2) ** 2,
      ),
    )
  )
}
export async function attendance({ q, a, b, op, id, admin, g, log, onLan, lanTest }) {
  if (op === 'scan' || op === 'manual') {
    check(admin ? op === 'manual' && b.reason?.trim() : op === 'scan')
    const [m] = await q(
      "select * from roster where id=$1 and status='active' and current_date between starts_on and expires_on",
      admin ? id : a.id,
    )
    check(m, 'An active account and current membership are required')
    if (!admin) {
      check(typeof b.payload === 'string' && b.payload.length >= 16 && b.payload.length <= 256, 'Invalid QR')
      check(
        (await q('select id from qr_codes where payload=$1 and revoked_at is null for share', b.payload))
          .length,
        'Invalid or replaced QR',
      )
      if (!onLan) {
        check(!lanTest || g.latitude != null, 'Open the gym Wi-Fi HTTPS link on your phone to check in.')
        check(distance(g, b) <= g.radius_m, 'Outside gym radius')
      }
    }
    const reason = admin ? b.reason : onLan ? 'Local HTTPS test check-in (GPS skipped)' : null
    const [existing] = await q("select checked_in_at,to_char(checked_in_at at time zone 'Asia/Kolkata','HH24:MI') check_time from attendance where member_id=$1 and gym_date=current_date for update", m.id)
    check(!existing, 'Your attendance has already been marked today at ' + existing?.check_time + '.', 409, 'ATTENDANCE_ALREADY_MARKED', { checked_in_at: existing?.checked_in_at, check_time: existing?.check_time })
    let v
    try {
      ;[v] = await q(
        'insert into attendance values(gen_random_uuid(),$1,current_date,now(),$2,$3,$4) returning *',
        m.id,
        admin ? 'manual' : 'qr',
        a.id,
        reason,
      )
    } catch (error) {
      if (error.code !== '23505') throw error
      const [duplicate] = await q("select checked_in_at,to_char(checked_in_at at time zone 'Asia/Kolkata','HH24:MI') check_time from attendance where member_id=$1 and gym_date=current_date", m.id)
      check(false, 'Your attendance has already been marked today at ' + duplicate?.check_time + '.', 409, 'ATTENDANCE_ALREADY_MARKED', { checked_in_at: duplicate?.checked_in_at, check_time: duplicate?.check_time })
    }
    await log(m.id, null, v)
    await notify(q, m.id, 'Checked in', g.name + ' · Attendance recorded', false)
    return { status: 'recorded', attendance: v, member: { id: m.id, code: m.code, name: m.name, avatar: m.avatar, status: m.status } }
  }
  if (op === 'correct') {
    const [v] = await q('select * from attendance where id=$1 for update', id)
    check(v && b.reason?.trim() && /^\d\d:\d\d$/.test(b.time))
    const [updated] = await q(
      'update attendance set checked_in_at=gym_date+$1::time where id=$2 and gym_date+$1::time<=now() returning *',
      b.time,
      id,
    )
    check(updated, 'Cannot record a future time')
    await log(id, v, updated)
    return
  }
}
