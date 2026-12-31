'use client'
import { useEffect, useState } from 'react'
import { StartupSplash } from './StartupSplash'

declare global {
  interface Window {
    decodeGymQr: (pixels: ImageData) => Promise<string>
    algionsPushToken: (config: Record<string,string>, vapid: string) => Promise<string>
    __gymStartup?: { stage: (value: 1 | 2 | 3 | 4) => void; identity: (name?: unknown) => void; fail: (error: unknown) => void }
  }
}

export function GymApp() {
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1)
  const [gymName, setGymName] = useState('')
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(true)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    window.decodeGymQr = async ({ data, width, height }) =>
      (await import('jsqr')).default(data, width, height)?.data || ''
    const controller = new AbortController()
    async function ready() {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(6000)])
      let url = ''
      try {
        const response = await fetch('/api/popup', { signal, cache:'no-store' })
        if (!response.ok) throw Error()
        const version = (await response.json()).popup?.publication
        if (!version) return
        const key = 'dismissed-popup'
        try { if (sessionStorage.getItem(key) === version) return } catch {}
        const file = await fetch('/api/popup?image=' + encodeURIComponent(version), { signal, cache:'no-store' })
        if (!file.ok || file.headers.get('content-type') !== 'image/webp') throw Error()
        url = URL.createObjectURL(await file.blob())
        const dialog = document.createElement('dialog')
        dialog.className = 'openingAd'
        dialog.setAttribute('aria-label','Gym advertisement')
        dialog.setAttribute('closedby','none')
        dialog.oncancel = event => event.preventDefault()
        dialog.onkeydown = event => event.stopPropagation()
        const image = new Image()
        image.alt = 'Gym advertisement'
        image.src = url
        const close = document.createElement('button')
        close.textContent = '×'
        close.setAttribute('aria-label','Close advertisement')
        dialog.append(close,image)
        await Promise.race([image.decode(), new Promise((_, reject) => {
          signal.throwIfAborted()
          signal.addEventListener('abort', () => reject(Error()), {once:true})
        })])
        if (!image.naturalWidth || !image.naturalHeight || controller.signal.aborted) throw Error()
        document.body.append(dialog)
        try {
          dialog.showModal()
          setHidden(true)
          await new Promise<void>(resolve => {
            controller.signal.addEventListener('abort', () => resolve(), {once:true})
            close.onclick = () => {
              try { sessionStorage.setItem(key,version) } catch {}
              dialog.classList.add('leaving')
              window.setTimeout(resolve, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150)
            }
          })
        } finally { dialog.remove() }
      } catch {
        if (!controller.signal.aborted) console.warn('Opening advertisement unavailable')
      } finally {
        if (url) URL.revokeObjectURL(url)
        if (!controller.signal.aborted) {
          document.body.removeAttribute('aria-busy')
          setHidden(true)
          setBlocked(false)
        }
      }
    }
    document.body.setAttribute('aria-busy', 'true')
    window.__gymStartup = {
      stage: value => {
        setStage(previous => value > previous ? value : previous)
        if (value === 4) void ready()
      },
      identity: name => setGymName(typeof name === 'string' ? name.trim() : ''),
      fail: cause => setError(cause instanceof Error ? cause.message : 'Unable to load the gym portal.'),
    }
    window.algionsPushToken = async (config, vapid) => {
      if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') throw Error('Allow notifications to enable alerts.')
      const { initializeApp, getApps } = await import('firebase/app')
      const { getMessaging, getToken } = await import('firebase/messaging')
      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
      const worker = registration.active || registration.installing || registration.waiting
      if (worker && worker.state !== 'activated') await new Promise<void>(resolve => worker.addEventListener('statechange', () => { if (worker.state === 'activated') resolve() }))
      const token = await getToken(getMessaging(getApps()[0] || initializeApp(config)), { vapidKey: vapid, serviceWorkerRegistration: registration })
      if (!token) throw Error('Could not register this device.')
      return token
    }
    if (!document.querySelector('script[data-gym-runtime]')) {
      const script = document.createElement('script')
      script.src = `/gym-runtime.js?v=${Date.now()}`
      script.dataset.gymRuntime = 'true'
      script.onerror = () => window.__gymStartup?.fail(new Error('Unable to load the app. Please refresh.'))
      document.body.appendChild(script)
    }
    return () => { controller.abort(); delete window.__gymStartup; document.body.removeAttribute('aria-busy') }
  }, [])
  return <><StartupSplash stage={stage} gymName={gymName} error={error} hidden={hidden} onRetry={() => window.location.reload()} /><main id="app" inert={blocked}><div className="appSplash" aria-hidden="true"><div className="splashMark">△</div><span>Preparing your gym space…</span></div></main><div id="modal" inert={blocked} /><div id="toast" role="status" aria-live="polite" /><noscript>Please enable JavaScript to use your gym portal.</noscript></>
}
