import { check } from '../security.mjs'

export async function personal({ a, b, q, op, admin, log }) {
  if (op === 'preferences') {
    const { dark, accent, still, alerts } = b
    check(b.account === a.id, 'Account changed. Reload this page.', 409)
    check(
      ['iron', 'ink', 'cobalt', 'violet'].includes(accent) &&
        [dark, still, alerts].every((x) => typeof x === 'boolean'),
    )
    await q(
      'insert into user_preferences(account_id,settings) values($1,$2) on conflict(account_id) do update set settings=excluded.settings,updated_at=now()',
      a.id,
      { dark, accent, still, alerts },
    )
    return
  }
  if(!admin){
    const [gym]=await q('select member_checkout from gym_settings for share')
    check(gym.member_checkout,'Member checkout is disabled. Ask the front desk to check you out.',403)
  }
  const [v] = await q(
    'update attendance set checked_out_at=now() where id=$1 and gym_date=current_date and checked_out_at is null and (member_id=$2 or $3) returning member_id',
    b.id,
    a.id,
    admin,
  )
  check(v, 'No open check-in for today.', 409)
  await log(v.member_id)
}

export async function bill({ a, b, q, op, log }) {
  if (op !== 'voidInvoice') {
    check(typeof b.request === 'string' && /^[a-f0-9-]{36}$/i.test(b.request))
    check(
      Number.isSafeInteger(b.amount) && b.amount > 0 && b.amount <= 2147483647,
      'Enter a positive amount in rupees.',
    )
  }
  if (op === 'invoice') {
    check(
      typeof b.description === 'string' &&
        b.description.trim() &&
        b.description.length <= 120 &&
        /^\d{4}-\d\d-\d\d$/.test(b.due),
    )
    const [invoice] = await q(
      `insert into invoices(request_id,member_id,member_name,member_code,gym_name,description,amount,due_on,created_by)
      select $1,a.id,a.name,a.code,coalesce(g.name,'Gym Portal'),$2,$3,$4,$5
      from accounts a cross join gym_settings g where a.id=$6 and a.role='member'
      on conflict(request_id) do nothing returning id`,
      b.request,
      b.description.trim(),
      b.amount,
      b.due,
      a.id,
      b.member,
    )
    check(invoice, 'Already issued or member unavailable.', 409)
    await log(invoice.id, null, { amount: b.amount })
    return invoice
  }
  const [invoice] = await q('select * from invoices where id=$1 and voided_at is null for update', b.id)
  check(invoice, 'Invoice unavailable.', 409)
  const [{ paid }] = await q(
    'select coalesce(sum(amount),0)::int paid from payments where invoice_id=$1',
    b.id,
  )
  if (op === 'voidInvoice') {
    check(!paid, 'Paid invoices cannot be voided.', 409)
    await q('update invoices set voided_at=now() where id=$1', b.id)
    await log(b.id)
    return
  }
  check(
    ['Cash', 'UPI', 'Card', 'Transfer'].includes(b.method) &&
      typeof b.reference === 'string' &&
      b.reference.length <= 80,
  )
  check(b.amount <= invoice.amount - paid, 'Amount exceeds the remaining balance.', 409)
  const [receipt] = await q(
    'insert into payments(request_id,invoice_id,amount,method,reference,created_by) values($1,$2,$3,$4,$5,$6) on conflict(request_id) do nothing returning id',
    b.request,
    b.id,
    b.amount,
    b.method,
    b.reference.trim(),
    a.id,
  )
  check(receipt, 'Payment already recorded.', 409)
  await log(b.id, null, { receipt: receipt.id, amount: b.amount, method: b.method })
  return receipt
}

export async function ledger(q, a, params) {
  const page = Math.max(0, Math.min(1000000, parseInt(params.page, 10) || 0))
  const owner = a.role === 'admin'
  const invoices = await q(
    `select i.id,i.member_name,i.member_code,i.gym_name,i.description,i.amount,i.issued_at,i.due_on,i.voided_at,
    coalesce(p.paid,0)::int paid,coalesce(p.receipts,'[]') receipts
    from invoices i left join lateral (select sum(amount) paid,json_agg(json_build_object('id',id::text,'method',method,'amount',amount,'reference',reference,'date',paid_at) order by id) receipts from payments where invoice_id=i.id) p on true
    where ($1::uuid is null or i.member_id=$1) and (not $2 or (i.voided_at is null and i.amount>coalesce(p.paid,0)))
    and ($3='' or i.member_name ilike '%'||$3||'%' or i.member_code ilike '%'||$3||'%' or i.id::text=$3)
    order by i.id desc limit 26 offset $4`,
    owner ? null : a.id,
    params.due === '1',
    String(params.search || '')
      .trim()
      .slice(0, 100),
    page * 25,
  )
  return { invoices: invoices.slice(0, 25), more: invoices.length > 25 }
}

export async function metrics(q) {
  const [summary] =
    await q(`with previous as (select distinct member_id from attendance where gym_date between current_date-59 and current_date-30),
    recent as (select distinct member_id from attendance where gym_date between current_date-29 and current_date)
    select (select count(*) from previous)::int cohort,
    (select count(*) from previous join recent using(member_id))::int retained,
    (select coalesce(sum(amount),0) from payments where paid_at>=date_trunc('month',now())) collected,
    (select coalesce(sum(amount),0) from invoices where voided_at is null)-(select coalesce(sum(amount),0) from payments) outstanding,
    (select count(*) from attendance where gym_date=current_date and checked_out_at is null)::int occupancy`)
  const months =
    await q(`select to_char(m,'Mon YYYY') label,coalesce(sum(p.amount),0) total from generate_series(date_trunc('month',now())-interval '5 months', date_trunc('month',now()), interval '1 month') m
     left join payments p on p.paid_at>=m and p.paid_at<m+interval '1 month' group by m order by m`)
  const inside = await q(
    `select t.id,a.name,a.code,t.checked_in_at from attendance t join accounts a on a.id=t.member_id where gym_date=current_date and checked_out_at is null order by checked_in_at`,
  )
  return { ...summary, months, inside, occupancy: inside.length }
}
