'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { Brand, Icon } from './Icon'
import { ThemeButton } from './PortalProvider'
import { Turnstile } from './Turnstile'

export function LoginScreen({
  gymName,
  onAuthenticated,
}: {
  gymName: string
  onAuthenticated: () => Promise<void>
}) {
  const [role, setRole] = useState<'owner' | 'member' | 'staff'>('owner')
  const [mode, setMode] = useState<'login' | 'forgot' | 'activation' | 'reset'>('login')
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [verification, setVerification] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const login = mode === 'login',
    forgot = mode === 'forgot'

  useEffect(() => {
    const portal = new URLSearchParams(location.search).get('portal')
    if (portal === 'staff' || location.pathname.split('/')[1] === 'staff') setRole('staff')
    else if (portal === 'member') setRole('member')
    const match = location.hash.match(/^#(activation|reset)=(.+)$/)
    if (match) {
      setToken(match[2])
      setMode(match[1] === 'activation' ? 'activation' : 'reset')
      history.replaceState(history.state, '', location.pathname + location.search)
    }
  }, [])
  function change(next: 'login' | 'forgot' | 'activation' | 'reset') {
    setError('')
    setNotice('')
    setVisible(false)
    setVerification('')
    setMode(next)
    if (next === 'login') setToken('')
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || ((forgot || login) && !verification)) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (forgot) {
        await api('auth/forgot', { email: email.trim(), turnstileToken: verification })
        change('login')
        setNotice('If that account exists, recovery instructions have been sent.')
      } else if (!login) {
        const account = await api<{ role: string }>('auth/setup', {
          token,
          temp: form.get('temp') || undefined,
          password: form.get('password'),
        })
        change('login')
        if (account?.role === 'staff' || account?.role === 'member') setRole(account.role)
        setNotice('Password updated. Sign in with your new password.')
      } else {
        const result = await api<{ activation?: string }>('auth/login', {
          role: role === 'owner' ? 'admin' : role,
          email: email.trim(),
          password: form.get('password'),
          turnstileToken: verification,
          remember: form.has('remember'),
        })
        if (result.activation) {
          setToken(result.activation)
          change('activation')
          return
        }
        await onAuthenticated()
      }
    } catch (cause) {
      if (forgot || login) {
        setVerification('')
        setAttempt((n) => n + 1)
      }
      setError(cause instanceof Error ? cause.message : 'Unable to continue. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={'signin ' + role}>
      <div className="authPic">
        <Brand name={gymName} />
        <ThemeButton />
        <div className="photoCopy" aria-hidden="true">
          One more <i>rep</i>
        </div>
      </div>
      <article>
        <div className="authForm">
          <h1>{login ? 'Welcome back' : forgot ? 'Recover access' : 'Set your password'}</h1>
          {login && (
            <div className="roles" role="group" aria-label="Choose account type">
              {(['owner', 'member', 'staff'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  disabled={busy}
                  className={role === kind ? 'chosen' : ''}
                  aria-pressed={role === kind}
                  onClick={() => {
                    setRole(kind)
                    setVisible(false)
                    setError('')
                  }}
                >
                  <Icon name={kind === 'owner' ? 'UserRoundCog' : kind === 'staff' ? 'UsersRound' : 'Dumbbell'} size={18} />
                  {kind === 'owner' ? 'Owner' : kind === 'staff' ? 'Staff' : 'Member'}
                </button>
              ))}
            </div>
          )}
          <form key={mode} onSubmit={submit}>
            {(forgot || login) && (
              <label>
                <span>Email address</span>
                <div className="entry">
                  <Icon name="Mail" />
                  <input
                    name="email"
                    type="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </label>
            )}
            {mode === 'activation' && (
              <label>
                <span>Temporary password</span>
                <div className="entry">
                  <Icon name="LockKeyhole" />
                  <input name="temp" type="password" autoComplete="one-time-code" required />
                </div>
              </label>
            )}
            {!forgot && (
              <div className="passwordField">
                <label htmlFor="password">
                  <span>{login ? 'Password' : 'New password'}</span>
                </label>
                <div className="entry password">
                  <Icon name="LockKeyhole" />
                  <input
                    name="password"
                    id="password"
                    type={visible ? 'text' : 'password'}
                    required
                    minLength={login ? undefined : 10}
                    autoComplete={login ? 'current-password' : 'new-password'}
                  />
                  <button
                    className="ico"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    type="button"
                    onClick={() => setVisible(!visible)}
                  >
                    <Icon name={visible ? 'EyeOff' : 'Eye'} />
                  </button>
                </div>
              </div>
            )}
            {login && (
              <div className="between">
                <label className="inline">
                  <input name="remember" type="checkbox" />
                  Remember me
                </label>
                <button type="button" disabled={busy} className="link" onClick={() => change('forgot')}>
                  Forgot password?
                </button>
              </div>
            )}
            {(login || forgot) && <Turnstile action={login ? 'login' : 'forgot'} key={attempt} onToken={setVerification} />}
            <div className="error" role="alert">
              {error}
            </div>
            {notice && (
              <p className="hint" role="status">
                {notice}
              </p>
            )}
            <button className="btn wide" disabled={busy || ((forgot || login) && !verification)}>
              {busy
                ? 'Working…'
                : login
                  ? 'Sign in as ' + role
                  : forgot
                    ? 'Send recovery email'
                    : 'Save password'}
              {login && (
                <svg
                  className="icon"
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 12h16m-7-7 7 7-7 7" />
                </svg>
              )}
            </button>
          </form>
          {login ? (
            <p className="tip">
              <Icon name="Info" size={16} />
              Use your registered email address
            </p>
          ) : (
            <button type="button" disabled={busy} className="link gapTop" onClick={() => change('login')}>
              Back to sign in
            </button>
          )}
        </div>
      </article>
    </main>
  )
}
