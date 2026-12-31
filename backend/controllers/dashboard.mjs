import QR from 'qrcode'
import { ledger, metrics } from '../models/operations.mjs'
import { check } from '../security.mjs'
import { query } from '../database.mjs'
import { auth } from '../models/accounts.mjs'
import { dashboard, health } from '../models/dashboard.mjs'
import { inbox } from '../models/notifications.mjs'
import { lanTest, localScan } from '../middleware/access.mjs'
import { env, transport, linkOrigin, lan, firebase, turnstileSiteKey } from '../config.mjs'
export async function status(req, res) {
  res.json(await health(req.sid))
}
export function publicConfig(_req, res) {
  res.json({ turnstileSiteKey })
}
export async function notifications(req, res) {
  const a = await auth(query, req.sid)
  res.json({ account: a.id, notes: await inbox(a.id) })
}
export async function state(req, res) {
  const a = await auth(query, req.sid),
    admin = a.role === 'admin'
  const data = await dashboard(a, req.sid, req.query)
  const [prefs] = await query('select settings from user_preferences where account_id=$1', a.id)
  if (admin) data.gym.lanFallback = lanTest
  res.json({
    ...data,
    preferences: prefs?.settings || null,
    localScan: localScan(req),
    svg: data.qr?.payload ? await QR.toString(data.qr.payload, { type: 'svg' }) : null,
    mail: admin ? { transport, origin: linkOrigin, lan: !!lan } : undefined,
    firebase,
    vapid: firebase ? env.VAPID_PUBLIC : undefined,
    turnstileSiteKey,
  })
}
export async function details(req, res) {
  const a = await auth(query, req.sid)
  res.set('Cache-Control', 'private, no-store')
  if (req.path === '/billing') return res.json(await ledger(query, a, req.query))
  if (req.path === '/insights') {
    check(a.role === 'admin', 'Owner only', 403)
    return res.json(await metrics(query))
  }
  const { from, to } = req.query
  check(
    [from, to].every((d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)) && from <= to,
    'Choose a valid date range.',
  )
  const visits = await query(
    'select id,member_id,gym_date,checked_in_at,checked_out_at,method,reason from attendance where gym_date between $1 and $2 and ($3::uuid is null or member_id=$3) order by gym_date desc,checked_in_at desc',
    from,
    to,
    a.role === 'admin' ? null : a.id,
  )
  res.json({ visits })
}
