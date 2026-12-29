export let data, gym, account, member, admin
export const ui = { page: 'Home', range: '', offset: 0, unreadOnly: false }
export const brandPresets = [
  ['Green & White', '#086347', '#FFFFFF', '#086347'],
]
export function applyBrandTheme() {
  if (typeof document === 'undefined' || !gym) return
  const preset = brandPresets.find((x) => x[1].toLowerCase() === String(gym.brand_color || '').toLowerCase())
  const root = document.documentElement
  const dark = root.classList.contains('dark')
  root.style.setProperty('--brand', gym.brand_color || '#086347')
  root.style.setProperty('--brand-on', gym.brand_on_color || '#FFFFFF')
  root.style.setProperty('--brand-text', dark ? '#9BE8C5' : preset?.[3] || gym.brand_color || '#086347')
  root.style.setProperty('--brand-name', gym.brand_name || preset?.[0] || 'Green & White')
}
export function setGym(value) {
  gym = value
  applyBrandTheme()
}
export function applyState(value) {
  data = value
  gym = data.gym
  account = data.a
  admin = account.role === 'admin'
  member = data.members[0]
  applyBrandTheme()
}
export function signOut() {
  account = data = member = null
  admin = false
  Object.assign(ui, { page: 'Home', range: '', offset: 0, unreadOnly: false })
}
export const person = (id) => data.members.find((m) => m.id === id) || {}
export const eligible = () =>
  member.status === 'active' && member.starts_on <= gym.today && member.expires_on >= gym.today
export const options = () => [
  ['', 'All members'],
  ...data.members.map((m) => [m.id, m.name + ' · ' + m.code]),
]
export const date = (v) =>
    v
      ? new Date(v).toLocaleDateString('en-GB', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '—',
  time = (v) =>
    new Date(v).toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }),
  stamp = (v) => date(v) + ' · ' + time(v),
  shift = (d, n) => new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10)
export function filterMembers(members, term, filter, sort) {
  const list = members.filter(
    (m) =>
      (filter === 'All' || [m.status, m.validity].includes(filter)) &&
      ([m.name, m.phone, m.email, m.code].join(' ').toLowerCase().includes(term) ||
        (/^[+ 0-9()-]+$/.test(term) && (m.phone || '').replace(/\D/g, '').includes(term.replace(/\D/g, '')))),
  )
  if (sort !== 'Newest')
    list.sort((a, b) =>
      String(a[sort === 'Name' ? 'name' : 'expires_on']).localeCompare(
        b[sort === 'Name' ? 'name' : 'expires_on'],
      ),
    )
  return list
}
