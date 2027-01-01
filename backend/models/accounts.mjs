import { randomUUID } from 'node:crypto'
import { linkOrigin, lan } from '../config.mjs'
import { hashPassword, verifyPassword, check, secret, digest } from '../security.mjs'
import { audit } from './audit.mjs'
import { job, notify } from './notifications.mjs'
import { storeImage, removeImage } from '../services/r2.mjs'
export async function invite(q, a) {
  const pending = a.status === 'pending',
    purpose = pending ? 'activation' : 'reset',
    token = secret(),
    temp = secret().slice(0, 18)
  check(pending || a.status === 'active', 'Account restricted')
  await q(
    "update delivery_jobs set status='Cancelled',payload=payload-'link'-'body' where payload->>'id'=$1 and payload ? 'link' and status in ('Failed','pending')",
    a.id,
  )
  await q('delete from account_tokens where account_id=$1', a.id)
  if (pending) await q('update accounts set password_hash=$1 where id=$2', hashPassword(temp), a.id)
  await q(
    'insert into account_tokens values($1,$2,$3,now()+$4::interval,null)',
    digest(token),
    a.id,
    purpose,
    pending ? '24 hours' : '30 minutes',
  )
  const instructions = pending
    ? 'Temporary password: ' + temp + ' · Valid for 24 hours.'
    : 'This link expires in 30 minutes.'
  await job(
    q,
    a.id,
    pending ? 'Activate your account' : 'Reset your password',
    instructions + (a.role === 'staff' ? ' Choose Staff at sign-in.' : '') + (lan ? ' Connect to the gym Wi-Fi and use a trusted test device.' : ''),
    'email',
    randomUUID(),
    { link: linkOrigin + '/?portal=' + a.role + '#' + purpose + '=' + token, to: a.email },
  )
}
export async function change(q, a, p) {
  check(
    typeof p === 'string' && p.trim().length >= 10 && p.length <= 200 && !verifyPassword(p, a.password_hash),
    'Choose a different password of at least 10 characters',
  )
  await q("update accounts set password_hash=$1,status='active' where id=$2", hashPassword(p), a.id)
  await q('delete from account_tokens where account_id=$1', a.id)
  await q('delete from sessions where account_id=$1', a.id)
  await audit(q, a.id, 'Password updated', a.id)
}
export async function auth(q, sid, lock = '') {
  const [a] = await q(
    "select a.* from accounts a join sessions s on a.id=s.account_id where s.token_hash=$1 and expires_at>now() and status='active' " +
      lock,
    sid,
  )
  if (!a) {
    const [revoked] = await q('select reason from session_revocations where token_hash=$1', sid)
    check(!revoked, 'Your account was signed in on another device. For security reasons, this session has been ended. Please sign in again if you wish to continue.', 401, 'SESSION_REVOKED')
  }
  check(a, 'Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED')
  return a
}
export async function authenticate(q, { email, password, role, remember, token, temp }, op, sid) {
  const normalizedEmail = String(email || '').trim().toLowerCase()
  if (op === 'setup') {
    const [a] = await q(
      "select a.*,t.purpose from accounts a join account_tokens t on account_id=a.id where token_hash=$1 and expires_at>now() and used_at is null and status in ('active','pending') for update",
      digest(String(token)),
    )
    check(a, 'Link expired or already used', 410)
    if (a.purpose === 'activation')
      check(a.status === 'pending' && verifyPassword(temp, a.password_hash), 'Incorrect temporary password')
    await change(q, a, password)
    await notify(q, a.id, 'Welcome', 'Your password was updated. Sign in to continue.')
    return { role: a.role }
  }
  if (op === 'forgot') {
    check(normalizedEmail.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail), 'Enter a valid email address')
    const [throttle] = await q(
      "insert into auth_throttle(throttle_key,window_started,attempts) values($1,now(),1) on conflict(throttle_key) do update set attempts=case when auth_throttle.window_started<=now()-interval '24 hours' then 1 else auth_throttle.attempts+1 end, window_started=case when auth_throttle.window_started<=now()-interval '24 hours' then now() else auth_throttle.window_started end returning attempts",
      'forgot:' + normalizedEmail,
    )
    check(throttle.attempts <= 2, 'The daily password reset request limit has been reached. Please try again after the limit resets.', 429, 'RESET_RATE_LIMIT')
    const [a] = await q('select * from accounts where email=$1 for update', normalizedEmail)
    if (a?.status === 'active') await invite(q, a)
    return {}
  }
  const [a] = await q('select * from accounts where email=$1 for update', normalizedEmail)
  const validLogin = op === 'login' &&
      a &&
      a.role === role &&
      ['pending', 'active'].includes(a.status) &&
      typeof password === 'string' &&
      verifyPassword(password, a.password_hash)
  if (!validLogin) {
    const key = 'login:' + normalizedEmail
    const [throttle] = await q(
      "insert into auth_throttle(throttle_key,window_started,attempts) values($1,now(),1) on conflict(throttle_key) do update set attempts=case when auth_throttle.window_started<=now()-interval '15 minutes' then 1 else auth_throttle.attempts+1 end,window_started=case when auth_throttle.window_started<=now()-interval '15 minutes' then now() else auth_throttle.window_started end returning attempts",
      key,
    )
    await new Promise(resolve => setTimeout(resolve, Math.min(3000, Math.max(0, throttle.attempts - 1) * 250)))
    check(false, 'The email address or password is incorrect.', 401, 'INVALID_CREDENTIALS')
  }
  await q("delete from auth_throttle where throttle_key=$1", 'login:' + normalizedEmail)
  if (a.status === 'pending') {
    await q('delete from sessions where token_hash=$1', sid)

    const t = secret()
    check(
      (
        await q(
          "insert into account_tokens select $1,account_id,purpose,expires_at,null from account_tokens where account_id=$2 and purpose='activation' and expires_at>now() limit 1 returning account_id",
          digest(t),
          a.id,
        )
      ).length,
      'Request a fresh invitation',
    )
    return { activation: t }
  }
  const key = secret()
  await q('delete from session_revocations where created_at<now()-interval \'30 days\'')
  await q('insert into session_revocations(token_hash,account_id,reason) select token_hash,account_id,\'signed_in_elsewhere\' from sessions where account_id=$1 on conflict do nothing', a.id)
  await q('delete from sessions where account_id=$1 or token_hash=$2 or expires_at<now()', a.id, sid)
  await q(
    'insert into sessions values($1,$2,now()+$3::interval)',
    digest(key),
    a.id,
    remember ? '30 days' : '8 hours',
  )
  await audit(q, a.id, 'Login', a.id)

  return { session: key }
}
export async function updateAccount({ q, op, a, b, sid, log }) {
  if (op === 'profile') {
    check(typeof b.name === 'string' && b.name.trim().length > 0 && b.name.trim().length <= 80 && /^\+?[\d -]{7,20}$/.test(b.phone), 'Enter a name and valid phone number')
    if (b.avatar !== undefined) check(typeof b.avatar === 'string' && /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(b.avatar) && b.avatar.length <= 140000, 'Profile image is invalid or too large')
    const avatar = b.avatar === undefined ? undefined : await storeImage(b.avatar)
    await q(avatar === undefined ? 'update accounts set name=$1,phone=$2 where id=$3' : 'update accounts set name=$1,phone=$2,avatar=$3 where id=$4', ...(avatar === undefined ? [b.name.trim(),b.phone,a.id] : [b.name.trim(),b.phone,avatar,a.id]))
    if (avatar !== undefined && a.avatar && a.avatar !== avatar) await removeImage(a.avatar).catch(() => {})
    await log(a.id)
    return
  }
  if (op === 'renewalRequest') {
    check(a.role === 'member', 'Members only', 403)
    const [recent] = await q("select 1 from audit_events where actor_id=$1 and operation='renewalRequest' and created_at>now()-interval '24 hours' limit 1", a.id)
    check(!recent, 'Your renewal request has already been sent. Please contact the gym owner.', 409)
    const owners = await q("select id from accounts where role='admin' and status='active'")
    for (const owner of owners) await notify(q, owner.id, 'Renewal requested', a.name + ' has requested a membership renewal.', false, null, 'member:' + a.id)
    await log(a.id)
    return
  }
  if (op === 'logout') {
    await q('delete from sessions where token_hash=$1', sid)
    await log(a.id)
    return
  }
  if (op === 'password') {
    check(verifyPassword(b.current, a.password_hash), 'Incorrect password')
    await change(q, a, b.password)
    await job(q, a.id, 'Security alert', 'Your password has changed.')
    return
  }
}
