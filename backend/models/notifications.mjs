import { randomUUID } from 'node:crypto'
import { transport, firebase } from '../config.mjs'
import { query } from '../database.mjs'
import { check } from '../security.mjs'
export const inbox = (id) =>
  query(
    'select id,title,body,created_at,read_at,campaign_id,target_path,deleted_at,deleted_by from notifications where recipient_id=$1 order by created_at desc,id desc',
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
export async function notify(q, id, title, body, email = true, campaignId = null, targetPath = null) {
  await q(
    'insert into notifications(id,recipient_id,title,body,campaign_id,target_path) values(gen_random_uuid(),$1,$2,$3,$4,$5)',
    id,
    title,
    body,
    campaignId,
    targetPath,
  )
  const extra = { ...(campaignId ? { campaign_id: campaignId } : {}), ...(targetPath ? { target_path: targetPath } : {}) }
  await job(q, id, title, body, 'push', randomUUID(), extra)
  if (email) await job(q, id, title, body, 'email', randomUUID(), extra)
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
  if (op === 'deleteNotification') {
    await q('update notifications set deleted_at=now(),deleted_by=$2 where id=$1 and recipient_id=$3 and deleted_at is null', id, a.id, a.id)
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
export async function manageDelivery({ op, id, q, b, log, a }) {
  if (op === 'ad') {
    check(b.title?.trim() && b.title.trim().length <= 120 && b.body?.trim() && b.body.trim().length <= 1000)
    const [active] = await q("select count(*)::int count from advertisements where popup_image is null and active and (ends_at is null or ends_at>now())")
    check(id || active.count < 3, 'You can have at most 3 active advertisements. Archive one before creating another.', 409)
    if (b.target)
      check((await q("select id from accounts where id=$1 and role='member' and status='active'", b.target)).length, 'Select an active member')
    const [ad] = await q(
      'insert into advertisements(id,target,title,body,batch_size,starts_at,ends_at) values(coalesce($1,gen_random_uuid()),$2,$3,$4,$5,coalesce($6,now()),$7) on conflict(id) do update set target=$2,title=$3,body=$4,batch_size=$5,starts_at=coalesce($6,advertisements.starts_at),ends_at=$7,active=true where advertisements.popup_image is null returning *',
      id,
      b.target || null,
      b.title.trim(),
      b.body.trim(),
      Math.min(500, Math.max(1, Number.parseInt(b.batch_size || 50, 10))),
      b.starts_at || null,
      b.ends_at || null,
    )
    check(ad, "Advertisement unavailable", 409)
    await log(ad.id, null, ad)
    return
  }
  if (op === 'archiveAd') {
    await q('update advertisements set active=false where popup_image is null and id=$1', id)
    await log(id)
    return
  }
  if (op === 'editAnnouncement') {
    check(id && b.title?.trim() && b.body?.trim() && b.title.trim().length <= 120 && b.body.trim().length <= 2000)
    const [campaign] = await q(
      'update campaigns set title=$2,body=$3,due=coalesce($4,due),updated_at=now() where id=$1 and deleted_at is null returning *',
      id,
      b.title.trim(),
      b.body.trim(),
      b.due || null,
    )
    check(campaign, 'Announcement not found', 404)
    await q('update notifications set title=$2,body=$3 where campaign_id=$1', id, campaign.title, campaign.body)
    await q("update delivery_jobs set payload=jsonb_set(jsonb_set(payload,'{title}',to_jsonb($2::text)),'{body}',to_jsonb($3::text)) where payload->>'campaign_id'=$1 and status in ('pending','Failed')", id, campaign.title, campaign.body)
    await log(id, null, campaign)
    return
  }
  if (op === 'deleteAnnouncement') {
    check(id, 'Announcement not found', 404)
    const [campaign] = await q('select * from campaigns where id=$1', id)
    check(campaign, 'Announcement not found', 404)
    await q("update delivery_jobs set status='Cancelled' where payload->>'campaign_id'=$1 and status in ('pending','Failed')", id)
    await q('update notifications set deleted_at=now(),deleted_by=$2 where campaign_id=$1 and deleted_at is null', id, a.id)
    await q('update campaigns set deleted_at=now(),deleted_by=$2,updated_at=now() where id=$1', id, a.id)
    await log(id)
    return
  }
  if (op === 'announce') {
    if (id)
      check(
        (await q("select id from roster where id=$1 and status='active'", id)).length,
        'Select an active member',
      )
    check(b.title?.trim() && b.body?.trim())
    await q(
      'insert into campaigns(target,title,body,due,created_at) values($1,$2,$3,coalesce($4,now()),now())',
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
