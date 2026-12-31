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
let loading: Promise<TurnstileAPI> | undefined
function loadScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (loading) return loading
  loading = new Promise<TurnstileAPI>((resolve, reject) => {
    const script = document.createElement('script')
    function fail() {
      clearTimeout(timer)
      script.remove()
      loading = undefined
      reject(Error('Could not reach Cloudflare. Check your connection or content blocker.'))
    }
    const timer = setTimeout(fail, 15000)
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timer)
      if (window.turnstile) resolve(window.turnstile)
      else fail()
    }
    document.head.appendChild(script)
  })
  return loading
}

export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const {
    preferences: { dark },
  } = usePortal()
  const box = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState<boolean | null>(null)
  const [attempt, retry] = useState(0)
  const [failure, setFailure] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    const target = box.current!
    const measure = () => {
      if (target.clientWidth) setCompact(target.clientWidth < 300)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (compact === null) return
    let active = true
    let id: string | undefined
    let widget: TurnstileAPI | undefined
    onToken('')
    setFailure('')
    setMessage('Loading security check…')
    function fail(reason: string) {
      if (!active) return
      active = false
      clearTimeout(timer)
      onToken('')
      setFailure(reason)
      if (id) widget?.remove(id)
      id = undefined
    }
    const timer = setTimeout(() => fail('The security check timed out.'), 60000)
    async function mount() {
      const { turnstileSiteKey: key } = await api<{ turnstileSiteKey: string }>(
        'public-config',
        undefined,
        12000,
      )
      if (!active) return
      if (!key?.trim()) return fail('Security verification is not configured. Contact the gym owner.')
      const client = await loadScript()
      if (!active) return
      widget = client
      // An async script is ready at its load event. Turnstile rejects ready() for async embeds.
      if (!box.current) return
      setMessage('Complete the security check before requesting recovery.')
      try {
        id = client.render(box.current, {
          sitekey: key.trim(),
          size: compact ? 'compact' : 'flexible',
          theme: dark ? 'dark' : 'light',
          retry: 'never',
          'refresh-expired': 'manual',
          callback: (value: string) => {
            if (!active) return
            clearTimeout(timer)
            onToken(value)
            setMessage('Security check complete.')
          },
          'expired-callback': () => fail('The security check expired.'),
          'timeout-callback': () => fail('The security check timed out.'),
          'unsupported-callback': () => fail('Open this page in an up-to-date browser to continue.'),
          'error-callback': () => {
            fail('Cloudflare could not verify this browser.')
            return true
          },
        })
      } catch {
        fail('Could not start the security check.')
      }
    }
    void mount().catch((error) => fail(error.message || 'Security check unavailable.'))
    return () => {
      active = false
      clearTimeout(timer)
      if (id) widget?.remove(id)
      onToken('')
    }
  }, [attempt, compact, dark, onToken])
  return (
    <div className="verification">
      <div className="turnstileBox" ref={box} aria-label="Security verification" />
      <p className="hint" role="status">
        {failure || message}
      </p>
      {failure && (
        <button type="button" className="link" onClick={() => retry((n) => n + 1)}>
          Retry security check
        </button>
      )}
    </div>
  )
}
