import QR from 'qrcode'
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
  if (admin) data.gym.lanFallback = lanTest
  res.json({
    ...data,
    localScan: localScan(req),
    svg: data.qr ? await QR.toString(data.qr.payload, { type: 'svg' }) : null,
    mail: admin ? { transport, origin: linkOrigin, lan: !!lan } : undefined,
    firebase,
    vapid: firebase ? env.VAPID_PUBLIC : undefined,
    turnstileSiteKey,
  })
}
