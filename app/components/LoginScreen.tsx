'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '../lib/api'
import { Icon } from './Icon'

export function LoginScreen({ gymName = 'Algions Gym' }: { gymName?: string }) {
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

  useEffect(() => {
    const hash = window.location.hash
    const match = hash.match(/^#(activation|reset)=(.+)$/)
    if (match) {
      setToken(match[2])
      setMode('setup')
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`)
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'forgot') {
        await api('auth/forgot', { email })
        setError('If that account exists, recovery instructions have been sent.')
        return
      }
      if (mode === 'setup') {
        await api('auth/setup', { token, temp: temp || undefined, password: newPassword })
        setMode('login')
        setPassword('')
        setError('Password updated. Sign in with your new password.')
        return
      }
      await api('auth/login', { role: role === 'owner' ? 'admin' : 'member', email, password, remember })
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
        <p className="auth-error" role="status">{error}</p>
        <button className="btn lime wide" type="submit" disabled={busy}>{busy ? 'Working…' : mode === 'login' ? `Sign in as ${role}` : mode === 'forgot' ? 'Send recovery email' : 'Save password'} <Icon name="ChevronRight" size={18} /></button>
      </form>
      {mode !== 'login' && <button className="link gapTop" type="button" onClick={() => { setMode('login'); setError('') }}>Back to sign in</button>}
      {mode === 'login' && <p className="tip"><Icon name="Info" size={16} />Use your registered account credentials.</p>}
    </div></article>
  </div>
}
