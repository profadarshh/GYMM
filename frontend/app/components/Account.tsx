'use client'
import { useState, useRef, type FormEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { api, formatStamp, type Notice } from '../lib/api'
import { Icon } from './Icon'
import { usePortal } from './PortalProvider'
import { SignOut } from './PortalShell'
import { Row, PageHead, Empty, Card, Sheet, Avatar, KV, useAction, useGo, type Props } from './Shared'
import { PopupManager } from './Popup'

import { ImageEditor } from './ImageEditor'
import { InstallApp } from './InstallApp'

export function Profile({ state: { a }, refresh }: Props) {
  const { name, signOut } = usePortal()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [photo, setPhoto] = useState<'empty' | 'pending' | 'ready'>('empty')
  const [photoPreview, setPhotoPreview] = useState('')
  const [mode, setMode] = useState('')
  const { run, error, busy } = useAction()
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (mode === 'edit' && photo === 'pending') return
    const data = new FormData(e.currentTarget)
    void run(async () => {
      if (mode === 'password') {
        if (data.get('password') !== data.get('repeat')) throw Error('Passwords do not match.')
        await api('password', { password: data.get('password'), current: data.get('current') })
        signOut()
      } else {
        await api('profile', {
          name: data.get('name'),
          phone: data.get('phone'),
          avatar: canvas.current?.toDataURL('image/jpeg', 0.83),
        })
        await refresh()
      }
      setMode('')
    })
  }
  return (
    <>
      <PageHead
        title="Profile"
        action={
          <button
            className="btn"
            onClick={() => {
              setPhoto('empty')
              setPhotoPreview('')
              setMode('edit')
            }}
          >
            <Icon name="Pencil" size={19} />
            Edit profile
          </button>
        }
      />
      <section className="card compact">
        <div className="identity">
          <Avatar person={a} />
          <h2>{a.name}</h2>
          <span className="tag">{a.role === 'admin' ? 'Gym owner' : 'Member'}</span>
        </div>
        <KV label="Email">{a.email}</KV>
        <KV label="Phone">{a.phone || 'Not added'}</KV>
        <KV label="Gym">{name}</KV>
        {a.role === 'member' && <KV label="Member ID">{a.code}</KV>}
        <Row icon="KeyRound" title="Change password" onClick={() => setMode('password')} />
        <InstallApp />
        <SignOut />
      </section>
      {mode && (
        <Sheet title={mode === 'edit' ? 'Edit profile' : 'Change password'} close={() => setMode('')}>
          <form onSubmit={submit}>
            {mode === 'edit' ? (
              <>
                <label>
                  Name
                  <input name="name" required maxLength={80} defaultValue={a.name} />
                </label>
                <label>
                  Phone
                  <input name="phone" type="tel" required defaultValue={a.phone} />
                </label>
                <ImageEditor avatar canvas={canvas} onStatus={setPhoto} disabled={busy} />
                {photo === 'ready' && (
                  <button
                    type="button"
                    className="btn outline"
                    onClick={() => setPhotoPreview(canvas.current?.toDataURL('image/jpeg', 0.9) || '')}
                  >
                    <Icon name="Eye" size={18} />
                    Preview photo
                  </button>
                )}
              </>
            ) : (
              <>
                <label>
                  Current password
                  <input type="password" autoComplete="current-password" name="current" required />
                </label>
                <label>
                  New password
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    required
                  />
                </label>
                <label>
                  Confirm password
                  <input name="repeat" type="password" autoComplete="new-password" required />
                </label>
              </>
            )}
            {error}
            <button className="btn" disabled={busy || (mode === 'edit' && photo === 'pending')}>
              {mode === 'edit' ? 'Save profile' : 'Update password'}
            </button>
          </form>
        </Sheet>
      )}
      {photoPreview && (
        <Sheet title="Photo preview" close={() => setPhotoPreview('')}>
          <div className="photoPreviewFrame">
            <img className="photoPreview" src={photoPreview} alt="Profile photo preview" />
          </div>
          <button className="btn wide" type="button" onClick={() => setPhotoPreview('')}>
            Continue editing
          </button>
        </Sheet>
      )}
    </>
  )
}

