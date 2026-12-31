'use client'
import { useEffect, useState } from 'react'
import { api, money, type Member } from '../lib/api'
import { Card, Row, KV, Sheet, useAction, useGo } from './Shared'

type Access = { account_id: string; name: string; code: string; reporting: boolean; reception: boolean }
type Queue = {
  enabled: boolean
  team: Access[]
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
  const [selected, choose] = useState<Access | null>()
  const [search, query] = useState('')
  const [matches, list] = useState<Member[]>([])
  const [failure, fail] = useState('')
  const { run, busy, error } = useAction()
  const go = useGo()
  const load = async () => set(await api<Queue>('attention'))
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
  function save(reception: boolean, reporting: boolean) {
    if (!selected) return
    void run(async () => {
      await api('staff', { id: selected.account_id, reception, reporting })
      await load()
      choose(undefined)
    })
  }
  if (!data?.team) return error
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
      <Card
        cls="gapTop"
        title="Staff access"
        action={
          <button
            className="link"
            onClick={() => {
              query('')
              choose(null)
            }}
          >
            Add staff
          </button>
        }
      >
        {selected === undefined && error}
        <p className="hint">Grant access to an active account. Staff sign in through the member portal.</p>
        {data.team.map((t) => (
          <Row
            icon="UsersRound"
            key={t.account_id}
            title={t.name}
            sub={[t.code, t.reception ? 'Reception' : '', t.reporting ? 'Reporting' : '']
              .filter(Boolean)
              .join(' · ')}
            onClick={() => choose(t)}
          />
        ))}
      </Card>
      {selected !== undefined && (
        <Sheet
          title="Staff access"
          close={() => {
            if (!busy) choose(undefined)
          }}
        >
          {selected === null ? (
            <>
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
                      data.team.find((t) => t.account_id === m.id) || {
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
              <h3>
                {selected.name} · {selected.code}
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  save(selected.reception, selected.reporting)
                }}
              >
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
                <button
                  className="btn"
                  disabled={
                    busy ||
                    (!selected.reception &&
                      !selected.reporting &&
                      !data.team.some((t) => t.account_id === selected.account_id))
                  }
                >
                  {selected.reception ||
                  selected.reporting ||
                  !data.team.some((t) => t.account_id === selected.account_id)
                    ? 'Save access'
                    : 'Remove access'}
                </button>
              </form>
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
