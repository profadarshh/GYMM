'use client'
import { useEffect, useState } from 'react'
import { api, money, type Member } from '../lib/api'
import { PageHead, Card, Row, KV, Sheet, useAction, useGo } from './Shared'

type Access = {
  account_id: string
  name: string
  code?: string
  email?: string
  role?: 'member' | 'staff'
  status?: string
  reporting: boolean
  reception: boolean
}
type Queue = {
  enabled: boolean
  list: { id: string; name: string; code: string; category: string; days: number; total: number }[]
}
type Totals = {
  joined: number
  renewals: number
  visitors: number
  visits: number
  peak: number | null
  minutes: number | null
  methods: { method: string; total: string }[]
  plans: { plan: string; total: number }[]
}

export function Business() {
  const [data, set] = useState<Totals>()
  const { run, error, busy } = useAction()
  const load = () => run(async () => set(await api<Totals>('business')))
  useEffect(() => {
    void load()
  }, [])
  return (
    <Card
      cls="gapTop"
      title="Business summary"
      action={
        <button className="link" disabled={busy} onClick={load}>
          Refresh
        </button>
      }
    >
      {error}
      {data?.methods && (
        <>
          <KV label="Today’s visitors">{data.visitors}</KV>
          <KV label="Today’s visits">{data.visits}</KV>
          <KV label="New members this month">{data.joined}</KV>
          <KV label="Renewals this month">{data.renewals}</KV>
          <KV label="Peak hour · last 30 days">
            {data.peak == null ? '—' : String(data.peak).padStart(2, '0') + ':00 IST'}
          </KV>
          <KV label="Average completed visit · 30 days">
            {data.minutes == null ? '—' : data.minutes + ' min'}
          </KV>
          {data.methods.map((m) => (
            <KV key={m.method} label={m.method + ' this month'}>
              {money(Number(m.total))}
            </KV>
          ))}
          {data.plans.map((p) => (
            <KV key={p.plan} label={p.plan}>
              {p.total} active
            </KV>
          ))}
        </>
      )}
    </Card>
  )
}

export function Team() {
  const [data, set] = useState<Queue>()
  const { run, busy, error } = useAction()
  const go = useGo()
  const load = async () => set(await api<Queue>('attention'))
  useEffect(() => {
    void run(load)
  }, [])
  if (!data?.list) return error
  return (
    <>
      <Card
        cls="gapTop"
        title="Needs attention"
        action={
          <button className="link" disabled={busy} onClick={() => run(load)}>
            Refresh
          </button>
        }
      >
        <p className="hint">
          Inactive for 7 or 15 days, or an overdue invoice. Optional inbox reminders respect member alert
          settings. At most one per day.
        </p>
        <button
          className="btn outline"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api('followups', { enabled: !data.enabled })
              await load()
            })
          }
        >
          {data.enabled ? 'Disable reminders' : 'Enable reminders'}
        </button>
        {!data.list.length && <p className="hint">No follow-ups due.</p>}
        {data.list[0]?.total > 100 && <p>Showing 100 of {data.list[0].total}</p>}
        {data.list.map((v) => (
          <Row
            key={v.id + v.category}
            icon="Clock3"
            title={v.name}
            sub={v.code + ' · ' + v.category + ' · ' + v.days + ' days'}
            onClick={() =>
              go(
                v.category === 'Overdue' ? 'billing?search=' + encodeURIComponent(v.code) : 'members/' + v.id,
              )
            }
          />
        ))}
      </Card>
      <Card title="Staff access" cls="gapTop">
        <Row icon="UsersRound" title="Staff management" onClick={() => go('staff')} />
      </Card>
    </>
  )
}

