import { data, gym, account, ui, applyState } from '../models/session.js'
import { api } from '../models/api.js'
import { $, dlg, params, role, toast, esc, modal, btn } from '../views/components.js'
import { updateInbox } from '../views/notifications.js'
import { render, layout } from '../views/pages.js'
let checking = false
let advertisementSequenceStarted = false
export async function refreshInbox() {
  if (checking || document.hidden || !account || !$('header')) return
  checking = true
  const state = data
  try {
    const result = await api('notifications')
    if (data !== state) return
    if (result.account !== account.id) return location.reload()
    if (JSON.stringify(data.notes) === JSON.stringify(result.notes)) return
    const fresh = result.notes.some((n) => !n.read_at && !data.notes.some((old) => old.id === n.id))
    data.notes = result.notes
    updateInbox()
    if (fresh && !dlg.open && ui.page !== 'Notifications') toast('New notification · Open the bell to read')
  } catch {
    /* Retry on the next refresh. */
  } finally {
    checking = false
  }
}
setInterval(refreshInbox, 20000)
document.addEventListener('visibilitychange', refreshInbox)
async function load() {
  applyState(await api('state' + ui.range))
  document.title = gym.name
  if (role !== account.role) {
    location.replace('/?portal=' + account.role + (params.has('inbox') ? '&inbox=1' : ''))
    return
  }
  if (params.has('inbox')) {
    ui.page = 'Notifications'
    params.delete('inbox')
    history.replaceState(null, '', '/?portal=' + role)
  }
  layout()
  render()
  showAdvertisementPopup()
}
function showAdvertisementPopup(force = false) {
  if ((!force && advertisementSequenceStarted) || !data?.ads?.length || account?.role !== 'member' || dlg.open) return
  const seen = JSON.parse(sessionStorage.getItem('muscle-factory-seen-ads') || '[]')
  const ad = data.ads.find((item) => !seen.includes(item.id))
  if (!ad) return
  advertisementSequenceStarted = true
  modal(
    'Gym update',
    '<div class="ad-popup"><span class="ad-mark">' + esc((gym.name || 'GYM').slice(0, 2).toUpperCase()) + '</span><span class="eyebrow">' + esc(gym.name || 'Your gym') + '</span><h2>' + esc(ad.title) + '</h2><p>' + esc(ad.body) + '</p></div><div class="actions preview-actions">' + btn('Got it', 'dismissAd', ad.id, 'primary') + '</div>',
  )
}
function markAdvertisementSeen(id) {
  const seen = JSON.parse(sessionStorage.getItem('muscle-factory-seen-ads') || '[]')
  if (!seen.includes(id)) sessionStorage.setItem('muscle-factory-seen-ads', JSON.stringify([...seen, id]))
}
export { load, showAdvertisementPopup, markAdvertisementSeen }
