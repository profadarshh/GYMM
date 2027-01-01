import { manageStaff } from '../models/staff.mjs'
import { staff, configureAccess } from '../models/automation.mjs'
import { tx } from '../database.mjs'
import { personal, bill } from '../models/operations.mjs'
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
    if (a.role === 'staff') {
      check(['preferences', 'logout', 'password', 'profile', 'push', 'read', 'deleteNotification', 'scanMember'].includes(op),
        'This action is unavailable to staff.', 403)
    }
    if (['preferences', 'checkout'].includes(op)) return personal(context)
    if (['logout', 'password', 'profile', 'renewalRequest'].includes(op)) return updateAccount(context)
    if (['push', 'read', 'deleteNotification'].includes(op)) return updatePreferences(context)
    if (op === 'memberQr' || op === 'replaceMemberQr') {
      check(admin || (op === 'memberQr' && (!id || id === a.id)), 'Owner only', 403)
      const result = await createMemberQr(q, admin ? id : a.id, admin)
      await log(result.member_id)
      return result
    }
    if (!admin && op === 'scanMember') {
      check((await staff(q, a.id)).reception, 'Reception access required', 403)
      return attendance({ ...context, admin: true, g: {} })
    }
    check(admin || op === 'scan', 'Owner only', 403)
    if (op === 'staff') return manageStaff(context)
    if (op === 'followups') return configureAccess(context)
    if (['invoice', 'payment', 'voidInvoice'].includes(op)) return bill(context)
    if (op === 'revokeMemberQr') {
      await revokeMemberQr(q, id)
      await log(id)
      return
    }
    if (['announce', 'retry', 'ad', 'archiveAd', 'editAnnouncement', 'deleteAnnouncement'].includes(op))
      return manageDelivery(context)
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
