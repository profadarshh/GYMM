'use client'
import { useState, useEffect } from 'react'
import { api, formatDate, shift } from '../lib/api'
import { Icon } from './Icon'
import { useVisits } from './Attendance'
import { method, time } from './Dashboard'
import { Card, PageHead, Sheet, Avatar, Empty, useAction, useGo, type Props } from './Shared'

export function Reports({ state }: Props) {
  const go = useGo()
  const today = state.gym.today
  const [type, setType] = useState('Attendance')
  const [who, setWho] = useState('')
  const [from, setFrom] = useState(today.slice(0, 7) + '-01')
  const [to, setTo] = useState(today)
  const [mode, setMode] = useState('')
  const { busy, run, error } = useAction()
  const { visits, pending: waiting, error: issue } = useVisits(state, from, to, type === 'Attendance')
  const byId = new Map(state.members.map((m) => [m.id, m]))
  const attendance = type === 'Attendance',
    renewals = type === 'Expirations',
    completed = type === 'Renewals'
  type Renewal = { id: string; member_id: string; renewed: string; plan_name: string; expires_on: string }
  const [renewed, show] = useState<{ key: string; rows: Renewal[]; error?: string }>()
  const key = from + ':' + to
  useEffect(() => {
    if (!completed || !from || !to || from > to) return
    let live = true
    api<{ rows: Renewal[] }>('renewals?from=' + from + '&to=' + to)
      .then((data) => {
        if (live) show({ key, rows: data.rows })
      })
      .catch((e) => {
        if (live) show({ key, error: e.message, rows: [] })
      })
    return () => {
      live = false
    }
  }, [key, completed, from, to, state])
  const pending = completed ? renewed?.key !== key : waiting
  const failure = issue || (completed && renewed?.key === key ? renewed.error : '')
  const cols = [
    'Member',
    attendance ? 'Visit date' : renewals ? 'Expiry' : completed ? 'Renewed' : 'Joined',
    attendance ? 'Time' : 'Plan',
    attendance ? 'Method' : completed ? 'New expiry' : 'Status',
  ]
  const rows = (
    attendance
      ? visits.map((v) => ({
          id: v.id,
          member: byId.get(v.member_id),
          date: v.gym_date,
          info: time(v.checked_in_at),
          status: method(v),
        }))
      : completed
        ? (renewed?.key === key ? renewed.rows : []).map((r) => ({
            id: r.id,
            member: byId.get(r.member_id),
            date: r.renewed,
            info: r.plan_name,
            status: r.expires_on,
          }))
        : state.members.map((m) => ({
            id: m.id,
            member: m,
            date: (renewals ? m.expires_on : m.created_at)?.slice(0, 10) || '',
            info: m.plan || '—',
            status: m.validity || m.status,
          }))
  ).filter((r) => r.date >= from && r.date <= to && (!who || r.member?.id === who))
  async function download(format: string) {
    await api('export', { format, type })
    const data = [
      ['ID', 'Member', 'Email', ...cols.slice(1)],
      ...rows.map((r) => [
        r.member?.code || '',
        r.member?.name || '',
        r.member?.email || '',
        r.date,
        r.info,
        r.status,
      ]),
    ]
    if (format === 'PDF') {
      setMode('')
      requestAnimationFrame(() => window.print())
      return
    }
    const filename = type + '-' + from + '-' + to
    if (format === 'XLSX') {
      const { default: write } = await import('write-excel-file/browser')
      await write(
        data.map((row) => row.map((value) => ({ value }))),
        { columns: [18, 32, 45, 18, 18, 18].map((width) => ({ width })) },
      ).toFile(filename + '.xlsx')
    } else {
      const csv =
        '\ufeff' +
        data
          .map((row) =>
            row.map((v) => '"' + v.replace(/^([\s=+@-])/, "'$1").replaceAll('"', '""') + '"').join(','),
          )
          .join('\r\n')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
      link.download = filename + '.csv'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }
    setMode('')
  }
  return (
    <>
      <PageHead
        title="Reports"
        action={
          <button
            className="btn"
            disabled={!rows.length || !!failure || pending}
            onClick={() => setMode('export')}
          >
            <Icon name="Download" size={19} />
            Export
          </button>
        }
      />
      <section className="card filterbar">
        <label>
          Report
          <select
            value={type}
            onChange={(e) => {
              const next = e.target.value
              setType(next)
              setFrom(next === 'Expirations' ? today : today.slice(0, 7) + '-01')
              setTo(next === 'Expirations' ? shift(today, 30) : today)
            }}
          >
            <option>Attendance</option>
            <option>New members</option>
            <option>Expirations</option>
            <option>Renewals</option>
          </select>
        </label>
        <label>
          Member
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">All members</option>
            {state.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {attendance ? 'Visit' : renewals ? 'Expiry' : completed ? 'Renewal' : 'Joining'} period
          <button className="datebox" onClick={() => setMode('range')}>
            <Icon name="CalendarDays" size={19} />
            {formatDate(from)} – {formatDate(to)}
          </button>
        </label>
      </section>
      <Card title={type} action={<span className="tag">{rows.length} records</span>}>
        {failure ? (
          <p role="alert">{failure}</p>
        ) : pending ? (
          'Loading…'
        ) : rows.length ? (
          <>
            <div className="columnHead reportLine">
              {cols.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
            {rows.map((r) => (
              <button
                key={r.id}
                className="row reportLine"
                disabled={!r.member}
                onClick={() => go('members/' + r.member?.id)}
              >
                {r.member && <Avatar person={r.member} />}
                <span className="grow">
                  <strong>{r.member?.name}</strong>
                  <small>{r.member?.code}</small>
                </span>
                <span className="desktopDetail">{formatDate(r.date)}</span>
                <span className="desktopDetail">{r.info}</span>
                <span className="desktopDetail">{r.status}</span>
                <span className="right mobileDetail">
                  <strong>{formatDate(r.date)}</strong>
                  <small>
                    {r.info} · {r.status}
                  </small>
                </span>
                <Icon name="ChevronRight" size={16} />
              </button>
            ))}
          </>
        ) : (
          <Empty title="No matching records" sub="Choose another period or member." icon="FileText" />
        )}
      </Card>
      {mode === 'range' && (
        <Sheet title="Date range" close={() => setMode('')}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              setFrom(String(data.get('from')))
              setTo(String(data.get('to')))
              setMode('')
            }}
          >
            <label>
              From
              <input type="date" required name="from" defaultValue={from} />
            </label>
            <label>
              To
              <input type="date" required name="to" defaultValue={to} />
            </label>
            <button className="btn">Apply</button>
          </form>
        </Sheet>
      )}
      {mode === 'export' && (
        <Sheet title="Export" close={() => setMode('')}>
          {['CSV', 'XLSX', 'PDF'].map((f) => (
            <button
              key={f}
              disabled={busy}
              className="btn outline wide gapTop"
              onClick={() => run(() => download(f))}
            >
              {f}
            </button>
          ))}
          {error}
        </Sheet>
      )}
    </>
  )
}
