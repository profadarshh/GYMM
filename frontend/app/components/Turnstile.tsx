'use client'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { usePortal } from './PortalProvider'

type TurnstileAPI = {
  render: (box: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: TurnstileAPI
  }
}
const blocked =
  'Cloudflare did not load. Try mobile data or Wi-Fi. If you use a content filter or private DNS, allow challenges.cloudflare.com.'
const offline = 'You are offline. Verification will restart when you reconnect.'
let loading: Promise<TurnstileAPI> | undefined
let cancelLoad: (() => void) | undefined
function loadScript() {
  if (typeof window.turnstile?.render === 'function') return Promise.resolve(window.turnstile)
  if (loading) return loading
  loading = new Promise<TurnstileAPI>((resolve, reject) => {
    const script = document.createElement('script')
    let settled = false
    function fail() {
      if (settled) return
      settled = true
      clearTimeout(timer)
      script.remove()
      loading = undefined
      cancelLoad = undefined
      reject(Error(navigator.onLine ? blocked : offline))
    }
    cancelLoad = fail
    const timer = setTimeout(fail, 30000)
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timer)
      if (settled) return
      if (typeof window.turnstile?.render === 'function') {
        cancelLoad = undefined
        loading = undefined
        settled = true
        resolve(window.turnstile)
      } else fail()
    }
    document.head.appendChild(script)
  })
  return loading
}

export function Turnstile({
  action,
  onToken,
}: {
  action: 'login' | 'forgot'
  onToken: (token: string) => void
}) {
  const {
    preferences: { dark },
  } = usePortal()
  const box = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState<boolean | null>(null)
  const [fallback, setFallback] = useState(false)
  const [attempt, retry] = useState(0)
  const [slow, setSlow] = useState(false)
  const [cycle, restart] = useState(0)
  function reconnect() {
    cancelLoad?.()
    onToken('')
    retry(0)
    restart((n) => n + 1)
  }
  const [failure, setFailure] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    const target = box.current!
    const measure = () => {
      if (target.clientWidth) setCompact(target.clientWidth < 300)
    }
    measure()
    if (!window.ResizeObserver) {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (compact === null) return
    let active = true
    let interrupted = false
    let retryable = false
    setSlow(false)
    const slowTimer = setTimeout(() => {
      if (active) setSlow(true)
    }, 12000)
    let id: string | undefined
    let widget: TurnstileAPI | undefined
    onToken('')
    setFailure('')
    setMessage('Loading security check…')
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    function fail(reason: string, temporary = true) {
      if (!active) return
      active = false
      clearTimeout(slowTimer)
      clearTimeout(timer)
      onToken('')
      retryable = temporary
      if (temporary && navigator.onLine && attempt < 2) {
        setMessage('Reconnecting to the security check…')
        retryTimer = setTimeout(
          () => {
            setFallback(true)
            retry(attempt + 1)
          },
          attempt === 0 ? 1200 : 3200,
        )
      } else {
        setFailure(reason)
      }
      if (id) widget?.remove(id)
      id = undefined
    }
    const timer = setTimeout(() => fail('The security check timed out.'), 120000)
    async function mount() {
      if (!navigator.onLine) return fail(offline, false)
      const [{ turnstileSiteKey: key }, client] = await Promise.all([
        api<{ turnstileSiteKey: string }>('public-config', undefined, 25000).catch(() => {
          throw Error('Could not load verification settings from the gym. Please retry.')
        }),
        loadScript(),
      ])
      if (!active) return
      if (!key?.trim()) return fail('Security verification is not configured. Contact the gym owner.', false)
      widget = client
      // An async script is ready at its load event. Turnstile rejects ready() for async embeds.
      if (!box.current) return
      setMessage('Complete the security check to continue.')
      try {
        id = client.render(box.current, {
          action,
          sitekey: key.trim(),
          size: compact || fallback ? 'compact' : 'flexible',
          theme: dark ? 'dark' : 'light',
          retry: 'never',
          'before-interactive-callback': () => clearTimeout(timer),
          'refresh-expired': 'manual',
          callback: (value: string) => {
            if (!active) return
            clearTimeout(slowTimer)
            clearTimeout(timer)
            setSlow(false)
            onToken(value)
            setMessage('Security check complete.')
          },
          'expired-callback': () => fail('The security check expired.', false),
          'timeout-callback': () => fail('The security check timed out.'),
          'unsupported-callback': () =>
            fail('Open this page directly in an updated Chrome or Safari browser.', false),
          'error-callback': (code: string) => {
            if (code === '200500') {
              fail(blocked + ' (200500)')
              return true
            }
            if (code === '200100') {
              fail('Check automatic date and time on this device and reload the page. (200100)', false)
              return true
            }
            const detail = /^\d{6}$/.test(code) ? ' (' + code + ')' : ''
            fail(
              'Cloudflare could not verify this browser' +
                detail +
                '. Try another network or open the link directly in Chrome or Safari.',
            )
            return true
          },
        })
      } catch {
        fail('Could not start the security check.')
      }
    }
    const disconnect = () => {
      interrupted = true
      cancelLoad?.()
      clearTimeout(retryTimer)
      if (active) fail(offline, false)
      else setFailure(offline)
    }
    const resume = () => {
      if (navigator.onLine && (interrupted || !active)) reconnect()
    }
    const visible = () => {
      if (document.visibilityState === 'visible' && retryable && !active) resume()
    }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) reconnect()
    }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('offline', disconnect)
    window.addEventListener('online', resume)
    window.addEventListener('pageshow', restore)
    void mount().catch((error) => fail(error.message || 'Security check unavailable.'))
    return () => {
      active = false
      clearTimeout(timer)
      clearTimeout(slowTimer)
      clearTimeout(retryTimer)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('offline', disconnect)
      window.removeEventListener('online', resume)
      window.removeEventListener('pageshow', restore)
      if (id) widget?.remove(id)
      onToken('')
    }
  }, [action, attempt, compact, cycle, dark, fallback, onToken])
  return (
    <div className="verification">
      <div className="turnstileBox" ref={box} role="group" aria-label="Security verification" />
      <p className="hint" role="status">
        {failure || message}
      </p>
      {(failure || slow) && (
        <button type="button" className="link" onClick={reconnect}>
          Retry security check
        </button>
      )}
    </div>
  )
}
