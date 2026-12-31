'use client'
import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { LoginScreen } from './LoginScreen'
import { PortalShell } from './PortalShell'
import dynamic from 'next/dynamic'
import { usePortal } from './PortalProvider'
const OwnerViews = dynamic(() => import('./OwnerViews').then((m) => m.OwnerViews))
const MemberViews = dynamic(() => import('./MemberViews').then((m) => m.MemberViews))
const Operations = dynamic(() => import('./Operations'))

export function GymApp() {
  const { state, refresh, name } = usePortal()
  const pathname = usePathname()
  const router = useRouter()
  const home = state?.a.role === 'admin' ? '/owner' : '/member'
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
      {pathname.endsWith('/billing') || (state.a.role === 'admin' && pathname.endsWith('/insights')) ? (
        <Operations state={state} refresh={refresh} />
      ) : state.a.role === 'admin' ? (
        <OwnerViews state={state} refresh={refresh} />
      ) : (
        <MemberViews state={state} refresh={refresh} />
      )}
    </PortalShell>
  )
}
