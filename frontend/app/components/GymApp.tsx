'use client'
import { api, type PortalState } from '../lib/api'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { LoginScreen } from './LoginScreen'
import { PortalShell } from './PortalShell'
import dynamic from 'next/dynamic'
import { usePortal } from './PortalProvider'
const OwnerViews = dynamic(() => import('./OwnerViews').then((m) => m.OwnerViews))
const StaffViews = dynamic(() => import('./StaffViews'))
const MemberViews = dynamic(() => import('./MemberViews').then((m) => m.MemberViews))
const Operations = dynamic(() => import('./Operations'))

export function GymApp() {
  const { state: summary, refresh, name } = usePortal()
  const [extra, setExtra] = useState<{ base: PortalState; data: PortalState }>()
  const [error, setError] = useState('')
  const pathname = usePathname()
  const router = useRouter()
  const full =
    summary?.counts &&
    /^\/owner\/(attendance|reports|plans|activity|notifications|billing)(\/|$)/.test(pathname)
  const detail = extra?.base === summary ? extra?.data : undefined
  const state = full && detail ? detail : summary
  useEffect(() => {
    let live = true
    if (!summary) {
      setExtra(undefined)
      return
    }
    if (!full || detail) return
    setError('')
    api<PortalState>('state?compact=1')
      .then((data) => {
        if (data.a.id !== summary.a.id) throw Error('Account changed. Reload to continue.')
        if (live) setExtra({ base: summary, data })
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
    return () => {
      live = false
    }
  }, [summary, full, detail])
  const home = state?.a.role === 'admin' ? '/owner' : state?.a.role === 'staff' ? '/staff' : '/member'
  useEffect(() => {
    if (state && pathname.split('/')[1] !== home.slice(1)) router.replace(home)
  }, [state, home, pathname, router])
  if (!state) return <LoginScreen gymName={name} onAuthenticated={refresh} />
  // Expose interactive controls only once Next has committed the destination.
  if (pathname.split('/')[1] !== home.slice(1))
    return (
      <div className="appSplash" role="status">
        {name}
      </div>
    )
  return (
    <PortalShell state={state} key={state.a.id}>
      {full && !detail ? (
        error ? (
          <p role="alert">
            {error}{' '}
            <button className="link" onClick={() => location.reload()}>
              Retry
            </button>
          </p>
        ) : (
          <p role="status">Loading…</p>
        )
      ) : state.a.role === 'staff' ? (
        <StaffViews state={state} refresh={refresh} />
      ) : pathname.endsWith('/billing') || (state.a.role === 'admin' && pathname.endsWith('/insights')) ? (
        <Operations state={state} refresh={refresh} />
      ) : state.a.role === 'admin' ? (
        <OwnerViews state={state} refresh={refresh} />
      ) : (
        <MemberViews state={state} refresh={refresh} />
      )}
    </PortalShell>
  )
}
