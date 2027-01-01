import { check } from '../security.mjs'
import { mockAddress, transport } from '../config.mjs'
import { invite } from './accounts.mjs'

export function staffList(q) {
  return q(`select a.id account_id,a.name,a.email,a.code,a.role,a.status,
    coalesce(s.reception,false) reception,coalesce(s.reporting,false) reporting
    from accounts a left join staff_access s on s.account_id=a.id
    where a.role='staff' or (a.role='member' and s.account_id is not null)
    order by a.name,a.id`)
}

export async function manageStaff({ q, b, id, log }) {
  const { reception, reporting, action = 'update' } = b
  let account
  if (action === 'create') {
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
    check(
      !id && typeof b.name === 'string' && b.name.trim() && b.name.trim().length <= 80,
      'Enter a staff name.',
    )
    check(email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.')
    check(transport !== 'brevo' || !mockAddress(email), 'Use a real email address for the invitation.')
    check(
      typeof b.phone === 'string' &&
        /^\+?[\d -]{7,20}$/.test(b.phone) &&
        b.phone.replace(/\D/g, '').length >= 7,
      'Enter a valid phone number.',
    )
    ;[account] = await q(
      `insert into accounts(id,name,email,phone,role,status)
      values(gen_random_uuid(),$1,$2,$3,'staff','pending') on conflict(email) do nothing
      returning id,email,role,status`,
      b.name.trim(),
      email,
      b.phone,
    )
    check(account, 'Email already registered. Use a different email or link an active member.', 409)
    id = account.id
  } else {
    ;[account] = await q(
      `select id,email,role,status from accounts where id=$1
      and (role='staff' or (role='member' and status='active')) for update`,
      id,
    )
    check(account, 'Choose an existing staff account or active member.')
  }
  const [previous] = await q('select reception,reporting from staff_access where account_id=$1', id)
  const standalone = account.role === 'staff'
  if (action === 'resend') {
    check(standalone && account.status === 'pending' && previous, 'Only pending staff can be invited again.')
    await invite(q, account)
    await log(id, null, { action })
    return
  }
  check(
    ['create', 'update'].includes(action) && typeof reception === 'boolean' && typeof reporting === 'boolean',
  )
  const enabled = reception || reporting
  check(action !== 'create' || enabled, 'Choose at least one staff permission.')
  if (standalone && !enabled) {
    await q("update accounts set status='deactivated',password_hash=null where id=$1", id)
    await q('delete from account_tokens where account_id=$1', id)
    await q(
      `update delivery_jobs set status='Cancelled',payload=payload-'link'-'body'
      where payload->>'id'=$1 and payload ? 'link' and status in ('Failed','pending')`,
      id,
    )
  }
  if (enabled) {
    await q(
      `insert into staff_access(account_id,reception,reporting) values($1,$2,$3)
      on conflict(account_id) do update set reception=excluded.reception,reporting=excluded.reporting`,
      id,
      reception,
      reporting,
    )
    if (action === 'create' || (standalone && account.status === 'deactivated')) {
      await q("update accounts set status='pending' where id=$1", id)
      await invite(q, { ...account, status: 'pending' })
    }
  } else await q('delete from staff_access where account_id=$1', id)
  if (standalone && previous && (previous.reception !== reception || previous.reporting !== reporting))
    await q('delete from sessions where account_id=$1', id)
  await log(id, previous, { action, reception, reporting })
}
