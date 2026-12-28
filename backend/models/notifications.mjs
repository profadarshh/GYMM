import { randomUUID } from 'node:crypto'
import { transport, firebase } from '../config.mjs'
import { query } from '../database.mjs'
import { check } from '../security.mjs'
export const inbox = (id) =>
  query(
    'select id,title,body,created_at,read_at from notifications where recipient_id=$1 order by created_at desc,id desc',
    id,
  )
export async function job(q, id, title, body, channel = 'email', key = randomUUID(), extra = {}) {
  await q(
    'insert into delivery_jobs(id,channel,dedupe_key,payload) values(gen_random_uuid(),$1,$2,$3) on conflict do nothing',
    channel,
    key,
    { id, title, body, ...extra, ...(channel === 'email' ? { transport } : {}) },
  )
}
export async function notify(q, id, title, body, email = true) {
  await q(
    'insert into notifications(id,recipient_id,title,body) values(gen_random_uuid(),$1,$2,$3)',
    id,
    title,
    body,
  )
  await job(q, id, title, body, 'push')
  if (email) await job(q, id, title, body)
}
export async function updatePreferences({ op, id, q, a, b, sid }) {
  if (op === 'read') {
    await q(
      'update notifications set read_at=now() where recipient_id=$1 and read_at is null and ($2::uuid is null or id=$2)',
      a.id,
      id,
    )
    return
  }
  if (op === 'push') {
    check(!b.token || firebase, 'Push notifications are disabled')
    await q('delete from devices where sid=$1', sid)
    if (b.token)
      await q(
        'insert into devices values($1,$2) on conflict(token) do update set sid=excluded.sid',
        b.token,
        sid,
      )
    await q(
      'update accounts set push=exists(select 1 from devices d join sessions s on s.token_hash=d.sid where s.account_id=$1 and s.expires_at>now()) where id=$1',
      a.id,
    )
    return
  }
}
export async function manageDelivery({ op, id, q, b, log }) {
  if (op === 'announce') {
    if (id)
      check(
        (await q("select id from roster where id=$1 and status='active'", id)).length,
        'Select an active member',
      )
    check(b.title?.trim() && b.body?.trim())
    await q(
      'insert into campaigns(target,title,body,due) values($1,$2,$3,coalesce($4,now()))',
      id,
      b.title,
      b.body,
      b.due || null,
    )
    await log(id)
    return
  }
  if (op === 'retry') {
    await q(
      "update delivery_jobs set status='pending',next_attempt_at=now() where id=$1 and status='Failed'",
      id,
    )
    await log(id)
    return
  }
}
