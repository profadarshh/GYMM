'use client'
import { useEffect, useState } from 'react'
import { Row, Sheet } from './Shared'

type InstallEvent = Event & { prompt: () => Promise<void> }

export function InstallApp() {
  const [installed, setInstalled] = useState(false)
  const [prompt, setPrompt] = useState<InstallEvent>()
  const [help, setHelp] = useState(false)
  useEffect(() => {
    const done = () => {
      setInstalled(true)
      setHelp(false)
    }
    const ready = (event: Event) => {
      event.preventDefault()
      setPrompt(event as InstallEvent)
    }
    if (matchMedia('(display-mode: standalone)').matches || document.referrer.startsWith('android-app://'))
      done()
    window.addEventListener('beforeinstallprompt', ready)
    window.addEventListener('appinstalled', done)
    return () => {
      window.removeEventListener('beforeinstallprompt', ready)
      window.removeEventListener('appinstalled', done)
    }
  }, [])
  if (installed) return null
  return (
    <>
      <Row
        title="Install app"
        icon="Download"
        sub="Add Gym Portal to your home screen"
        onClick={() => {
          if (!prompt) return setHelp(true)
          void prompt.prompt().catch(() => setHelp(true))
          setPrompt(undefined)
        }}
      />
      {help && (
        <Sheet title="Add to home screen" close={() => setHelp(false)}>
          <div className="stack">
            <strong>Android</strong>
            <p>Open this site in Chrome, tap the three dots, then choose Add to Home screen and Install.</p>
            <strong>iPhone or iPad</strong>
            <p>
              Open this site in Safari, tap Share, then Add to Home Screen. Enable Open as Web App if shown,
              then tap Add.
            </p>
          </div>
        </Sheet>
      )}
    </>
  )
}
