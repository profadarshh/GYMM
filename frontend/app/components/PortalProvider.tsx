'use client'
import { createContext, useContext, useEffect, useState, useRef, useCallback, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { api, ApiError, type PortalState } from '../lib/api'
import { StartupSplash } from './StartupSplash'
import { OpeningAd } from './Popup'
import { Icon } from './Icon'

type Preferences = { dark: boolean; accent: string; still: boolean; alerts: boolean }
type Session = {
  state: PortalState | null
  name: string
  refresh: () => Promise<void>
  preferences: Preferences
  update: (changes: Partial<Preferences>) => void
  replay: () => void
  signOut: () => void
}
const Portal = createContext<Session | null>(null)
export const usePortal = () => useContext(Portal)!
const defaults = { dark: false, accent: 'iron', still: false, alerts: true }
const preferenceKey = (accountId: string) => 'algions-preferences:' + accountId

export function PortalProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [state, setState] = useState<PortalState | null>(null)
  const [ready, setReady] = useState(false)
  const [intro, setIntro] = useState(true)
  const [ad, setAd] = useState(false)
  const [preferences, setPreferences] = useState(defaults)
  const [publicName, setPublicName] = useState('')
  const name = state?.gym.name?.trim() || publicName || 'Gym Portal'
  const revision = useRef(0)
  const signOut = useCallback(() => {
    revision.current++
    setState(null)
    router.replace('/login')
  }, [router])
  const refresh = useCallback(async () => {
    const request = ++revision.current
    try {
      const next = await api<PortalState>('state')
      if (revision.current === request) {
        setState(next)
        setPublicName(next.gym.name?.trim() || '')
      }
    } catch (error) {
      if (revision.current === request && error instanceof ApiError && error.status === 401) signOut()
      throw error
    }
  }, [signOut])

  useEffect(() => {
    let current = true
    // Keep sign-in available while the API wakes up.
    void api<{ name?: string | null }>('health', undefined, 25000)
      .then(({ name }) => {
        if (current && !revision.current && name?.trim()) setPublicName(name.trim())
      })
      .catch(() => {})
    setPreferences(defaults)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) setIntro(false)
    const setup = /^#(activation|reset)=/.test(location.hash)
    if (setup) {
      setIntro(false)
      setReady(true)
    } else
      void api<PortalState>('state', undefined, 8000)
        .then((data) => {
          if (current) setState(data)
        })
        .catch(() => {
          // The public sign-in form is available even while the API is waking up.
        })
        .finally(() => {
          if (current) setReady(true)
        })
    window.addEventListener('gym-session-ended', signOut)
    return () => {
      current = false
      window.removeEventListener('gym-session-ended', signOut)
    }
  }, [signOut])
  useEffect(() => {
    let prefs = defaults
    try {
      const accountId = state?.a.id
      if (accountId) prefs = { ...defaults, ...JSON.parse(localStorage.getItem(preferenceKey(accountId)) || '{}') }
    } catch {}
    setPreferences(prefs)
    if (prefs.still) setIntro(false)
  }, [state?.a.id])
  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = preferences.dark ? 'dark' : 'light'
    root.dataset.accent = preferences.accent
    root.classList.toggle('still', preferences.still)
  }, [preferences])
  useEffect(() => {
    if (!state) return
    // A sign-in on another device revokes this session. Recheck on return to the tab.
    const check = () => {
      if (document.visibilityState === 'visible') void refresh().catch(() => {})
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [state, refresh])
  function update(changes: Partial<Preferences>) {
    const next = { ...preferences, ...changes }
    setPreferences(next)
    try {
      const accountId = state?.a.id
      if (accountId) localStorage.setItem(preferenceKey(accountId), JSON.stringify(next))
    } catch {}
  }
  const finish = useCallback(() => setIntro(false), [])
  return (
    <Portal.Provider
      value={{ state, name, refresh, preferences, update, replay: () => setIntro(true), signOut }}
    >
      <title>{(state ? 'Dashboard' : 'Sign in') + ' · ' + name}</title>
      {intro && <StartupSplash name={name} done={finish} />}
      <div id="app" inert={intro || ad || !ready} aria-busy={!ready}>
        {ready ? (
          children
        ) : (
          <div className="appSplash" role="status">
            {name}
          </div>
        )}
      </div>
      {ready && !intro && <OpeningAd onOpen={setAd} />}
    </Portal.Provider>
  )
}

export function ThemeButton() {
  const {
    preferences: { dark },
    update,
  } = usePortal()
  return (
    <button
      className="ico"
      type="button"
      aria-label={dark ? 'Light mode' : 'Dark mode'}
      onClick={() => update({ dark: !dark })}
    >
      <Icon name={dark ? 'Sun' : 'Moon'} />
    </button>
  )
}
