import { query } from '../database.mjs'
import { inbox } from './notifications.mjs'
import { firebase } from '../config.mjs'
export async function health(sid) {
  return (
    await query(
      'select name,brand_color,brand_on_color,brand_name,current_date today,exists(select 1 from sessions where token_hash=$1 and expires_at>now()) "signedIn" from gym_settings',
      sid,
    )
  )[0]
}
export async function dashboard(a, sid, params = {}) {
  const { from, to } = params
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.pageSize || '50', 10) || 50))
  const page = (name) => Math.max(1, Number.parseInt(params[name] || '1', 10) || 1)
  const logsPage = page('logsPage'), jobsPage = page('jobsPage'), deletedPage = page('deletedPage')
  const offset = value => (value - 1) * pageSize
  const admin = a.role === 'admin',
    id = admin ? null : a.id
  delete a.password_hash
  const compact = params.compact === '1'
  const slim=compact && admin && params.slim==='1'
  const [counts]=slim?await query("select count(*)::int total,count(*) filter(where status='active' and validity in ('Active','Expiring soon'))::int active,count(*) filter(where status='active' and validity='Expiring soon')::int expiring from roster"):[]
  if (compact) a.avatar = !!a.avatar
  if (!admin) delete a.notes
  const [gym] = await query('select *,current_date today from gym_settings')
  const [qr] = admin ? await query(compact?'select created_at from qr_codes where revoked_at is null':'select payload,created_at from qr_codes where revoked_at is null') : []
  return {
    a,
    gym: admin ? gym : { member_checkout:gym.member_checkout, name: gym.name, address: gym.address, contact: gym.contact, today: gym.today, brand_color: gym.brand_color, brand_on_color: gym.brand_on_color, brand_name: gym.brand_name },
    qr,
    counts,
    members: slim ? await query(`select id,code,name,status,plan,expires_on,validity,avatar is not null avatar from roster
    where id in (select member_id from attendance where gym_date<=current_date order by gym_date desc,checked_in_at desc limit 10)
    or id in (select id from roster where status='active' and validity='Expiring soon' order by expires_on limit 4)`) : (
      await query(
        compact ? 'select id,code,email,name,phone,notes,status,created_at,push,plan,plan_id,starts_on,expires_on,validity,avatar is not null as avatar from roster where $1::uuid is null or id=$1 order by created_at desc,code desc' : 'select * from roster where $1::uuid is null or id=$1 order by created_at desc,code desc',
        id,
      )
    ).map((m) => {
      if (!admin) delete m.notes
      return m
    }),
    daily: compact && admin ? await query('select gym_date,count(*)::int total from attendance where gym_date between current_date-55 and current_date group by gym_date') : undefined,
    visits: compact && admin ? await query('select * from attendance where gym_date<=current_date order by gym_date desc,checked_in_at desc limit 10') : await query(
      'select * from attendance where ($1::uuid is null or member_id=$1) and gym_date between coalesce($2::date,current_date-90) and coalesce($3::date,current_date) order by checked_in_at desc',
      id,
      from,
      to,
    ),
    history: compact && admin ? [] : await query(
      'select * from memberships where $1::uuid is null or member_id=$1 order by created_at desc',
      id,
    ),
    notes: await inbox(a.id),
    ads: await query(
      'select id,title,body from advertisements where popup_image is null and active and starts_at<=now() and (ends_at is null or ends_at>now()) and ($1::uuid is null or target is null or target=$1) order by created_at desc limit 3',
      id,
    ),
    deviceEnabled: !!firebase && !!(await query('select 1 from devices where sid=$1', sid)).length,
    ...(admin
      ? {
          plans: await query('select * from plans order by name'),
          logs: slim?[]:await query(
            'select e.*,a.name actor from audit_events e left join accounts a on a.id=actor_id order by e.id desc limit $1 offset $2',
            pageSize,
            offset(logsPage),
          ),
          campaigns: slim?[]:await query('select * from campaigns order by due desc'),
          memberHistory: compact ? undefined : await query('select id,deleted_at,snapshot from deleted_member_history order by deleted_at desc,id desc limit $1 offset $2', pageSize, offset(deletedPage)),
          advertisements: compact ? undefined : await query('select * from advertisements where popup_image is null order by created_at desc'),
          jobs: slim?[]:await query(
            "select id,channel,status,payload->>'title' title,payload->>'id' target,next_attempt_at from delivery_jobs order by next_attempt_at desc,id desc limit $1 offset $2",
            pageSize,
            offset(jobsPage),
          ),
          pagination: { pageSize, logsPage, jobsPage, deletedPage },
        }
      : {}),
  }
}
