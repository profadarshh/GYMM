'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { api, PortalState } from '../lib/api'
import { Icon } from './Icon'
import { LoginScreen } from './LoginScreen'
import { MemberViews } from './MemberViews'
import { OwnerViews } from './OwnerViews'
import { PortalShell } from './PortalShell'

export function GymApp() {
  const pathname = usePathname()
  const router = useRouter()
  const [state, setState] = useState<PortalState | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState('')

  const refresh = async () => {
    try {
      const nextState = await api<PortalState>('state')
      setState(nextState)
      setFailed('')
      if (nextState.gym.brand_color) document.documentElement.style.setProperty('--accent', nextState.gym.brand_color)
    } catch (cause) {
      const error = cause as Error & { status?: number }
      if (error.status === 401) { setState(null); if (pathname !== '/login') router.replace('/login') } else setFailed(error.message || 'Unable to load your gym.')
    } finally { setLoading(false) }
  }

  useEffect(() => {
    const theme = localStorage.getItem('algions-theme')
    if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme
    refresh()
    const expired = () => { setState(null); router.replace('/login') }
    window.addEventListener('sessionexpired', expired)
    return () => window.removeEventListener('sessionexpired', expired)
    // Initial session bootstrap is intentionally the only automatic state request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { if (!state) return; const expected = state.a.role === 'admin' ? 'owner' : 'member'; if (pathname.startsWith('/owner') && expected !== 'owner') router.replace('/member'); if (pathname.startsWith('/member') && expected !== 'member') router.replace('/owner') }, [pathname, router, state])

  if (loading) return <main className="app-loading"><div><div className="mark"><Icon name="Dumbbell" size={26} /></div><p>Preparing your gym space…</p></div></main>
  if (!state) return <LoginScreen />
  return <PortalShell state={state} onRefresh={refresh}>{failed ? <div className="content"><div className="card"><p className="error">{failed}</p><button className="btn" onClick={refresh}>Try again</button></div></div> : state.a.role === 'admin' ? <OwnerViews state={state} refresh={refresh} /> : <MemberViews state={state} refresh={refresh} />}</PortalShell>
}
