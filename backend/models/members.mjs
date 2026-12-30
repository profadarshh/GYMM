import { check } from '../security.mjs'
import { transport, mockAddress } from '../config.mjs'
import { invite } from './accounts.mjs'
import { notify } from './notifications.mjs'
export async function manageMember({ q, b, op, id, g, log, a }) {
  let [m] = await q("select * from accounts where role='member' and id=$1 for update", id)
  if (op === 'deleteMember') {
    check(m, 'Member unavailable')
    const memberships = await q('select * from memberships where member_id=$1 order by created_at', id)
    const attendance = await q('select * from attendance where member_id=$1 order by gym_date', id)
    await q('insert into deleted_member_history(id,deleted_by,snapshot) values($1,$2,$3)', id, a.id, { member: m, memberships, attendance })
    await q('update notifications set deleted_by=null where deleted_by=$1', id)
    await q('delete from notifications where recipient_id=$1', id)
    await q('delete from account_tokens where account_id=$1', id)
    await q('delete from sessions where account_id=$1', id)
    await q('delete from memberships where member_id=$1', id)
    await q('delete from attendance where member_id=$1 or actor_id=$1', id)
    await q('update audit_events set actor_id=null where actor_id=$1', id)
    await q('update campaigns set target=null where target=$1', id)
    await q('delete from accounts where id=$1', id)
    await log(id, m, { deleted: true })
    return
  }
  if (op === 'create' || op === 'edit') {
    check(b.name?.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) && /^\+?[\d -]{7,20}$/.test(b.phone))
    if (op === 'create') {
      if (transport === 'brevo')
        check(!mockAddress(b.email), 'Use a real member email. Test domains cannot receive invitations.')
      ;[m] = await q(
        "insert into accounts(id,code,name,email,phone,notes,status,role) values(gen_random_uuid(),'MF-'||upper(substr(gen_random_uuid()::text,1,8)),$1,lower($2),$3,$4,'pending','member') returning *",
        b.name,
        b.email,
        b.phone,
        b.notes,
      )
      await invite(q, m)
    } else {
      check(m && m.email === b.email, 'Registered email cannot be changed')
      await q('update accounts set name=$1,phone=$2,notes=$3 where id=$4', b.name, b.phone, b.notes, id)
      await log(id, { name: m.name }, { name: b.name })
      return
    }
  }
  check(m, 'Member unavailable')
  if (op === 'invite') {
    check(transport !== 'brevo' || !mockAddress(m.email), 'This test address cannot receive real email.')
    await invite(q, m)
    await log(id)
    return
  }
  if (op === 'status') {
    check(['active', 'archived', 'deactivated', 'suspended'].includes(b.status))
    const status =
      b.status === 'active' && (!m.password_hash || m.status === 'pending') ? 'pending' : b.status
    await q(
      "update accounts set status=$1,password_hash=case when status='pending' then null else password_hash end where id=$2",
      status,
      id,
    )
    await q('delete from sessions where account_id=$1', id)
    await q('delete from account_tokens where account_id=$1', id)
    if (status === 'pending') await invite(q, { ...m, status })
    await log(id, { status: m.status }, { status })
    await notify(q, id, 'Account updated', status)
    return
  }
  return assignMembership(q, m, b, op, g.today, log)
}
async function assignMembership(q, m, b, op, today, log) {
  check(['create', 'renew', 'extend', 'assign'].includes(op))
  const [p] = await q('select * from plans where id=$1 and not archived', b.plan)
  const [prev] = await q('select * from roster where id=$1', m.id)
  check(p, 'Create or select a current plan')
  const early = ['renew', 'extend'].includes(op) && prev.expires_on >= today
  const start = early ? prev.starts_on : b.start || today
  const base = early ? prev.expires_on : start
  const [period] = await q(
    'select case when $2::int>0 then ($1::date+make_interval(months=>$2::int))::date else $1::date+$3::int end last',
    base,
    p.months,
    p.duration_days - (early ? 0 : 1),
  )
  const end = b.expiry || period.last
  check(end >= start && (!early || end > base), 'Expiry must preserve remaining validity')
  await q('update memberships set superseded=true where member_id=$1', m.id)
  await q(
    "update delivery_jobs set status='Cancelled' where payload->>'id'=$1 and payload->>'title'='Membership update' and status in ('pending','Failed')",
    m.id,
  )
  const [after] = await q(
    'insert into memberships(id,member_id,plan_id,plan_name,price_paise,starts_on,expires_on,action) values(gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7) returning *',
    m.id,
    p.id,
    p.name,
    p.price_paise,
    start,
    end,
    op,
  )
  await log(m.id, { plan: prev.plan, expiry: prev.expires_on }, after)
  await notify(q, m.id, 'Membership updated', p.name + ' through ' + end, op !== 'create')
}
