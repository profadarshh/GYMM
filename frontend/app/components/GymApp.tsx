'use client'
import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { LoginScreen } from './LoginScreen'
import { PortalShell } from './PortalShell'
import { OwnerViews } from './OwnerViews'
import { MemberViews } from './MemberViews'
import { usePortal } from './PortalProvider'

export function GymApp() {
  const { state, refresh, name } = usePortal()
  const pathname = usePathname()
  const router = useRouter()
  const home = state?.a.role === 'admin' ? '/owner' : '/member'
  useEffect(() => {
    if (state && pathname.split('/')[1] !== home.slice(1)) router.replace(home)
    document.title = (state ? 'Dashboard' : 'Sign in') + ' · ' + name
  }, [state, home, pathname, router, name])
  if (!state) return <LoginScreen gymName={name} onAuthenticated={refresh} />
  return (
    <PortalShell state={state}>
      {state.a.role === 'admin' ? (
        <OwnerViews state={state} refresh={refresh} />
      ) : (
        <MemberViews state={state} refresh={refresh} />
      )}
    </PortalShell>
  )
}
