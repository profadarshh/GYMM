'use client'

import { useCallback, useEffect, useState } from 'react'
import { StartupSplash } from './StartupSplash'
import { LoginScreen } from './LoginScreen'
import { PortalShell } from './PortalShell'
import { OwnerViews } from './OwnerViews'
import { MemberViews } from './MemberViews'
import { api, PortalState } from '../lib/api'

declare global {
  interface Window { decodeGymQr: (pixels: ImageData) => Promise<string> }
}

export function GymApp() {
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1)
  const [gymName, setGymName] = useState('')
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(true)
  const [hidden, setHidden] = useState(false)
  const [state, setState] = useState<PortalState | null>(null)
  const [authenticated, setAuthenticated] = useState(false)

  const refresh = useCallback(async () => {
    const next = await api<PortalState>('state')
    setState(next)
    setAuthenticated(true)
    setGymName(next.gym.name)
  }, [])

  useEffect(() => {
    window.decodeGymQr = async ({ data, width, height }) => (await import('jsqr')).default(data, width, height)?.data || ''
    document.body.setAttribute('aria-busy', 'true')
    let cancelled = false
    async function load() {
      setStage(2)
      try {
        const next = await api<PortalState>('state')
        if (cancelled) return
        setState(next)
        setAuthenticated(true)
        setGymName(next.gym.name)
        setStage(4)
      } catch (cause) {
        if (cancelled) return
        // A sleeping or temporarily unavailable API must not trap the user behind
        // the splash. The login screen will show the actionable API error on submit.
        setStage(4)
      } finally {
        if (!cancelled) {
          document.body.removeAttribute('aria-busy')
          setHidden(true)
          setBlocked(false)
        }
      }
    }
    void load()
    return () => { cancelled = true; document.body.removeAttribute('aria-busy') }
  }, [])

  const content = authenticated && state
    ? <PortalShell state={state} onRefresh={refresh}>{state.a.role === 'admin' ? <OwnerViews state={state} refresh={refresh} /> : <MemberViews state={state} refresh={refresh} />}</PortalShell>
    : <LoginScreen gymName={gymName} onAuthenticated={refresh} />

  return <>
    <StartupSplash stage={stage} gymName={gymName} error={error} hidden={hidden} onRetry={() => window.location.reload()} />
    <main id="app" inert={blocked}>{content}</main>
    <div id="modal" inert={blocked} />
    <div id="toast" role="status" aria-live="polite" />
    <noscript>Please enable JavaScript to use your gym portal.</noscript>
  </>
}
