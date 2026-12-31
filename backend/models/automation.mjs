import { check } from '../security.mjs'

export async function staff(q, id) {
  const [row] = await q('select reception, reporting from staff_access where account_id=$1', id)
  return row || { reception: false, reporting: false }
}

export async function configureAccess({ q, b, op, id, log }) {
  if (op === 'followups') {
    check(typeof b.enabled === 'boolean')
    await q('update followup_settings set enabled=$1', b.enabled)
    await log(null, null, { enabled: b.enabled })
    return
  }
  check(typeof b.reception === 'boolean' && typeof b.reporting === 'boolean')
  const [member] = await q(
    "select id from accounts where id=$1 and role='member' and status='active' for update",
    id,
  )
  check(member, 'Choose an active member.')
  const previous = await staff(q, id)
  if (b.reception || b.reporting)
    await q(
      'insert into staff_access values($1,$2,$3) on conflict(account_id) do update set reception=excluded.reception, reporting=excluded.reporting',
      id,
      b.reception,
      b.reporting,
    )
  else await q('delete from staff_access where account_id=$1', id)
  await log(id, previous, { reception: b.reception, reporting: b.reporting })
}

// Only current plans count for inactivity. Never send a backlog of missed milestones.
const candidates = `with visits as (
 select member_id,max(gym_date) last_visit from attendance group by member_id
), inactive as (
 select r.id,r.name,r.code,greatest(r.starts_on,v.last_visit,r.created_at::date) last_day
 from roster r left join visits v on r.id=v.member_id
 where r.status='active' and current_date between r.starts_on and r.expires_on
), overdue as (
 select i.member_id id,a.name,a.code,min(i.due_on) first_due
 from invoices i join accounts a on a.id=i.member_id and a.status='active'
 where i.due_on<current_date and i.voided_at is null
 and i.amount>coalesce((select sum(amount) from payments where invoice_id=i.id),0)
 group by i.member_id,a.name,a.code
), candidates as (
 select id,name,code,'Inactive' category,current_date-last_day days,last_day::text || case when current_date-last_day>=15 then ':15' else ':7' end event_key
 from inactive where current_date-last_day>=7
 union all select id,name,code,'Overdue',current_date-first_due,first_due::text from overdue
)`

export async function attention(q) {
  const [config] = await q('select enabled from followup_settings')
  const team = await q(
    'select s.*,a.name,a.code from staff_access s join accounts a on a.id=s.account_id order by a.name',
  )
  const list = await q(
    candidates +
      ` select id,name,code,category,days,count(*) over()::int total from candidates order by days desc,id limit 100`,
  )
  return { ...config, team, list }
}

export async function remind(q) {
  const [settings] = await q('select enabled from followup_settings')
  if (!settings.enabled) return
  // Opt-in gym automation uses the in-app inbox only. One reminder per member each day.
  await q(
    candidates +
      `, claimed as (
 insert into followup_history(member_id,category,event_key)
 select distinct on(c.id) c.id,c.category,c.event_key from candidates c
 left join user_preferences p on p.account_id=c.id
 where coalesce((p.settings->>'alerts')::boolean,true)
 and not exists(select 1 from followup_history h where h.member_id=c.id and (h.sent_on=current_date or (h.category=c.category and h.event_key=c.event_key)))
 order by c.id,c.category desc on conflict do nothing returning member_id,category)
 insert into notifications(id,recipient_id,title,body,target_path)
 select gen_random_uuid(),member_id,
 case when category='Overdue' then 'Payment reminder' else 'We miss you' end,
 case when category='Overdue' then 'An invoice is past due. Review your balance in Billing.' else 'Ready for your next visit? Check your membership and plan a session.' end,
 case when category='Overdue' then '/member/billing' else '/member/membership' end from claimed`,
  )
}

export async function business(q) {
  const [totals] = await q(`select
 (select count(*)::int from memberships where action='renew' and created_at>=date_trunc('month',now())) renewals,
 (select count(*)::int from accounts where role='member' and created_at>=date_trunc('month',now())) joined,
 (select count(distinct member_id)::int from attendance where gym_date=current_date) visitors,
 (select count(*)::int from attendance where gym_date=current_date) visits,
 (select round(avg(extract(epoch from checked_out_at-checked_in_at))/60)::int from attendance where gym_date>=current_date-29 and checked_out_at is not null and not auto_closed) minutes,
 (select extract(hour from checked_in_at)::int from attendance where gym_date>=current_date-29 group by 1 order by count(*) desc,1 limit 1) peak`)
  const methods = await q(
    "select method,sum(amount) total from payments where paid_at>=date_trunc('month',now()) group by method order by total desc",
  )
  const plans = await q(
    "select plan,count(*)::int total from roster where status='active' and current_date between starts_on and expires_on group by plan order by total desc limit 5",
  )
  return { ...totals, methods, plans }
}

export async function directory(q, b) {
  const offset = Math.min(1000000, Math.max(0, parseInt(b.offset, 10) || 0))
  const rows = await q(
    `select id,code,name,email,phone,notes,status,created_at,plan,plan_id,starts_on,expires_on,validity,avatar is not null avatar,count(*) over()::int total
 from roster where ($1='' or strpos(lower(concat_ws(' ',name,email,phone,code)),lower($1))>0)
 and ($2::uuid is null or plan_id=$2) and ($3='all' or
 ($3='active' and status='active' and validity in ('Active','Expiring soon')) or
 ($3='expiring' and status='active' and validity='Expiring soon') or
 ($3<>'active' and ($3=status or $3=lower(validity))))
 and ($4::uuid is null or id=$4)
 order by case when $5='Name' then name end,case when $5='Expiry' then expires_on end,created_at desc,id limit 50 offset $6`,
    String(b.search || '')
      .trim()
      .slice(0, 150),
    b.plan || null,
    b.filter || 'all',
    b.id || null,
    b.sort || 'Newest',
    offset,
  )
  return { rows, total: rows[0]?.total || 0 }
}
