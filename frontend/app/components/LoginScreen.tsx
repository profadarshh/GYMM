'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '../lib/api'
import { Icon } from './Icon'

declare global {
  interface Window { turnstile?: { render: (element: HTMLElement, options: Record<string, unknown>) => string; reset: (widget?: string) => void; remove: (widget?: string) => void } }
}

export function LoginScreen({ gymName = '', onAuthenticated }: { gymName?: string; onAuthenticated?: () => Promise<void> | void }) {
  const router = useRouter()
  const [role, setRole] = useState<'owner' | 'member'>('owner')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'login' | 'forgot' | 'setup'>('login')
  const [token, setToken] = useState('')
  const [temp, setTemp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileMessage, setTurnstileMessage] = useState('')
  const turnstileRef = useRef<HTMLDivElement>(null)
  const widgetRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    const hash = window.location.hash
    const match = hash.match(/^#(activation|reset)=(.+)$/)
    if (match) {
      setToken(match[2])
      setMode('setup')
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`)
    }
  }, [])

  useEffect(() => {
    if (mode !== 'forgot' || !turnstileRef.current) return
    let cancelled = false
    async function mountTurnstile() {
      try {
        const response = await fetch('/api/public-config', { cache: 'no-store' })
        const config = await response.json().catch(() => ({})) as { turnstileSiteKey?: string }
        if (!response.ok || !config.turnstileSiteKey) throw new Error('Security verification is not configured.')
        if (!window.turnstile) await new Promise<void>((resolve, reject) => {
          const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile]')
          if (existing) { existing.addEventListener('load', () => resolve(), { once: true }); existing.addEventListener('error', () => reject(new Error()), { once: true }); return }
          const script = document.createElement('script')
          script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
          script.async = true
          script.defer = true
          script.dataset.turnstile = 'true'
          script.onload = () => resolve()
          script.onerror = () => reject(new Error())
          document.head.appendChild(script)
        })
        if (cancelled || !turnstileRef.current || !window.turnstile) return
        widgetRef.current = window.turnstile.render(turnstileRef.current, {
          sitekey: config.turnstileSiteKey,
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          size: 'flexible',
          callback: (token: string) => { setTurnstileToken(token); setTurnstileMessage('Security check complete.') },
          'expired-callback': () => { setTurnstileToken(''); setTurnstileMessage('The security check expired. Please complete it again.') },
          'error-callback': () => { setTurnstileToken(''); setTurnstileMessage('Security check failed. Please try again.') },
        })
      } catch { if (!cancelled) setTurnstileMessage('Unable to load the security check. Please try again.') }
    }
    void mountTurnstile()
    return () => { cancelled = true; if (widgetRef.current && window.turnstile) window.turnstile.remove(widgetRef.current); widgetRef.current = undefined; setTurnstileToken('') }
  }, [mode])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'forgot') {
        if (!turnstileToken) throw new Error('Complete the security check first.')
        await api('auth/forgot', { email, turnstileToken })
        setTurnstileToken('')
        setError('If that account exists, recovery instructions have been sent.')
        return
      }
      if (mode === 'setup') {
        await api('auth/setup', { token, temp: temp || undefined, password: newPassword })
        setMode('login')
        setTurnstileMessage('')
        setPassword('')
        setError('Password updated. Sign in with your new password.')
        return
      }
      await api('auth/login', { role: role === 'owner' ? 'admin' : 'member', email, password, remember })
      await onAuthenticated?.()
      router.replace(role === 'owner' ? '/owner' : '/member')
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to continue. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className={`signin ${role}`}>
    <div className="authPic">
      <div className="brand"><span className="mark">△</span><span>{gymName}</span></div>
      <button className="ico" type="button" aria-label="Toggle dark mode" onClick={() => {
        const dark = document.documentElement.dataset.theme !== 'dark'
        document.documentElement.dataset.theme = dark ? 'dark' : 'light'
        localStorage.setItem('algions-theme', dark ? 'dark' : 'light')
      }}><Icon name="Moon" /></button>
      <div className="photoCopy" aria-hidden="true">One more <i>rep</i></div>
    </div>
    <article><div className="authForm">
      <h1>{mode === 'forgot' ? 'Recover access' : mode === 'setup' ? 'Set your password' : 'Welcome back'}</h1>
      {mode === 'login' && <div className="roles" role="group" aria-label="Choose account type">
        <button type="button" className={role === 'owner' ? 'chosen' : ''} aria-pressed={role === 'owner'} onClick={() => setRole('owner')}><Icon name="Settings" size={18} />Owner</button>
        <button type="button" className={role === 'member' ? 'chosen' : ''} aria-pressed={role === 'member'} onClick={() => setRole('member')}><Icon name="UsersRound" size={18} />Member</button>
      </div>}
      <form onSubmit={submit}>
        {mode !== 'setup' && <label><span>{mode === 'forgot' ? 'Email address' : 'Email address'}</span><div className="entry"><Icon name="Mail" size={19} /><input value={email} onChange={e => setEmail(e.target.value)} type="email" autoComplete="email" required /></div></label>}
        {mode === 'login' && <label><span>Password</span><div className="entry password"><Icon name="LockKeyhole" size={19} /><input value={password} onChange={e => setPassword(e.target.value)} type="password" autoComplete="current-password" required /></div></label>}
        {mode === 'setup' && <>
          <label><span>Temporary password (activation only)</span><div className="entry"><Icon name="LockKeyhole" size={19} /><input value={temp} onChange={e => setTemp(e.target.value)} type="password" autoComplete="one-time-code" /></div></label>
          <label><span>New password</span><div className="entry"><Icon name="LockKeyhole" size={19} /><input value={newPassword} onChange={e => setNewPassword(e.target.value)} type="password" minLength={10} autoComplete="new-password" required /></div></label>
        </>}
      {mode === 'login' && <div className="between"><label className="inline"><input checked={remember} onChange={e => setRemember(e.target.checked)} type="checkbox" />Remember me</label><button className="link" type="button" onClick={() => { setMode('forgot'); setError('') }}>Forgot password?</button></div>}
        {mode === 'forgot' && <><div ref={turnstileRef} className="turnstileBox" aria-label="Security verification" /><p className="hint" role="status">{turnstileMessage || 'Complete the security check before requesting recovery.'}</p></>}
        <p className="auth-error" role="status">{error}</p>
        <button className="btn lime wide" type="submit" disabled={busy}>{busy ? 'Working…' : mode === 'login' ? `Sign in as ${role}` : mode === 'forgot' ? 'Send recovery email' : 'Save password'} <Icon name="ChevronRight" size={18} /></button>
      </form>
      {mode !== 'login' && <button className="link gapTop" type="button" onClick={() => { setMode('login'); setError('') }}>Back to sign in</button>}
      {mode === 'login' && <p className="tip"><Icon name="Info" size={16} />Use your registered account credentials.</p>}
    </div></article>
  </div>
}
