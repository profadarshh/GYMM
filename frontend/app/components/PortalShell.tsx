'use client'
import { type ReactNode, useState, Fragment } from 'react'
import { usePathname } from 'next/navigation'
import { api, type PortalState } from '../lib/api'
import { ThemeButton, usePortal } from './PortalProvider'
import { Brand, Icon } from './Icon'
import { Avatar, Bell, Card, PageHead, Row, Sheet, useAction, useGo } from './Shared'

const pages: Record<string, [string, string]> = {
  '': ['Overview', 'LayoutGrid'],
  staff: ['Staff management', 'UsersRound'],
  members: ['Members', 'UsersRound'],
  attendance: ['Attendance', 'CalendarCheck'],
  plans: ['Plans', 'CreditCard'],
  qr: ['QR code', 'QrCode'],
  reports: ['Reports', 'ChartNoAxesColumn'],
  billing: ['Billing', 'CreditCard'],
  insights: ['Insights', 'Activity'],
  notifications: ['Notifications', 'Bell'],
  activity: ['Activity', 'History'],
  settings: ['Settings', 'Settings'],
  profile: ['Profile', 'UserRound'],
  more: ['More', 'MoreHorizontal'],
  membership: ['Membership', 'CreditCard'],
  reception: ['Reception', 'QrCode'],
  business: ['Business summary', 'Activity'],
  scan: ['Scan', 'ScanLine'],
}
export function SignOut() {
  const { signOut } = usePortal()
  const { busy, run, error } = useAction()
  return (
    <>
      <Row
        icon="LogOut"
        title={busy ? 'Signing out…' : 'Sign out'}
        onClick={() =>
          run(async () => {
            await api('logout', {})
            signOut()
          })
        }
      />
      {error}
    </>
  )
}
export function PortalShell({ state, children }: { state: PortalState; children: ReactNode }) {
  const go = useGo()
  const { name, refresh } = usePortal()
  const [open, setOpen] = useState(false)
  const { run, error } = useAction()
  const page = usePathname().split('/')[2] || ''
  const owner = state.a.role === 'admin'
  const employee = state.a.role === 'staff'
  const work = [
    ...(state.staff?.reception ? ['reception'] : []),
    ...(state.staff?.reporting ? ['business'] : []),
  ]
  const nav = owner
    ? [
        '',
        'members',
        'staff',
        'attendance',
        'plans',
        'qr',
        'reports',
        'billing',
        'insights',
        'notifications',
        'activity',
        'settings',
      ]
    : employee
      ? ['', ...work, 'notifications', 'settings']
      : ['', 'membership', 'scan', 'attendance', 'billing', ...work, 'notifications', 'settings']
  const bottom = owner
    ? ['', 'members', 'qr', 'attendance', 'more']
    : employee
      ? ['', ...work, 'more']
      : ['', 'membership', 'scan', 'attendance', 'more']
  const unread = state.notes.filter((n) => !n.read_at).length
  function item(path: string, small = false) {
    const selected = page === path || (small && path === 'more' && !bottom.includes(page))
    const [label, icon] = pages[path]
    return (
      <button
        key={path}
        className={'navitem ' + (selected ? 'selected' : '')}
        aria-current={selected ? 'page' : undefined}
        onClick={() => go(path)}
      >
        <Icon name={icon} size={small ? 22 : 20} />
        <span>
          {small && !path
            ? 'Home'
            : small && path === 'membership'
              ? 'My plan'
              : small && path === 'business'
                ? 'Summary'
                : label}
        </span>
        {path === 'notifications' && unread > 0 && <b>{unread}</b>}
      </button>
    )
  }
  const account = (
    <>
      <Row
        icon={<Avatar person={state.a} />}
        title={state.a.name}
        sub="View profile"
        onClick={() => go('profile')}
      />
      {(page === 'more' ? nav.filter((k) => !bottom.includes(k)) : ['settings']).map((k) => (
        <Row key={k} icon={pages[k][1]} title={pages[k][0]} onClick={() => go(k)} />
      ))}
      <SignOut />
    </>
  )
  return (
    <>
      <aside>
        <Brand name={name} />
        <nav>
          {nav.map((k) => (
            <Fragment key={k}>
              {k === 'notifications' && <hr />}
              {item(k)}
            </Fragment>
          ))}
        </nav>
        <div className="asidefoot">
          <button className="navitem switch" onClick={() => run(refresh)}>
            <Icon name="RefreshCw" size={19} />
            Refresh
          </button>
          {error}
          <button className="account" onClick={() => setOpen(true)}>
            <Avatar person={state.a} />
            <span className="grow">
              <strong>{state.a.name}</strong>
              <small>{owner ? 'Gym owner' : employee ? 'Staff' : 'Member'}</small>
            </span>
            <Icon name="ChevronDown" size={17} />
          </button>
        </div>
      </aside>
      <header className="mobile">
        <Brand name={name} />
        <div className="tools">
          <ThemeButton />
          <Bell />
          <button className="profilepic" aria-label="Account" onClick={() => setOpen(true)}>
            <Avatar person={state.a} />
          </button>
        </div>
      </header>
      <main id="main">
        {page === 'more' ? (
          <>
            <PageHead title="More" />
            <Card title="Account">{account}</Card>
          </>
        ) : (
          children
        )}
      </main>
      <nav className="bottom">{bottom.map((k) => item(k, true))}</nav>
      {open && (
        <Sheet title="Account" close={() => setOpen(false)}>
          {account}
        </Sheet>
      )}
    </>
  )
}
