'use client'
import { useEffect } from 'react'
declare global { interface Window { algionsPushToken: (config: Record<string,string>, vapid: string) => Promise<string> } }
// The supplied UI owns these empty roots. Next owns routing and the API proxy.
export function GymApp() {
  useEffect(() => {
    const showLoadError = () => {
      const root = document.getElementById('app')
      if (!root || root.childElementCount) return
      root.replaceChildren()
      const message = document.createElement('p')
      message.textContent = 'Unable to load the gym portal.'
      const retry = document.createElement('button')
      retry.type = 'button'
      retry.textContent = 'Retry'
      retry.onclick = () => window.location.reload()
      root.append(message, retry)
    }
    const loadTimer = window.setTimeout(showLoadError, 10000)
    window.algionsPushToken = async (config, vapid) => {
      if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') throw Error('Allow notifications to enable alerts.')
      const { initializeApp, getApps } = await import('firebase/app')
      const { getMessaging, getToken } = await import('firebase/messaging')
      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
      const worker = registration.active || registration.installing || registration.waiting
      if (worker && worker.state !== 'activated') await new Promise<void>(resolve => worker.addEventListener('statechange', () => { if(worker.state === 'activated') resolve() }))
      const token = await getToken(getMessaging(getApps()[0] || initializeApp(config)), { vapidKey: vapid, serviceWorkerRegistration: registration })
      if (!token) throw Error('Could not register this device.')
      return token
    }
    if (!document.querySelector('script[data-gym-runtime]')) {
      const script = document.createElement('script')
      script.src = `/gym-runtime.js?v=${Date.now()}`
      script.dataset.gymRuntime = 'true'
      script.onerror = () => { const root=document.getElementById('app'); if(root) root.textContent='Unable to load the app. Please refresh.' }
      document.body.appendChild(script)
    }
    return () => window.clearTimeout(loadTimer)
  }, [])
  return <><div id="app"><div className="appSplash" role="status" aria-live="polite"><div className="splashMark">△</div><strong>Algions Gym</strong><span>Preparing your gym space…</span></div></div><div id="modal" /><div id="toast" role="status" aria-live="polite" /><noscript>Please enable JavaScript to use your gym portal.</noscript></>
}
