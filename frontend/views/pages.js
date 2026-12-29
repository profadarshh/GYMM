import {
  House,
  Users,
  CalendarCheck,
  CreditCard,
  QrCode,
  ChartColumn,
  Bell,
  History,
  Settings,
  User,
  LogOut,
  Moon,
  Menu,
  ScanLine,
} from 'lucide'
import {
  data,
  gym,
  account,
  brandPresets,
  member,
  admin,
  ui,
  person,
  eligible,
  date,
  time,
  stamp,
  shift,
} from '../models/session.js'
import {
  $,
  root,
  esc,
  icon,
  btn,
  primary,
  field,
  select,
  form,
  panel,
  line,
  empty,
  brand,
} from '../views/components.js'
import { visits, rows } from '../views/roster.js'
import { bell, updateInbox, pushPanel, preview, inboxView } from '../views/notifications.js'
import { reportUI, makeReport } from '../views/reports.js'
const routes = {
  Home: House,
  Members: Users,
  Attendance: CalendarCheck,
  Plans: CreditCard,
  'QR code': QrCode,
  Reports: ChartColumn,
  Notifications: Bell,
  Activity: History,
  Settings,
  Profile: User,
  Membership: CreditCard,
  Scan: ScanLine,
}
export function layout() {
  const groups = admin
    ? [
        ['Overview', ['Home']],
        ['Operations', ['Members', 'Attendance', 'Plans', 'QR code', 'Reports']],
        ['Communication', ['Notifications', 'Activity']],
        ['Configuration', ['Settings', 'Profile']],
      ]
    : [['Your space', ['Home', 'Attendance', 'Scan', 'Membership', 'Profile']]]
  root.innerHTML =
    '<div class="' +
    (admin ? 'owner' : 'member') +
    '"><nav aria-label="Main navigation">' +
    brand() +
    groups
      .map(
        ([label, items]) =>
          '<div class="nav-group"><span class="nav-group-label">' +
          label +
          '</span>' +
          items.map((n) => btn(icon(routes[n]) + '<span>' + n + '</span>', 'nav', n)).join('') +
          '</div>',
      )
      .join('') +
    '</nav><main><header>' +
    (admin ? btn(icon(Menu), 'menu') : brand()) +
    '<div class="header-context"><span class="eyebrow">' + (admin ? 'GYM OPERATIONS' : 'YOUR TRAINING SPACE') + '</span></div><div>' +
    btn(icon(Moon), 'theme') +
    btn(bell(), 'nav', 'Notifications') +
    btn(esc(account.name), 'nav', 'Profile') +
    '</div></header><article></article></main></div>'
}
export function render() {
  document
    .querySelectorAll('nav button')
    .forEach((b) => b.classList.toggle('selected', b.dataset.id === ui.page))
  const t = gym.today,
    V = data.visits,
    R = data.members,
    gymEyebrow = esc((gym.name || 'Your gym').toUpperCase())
  const descriptions = { Members: 'Your community, all in one place.', Attendance: 'Every visit is a step forward.', Plans: 'Memberships built around your members.', Reports: 'A clear view of your gym.', Notifications: 'Stay connected with your community.', Activity: 'A record of what changed.', Settings: 'The details that make this your gym.', Profile: 'Your account. Your preferences.', Membership: 'Everything you need for your next session.' }
  let h = '<div class="page-heading"><p class="eyebrow">' + gymEyebrow + (admin ? ' / OPERATIONS' : ' / MEMBERS') + '</p><h1>' + ui.page + '</h1><p>' + (descriptions[ui.page] || '') + '</p></div>'
  if (ui.page === 'Home') {
    const today = V.filter((v) => v.gym_date === t),
      soon = R.filter((m) => m.validity === 'Expiring soon').sort((a, b) =>
        a.expires_on.localeCompare(b.expires_on),
      )
    h = '<p>' + (admin ? '' : 'Welcome back · ') + date(t) + '</p><h1>' + esc(account.name) + '</h1>'
    if (admin)
      h +=
        '<div class="dashboard-intro"><div><p class="eyebrow">THE DAILY OVERVIEW</p><h2>A stronger community.<br>One day at a time.</h2><p>Members, visits and renewals — everything in view.</p></div><span class="intro-emblem" aria-hidden="true">MF</span></div><div class="actions">' +
        primary('Add member', 'create') +
        btn('Mark attendance', 'manual') +
        btn('Renew membership', 'nav', 'Members') +
        btn('View QR', 'nav', 'QR code') +
        '</div><div class="stats">' +
        [
          ['Total members', R.length],
          ['Current memberships', R.filter((m) => ['Active', 'Expiring soon'].includes(m.validity)).length],
          ['Check-ins today', today.length],
          ['Expiring in 30 days', soon.length],
        ]
          .map(([k, v]) => panel(k, '<b>' + v + '</b>'))
          .join('') +
        '</div><div class="dashboard-panels">' +
        panel(
          'Upcoming renewals',
          soon
            .slice(0, 6)
            .map((m) => line(btn(esc(m.name), 'detail', m.id), date(m.expires_on)))
            .join('') || empty,
        ) +
        panel(
          'Memberships',
          line('Expired', R.filter((m) => m.validity === 'Expired').length) +
            line('New this month', R.filter((m) => date(m.created_at).slice(3) === date(t).slice(3)).length) +
            data.plans.map((p) => line(esc(p.name), R.filter((m) => m.plan_id === p.id).length)).join(''),
        ) +
        '</div>'
    else
      h +=
        panel(
          today.length
            ? 'Checked in · ' + time(today[0].checked_in_at)
            : eligible()
              ? 'Ready to train?'
              : 'Membership ' + member.validity.toLowerCase(),
          today.length
            ? ''
            : eligible()
              ? primary(icon(ScanLine) + ' Scan to Check In', 'scan')
              : 'Check your membership dates or contact reception.',
        ) +
        card() +
        panel('Visits this month', V.filter((v) => v.gym_date.startsWith(t.slice(0, 7))).length)
    h += '<div id="latest" aria-live="polite">' + preview() + '</div>'
    h += panel('Recent attendance', visits(V.slice(0, 6)))
  }
  if (ui.page === 'Members')
    h +=
      '<div class="actions"><input aria-label="Search members" type="search" id="member-search" placeholder="Name, phone, email or ID">' +
      select('filter', 'Filter', [
        'All',
        'active',
        'pending',
        'suspended',
        'deactivated',
        'archived',
        'Active',
        'Upcoming',
        'Expired',
        'Expiring soon',
      ]) +
      select('sort', 'Sort', ['Newest', 'Name', 'Expiry']) +
      btn('Clear', 'clear') +
      primary('Add member', 'create') +
      '</div><section id="rows"></section>'
  if (ui.page === 'Membership')
    h +=
      card() +
      data.history.map((m) => line(esc(m.plan_name), date(m.starts_on) + ' – ' + date(m.expires_on))).join('')
  if (ui.page === 'Plans')
    h +=
      primary('New plan', 'plan') +
      data.plans
        .map((p) =>
          panel(
            esc(p.name),
            line(
              (p.months ? p.months + ' months' : p.duration_days + ' days') + ' · ₹' + p.price_paise / 100,
              btn(p.archived ? 'Review & enable' : 'Edit', 'plan', p.id),
            ),
          ),
        )
        .join('')
  if (ui.page === 'Profile')
    h +=
      panel(
        esc(account.name),
        line(esc(account.email), admin ? 'Gym Owner' : esc(member.code)) +
          esc(account.phone || '') +
          '<p>' +
          esc(gym.address || '') +
          '</p><p>' +
          esc(gym.contact) +
          '</p>' +
          btn('Change password', 'password') +
          btn('Theme', 'theme') +
          btn(icon(LogOut) + ' Log out', 'logout'),
      ) +
      '<h2 class="settings-subhead">Notification settings</h2>' + pushPanel() +
      btn(icon(Bell) + ' Notifications', 'nav', 'Notifications')
  if (ui.page === 'Notifications') {
    h +=
      (admin ? primary('New announcement', 'announce') + btn('New advertisement', 'ad') : '') +
      '' +
      '<section id="inbox" aria-live="polite">' +
      inboxView() +
      '</section>'
    if (admin)
      h +=
        panel(
          'Announcements',
          data.campaigns.map((c) => line(esc(c.title), (c.sent ? 'Published · ' : 'Draft · ') + btn('Edit', 'editAnnouncement', c.id) + btn('Delete', 'deleteAnnouncement', c.id))).join('') ||
            empty,
        ) +
        panel(
          'Advertisements · max 3 active',
          data.advertisements.map((a) => line(esc(a.title), (a.active ? 'Live ' : 'Archived ') + btn(a.active ? 'Archive' : 'Archived', 'archiveAd', a.id))).join('') || empty,
        ) +
        panel(
          'Delivery history',
          data.jobs
            .map((j) =>
              line(
                esc(j.title) +
                  ' · ' +
                  j.channel +
                  '<p>' +
                  esc(person(j.target).email || account.email) +
                  '</p>',
                esc(j.status) + (j.status === 'Failed' ? btn('Retry', 'retry', j.id) : ''),
              ),
            )
            .join('') || empty,
        )
  }
  if (ui.page === 'Activity')
    h += data.logs
      .map((l) =>
        line(
          esc(l.actor) +
            ' · ' +
            esc(l.operation) +
            ' ' +
            esc(person(l.target_id).code || '') +
            ' ' +
            esc(l.reason),
          stamp(l.created_at),
        ),
      )
      .join('')
  if (ui.page === 'Settings')
    h += panel(
      gym.lanFallback
        ? 'Wi-Fi test mode · GPS skipped on the local HTTPS portal'
        : gym.latitude == null
          ? 'Location not configured'
          : 'Location configured',
      form(
        'settings',
        '<div class="appearance-panel"><div class="appearance-heading"><div><span class="eyebrow">DESIGN SYSTEM</span><h2>Appearance &amp; Branding</h2><p>The Muscle Factory green and white brand is shared across both portals. Day and night mode remain personal to each user.</p></div><span class="theme-chip">' + esc(gym.brand_name || 'Green &amp; White') + '</span></div>' +
          '<div class="brand-presets" role="group" aria-label="Global brand theme">' +
          brandPresets.map((p) => '<button type="button" class="brand-preset' + (p[1].toLowerCase() === String(gym.brand_color || '').toLowerCase() ? ' selected' : '') + '" data-k="brandPreset" data-id="' + esc(p[1]) + '" data-brand-on="' + esc(p[2]) + '" data-brand-name="' + esc(p[0]) + '"><span class="brand-swatch" style="background:' + p[1] + ';color:' + p[2] + '">Aa</span><span>' + esc(p[0]) + '</span></button>').join('') +
          '</div><input type="hidden" name="brand_color" value="' + esc(gym.brand_color || brandPresets[0][1]) + '"><input type="hidden" name="brand_on_color" value="' + esc(gym.brand_on_color || brandPresets[0][2]) + '"><input type="hidden" name="brand_name" value="' + esc(gym.brand_name || brandPresets[0][0]) + '">' +
          '<div class="brand-previews"><div class="brand-preview" data-brand-preview="light"><span class="preview-label">Light preview</span><strong>' + esc(gym.name) + '</strong><button type="button" class="preview-button">Primary action</button></div><div class="brand-preview dark-preview" data-brand-preview="dark"><span class="preview-label">Dark preview</span><strong>' + esc(gym.name) + '</strong><button type="button" class="preview-button">Primary action</button></div></div>' +
          '<div class="appearance-actions">' + btn('Apply global theme', 'brandApply', '', 'primary') + '<small>Owner-only · preserves each user’s light/dark preference</small></div></div>' +
          '<h3 class="settings-subhead">Gym identity</h3>' +
          field('name', 'Gym name', gym.name) +
          field('contact', 'Contact email', gym.contact, 'email', true) +
          field('address', 'Address', gym.address, 'text', true) +
          '<div class="location-choice"><p>Choose the gym entrance on the map, then set the area where members can check in.</p>' + btn('Choose location on map', 'map') + '</div><details class="location-coordinates"><summary>Advanced: coordinates</summary>' + field('lat', 'Latitude', gym.latitude, 'number', true) +
          field('lon', 'Longitude', gym.longitude, 'number', true) +
          '</details>' +
          btn('Test saved location', 'test') +
          field('radius', 'Allowed check-in distance (metres)', gym.radius_m, 'number') +
          field('accuracy', 'Maximum GPS error (metres)', gym.accuracy, 'number') +
          '<p class="field-help">GPS error is the uncertainty reported by the phone. Less accurate readings are rejected.</p>' +
          field('reminders', 'Membership reminder schedule (days before end date)', gym.reminders) +
          '<p class="field-help">Separate days with commas. Example: 7,3,1,0 sends reminders 7 days, 3 days and 1 day before membership ends, plus on the end date. This does not change membership duration.</p>',
      ),
    )
  if (ui.page === 'QR code')
    h += panel(
      gym.lanFallback
        ? 'Wi-Fi test mode · GPS skipped on the local HTTPS portal'
        : gym.latitude == null
          ? 'Location required'
          : gym.radius_m + ' m radius',
      data.qr
        ? '<div class="poster">' +
            brand() +
            '<h2>Scan to check in</h2>' +
            data.svg +
            'Open the app · Tap Scan · Scan this code</div>' +
            line(
              'Active since ' + date(data.qr.created_at),
              ['png', 'svg', 'pdf']
                .map(
                  (f) =>
                    '<a href="/api/qr/' + f + '">' + (f === 'pdf' ? 'PDF poster' : f.toUpperCase()) + '</a>',
                )
                .join(' '),
            ) +
            btn('Print', 'print') +
            btn('Replace', 'replace') +
            btn('Revoke', 'revoke')
        : primary('Generate QR', 'generate'),
    )
  if (['Attendance', 'Reports'].includes(ui.page))
    h +=
      field('month', 'Month', ui.range.slice(6, 13) || t.slice(0, 7), 'month') +
      (admin ? btn('Manual check-in', 'manual') : '') +
      (ui.page === 'Reports' ? reportUI() : calendar())
  $('article').dataset.page = ui.page
  $('article').innerHTML = h
  document.querySelectorAll('.intro-emblem').forEach((el) => (el.textContent = (gym.name || 'GYM').slice(0, 2).toUpperCase()))
  document.querySelectorAll('.dashboard-intro .eyebrow').forEach((el) => (el.textContent = (gym.name || 'YOUR GYM').toUpperCase() + ' · DAILY OVERVIEW'))
  updateInbox()
  if (ui.page === 'Members') rows()
  if (ui.page === 'Reports') makeReport()
}
function card() {
  return (
    '<section class="card">' +
    brand() +
    '<h2>' +
    esc(member.name) +
    ' · ' +
    esc(member.code) +
    '</h2>' +
    line(esc(member.plan), member.validity) +
    line(
      date(member.starts_on) + ' – ' + date(member.expires_on),
      Math.max(0, (Date.parse(member.expires_on) - Date.parse(gym.today)) / 86400000) + ' days left',
    ) +
    (gym.contact
      ? '<a href="mailto:' + esc(gym.contact) + '">Contact gym to renew</a>'
      : 'Contact reception to renew') +
    '</section>'
  )
}
function calendar() {
  const month = ui.range.slice(6, 13) || gym.today.slice(0, 7),
    start = month + '-01',
    vs = data.visits.filter((v) => v.gym_date.startsWith(month))
  return (
    panel(
      vs.length +
        ' visits · ' +
        vs.filter((v) => v.gym_date >= shift(gym.today, -6)).length +
        ' in the last week',
      '<div class="calendar">Sun Mon Tue Wed Thu Fri Sat'.replace(
        /Sun Mon Tue Wed Thu Fri Sat/,
        'SMTWTFS'
          .split('')
          .map((d) => '<span>' + d + '</span>')
          .join(''),
      ) +
        '<span></span>'.repeat(new Date(start).getUTCDay()) +
        Array.from({ length: 31 }, (_, i) => shift(start, i))
          .filter((d) => d.startsWith(month))
          .map(
            (d) =>
              '<span class="' +
              (vs.some((v) => v.gym_date === d) ? 'selected' : '') +
              '">' +
              Number(d.slice(-2)) +
              '</span>',
          )
          .join('') +
        '</div>',
    ) + visits(vs)
  )
}
