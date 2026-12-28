import { data, admin, ui, person, date, stamp, filterMembers } from '../models/session.js'
import { $, esc, btn, line, badge, empty } from '../views/components.js'
export const visits = (rows) =>
  rows
    .map((v) =>
      line(
        admin ? esc(person(v.member_id).name) : date(v.gym_date),
        stamp(v.checked_in_at) + ' · ' + v.method + (admin ? btn('Correct', 'correct', v.id) : ''),
      ),
    )
    .join('') || empty
export function rows() {
  const input = $('#member-search')
  if (!input) return
  const term = input.value.trim().toLowerCase(),
    filter = $('[name=filter]').value,
    sort = $('[name=sort]').value
  const list = filterMembers(data.members, term, filter, sort)
  $('#rows').innerHTML =
    line(list.length + ' of ' + data.members.length + ' members', btn('Refresh', 'refresh')) +
    (list
      .slice(ui.offset, ui.offset + 25)
      .map((m) =>
        line(
          btn(esc(m.name), 'detail', m.id) + '<p>' + esc(m.code) + ' · ' + esc(m.email) + '</p>',
          esc(m.plan) + ' · ' + date(m.expires_on) + '<br>' + badge(m.status) + badge(m.validity),
        ),
      )
      .join('') || '<p>No matching members</p>') +
    (ui.offset ? btn('Previous', 'prev') : '') +
    (ui.offset + 25 < list.length ? btn('Next', 'next') : '')
}
export const historyFor = (id) =>
  data.history
    .filter((h) => h.member_id === id)
    .map((h) =>
      line(esc(h.plan_name) + ' · ' + esc(h.action), date(h.starts_on) + ' – ' + date(h.expires_on)),
    )
    .join('')
