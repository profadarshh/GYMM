import { tx } from '../database.mjs'
import { check } from '../security.mjs'
import { auth, updateAccount } from '../models/accounts.mjs'
import { audit } from '../models/audit.mjs'
import { manageMember } from '../models/members.mjs'
import { updatePreferences, manageDelivery } from '../models/notifications.mjs'
import { configure } from '../models/gym.mjs'
import { attendance } from '../models/attendance.mjs'
import { lanTest, localScan } from '../middleware/access.mjs'
import { createMemberQr, revokeMemberQr } from '../models/member-qr.mjs'
export async function action(req, res) {
  const b = req.body,
    op = req.params.op,
    id = b.id || null
  const result = await tx(async (q) => {
    const a = await auth(q, req.sid, 'for update'),
      admin = a.role === 'admin'
    const log = (target, before, after) => audit(q, a.id, op, target, before, after, b.reason)
    const context = { q, a, admin, log, b, id, op, sid: req.sid }
    if (['logout', 'password', 'profile', 'renewalRequest'].includes(op)) return updateAccount(context)
    if (['push', 'read', 'deleteNotification'].includes(op)) return updatePreferences(context)
    check(admin || op === 'scan', 'Owner only', 403)
    if (op === 'memberQr') return createMemberQr(q, id, false)
    if (op === 'replaceMemberQr') return createMemberQr(q, id, true)
    if (op === 'revokeMemberQr') return revokeMemberQr(q, id)
    if (['announce', 'retry', 'ad', 'archiveAd', 'editAnnouncement', 'deleteAnnouncement'].includes(op)) return manageDelivery(context)
    const [g] = await q('select *,current_date today from gym_settings')
    context.g = g
    if (['scan', 'scanMember', 'manual', 'correct'].includes(op))
      return attendance({ ...context, onLan: localScan(req), lanTest })
    if (['create', 'edit', 'renew', 'extend', 'assign', 'status', 'invite', 'deleteMember'].includes(op))
      return manageMember(context)
    if (['settings', 'test', 'generate', 'replace', 'revoke', 'plan', 'export'].includes(op))
      return configure(context)
    check(false, 'Unknown operation', 404)
  })
  if (op === 'logout') res.clearCookie('gym')
  res.json(result || { ok: true })
}
