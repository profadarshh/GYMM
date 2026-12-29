import { Bell, BellRing, CheckCheck } from 'lucide'
import { data, gym, ui, stamp } from '../models/session.js'
import { $, esc, icon, btn, line } from '../views/components.js'
function bell() {
  const count = data.notes.filter((n) => !n.read_at).length
  return icon(Bell) + (count ? '<span class="count">' + count + '</span>' : '')
}
function pushPanel() {
  const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window
  const enabled = data.deviceEnabled && supported && Notification.permission === 'granted'
  const denied = supported && Notification.permission === 'denied'
  const status = !data.firebase
    ? 'Device alerts are not available yet. All gym updates are still saved in your inbox.'
    : !supported
      ? 'This browser does not support device alerts. You can still read every update here.'
      : denied
        ? 'Notifications are blocked. Open this site’s browser settings, allow notifications, then try again.'
        : enabled
          ? 'You’ll receive gym announcements and membership reminders on this device while signed in.'
          : 'Get gym announcements and membership reminders, even when you’re away from the app.'
  if (enabled)
    return '<div class="notification-status"><span class="notification-symbol" aria-hidden="true">' + icon(BellRing) + '</span><div><span class="eyebrow">DEVICE NOTIFICATIONS</span><strong>You’re in the loop</strong><small>Alerts are enabled on this device.</small></div>' + btn('Turn off', 'push') + '</div>'
  return (
    '<div class="notification-permission"><span class="notification-symbol" aria-hidden="true">' + icon(enabled ? BellRing : Bell) + '</span><div class="permission-copy"><span class="eyebrow">DEVICE NOTIFICATIONS</span><h2>' + (enabled ? 'You’re in the loop' : denied ? 'Allow notifications in your browser' : 'Never miss a gym update') + '</h2><p>' + status + '</p>' + (enabled ? '<span class="permission-status">● Notifications allowed</span>' : '') + '</div><div class="permission-action">' +
      (data.firebase && supported && !denied ? btn(enabled ? 'Turn off notifications' : 'Allow notifications', 'push', '', enabled ? '' : 'primary') : '') +
    '</div>' +
    '</div>'
  )
}
function advertisementRail() {
  return data.ads?.length
    ? '<section class="ad-rail" aria-label="Gym announcements"><span class="eyebrow">FROM ' + esc(gym.name || 'YOUR GYM') + '</span>' + data.ads.map((a) => '<article class="ad-card"><span class="ad-mark">' + esc((gym.name || 'GYM').slice(0, 2).toUpperCase()) + '</span><div><h3>' + esc(a.title) + '</h3><p>' + esc(a.body) + '</p></div></article>').join('') + '</section>'
    : ''
}
function inboxView() {
  const unread = data.notes.filter((n) => !n.read_at),
    list = ui.unreadOnly ? unread : data.notes
  const filters =
    btn('All', 'filterNotes', 'all', ui.unreadOnly ? '' : 'selected') +
    btn('Unread (' + unread.length + ')', 'filterNotes', 'unread', ui.unreadOnly ? 'selected' : '')
  return (
    '<div class="inbox-toolbar"><div class="inbox-tabs">' +
    filters +
    '</div>' + (unread.length ? btn(icon(CheckCheck) + 'Mark all as read', 'read') : '') +
    '</div>' +
    (list
      .map(
        (n) =>
          '<div class="notice ' +
          (n.read_at ? '' : 'fresh') +
          '"><span class="notice-icon" aria-hidden="true">' + icon(Bell) + '</span><div class="notice-copy"><span class="notice-category">GYM UPDATE' + (n.read_at ? '' : ' <span class="unread-dot" aria-label="Unread"></span>') + '</span><h3>' +
          esc(n.title) +
          '</h3><p>' +
          esc(n.body) +
          '</p><small>' +
          stamp(n.created_at) +
          (n.read_at ? ' · Read' : ' · Unread') +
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
export { bell, updateInbox, pushPanel, preview, inboxView, advertisementRail }
