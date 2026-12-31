'use client'

import { ReactNode, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { api, Account, PortalState } from '../lib/api'
import { Icon } from './Icon'

const ownerNav = [['', 'Overview', 'LayoutGrid'], ['members', 'Members', 'UsersRound'], ['attendance', 'Attendance', 'CalendarCheck'], ['plans', 'Plans', 'CreditCard'], ['qr', 'QR code', 'QrCode'], ['reports', 'Reports', 'ChartNoAxesColumn'], ['notifications', 'Notifications', 'Bell'], ['activity', 'Activity', 'History'], ['settings', 'Settings', 'Settings']] as const
const memberNav = [['', 'Home', 'LayoutGrid'], ['membership', 'My plan', 'CreditCard'], ['scan', 'Scan', 'ScanLine'], ['attendance', 'Attendance', 'CalendarCheck'], ['notifications', 'Notifications', 'Bell'], ['settings', 'Settings', 'Settings']] as const

function initials(name: string) { return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() }

export function PortalShell({ state, children, onRefresh }: { state: PortalState; children: ReactNode; onRefresh: () => Promise<void> }) {
  const router = useRouter()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const isOwner = state.a.role === 'admin'
  const nav = isOwner ? ownerNav : memberNav
  const current = pathname.split('/').filter(Boolean)[1] || ''
  const unread = state.notes.filter(note => !note.read_at).length
  const go = (slug: string) => { setOpen(false); router.push(`/${isOwner ? 'owner' : 'member'}${slug ? `/${slug}` : ''}`) }
  const toggleTheme = () => {
    const dark = document.documentElement.dataset.theme !== 'dark'
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('algions-theme', dark ? 'dark' : 'light')
  }
  const logout = async () => { try { await api('logout', {}) } finally { router.replace('/login'); router.refresh() } }
  const menu = <nav>{nav.map(([slug, label, icon]) => <button key={label} className={`navitem ${current === slug ? 'selected' : ''}`} aria-current={current === slug ? 'page' : undefined} onClick={() => go(slug)}><Icon name={icon} size={20} /><span>{label}</span>{label === 'Notifications' && unread > 0 && <b>{unread}</b>}</button>)}</nav>
  return <div className={isOwner ? 'owner' : 'member'}>
    {isOwner && <aside className={open ? 'open' : ''}><div className="brand"><span className="mark">△</span><span>{state.gym.name}</span></div>{menu}<div className="asidefoot"><button className="navitem" onClick={() => go(isOwner ? '' : '')}><Icon name="RefreshCw" size={18} />Refresh</button><button className="account" onClick={() => go('profile')}><span className="avatar">{initials(state.a.name)}</span><span className="grow"><strong>{state.a.name}</strong><small>Gym owner</small></span><Icon name="ChevronRight" size={16} /></button><button className="navitem" onClick={logout}><Icon name="LogOut" size={18} />Sign out</button></div></aside>}
    <main>
      {isOwner ? <header className="mobile"><button className="ico" aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="Menu" /></button><div className="brand"><span className="mark">△</span><span>{state.gym.name}</span></div><div className="tools"><button className="ico" aria-label="Toggle dark mode" onClick={toggleTheme}><Icon name="Moon" /></button><button className="ico" aria-label="Account" onClick={() => go('profile')}><span className="avatar">{initials(state.a.name)}</span></button></div></header> : null}
      {isOwner && <header><button className="ico" aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="Menu" /></button><div className="brand"><span className="mark">△</span><span>{state.gym.name}</span></div><div className="tools"><button className="ico" aria-label="Toggle dark mode" onClick={toggleTheme}><Icon name="Moon" /></button><button className="ico" aria-label="Notifications" onClick={() => go('notifications')}><Icon name="Bell" /><span className="bellCount">{unread || ''}</span></button><button className="ico" aria-label="Account" onClick={() => go('profile')}><span className="avatar">{initials(state.a.name)}</span></button></div></header>}
      {!isOwner && <header className="mobile"><div className="brand"><span className="mark">△</span><span>{state.gym.name}</span></div><div className="tools"><button className="ico" aria-label="Toggle dark mode" onClick={toggleTheme}><Icon name="Moon" /></button><button className="ico" aria-label="Notifications" onClick={() => go('notifications')}><Icon name="Bell" /></button></div></header>}
      {children}
    </main>
    <nav className="bottom">{(isOwner ? ownerNav.slice(0, 4) : memberNav.slice(0, 5)).map(([slug, label, icon]) => <button key={label} className={current === slug ? 'selected' : ''} onClick={() => go(slug)}><Icon name={icon} size={20} /><span>{label}</span></button>)}<button onClick={() => go('profile')}><Icon name="MoreHorizontal" size={20} /><span>More</span></button></nav>
  </div>
}
