import { query } from '../database.mjs'
import { check, digest, secret } from '../security.mjs'
import { distance } from './attendance.mjs'
export async function activePoster() {
  const [qr] = await query(
    'select payload,name from qr_codes cross join gym_settings where revoked_at is null',
  )
  check(qr, 'QR inactive')
  return qr
}
export async function configure({ q, b, op, id, log, g }) {
  if (op === 'settings') {
    const presets = {
      '#C5F529': ['Athletic Lime', '#141719'], '#DC2626': ['Red', '#FFFFFF'],
      '#2563EB': ['Blue', '#FFFFFF'], '#EA580C': ['Orange', '#FFFFFF'],
      '#16A34A': ['Emerald', '#FFFFFF'], '#0D9488': ['Teal', '#FFFFFF'],
      '#7C3AED': ['Violet', '#FFFFFF'], '#DB2777': ['Magenta', '#FFFFFF'],
      '#CA8A04': ['Gold', '#141719'],
    }
    const color = String(b.brand_color || g.brand_color || '#C5F529').toUpperCase()
    const preset = presets[color]
    check(
      b.name?.trim() &&
        ((!b.lat && !b.lon) ||
          (b.lat !== '' && b.lon !== '' && Math.abs(+b.lat) <= 90 && Math.abs(+b.lon) <= 180)) &&
        +b.accuracy >= 1 &&
        +b.accuracy <= 500 &&
        Number.isFinite(+b.radius) && +b.radius >= 10 && +b.radius <= 2000 &&
        /^\d{1,3}(,\d{1,3})*$/.test(b.reminders),
    )
    check(preset && (!b.brand_on_color || b.brand_on_color.toUpperCase() === preset[1]), 'Invalid brand theme')
    const [after] = await q(
      'update gym_settings set name=$1,address=$2,contact=$3,latitude=$4,longitude=$5,radius_m=$6,accuracy=$7,reminders=$8,brand_color=$9,brand_on_color=$10,brand_name=$11 returning *',
      b.name,
      b.address,
      b.contact,
      b.lat || null,
      b.lon || null,
      b.radius,
      b.accuracy,
      b.reminders,
      color,
      preset[1],
      preset[0],
    )
    await log(null, g, after)
    return
  }
  if (op === 'test') return { message: Math.round(distance(g, b)) + ' m from saved location' }
  if (['replace', 'revoke', 'generate'].includes(op)) {
    await q('select id from gym_settings for update')
    if (op !== 'generate') await q('update qr_codes set revoked_at=now() where revoked_at is null')
    if (op !== 'revoke') {
      const code = secret()
      await q(
        'insert into qr_codes(id,payload_hash,payload) values(gen_random_uuid(),$1,$2)',
        digest(code),
        code,
      )
    }
    await log()
    return
  }
  if (op === 'plan') {
    check(
      b.name?.trim() &&
        Number.isInteger(+b.duration) &&
        +b.duration > 0 &&
        +b.duration <= 3650 &&
        Number.isFinite(+b.price) &&
        +b.price >= 0,
    )
    const [p] = await q(
      'insert into plans(id,name,duration_days,price_paise,months) values(coalesce($1,gen_random_uuid()),$2,$3,$4,$5) on conflict(id) do update set name=$2,duration_days=$3,price_paise=$4,months=$5,archived=false returning *',
      id,
      b.name,
      b.duration,
      Math.round(b.price * 100),
      b.unit === 'Months' ? b.duration : 0,
    )
    await log(p.id, null, p)
    return
  }
  if (op === 'export') {
    check(['CSV', 'PDF', 'XLSX'].includes(b.format))
    await log(null, null, { format: b.format, type: b.type })
    return
  }
}
