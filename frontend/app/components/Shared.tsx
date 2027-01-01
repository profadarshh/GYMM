'use client'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Icon } from './Icon'
import { ThemeButton, usePortal } from './PortalProvider'
import { type Account, type Member, type PortalState } from '../lib/api'

export type Props = { state: PortalState; refresh: () => Promise<void> }
export function useGo() {
  const router = useRouter()
  const { state } = usePortal()
  return (page = '') =>
    router.push((state?.a.role === 'admin' ? '/owner' : state?.a.role === 'staff' ? '/staff' : '/member') + (page ? '/' + page : ''))
}
export function Bell() {
  const { state, preferences } = usePortal()
  const go = useGo()
  return (
    <button
      className={'ico bell ' + (preferences.alerts && state?.notes.some((n) => !n.read_at) ? 'new' : '')}
      aria-label="Notifications"
      onClick={() => go('notifications')}
    >
      <Icon name="Bell" />
    </button>
  )
}
export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="pagehead">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="tools">
        <div className="desk">
          <ThemeButton />
          <Bell />
        </div>
        {action}
      </div>
    </div>
  )
}
export function Avatar({ person }: { person: Pick<Account, 'id' | 'name' | 'avatar'> }) {
  const [failed, setFailed] = useState(false)
  const initials = person.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
  return (
    <span className="avatar avatarPhoto" aria-hidden="true">
      {initials}
      {person.avatar && !failed && (
        <img loading="lazy" src={'/api/avatar/' + encodeURIComponent(person.id)} alt="" onError={() => setFailed(true)} />
      )}
    </span>
  )
}
export function active(m: Member) {
  return m.status === 'active' && ['Active', 'Expiring soon'].includes(m.validity || '')
}
export function Badge({ member: m }: { member: Member }) {
  return (
    <span className={'tag ' + (!active(m) ? 'bad' : m.validity === 'Expiring soon' ? 'warn' : '')}>
      {m.status !== 'active'
        ? m.status
        : m.validity === 'Expiring soon'
          ? 'Expiring'
          : m.validity || 'Unassigned'}
    </span>
  )
}
export function Empty({ title, sub = '', icon = 'Inbox' }: { title: string; sub?: string; icon?: string }) {
  return (
    <div className="empty">
      <Icon name={icon} size={28} />
      <h3>{title}</h3>
      <p>{sub}</p>
    </div>
  )
}
export function Card({
  title,
  action,
  children,
  cls = '',
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  cls?: string
}) {
  return (
    <section className={'card ' + cls}>
      <div className="ph">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
export function KV({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="kv">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  )
}
export function Row({
  icon,
  title,
  sub,
  end,
  onClick,
  pressed,
}: {
  icon: string | ReactNode
  title: string
  sub?: string
  end?: ReactNode
  onClick?: () => void
  pressed?: boolean
}) {
  const body = (
    <>
      {typeof icon === 'string' ? (
        <span className="symbol">
          <Icon name={icon} />
        </span>
      ) : (
        icon
      )}
      <span className="grow">
        <strong>{title}</strong>
        {sub && <small>{sub}</small>}
      </span>
      {end === undefined && onClick ? <Icon name="ChevronRight" size={18} /> : end}
    </>
  )
  return onClick ? (
    <button type="button" className="row" onClick={onClick} aria-pressed={pressed}>
      {body}
    </button>
  ) : (
    <div className="row">{body}</div>
  )
}
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="sheet"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="sheethead">
        <h2>{title}</h2>
        <button type="button" className="ico" aria-label="Close" onClick={close}>
          <Icon name="X" />
        </button>
      </div>
      <div className="sheetbody">{children}</div>
    </dialog>
  )
}
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(task: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    run,
    error: error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : null,
  }
}
