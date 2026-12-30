'use client'
import { useEffect } from 'react'
declare global { interface Window { algionsPushToken: (config: Record<string,string>, vapid: string) => Promise<string> } }
// The supplied UI owns these empty roots. Next owns routing and the API proxy.
export function GymApp() {
  useEffect(() => {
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
      script.src = '/gym-runtime.js'
      script.dataset.gymRuntime = 'true'
      script.onerror = () => { const root=document.getElementById('app'); if(root) root.textContent='Unable to load the app. Please refresh.' }
      document.body.appendChild(script)
    }
  }, [])
  return <><div id="app" /><div id="modal" /><div id="toast" role="status" aria-live="polite" /><noscript>Please enable JavaScript to use your gym portal.</noscript></>
}
