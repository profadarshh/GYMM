import { data, gym, account, ui, applyState } from '../models/session.js'
import { api } from '../models/api.js'
import { $, dlg, params, role, toast } from '../views/components.js'
import { updateInbox } from '../views/notifications.js'
import { render, layout } from '../views/pages.js'
let checking = false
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
}
export { load }