export function Settings({ state, refresh }: Props) {
  const { preferences: p, update, replay, name } = usePortal()
  const { gym: g } = state
  const go = useGo()
  const owner = state.a.role === 'admin'
  const params = useSearchParams()
  const [edit, setEdit] = useState(owner && params.has('gym'))
  const [popup, setPopup] = useState(false)
  const settingsForm = useRef<HTMLFormElement>(null)
  const [locating, setLocating] = useState(false)
  const [locationMessage, setLocationMessage] = useState('')
  const { busy, run, error } = useAction()
  const toggle = (on: boolean) => <span className={'toggle ' + (on ? 'checked' : '')} />
  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationMessage('Location is unavailable in this browser.')
      return
    }
    setLocating(true)
    setLocationMessage('Finding the device location…')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const form = settingsForm.current
        if (form) {
          ;(form.elements.namedItem('lat') as HTMLInputElement).value = position.coords.latitude.toFixed(6)
          ;(form.elements.namedItem('lon') as HTMLInputElement).value = position.coords.longitude.toFixed(6)
        }
        setLocating(false)
        setLocationMessage('Location found. Save changes to use these coordinates.')
      },
      (reason) => {
        setLocating(false)
        setLocationMessage(
          reason.code === reason.PERMISSION_DENIED
            ? 'Allow location access in the browser settings, then try again.'
            : 'Could not get the current location. Check GPS and network access.',
        )
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    )
  }
  async function push() {
    let token = ''
    if (!state.deviceEnabled) {
      if (!state.firebase || !state.vapid || !('Notification' in window) || !('serviceWorker' in navigator))
        throw Error('Push notifications are unavailable on this device.')
      if ((await Notification.requestPermission()) !== 'granted')
        throw Error('Allow notifications in browser settings.')
      const { getApps, initializeApp } = await import('firebase/app')
      const { getMessaging, getToken } = await import('firebase/messaging')
      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
      token = await getToken(getMessaging(getApps()[0] || initializeApp(state.firebase)), {
        vapidKey: state.vapid,
        serviceWorkerRegistration: registration,
      })
      if (!token) throw Error('Could not register this device.')
    }
    await api('push', { token })
    await refresh()
  }
  return (
    <>
      <PageHead title="Settings" />
      <div className="two equal">
        <div>
          <Card title="Preferences">
            <Row
              icon="Moon"
              title="Dark mode"
              pressed={p.dark}
              end={toggle(p.dark)}
              onClick={() => update({ dark: !p.dark })}
            />
            <Row
              icon="Bell"
              title="Notification badge"
              sub="Show unread alerts on the bell"
              end={toggle(p.alerts)}
              pressed={p.alerts}
              onClick={() => update({ alerts: !p.alerts })}
            />
            {state.firebase && (
              <Row
                icon="BellRing"
                title="Browser notifications"
                onClick={() => run(push)}
                pressed={!!state.deviceEnabled}
                end={toggle(!!state.deviceEnabled)}
              />
            )}
            {!edit && error}
            <Row icon="UserRound" title="Profile" onClick={() => go('profile')} />
          </Card>
          <Card title="Accent colour" cls="gapTop">
            <div className="accents">
              {[
                ['iron', 'Gold'],
                ['cobalt', 'Cobalt'],
                ['violet', 'Violet'],
                ['ink', 'Ink'],
              ].map(([id, label]) => (
                <button key={id} aria-pressed={p.accent === id} onClick={() => update({ accent: id })}>
                  <i className={'swatch ' + (id === 'iron' ? 'yellow' : id)}>
                    {p.accent === id && <Icon name="Check" size={18} />}
                  </i>
                  {label}
                </button>
              ))}
            </div>
          </Card>
        </div>
        <div>
          <Card title="Motion">
            <Row icon="Dumbbell" title="Replay intro" sub="Watch the bar load to 100 kg" onClick={replay} />
            <Row
              icon="Activity"
              title="Reduce motion"
              sub="Skip loading animations"
              pressed={p.still}
              end={toggle(p.still)}
              onClick={() => update({ still: !p.still })}
            />
          </Card>
          <Card title={owner ? 'Gym settings' : 'Gym contact'} cls="gapTop">
            {owner ? (
              <>
                <Row icon="Dumbbell" title={name} sub="Edit gym name" onClick={() => setEdit(true)} />
                <Row
                  icon="MapPin"
                  title="Check-in radius"
                  sub={g.radius_m + ' m'}
                  onClick={() => setEdit(true)}
                />
                <Row icon="Image" title="Manage popup" onClick={() => setPopup(true)} />
              </>
            ) : (
              <>
                <KV label="Address">{g.address || '—'}</KV>
                <KV label="Contact">{g.contact || '—'}</KV>
              </>
            )}
          </Card>
        </div>
      </div>
      {popup && <PopupManager close={() => setPopup(false)} />}
      {edit && (
        <Sheet title="Gym settings" close={() => setEdit(false)}>
          <form
            ref={settingsForm}
            onSubmit={(e) => {
              e.preventDefault()
              const data = Object.fromEntries(new FormData(e.currentTarget))
              void run(async () => {
                await api('settings', data)
                await refresh()
                setEdit(false)
              })
            }}
          >
            <label>
              Gym name
              <input name="name" defaultValue={g.name || name} required maxLength={120} />
            </label>
            <label>
              Address
              <input name="address" defaultValue={g.address || ''} />
            </label>
            <label>
              Contact
              <input name="contact" defaultValue={g.contact || ''} />
            </label>
            <div className="locationTools" role="group" aria-label="Automatic location">
              <span>
                <strong>Gym location</strong>
                <small>{locationMessage || 'Use the device GPS to fill latitude and longitude.'}</small>
              </span>
              <button type="button" className="btn outline" disabled={busy || locating} onClick={useCurrentLocation}>
                <Icon name="MapPin" size={18} />
                {locating ? 'Finding…' : 'Use current location'}
              </button>
            </div>
            <label>
              Latitude
              <input name="lat" type="number" step="any" min="-90" max="90" defaultValue={g.latitude ?? ''} />
            </label>
            <label>
              Longitude
              <input
                name="lon"
                type="number"
                step="any"
                min="-180"
                max="180"
                defaultValue={g.longitude ?? ''}
              />
            </label>
            <label>
              Check-in radius (m)
              <input name="radius" type="number" min="10" max="2000" required defaultValue={g.radius_m} />
            </label>
            <label>
              GPS accuracy (m)
              <input name="accuracy" type="number" min="1" max="500" required defaultValue={g.accuracy} />
            </label>
            <label>
              Reminder days
              <input name="reminders" required defaultValue={g.reminders} />
            </label>
            {error}
            <button className="btn" disabled={busy}>
              Save changes
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}

export function Notifications({ state, refresh }: Props) {
  const owner = state.a.role === 'admin'
  const [tab, setTab] = useState('Inbox')
  const [notice, setNotice] = useState<Notice>()
  const [create, setCreate] = useState(false)
  const [draft, setDraft] = useState<Record<string, FormDataEntryValue>>()
  const { run, busy, error } = useAction()
  const unread = state.notes.filter((n) => !n.read_at)
  const inbox = tab === 'Inbox' || tab === 'Unread'
  const items = tab === 'Unread' ? unread : state.notes
  const mark = (id?: string) =>
    run(async () => {
      await api('read', { id })
      await refresh()
    })
  return (
    <>
      <PageHead
        title="Notifications"
        action={
          owner && (
            <button className="btn" onClick={() => setCreate(true)}>
              <Icon name="Plus" size={19} />
              Create
            </button>
          )
        }
      />
      <div className="toolbar">
        <div className="tabs">
          {(owner ? ['Inbox', 'Unread', 'Sent', 'Delivery'] : ['Inbox', 'Unread']).map((t) => (
            <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>
              {t}
              {t === 'Unread' ? ' (' + unread.length + ')' : ''}
            </button>
          ))}
        </div>
      </div>
      <Card
        title={tab === 'Inbox' ? 'All messages' : tab}
        action={
          inbox &&
          !!unread.length && (
            <button className="link" onClick={() => mark()}>
              Mark all read
            </button>
          )
        }
      >
        {inbox &&
          items.map((n) => (
            <button
              className={'row message ' + (n.read_at ? '' : 'unread')}
              key={n.id}
              onClick={() => {
                setNotice(n)
                if (!n.read_at) void mark(n.id)
              }}
            >
              <span className="symbol">
                <Icon name="Bell" />
              </span>
              <span className="grow">
                <strong>{n.title}</strong>
                <small>{n.body}</small>
                <small>{formatStamp(n.created_at)}</small>
              </span>
            </button>
          ))}
        {tab === 'Sent' &&
          state.campaigns?.map((n) => (
            <Row
              key={n.id}
              icon="Megaphone"
              title={n.title}
              sub={n.body}
              end={<small>{formatStamp(n.sent || n.due)}</small>}
            />
          ))}
        {tab === 'Delivery' &&
          state.jobs?.map((job) => (
            <Row
              key={job.id}
              icon={job.channel === 'Email' ? 'Mail' : 'Bell'}
              title={job.title || job.channel}
              sub={job.status}
              end={
                job.status === 'Failed' && (
                  <button
                    className="btn outline small"
                    onClick={() =>
                      run(async () => {
                        await api('retry', { id: job.id })
                        await refresh()
                      })
                    }
                  >
                    Retry
                  </button>
                )
              }
            />
          ))}
        {!(inbox ? items : tab === 'Sent' ? state.campaigns : state.jobs)?.length && (
          <Empty title="You’re all caught up" sub="There are no messages here." icon="CheckCheck" />
        )}
        {!create && error}
      </Card>
      {notice && (
        <Sheet title="Notification" close={() => setNotice(undefined)}>
          <div className="reading">
            <h3>{notice.title}</h3>
            <p>{notice.body}</p>
          </div>
          <small>{formatStamp(notice.created_at)}</small>
        </Sheet>
      )}
      {create && (
        <Sheet
          title={draft ? 'Preview announcement' : 'New announcement'}
          close={() => {
            setCreate(false)
            setDraft(undefined)
          }}
        >
          <form
            hidden={!!draft}
            onSubmit={(e) => {
              e.preventDefault()
              setDraft(Object.fromEntries(new FormData(e.currentTarget)))
            }}
          >
            <label>
              Audience
              <select name="id">
                <option value="">All members</option>
                {state.members
                  .filter((m) => m.status === 'active')
                  .map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Title
              <input name="title" required maxLength={120} />
            </label>
            <label>
              Message
              <textarea name="body" required maxLength={1000} />
            </label>
            <button className="btn">Preview</button>
          </form>
          {draft && (
            <>
              <div className="reading">
                <h3>{String(draft.title)}</h3>
                <p>{String(draft.body)}</p>
              </div>
              <div className="pair gapTop">
                <button className="btn outline" onClick={() => setDraft(undefined)}>
                  Edit
                </button>
                <button
                  disabled={busy}
                  className="btn"
                  onClick={() =>
                    run(async () => {
                      await api('announce', draft)
                      setDraft(undefined)
                      setCreate(false)
                      await refresh()
                    })
                  }
                >
                  Publish
                </button>
              </div>
              {error}
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
