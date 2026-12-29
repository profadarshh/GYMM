import { data, gym, account, ui, person, shift, applyState, setGym, signOut, applyBrandTheme } from './models/session.js'
import { api } from './models/api.js'
import { $, root, dlg, role, toast, esc, modal, btn } from './views/components.js'
import { login } from './views/auth.js'
import { rows } from './views/roster.js'
import { updateInbox } from './views/notifications.js'
import { makeReport } from './views/reports.js'
import { render } from './views/pages.js'
import { openForm } from './views/dialogs.js'
import { download } from './controllers/reports.js'
import { locationFix, scan } from './controllers/scanner.js'
import { refreshInbox, load, showAdvertisementPopup, markAdvertisementSeen } from './controllers/navigation.js'
let debounce, reg, pendingAnnouncement
document.oninput = (e) => {
  if (e.target.id === 'member-search') {
    ui.offset = 0
    clearTimeout(debounce)
    debounce = setTimeout(rows, 150)
  }
  if (e.target.form) {
    e.target.form.dataset.dirty = '1'
    e.target.form.querySelector('small').textContent = ''
  }
}
document.onchange = async (e) => {
  const n = e.target.name
  if (['filter', 'sort'].includes(n)) {
    ui.offset = 0
    rows()
  }
  if (['target', 'report'].includes(n) && $('#results')) makeReport()
  if (n === 'month' && e.target.value) {
    const from = e.target.value + '-01',
      to = shift(new Date(Date.parse(from) + 32 * 86400000).toISOString().slice(0, 7) + '-01', -1)
    ui.range = '?from=' + from + '&to=' + to
    await load()
  }
}
document.onkeydown = (e) => {
  if (e.key !== 'Escape') return
  const nav = document.querySelector('.owner nav.open')
  if (!nav) return
  nav.classList.remove('open')
  document.querySelector('[data-k="menu"]')?.focus()
}
window.addEventListener('focus', async () => {
  if (ui.page === 'Members' && !dlg.open && $('#member-search')) {
    try {
      applyState(await api('state'))
      rows()
    } catch (e) {
      toast(e.message)
    }
  }
})
document.onclick = async (e) => {
  const openNav = document.querySelector('.owner nav.open')
  if (openNav && !e.target.closest('.owner nav') && !e.target.closest('[data-k="menu"]')) {
    openNav.classList.remove('open')
    return
  }
  const el = e.target.closest('[data-k]')
  if (!el) return
  const { k, id } = el.dataset,
    m = data?.members.find((x) => x.id === id) || {}
  try {
    if (k === 'sendAnnouncement') {
      if (!pendingAnnouncement) return dlg.close()
      el.disabled = true
      await api('announce', pendingAnnouncement)
      pendingAnnouncement = null
      dlg.close()
      await load()
      return toast('Announcement queued')
    }
    if (k === 'dismissAd') {
      markAdvertisementSeen(id)
      dlg.close()
      setTimeout(() => showAdvertisementPopup(true), 80)
      return
    }
    if (k === 'deleteAnnouncement') {
      if (!confirm('Delete this announcement from every member inbox?')) return
      el.disabled = true
      await api('deleteAnnouncement', { id })
      await load()
      return toast('Announcement deleted')
    }
    if (k === 'reconnect') return boot()
    if (k === 'map') {
      const { openLocationMap } = await import('./controllers/location-map.js')
      return openLocationMap()
    }
    if (k === 'show') {
      const i = el.previousElementSibling
      i.type = i.type === 'password' ? 'text' : 'password'
      el.textContent = i.type === 'password' ? 'Show' : 'Hide'
      return
    }
    if (k === 'close') {
      if (!$('dialog form[data-dirty]') || confirm('Discard changes?')) dlg.close()
      return
    }
    if (k === 'menu') {
      const nav = document.querySelector('.owner nav')
      const opening = nav?.classList.toggle('open')
      el.setAttribute('aria-label', opening ? 'Close menu' : 'Open menu')
      if (opening) nav.querySelector('button')?.focus()
      return
    }
    if (k === 'theme') {
      localStorage.theme = document.documentElement.classList.toggle('dark') ? 'dark' : 'light'
      applyBrandTheme()
      return
    }
    if (k === 'brandPreset') {
      const form = el.closest('form')
      if (!form) return
      form.querySelector('[name=brand_color]').value = id
      form.querySelector('[name=brand_on_color]').value = el.dataset.brandOn
      form.querySelector('[name=brand_name]').value = el.dataset.brandName
      form.querySelectorAll('[data-k="brandPreset"]').forEach((button) => button.classList.toggle('selected', button === el))
      form.querySelectorAll('[data-brand-preview]').forEach((preview) => {
        preview.style.setProperty('--preview-brand', id)
        preview.style.setProperty('--preview-on', el.dataset.brandOn)
      })
      return
    }
    if (k === 'brandApply') {
      el.closest('form')?.requestSubmit()
      return
    }
    if (
      [
        'forgot',
        'password',
        'detail',
        'edit',
        'create',
        'renew',
        'extend',
        'assign',
        'status',
        'plan',
        'manual',
        'correct',
        'announce',
        'ad',
        'archiveAd',
        'editAnnouncement',
      ].includes(k)
    )
      return openForm(k, id, el, m)
    if (k === 'filterNotes') {
      ui.unreadOnly = id === 'unread'
      updateInbox()
      return
    }
    if (k === 'read') {
      el.disabled = true
      const state = data,
        notes = data.notes
      await api('read', { id })
      if (state === data) {
        for (const n of notes) if (!n.read_at && (!id || n.id === id)) n.read_at = new Date().toISOString()
        updateInbox()
        await refreshInbox()
      }
      return
    }
    if (k === 'nav' && id !== 'Scan') {
      if ($('article form[data-dirty]') && !confirm('Discard unsaved changes?')) return
      ui.unreadOnly = false
      ui.page = id
      ui.range = ''
      ui.offset = 0
      await load()
      window.scrollTo(0, 0)
      return
    }
    if (k === 'scan' || id === 'Scan') return scan(load)
    if (k === 'clear') {
      ui.offset = 0
      render()
      return $('#member-search').focus()
    }
    if (k === 'refresh') {
      applyState(await api('state'))
      ui.offset = 0
      return rows()
    }
    if (k === 'next' || k === 'prev') {
      ui.offset += k === 'next' ? 25 : -25
      return rows()
    }
    if (k === 'locate') {
      const p = await locationFix()
      $('[name=lat]').value = p.lat
      $('[name=lon]').value = p.lon
      return toast('Accuracy ±' + Math.round(p.accuracy) + ' m · Save to confirm')
    }
    if (k === 'test') return toast((await api(k, await locationFix())).message)
    if (k === 'print') return window.print()
    if (k === 'download') {
      if ($('form[data-op="range"][data-dirty]')) throw Error('Apply the dates before exporting.')
      return await download(id)
    }
    if (
      ['invite', 'replace', 'revoke'].includes(k) &&
      !confirm(el.textContent + '? Existing links or codes will stop working.')
    )
      return
    const b = { id }
    if (k === 'push' && !data.deviceEnabled) {
      if ((await Notification.requestPermission()) !== 'granted')
        throw Error('Allow notifications in browser settings.')
      const { initializeApp } = await import('firebase/app'),
        { getMessaging, getToken } = await import('firebase/messaging')
      b.token = await getToken(getMessaging(initializeApp(data.firebase)), {
        vapidKey: data.vapid,
        serviceWorkerRegistration: await navigator.serviceWorker.ready,
      })
      if (!b.token) throw Error('Could not register this device for notifications.')
    }
    el.disabled = true
    await api(k, b)
    dlg.close()
    if (k === 'logout') return location.replace('/?portal=' + account.role)
    await load()
    toast(k === 'invite' ? 'Email queued' : 'Saved')
  } catch (err) {
    toast(err.message)
  } finally {
    el.disabled = false
  }
}
document.onsubmit = async (e) => {
  e.preventDefault()
  const f = e.target,
    { op, id } = f.dataset,
    b = Object.fromEntries(new FormData(f)),
    submit = f.querySelector('.primary'),
    error = f.querySelector('small')
  if (submit.disabled) return
  error.textContent = ''
  submit.disabled = true
  try {
    if (id) b.id = id
    if ('confirmation' in b && b.confirmation !== b.password) throw Error('New passwords do not match.')
    if (op === 'auth/login') {
      b.role = role
      toast('')
    }
    if (op === 'auth/setup') b.token = location.hash.split('=')[1]
    if (op === 'range') {
      if (b.from > b.to) throw Error('Check dates')
      const type = $('[name=report]').value,
        target = $('[name=target]').value
      ui.range = '?' + new URLSearchParams(b)
      await load()
      $('[name=report]').value = type
      $('[name=target]').value = target
      makeReport()
      return
    }
    if (op === 'announce') {
      pendingAnnouncement = b
      const audience = person(b.id).name || 'All active members'
      modal(
        'Review announcement',
        '<div class="announcement-preview"><span class="eyebrow">MUSCLE FACTORY · ' + esc(audience) + '</span><h2>' + esc(b.title) + '</h2><p>' + esc(b.body) + '</p><small>' + (b.due ? 'Scheduled for ' + esc(b.due) : 'Send now') + '</small></div><div class="actions preview-actions">' + btn('Cancel', 'close') + btn('Send announcement', 'sendAnnouncement', '', 'primary') + '</div>',
      )
      const previewBrand = $('.announcement-preview .eyebrow')
      if (previewBrand) previewBrand.textContent = (gym.name || 'Your gym') + ' · ' + audience
      return
    }
    if (
      op === 'announce' &&
      !confirm(
        (person(b.id).name || 'All members') + ' · ' + (b.due || 'Now') + '\n' + b.title + '\n' + b.body,
      )
    )
      return
    const result = await api(op, b)
    dlg.close()
    if (result.activation) {
      history.replaceState(null, '', '#activation=' + result.activation)
      return login()
    }
    if (op === 'auth/setup' || op === 'password') {
      const portal = result.role || account.role
      history.replaceState(null, '', '/?portal=' + portal)
      signOut()
      login()
      return toast('Password updated. Please sign in.')
    }
    if (op === 'auth/forgot') return toast('If the account is active, check your email.')
    if (op === 'create') {
      ui.page = 'Members'
      ui.offset = 0
    }
    await load()
    if (op !== 'auth/login') toast(op === 'create' ? 'Member created · Invitation queued' : 'Saved')
  } catch (err) {
    error.textContent = err.message
  } finally {
    submit.disabled = false
  }
}
document.documentElement.classList.toggle('dark', localStorage.theme === 'dark')
if ('serviceWorker' in navigator) reg = navigator.serviceWorker.register('/sw.js', { type: 'module' })
async function boot() {
  root.innerHTML = '<main class="startup" aria-busy="true"><div class="startup-mark">MF</div><p class="eyebrow">YOUR GYM</p><h1>Your next<br>stronger day.</h1><div class="startup-track" aria-hidden="true"></div><p role="status">Preparing your gym space…</p></main>'
  const slow = setTimeout(() => {
    const status = root.querySelector('.startup [role="status"]')
    if (status) status.textContent = 'Waking up your gym space. This may take a moment…'
  }, 7000)
  try {
    setGym(await api('health'))
    document.title = gym.name
    if (location.hash || !gym.signedIn) return login()
    try {
      await load()
    } catch (e) {
      login()
      if (e.message !== 'Sign in again') toast(e.message)
    }
  } catch {
    root.innerHTML = '<main class="startup"><div class="startup-mark">MF</div><p class="eyebrow">LET’S RECONNECT</p><h1>Your gym will<br>be right here.</h1><p>We could not connect. Check your connection and try again.</p><button class="primary" data-k="reconnect">Try again</button></main>'
  } finally {
    clearTimeout(slow)
  }
}
window.addEventListener('hashchange', () => {
  if (location.hash) login()
  else boot()
})
boot()
window.addEventListener('sessionexpired', () => {
  if (account) {
    dlg.close()
    signOut()
    login()
  }
})
