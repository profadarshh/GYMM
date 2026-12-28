import { Bell } from 'lucide'
import { data, ui, stamp } from '../models/session.js'
import { $, esc, icon, btn, line } from '../views/components.js'
function bell() {
  const count = data.notes.filter((n) => !n.read_at).length
  return icon(Bell) + (count ? '<span class="count">' + count + '</span>' : '')
}
function pushPanel() {
  const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window
  const status = !data.firebase
    ? 'Off for this gym'
    : !supported
      ? 'Unavailable in this browser'
      : Notification.permission === 'denied'
        ? 'Blocked in browser settings'
        : data.deviceEnabled
          ? 'On for this session'
          : 'Off on this device'
  return (
    '<div class="push-info">' +
    line(
      '<b>Push notifications</b><p>' + status + ' · In-app updates stay on</p>',
      data.firebase && supported ? btn(data.deviceEnabled ? 'Turn off' : 'Enable push', 'push') : '',
    ) +
    '</div>'
  )
}
function inboxView() {
  const unread = data.notes.filter((n) => !n.read_at),
    list = ui.unreadOnly ? unread : data.notes
  const filters =
    btn('All', 'filterNotes', 'all', ui.unreadOnly ? '' : 'selected') +
    btn('Unread (' + unread.length + ')', 'filterNotes', 'unread', ui.unreadOnly ? 'selected' : '')
  return (
    '<div class="actions">' +
    filters +
    (unread.length ? btn('Mark all read', 'read') : '') +
    '</div>' +
    (list
      .map(
        (n) =>
          '<div class="notice ' +
          (n.read_at ? '' : 'fresh') +
          '"><div><b>' +
          esc(n.title) +
          '</b><p>' +
          esc(n.body) +
          '</p><small>' +
          stamp(n.created_at) +
          (n.read_at ? '' : ' · Unread') +
          '</small></div>' +
          (n.read_at ? '' : btn('Mark read', 'read', n.id)) +
          '</div>',
      )
      .join('') ||
      '<p>' + (ui.unreadOnly ? 'You’re all caught up.' : 'Your updates will appear here.') + '</p>')
  )
}
function preview() {
  const n = data.notes.find((n) => !n.read_at)
  return n
    ? '<section class="latest">' +
        line(
          '<div class="caption">Latest unread</div><b>' + esc(n.title) + '</b><p>' + esc(n.body) + '</p>',
          btn('View inbox', 'nav', 'Notifications'),
        ) +
        '</section>'
    : ''
}
function updateInbox() {
  const trigger = $('header [data-id=Notifications]')
  if (!trigger) return
  trigger.innerHTML = bell()
  trigger.setAttribute(
    'aria-label',
    'Notifications, ' + data.notes.filter((n) => !n.read_at).length + ' unread',
  )
  if ($('#inbox')) $('#inbox').innerHTML = inboxView()
  if ($('#latest')) $('#latest').innerHTML = preview()
}
export { bell, updateInbox, pushPanel, preview, inboxView }
