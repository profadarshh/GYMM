import { createElement, ScanLine } from 'lucide'
import { gym } from '../models/session.js'
let timer
export const $ = (s) => document.querySelector(s),
  root = $('#app'),
  dlg = $('dialog'),
  params = new URLSearchParams(location.search),
  role = params.get('portal') === 'admin' ? 'admin' : 'member'
const esc = (v = '') =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const icon = (i) => createElement(i).outerHTML,
  btn = (t, k, id = '', c = '') => {
    const label =
      { theme: 'Toggle theme', menu: 'Open menu', show: 'Toggle password visibility' }[k] ||
      (id === 'Notifications' ? 'Notifications' : '')
    return (
      '<button type="button" class="' +
      c +
      (label ? '" aria-label="' + esc(label) + '"' : '"') +
      ' data-k="' +
      k +
      '" data-id="' +
      esc(id) +
      '">' +
      t +
      '</button>'
    )
  },
  primary = (t, k, id) => btn(t, k, id, 'primary')
function field(n, t, v = '', type = 'text', optional = false) {
  return (
    '<label>' +
    t +
    (optional ? ' (optional)' : '') +
    '<span><input name="' +
    n +
    '" type="' +
    type +
    '" ' +
    (type === 'password'
      ? 'autocomplete="' +
        (['temp', 'current'].includes(n) || t === 'Password' ? 'current-password' : 'new-password') +
        '"'
      : type === 'number'
        ? 'step="any"'
        : '') +
    ' value="' +
    esc(v) +
    '" ' +
    (optional ? '' : 'required') +
    '>' +
    (type === 'password' ? btn('Show', 'show') : '') +
    '</span></label>'
  )
}
const select = (n, t, list, val) =>
  '<label>' +
  t +
  '<select name="' +
  n +
  '">' +
  list
    .map((x) => {
      let [id, label] = Array.isArray(x) ? x : [x, x]
      return (
        '<option value="' + esc(id) + '" ' + (id === val ? 'selected' : '') + '>' + esc(label) + '</option>'
      )
    })
    .join('') +
  '</select></label>'
const form = (op, fields, title = 'Save', id = '') =>
  '<form data-op="' +
  op +
  '" data-id="' +
  id +
  '">' +
  fields +
  '<small role="alert"></small><button class="primary">' +
  title +
  '</button></form>'
const panel = (title, html) => '<section><h2>' + title + '</h2>' + html + '</section>',
  line = (x, y) => '<div class="line"><div>' + x + '</div><div>' + y + '</div></div>',
  badge = (t) =>
    '<em class="' +
    (['Active', 'active'].includes(t) ? 'good' : '') +
    '">' +
    esc(t === t.toLowerCase() ? 'Account · ' + t : 'Plan · ' + t) +
    '</em>',
  empty = '<p>No records yet.</p>'
const brand = () => '<strong class="brand">' + icon(ScanLine) + '<span>' + esc(gym.name) + '</span></strong>'
function toast(t) {
  const el = $('output')
  ;(dlg.open ? dlg : document.body).append(el)
  el.textContent = t
  clearTimeout(timer)
  timer = setTimeout(() => (el.textContent = ''), 5000)
}
function modal(t, h) {
  document.body.append($('output'))
  dlg.innerHTML = line('<h2>' + esc(t) + '</h2>', btn('Close', 'close')) + h
  dlg.showModal()
}
const pw = (n, t) => field(n, t, '', 'password'),
  newPw = () => pw('password', 'New password · 10+ characters') + pw('confirmation', 'Confirm new password')
export {
  esc,
  icon,
  btn,
  primary,
  field,
  select,
  form,
  panel,
  line,
  badge,
  empty,
  brand,
  toast,
  modal,
  pw,
  newPw,
}
