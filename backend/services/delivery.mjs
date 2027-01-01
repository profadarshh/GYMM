import {remind} from '../models/automation.mjs'
import { env, transport, mockAddress, firebase } from '../config.mjs'
import { query, tx } from '../database.mjs'
import { digest } from '../security.mjs'
import { notify } from '../models/notifications.mjs'
import nodemailer from 'nodemailer'
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
let messaging,
  busy = false
async function deliver(j) {
  const { id, title, body, link, to, target_path } = j.payload
  const [a] = await query(
    'select a.*,g.name gym,g.contact from accounts a cross join gym_settings g where a.id=$1',
    id,
  )
  if (to && to !== a.email) return 'Cancelled'
  if (j.channel === 'push') {
    if (!firebase || !a.push) return 'Disabled'
    const rows = await query(
      'select token from devices join sessions on sid=token_hash where account_id=$1 and expires_at>now()',
      id,
    )
    if (!rows.length) return 'No device'
    messaging ??= getMessaging(initializeApp({ credential: applicationDefault() }))
    for (const { token } of rows)
      try {
        await messaging.send({
          token,
          data: { title, body, url: target_path?.startsWith('member:') && a.role === 'admin' ? '/owner/members/' + target_path.slice(7) : a.role === 'staff' ? '/staff/notifications' : '/member/notifications' },
        })
      } catch (e) {
        if (e.code?.includes('registration-token')) await query('delete from devices where token=$1', token)
        else throw e
      }
    return 'Accepted'
  }
  if (j.payload.transport !== transport) return 'Cancelled'
  if (transport === 'brevo' && mockAddress(a.email)) return 'Skipped test address'
  if (
    link &&
    !(
      await query(
        'select 1 from account_tokens where account_id=$1 and token_hash=$2 and expires_at>now() and used_at is null',
        id,
        digest(link.split('=').pop()),
      )
    ).length
  )
    return 'Expired'
  const sender = { name: env.SENDER_NAME || a.gym || 'Gym Portal', email: env.SENDER_EMAIL },
    subject = a.gym ? a.gym + ' · ' + title : title
  const htmlContent =
    '<div style="font:16px/1.6 Arial;max-width:520px;margin:auto;padding:24px">' +
    (a.gym ? '<strong style="color:#087456">' + esc(a.gym) + '</strong>' : '') + '<h2>' +
    esc(title) +
    '</h2>Hi ' +
    esc(a.name) +
    ',<p>' +
    esc(body) +
    '</p>' +
    (link
      ? '<a style="background:#086449;color:white;padding:12px" href="' +
        esc(link) +
        '">Set password</a><p>If you did not request this, contact the gym.</p>'
      : '') +
    esc(a.contact || '') +
    '</div>'
  if (transport === 'mailpit') {
    await nodemailer
      .createTransport({ host: env.MAILPIT_HOST || '127.0.0.1', port: 1025, ignoreTLS: true })
      .sendMail({ from: 'local@localhost.test', to: a.email, subject, html: htmlContent })
    return 'Captured'
  }
  if (!env.BREVO_API_KEY || !sender.email) throw Error()
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender,
      to: [{ email: a.email }],
      subject,
      htmlContent,
      replyTo: env.REPLY_TO ? { email: env.REPLY_TO } : undefined,
    }),
    signal: AbortSignal.timeout(12000),
  })
  if (!r.ok) throw Error()
  return 'Accepted'
}
export async function tick() {
  if (busy) return
  busy = true
  try {
    await tx(async (q) => {
      const claim=async(task,seconds)=>(await q("insert into scheduled_runs values($1,now()+$2*interval '1 second') on conflict(task) do update set next_run=excluded.next_run where scheduled_runs.next_run<=now() returning task",task,seconds)).length
      if(!await claim('campaigns',60))return
      for (const ad of await q(
        'select * from advertisements where popup_image is null and active and starts_at<=now() and (ends_at is null or ends_at>now()) order by created_at for update skip locked',
      )) {
        for (const a of await q(
          'select r.id from roster r left join advertisement_deliveries d on d.advertisement_id=$1 and d.recipient_id=r.id where r.status=\'active\' and ($2::uuid is null or r.id=$2) and d.recipient_id is null order by r.created_at limit $3',
          ad.id,
          ad.target,
          ad.batch_size,
        )) {
          await notify(q, a.id, ad.title, ad.body, false)
          await q('insert into advertisement_deliveries(advertisement_id,recipient_id) values($1,$2) on conflict do nothing', ad.id, a.id)
        }
      }
      for (const c of await q(
        'select * from campaigns where due<=now() and sent is null for update skip locked',
      )) {
        for (const a of await q(
          "select id from roster where status='active' and ($1::uuid is null or id=$1)",
          c.target,
        ))
          await notify(q, a.id, c.title, c.body, false, c.id)
        await q('update campaigns set sent=now() where id=$1', c.id)
      }
      await q("update attendance set checked_out_at=gym_date+1,auto_closed=true where gym_date<current_date and checked_out_at is null and gym_date>=current_date-1")
      if(!await claim('membership',3600))return
      await remind(q)
      for (const a of await q(
        "select r.id,expires_on-current_date d from roster r cross join gym_settings g where status='active' and (expires_on-current_date=-1 or (expires_on-current_date)::text=any(string_to_array(reminders,',')))",
      )) {
        if (
          (
            await q(
              'insert into migration_flags values($1) on conflict do nothing returning name',
              [a.id, a.expires_on, a.d].join(':'),
            )
          ).length
        )
          await notify(
            q,
            a.id,
            'Membership update',
            a.d < 0
              ? 'Your membership expired.'
              : a.d
                ? 'Your membership expires in ' + a.d + ' days.'
                : 'Your membership expires today.',
          )
      }
    })
    const jobs = await query(
      "update delivery_jobs set status='Sending',next_attempt_at=now()+interval '10 minutes',attempts=attempts+1 where id in(select id from delivery_jobs where status in ('pending','Sending') and next_attempt_at<=now() order by next_attempt_at limit 10 for update skip locked) returning *",
    )
    for (const j of jobs) {
      const status = await deliver(j).catch(() => 'Failed')
      await query(
        "update delivery_jobs set status=$1,payload=case when $1='Failed' then payload else payload-'link'-'body' end where id=$2",
        status,
        j.id,
      )
    }
  } catch (e) {
    console.error('Delivery queue', e.code)
  } finally {
    busy = false
  }
}