export function StaffManagement() {
  const [data, set] = useState<{ team: Access[] }>()
  const [confirmDisable, setConfirmDisable] = useState(false)
  const [notice, notify] = useState('')
  const [selected, choose] = useState<Access | null>()
  const [search, query] = useState('')
  const [matches, list] = useState<Member[]>([])
  const [failure, fail] = useState('')
  const { run, busy, error } = useAction()
  const load = async () => set(await api<{ team: Access[] }>('staff'))
  useEffect(() => {
    void run(load)
  }, [])
  useEffect(() => {
    list([])
    fail('')
    if (!search.trim() || selected !== null) return
    let live = true
    const timer = setTimeout(
      () =>
        api<{ rows: Member[] }>('directory?search=' + encodeURIComponent(search))
          .then(({ rows }) => {
            if (live) list(rows.filter((m) => m.status === 'active'))
          })
          .catch((e) => {
            if (live) fail(e.message)
          }),
      250,
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [search, selected])
  function save(body: Record<string, unknown>, message: string) {
    void run(async () => {
      await api('staff', body)
      choose(undefined)
      setConfirmDisable(false)
      notify(message)
      await load()
    })
  }
  const creating = selected?.account_id === ''
  const disabled = selected?.status === 'deactivated'
  const enabled = selected?.reception || selected?.reporting
  return (
    <>
      <PageHead title="Staff management" />
      {notice && <p role="status">{notice}</p>}
      <Card
        title="Staff access"
        action={
          <button
            className="btn"
            disabled={busy || !data}
            onClick={() => {
              notify('')
              choose({ account_id: '', role: 'staff', name: '', reception: false, reporting: false })
            }}
          >
            Add staff
          </button>
        }
      >
        {selected === undefined && error}
        <p className="hint">Staff use the Staff sign-in tab. No membership is required.</p>
        <button
          className="link"
          disabled={busy || !data}
          onClick={() => {
            notify('')
            query('')
            choose(null)
          }}
        >
          Link existing member
        </button>
        {!data && !busy && (
          <button className="link" onClick={() => run(load)}>
            Retry
          </button>
        )}
        {data?.team.map((t) => (
          <Row
            icon="UsersRound"
            key={t.account_id}
            title={t.name}
            sub={[
              t.role === 'staff'
                ? t.status === 'deactivated'
                  ? 'Disabled'
                  : t.status === 'pending'
                    ? 'Invited'
                    : 'Staff'
                : t.code,
              t.reception ? 'Reception' : '',
              t.reporting ? 'Reporting' : '',
            ]
              .filter(Boolean)
              .join(' · ')}
            onClick={() => choose(t)}
          />
        ))}
      </Card>
      {selected !== undefined && (
        <Sheet
          title={creating ? 'Add staff' : selected === null ? 'Link existing member' : 'Staff access'}
          close={() => {
            if (!busy) {
              setConfirmDisable(false)
              choose(undefined)
            }
          }}
        >
          {confirmDisable && selected ? (
            <>
              <p>Disable {selected.name}’s staff login and sign them out immediately?</p>
              {error}
              <button
                className="btn wide gapTop"
                disabled={busy}
                onClick={() =>
                  save(
                    { id: selected.account_id, reception: false, reporting: false },
                    'Staff login disabled.',
                  )
                }
              >
                Confirm disable
              </button>
              <button className="link wide" disabled={busy} onClick={() => setConfirmDisable(false)}>
                Cancel
              </button>
            </>
          ) : selected === null ? (
            <>
              <p className="hint">Linked members continue to use Member sign-in.</p>
              <label>
                Find active account
                <input type="search" value={search} onChange={(e) => query(e.target.value)} />
              </label>
              {failure && <p role="alert">{failure}</p>}
              {matches.map((m) => (
                <Row
                  icon="UsersRound"
                  key={m.id}
                  title={m.name}
                  sub={m.code + ' · ' + m.email}
                  onClick={() =>
                    choose(
                      data?.team.find((t) => t.account_id === m.id) || {
                        account_id: m.id,
                        name: m.name,
                        code: m.code || '',
                        reporting: false,
                        reception: false,
                      },
                    )
                  }
                />
              ))}
            </>
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const { reception, reporting, account_id: id } = selected
                  if (selected.role === 'staff' && !enabled) {
                    setConfirmDisable(true)
                    return
                  }
                  if (creating) {
                    const fields = Object.fromEntries(new FormData(e.currentTarget))
                    save({ ...fields, action: 'create', reception, reporting }, 'Staff invitation queued.')
                  } else {
                    save(
                      { id, reception, reporting },
                      disabled ? 'New invitation queued.' : enabled ? 'Access saved.' : 'Access removed.',
                    )
                  }
                }}
              >
                {creating ? (
                  <>
                    <label>
                      Full name
                      <input name="name" maxLength={80} required />
                    </label>
                    <label>
                      Email address
                      <input name="email" type="email" maxLength={254} required />
                    </label>
                    <label>
                      Phone
                      <input name="phone" type="tel" maxLength={20} required />
                    </label>
                    <p className="hint">
                      Select at least one permission. The email invitation is valid for 24 hours.
                    </p>
                  </>
                ) : (
                  <>
                    <h3>{selected.name}</h3>
                    <p className="hint">{selected.email || selected.code}</p>
                    {selected.status === 'pending' && (
                      <button
                        type="button"
                        className="link"
                        disabled={busy}
                        onClick={() =>
                          save({ id: selected.account_id, action: 'resend' }, 'New invitation queued.')
                        }
                      >
                        Resend invitation
                      </button>
                    )}
                  </>
                )}
                <label>
                  Reception
                  <select
                    value={String(selected.reception)}
                    onChange={(e) => choose({ ...selected, reception: e.target.value === 'true' })}
                  >
                    <option value="false">No access</option>
                    <option value="true">Scan member QR codes</option>
                  </select>
                </label>
                <label>
                  Reporting
                  <select
                    value={String(selected.reporting)}
                    onChange={(e) => choose({ ...selected, reporting: e.target.value === 'true' })}
                  >
                    <option value="false">No access</option>
                    <option value="true">View activity and payment totals</option>
                  </select>
                </label>
                {error}
                {!creating && !disabled && selected.role === 'staff' && !enabled && (
                  <p className="hint">
                    Removing both permissions disables this login and signs the employee out.
                  </p>
                )}
                <button
                  className="btn"
                  disabled={
                    busy ||
                    (!enabled && (disabled || !data?.team.some((t) => t.account_id === selected.account_id)))
                  }
                >
                  {creating
                    ? 'Send invitation'
                    : disabled
                      ? 'Reinvite staff'
                      : enabled
                        ? 'Save access'
                        : 'Remove access'}
                </button>
                {!creating && !disabled && selected.role === 'staff' && enabled && (
                  <button
                    type="button"
                    className="link"
                    disabled={busy}
                    onClick={() => setConfirmDisable(true)}
                  >
                    Disable login
                  </button>
                )}
              </form>
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
