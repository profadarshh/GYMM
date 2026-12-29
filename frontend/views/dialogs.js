import { data, gym, options, date } from '../models/session.js'
import { $, esc, btn, field, select, form, badge, modal, pw, newPw } from '../views/components.js'
import { visits, historyFor } from '../views/roster.js'
export function openForm(k, id, el, m) {
  const reason = field('reason', 'Reason')
  if (k === 'forgot')
    return modal(
      'Recover account',
      form('auth/forgot', field('email', 'Registered email', '', 'email'), 'Send reset link'),
    )
  if (k === 'password') return modal('Change password', form(k, pw('current', 'Current password') + newPw()))
  if (k === 'detail')
    return modal(
      m.name,
      '<p>' +
        esc(m.code) +
        ' · ' +
        esc(m.email) +
        ' · ' +
        esc(m.phone) +
        '</p>' +
        badge(m.status) +
        badge(m.validity) +
        '<p>' +
        esc(m.notes) +
        '</p><div class="actions">' +
        [
          ['Edit', 'edit'],
          ['Renew', 'renew'],
          ['Extend', 'extend'],
          ['Change plan', 'assign'],
          ['Check in', 'manual'],
          ['Account status', 'status'],
          ['Message', 'announce'],
          [m.status === 'pending' ? 'Resend invitation' : 'Send password reset', 'invite'],
        ]
          .map(([t, a]) => btn(t, a, id))
          .join('') +
        '</div><h2>Membership history</h2>' +
        historyFor(id) +
        '<h2>Recent visits</h2>' +
        visits(data.visits.filter((v) => v.member_id === id)),
    )
  if (['edit', 'create', 'renew', 'extend', 'assign'].includes(k)) {
    let f = ''
    if (['edit', 'create'].includes(k))
      f =
        field('name', 'Full name', m.name) +
        field('email', 'Email', m.email, 'email') +
        field('phone', 'Phone', m.phone, 'tel') +
        field('notes', 'Private notes', m.notes, 'text', true)
    if (k !== 'edit') {
      const plans = data.plans
        .filter((p) => !p.archived)
        .map((p) => [p.id, p.name + ' · ₹' + p.price_paise / 100])
      if (!plans.length) return modal('Set up a plan first', btn('Create plan', 'plan'))
      f +=
        select('plan', 'Membership plan', plans, m.plan_id) +
        (['renew', 'extend'].includes(k) && m.expires_on >= gym.today
          ? '<p>Added to current expiry · ' + date(m.expires_on) + '</p>'
          : field('start', 'Start date', gym.today, 'date')) +
        field('expiry', 'Override expiry', '', 'date', true)
    }
    if (k === 'create')
      f +=
        '<p>' +
        (data.mail.transport === 'brevo'
          ? 'Brevo will email the temporary password and setup link to this address.' +
            (data.mail.lan
              ? ' <b>Requires gym Wi-Fi and a trusted test device.</b>'
              : data.mail.origin.startsWith('http://127.') || data.mail.origin.startsWith('http://localhost')
                ? ' <b>The setup link works only on the host computer.</b>'
                : '')
          : 'Test email goes to Mailpit.') +
        '</p>'
    modal(el.textContent, form(k, f, k === 'create' ? 'Create and send invitation' : 'Save', id))
    if (k === 'edit') $('dialog [name=email]').readOnly = true
    return
  }
  if (k === 'status')
    return modal(
      m.name,
      form(
        k,
        select('status', 'Change status to', ['active', 'suspended', 'deactivated', 'archived'], m.status) +
          reason,
        'Update status',
        id,
      ),
    )
  if (k === 'plan') {
    const p = data.plans.find((x) => x.id === id) || {}
    return modal(
      'Membership plan',
      form(
        k,
        field('name', 'Name', p.name) +
          field('price', 'Price (₹)', p.price_paise / 100 || 0, 'number') +
          field('duration', 'Duration', p.months || p.duration_days || 1, 'number') +
          select('unit', 'Unit', ['Months', 'Days'], p.duration_days && !p.months ? 'Days' : 'Months'),
        'Save and enable',
        id,
      ),
    )
  }
  if (k === 'manual' || k === 'correct')
    return modal(
      el.textContent,
      form(
        k,
        (k === 'correct'
          ? field('time', 'Time (IST)', '', 'time')
          : id
            ? esc(m.name)
            : select('id', 'Member', options().slice(1))) + reason,
        'Confirm',
        id,
      ),
    )
  if (k === 'announce' && id && m.status !== 'active') throw Error('Activate this account before messaging.')
  if (k === 'ad')
    return modal(
      'New advertisement',
      form(
        k,
        field('title', 'Headline') +
          field('body', 'Message') +
          select('target', 'Audience', [['', 'All active members'], ...data.members.filter((a) => a.status === 'active').map((a) => [a.id, a.name + ' · ' + a.code])]) +
          field('batch_size', 'Delivery chunk size', 50, 'number') +
          field('ends_at', 'End date', '', 'datetime-local', true),
        'Publish advertisement',
      ),
    )
  if (k === 'editAnnouncement') {
    const campaign = data.campaigns.find((x) => x.id === id) || {}
    return modal(
      'Edit announcement',
      form(
        k,
        field('title', 'Subject', campaign.title) +
          field('body', 'Message', campaign.body) +
          field('due', 'Schedule (IST)', campaign.due ? campaign.due.slice(0, 16) : '', 'datetime-local', true),
        'Save changes',
        id,
      ),
    )
  }
  if (k === 'announce')
    return modal(
      'Announcement',
      form(
        k,
        select(
          'id',
          'Audience',
          [
            ['', 'All active members'],
            ...data.members.filter((a) => a.status === 'active').map((a) => [a.id, a.name + ' · ' + a.code]),
          ],
          id,
        ) +
          field('title', 'Subject') +
          field('body', 'Message') +
          field('due', 'Schedule (IST)', '', 'datetime-local', true),
        'Preview',
      ),
    )
}
