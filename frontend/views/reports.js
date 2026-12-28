import { data, gym, ui, person, options, date, stamp, shift } from '../models/session.js'
import { $, esc, btn, field, select, form, line } from '../views/components.js'
let report
function reportUI() {
  return (
    form(
      'range',
      field('from', 'From', ui.range.slice(6, 16) || gym.today.slice(0, 7) + '-01', 'date') +
        field('to', 'To', ui.range.split('to=')[1] || gym.today, 'date'),
      'Apply period',
    ) +
    select('report', 'Report', [
      'Attendance',
      'Manual',
      'Corrections',
      'Renewals',
      'Current',
      'Expired',
      'Expiring soon',
    ]) +
    select('target', 'Member', options()) +
    ['CSV', 'XLSX', 'PDF'].map((f) => btn(f, 'download', f)).join('') +
    '<section id="results"></section>'
  )
}
function makeReport() {
  const type = $('[name=report]').value,
    id = $('[name=target]').value,
    from = ui.range.slice(6, 16) || gym.today.slice(0, 7) + '-01',
    to = ui.range.split('to=')[1] || gym.today
  const match = (i) => !id || id === i,
    within = (d) => d >= from && d <= to,
    local = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' })
  let records = data.visits
    .filter((v) => match(v.member_id) && within(v.gym_date) && (type !== 'Manual' || v.method === 'manual'))
    .map((v) => [v.member_id, stamp(v.checked_in_at), v.method])
  if (type === 'Corrections')
    records = data.logs
      .filter(
        (l) => l.operation === 'correct' && match(l.after_data.member_id) && within(local(l.created_at)),
      )
      .map((l) => [l.after_data.member_id, stamp(l.created_at), l.reason])
  if (type === 'Renewals')
    records = data.history
      .filter(
        (m) => ['renew', 'extend'].includes(m.action) && match(m.member_id) && within(local(m.created_at)),
      )
      .map((m) => [m.member_id, date(m.created_at), m.plan_name])
  if (['Current', 'Expired', 'Expiring soon'].includes(type))
    records = data.members
      .filter(
        (m) =>
          match(m.id) &&
          (type === 'Current'
            ? m.starts_on <= to && m.expires_on >= to
            : type === 'Expired'
              ? m.expires_on < to
              : m.expires_on >= to && m.expires_on <= shift(to, 30)),
      )
      .map((m) => [m.id, date(m.expires_on), m.plan])
  report = [
    [gym.name, type, date(from) + ' – ' + date(to), stamp(new Date()) + ' IST'],
    ['ID', 'Member', 'When / expiry', 'Details'],
    ...records.map(([i, d, v]) => [person(i).code, person(i).name, d, v]),
    ['Total', records.length],
  ]
  $('#results').innerHTML = report
    .map((r) => line(esc(r.slice(0, 2).join(' · ')), esc(r.slice(2).join(' · '))))
    .join('')
}
export { report, reportUI, makeReport }
