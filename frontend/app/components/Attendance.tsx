'use client'
import { useEffect, useState, Fragment } from 'react'
import { useSearchParams } from 'next/navigation'
import { api, formatDate, formatStamp, type Visit, type PortalState } from '../lib/api'
import { Icon } from './Icon'
import { method, time, VisitRow } from './Dashboard'
import { useGo, PageHead, Empty, Row, Sheet, KV, useAction, type Props } from './Shared'

export function useVisits(state: PortalState, from: string, to: string, enabled = true) {
  const [result, setResult] = useState<{ key: string; visits: Visit[] }>()
  const [error, setError] = useState('')
  const key = from + ':' + to
  useEffect(() => {
    let current = true
    setError('')
    if (!from || !to || from > to) {
      setError('Choose a valid date range.')
      return
    }
    if (!enabled) return
    api<{ visits: Visit[] }>('visits?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to))
      .then((data) => {
        if (current) setResult({ key, visits: data.visits })
      })
      .catch((e) => {
        if (current) setError(e.message)
      })
    return () => {
      current = false
    }
  }, [state, key, from, to, enabled])
  return {
    visits: result?.key === key ? result.visits : [],
    pending: enabled && result?.key !== key && !error,
    error,
  }
}

export function Attendance({ state, refresh }: Props) {
  const params = useSearchParams(),
    go = useGo()
  const owner = state.a.role === 'admin'
  const initial = params.get('day') || ''
  const validDate =
    /^\d{4}-(0[1-9]|1[012])-(0[1-9]|[12]\d|3[01])$/.test(initial) &&
    new Date(initial).toISOString().slice(0, 10) === initial
  const [day, setDay] = useState(validDate ? initial : '')
  const [month, setMonth] = useState((day || state.gym.today).slice(0, 7))
  const [calendar, setCalendar] = useState(!!day)
  const [check, setCheck] = useState(owner && params.has('check'))
  const [visit, setVisit] = useState<Visit>()
  const { run, busy, error } = useAction()
  const first = month + '-01'
  const last = new Date(first + 'T12:00Z')
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  const { visits, pending, error: failure } = useVisits(state, first, last.toISOString().slice(0, 10))
  const list = visits.filter((v) => !day || day === v.gym_date)
  const totals = new Map<string, number>()
  for (const v of visits) totals.set(v.gym_date, (totals.get(v.gym_date) || 0) + 1)
  function move(n: number) {
    const d = new Date(first + 'T12:00Z')
    d.setUTCMonth(d.getUTCMonth() + n)
    setMonth(d.toISOString().slice(0, 7))
    setDay('')
  }
  return (
    <>
      <PageHead
        title="Attendance"
        sub={visits.length + ' visits in ' + formatDate(first, { month: 'short', year: 'numeric' })}
        action={
          <button className="btn" onClick={() => (owner ? setCheck(true) : go('scan'))}>
            <Icon name={owner ? 'UserRoundCheck' : 'ScanLine'} size={19} />
            {owner ? 'Check in' : 'Scan'}
          </button>
        }
      />
      <div className="toolbar datebar">
        <div className="tabs">
          {['Visit log', 'Calendar'].map((t, i) => (
            <button
              key={t}
              className={calendar === !!i ? 'active' : ''}
              onClick={() => {
                setCalendar(!!i)
                setDay('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="period">
          <button className="ico" aria-label="Previous month" onClick={() => move(-1)}>
            <Icon name="ChevronLeft" />
          </button>
          <input
            aria-label="Month"
            type="month"
            value={month}
            onChange={(e) => {
              if (/^\d{4}-(0[1-9]|1[012])$/.test(e.target.value)) {
                setMonth(e.target.value)
                setDay('')
              }
            }}
          />
          <button className="ico" aria-label="Next month" onClick={() => move(1)}>
            <Icon name="ChevronRight" />
          </button>
        </div>
      </div>
      <div className={'attendGrid ' + (calendar ? 'dual' : '')}>
        {calendar && (
          <section className="card">
            <div className="calendar">
              <div className="week">
                {[...'SMTWTFS'].map((d, i) => (
                  <b key={i}>{d}</b>
                ))}
              </div>
              <div className="week">
                {Array.from({ length: new Date(first).getUTCDay() }, (_, i) => (
                  <span key={i} />
                ))}
                {Array.from({ length: last.getUTCDate() }, (_, i) => {
                  const date = month + '-' + String(i + 1).padStart(2, '0')
                  const count = totals.get(date) || 0
                  return (
                    <button
                      key={date}
                      className={day === date ? 'selected' : date === state.gym.today ? 'current' : ''}
                      aria-label={formatDate(date) + ', ' + count + ' visits'}
                      onClick={() => setDay(date)}
                    >
                      {i + 1}
                      <small>{count || ''}</small>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="ph">
              <small>Visits per day</small>
              <button className="link" onClick={() => setDay('')}>
                All dates
              </button>
            </div>
          </section>
        )}
        <section className="card">
          {day && (
            <div className="ph">
              <h2>{list.length} visits</h2>
              <button className="link" onClick={() => setDay('')}>
                Clear date
              </button>
            </div>
          )}
          {failure ? (
            <p role="alert">{failure}</p>
          ) : pending ? (
            'Loading…'
          ) : list.length ? (
            list.map((v, i) => (
              <Fragment key={v.id}>
                {list[i - 1]?.gym_date !== v.gym_date && (
                  <div className="dateband">
                    {v.gym_date === state.gym.today ? 'Today' : formatDate(v.gym_date)}
                  </div>
                )}
                {owner ? (
                  <VisitRow state={state} visit={v} onClick={() => setVisit(v)} />
                ) : (
                  <Row
                    icon={v.method === 'qr' ? 'QrCode' : 'UserRound'}
                    title={method(v) + ' check-in'}
                    sub={time(v.checked_in_at)}
                    onClick={() => setVisit(v)}
                    end={null}
                  />
                )}
              </Fragment>
            ))
          ) : (
            <Empty title="No visits" sub="No check-ins recorded for this period." icon="CalendarDays" />
          )}
        </section>
      </div>
      {visit && (
        <Sheet title="Check-in details" close={() => setVisit(undefined)}>
          <KV label="Member">{state.members.find((m) => m.id === visit.member_id)?.name}</KV>
          <KV label="Time">{formatStamp(visit.checked_in_at)}</KV>
          <KV label="Method">{method(visit)}</KV>
          {visit.checked_out_at ? (
            visit.auto_closed ? (
              <KV label="Checkout">Closed at midnight · time unknown</KV>
            ) : (
              <>
                <KV label="Checked out">{formatStamp(visit.checked_out_at)}</KV>
                <KV label="Visit length">
                  {Math.max(
                    0,
                    Math.round((Date.parse(visit.checked_out_at) - Date.parse(visit.checked_in_at)) / 60000),
                  )}{' '}
                  min
                </KV>
              </>
            )
          ) : (
            (owner || state.gym.member_checkout) && visit.gym_date === state.gym.today && (
              <button
                className="btn wide gapTop"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api('checkout', { id: visit.id })
                    await refresh()
                    setVisit(undefined)
                  })
                }
              >
                Check out
              </button>
            )
          )}
          {!owner && error}
          {owner && (
            <form
              className="gapTop"
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                void run(async () => {
                  await api('correct', { id: visit.id, time: data.get('time'), reason: data.get('reason') })
                  await refresh()
                  setVisit(undefined)
                })
              }}
            >
              <label>
                Correct time
                <input type="time" name="time" required />
              </label>
              <label>
                Reason
                <input name="reason" required />
              </label>
              {error}
              <button className="btn" disabled={busy}>
                Update check-in
              </button>
            </form>
          )}
        </Sheet>
      )}
      {check && (
        <Sheet title="Manual check-in" close={() => setCheck(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const data = Object.fromEntries(new FormData(e.currentTarget))
              void run(async () => {
                await api('manual', data)
                await refresh()
                setCheck(false)
              })
            }}
          >
            <label>
              Member
              <select name="id" required defaultValue="">
                <option disabled value="">
                  Choose a member
                </option>
                {state.members
                  .filter((m) => m.status === 'active')
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} · {m.code}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Reason
              <textarea name="reason" required />
            </label>
            {error}
            <button className="btn" disabled={busy}>
              Record check-in
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}
