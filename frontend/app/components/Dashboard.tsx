'use client'
import { useState } from 'react'
import { usePortal } from './PortalProvider'
import { useAction } from './Shared'
import { api, type Visit, type PortalState, formatDate, shift } from '../lib/api'
import { Icon } from './Icon'
import { useGo, Card, PageHead, Empty, Avatar, Badge, Row, active } from './Shared'
import { PopupManager } from './Popup'

export const time = (stamp: string) =>
  new Date(stamp).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
export const method = (v: Visit) => (v.method === 'qr' ? 'QR' : 'Manual')
export function VisitRow({
  state,
  visit: v,
  onClick,
}: {
  state: PortalState
  visit: Visit
  onClick: () => void
}) {
  const m = state.members.find((m) => m.id === v.member_id)
  return (
    <button className="row visitor" onClick={onClick}>
      {m && <Avatar person={m} />}
      <span className="grow">
        <strong>{m?.name || 'Former member'}</strong>
        {v.gym_date !== state.gym.today && <small>{formatDate(v.gym_date)}</small>}
      </span>
      <span className="method">
        <Icon name={v.method === 'qr' ? 'QrCode' : 'UserRound'} size={15} />
        {method(v)}
      </span>
      <span className="time">{time(v.checked_in_at)}</span>
    </button>
  )
}
function Week({ state }: { state: PortalState }) {
  const [offset, setOffset] = useState(0)
  const go = useGo()
  const today = state.gym.today
  const dates = Array.from({ length: 7 }, (_, i) => shift(today, i - 6 - offset * 7))
  const counts = dates.map((date) =>
    state.daily
      ? state.daily.find((d) => d.gym_date === date)?.total || 0
      : state.visits.filter((v) => v.gym_date === date).length,
  )
  const sum = counts.reduce((a, b) => a + b, 0)
  const short = { day: 'numeric', month: 'short' } as const
  return (
    <section className="card graph">
      <div className="weekHead">
        <div>
          <h2>
            {offset ? formatDate(dates[0], short) + ' – ' + formatDate(dates[6], short) : 'Last 7 days'}
          </h2>
          <small>
            {sum} {sum === 1 ? 'visit' : 'visits'}
          </small>
        </div>
        <div className="weekNav">
          <button
            className="ico"
            aria-label="Previous seven days"
            disabled={offset >= 7}
            onClick={() => setOffset(offset + 1)}
          >
            <Icon name="ChevronLeft" size={19} />
          </button>
          <button
            className="ico"
            aria-label="Next seven days"
            disabled={!offset}
            onClick={() => setOffset(offset - 1)}
          >
            <Icon name="ChevronRight" size={19} />
          </button>
        </div>
      </div>
      <div className="lifts">
        {dates.map((date, i) => (
          <button
            key={date}
            className={'liftDay ' + (date === today ? 'current' : '')}
            aria-label={formatDate(date) + ', ' + counts[i] + ' visits'}
            onClick={() => go('attendance?day=' + date)}
          >
            <span className="barRail">
              <span
                className="weightBar"
                style={{ height: Math.max(1, (counts[i] * 100) / Math.max(1, ...counts)) + '%' }}
              >
                <strong>{counts[i]}</strong>
              </span>
            </span>
            <span className="dow">{date === today ? 'Today' : formatDate(date, { weekday: 'short' })}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

export function Dashboard({ state }: { state: PortalState }) {
  const go = useGo()
  const { refresh } = usePortal()
  const { busy, error, run } = useAction()
  const [manage, setManage] = useState(false)
  const {
    members,
    visits,
    gym: { today },
  } = state
  const date = formatDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const todayList = visits.filter((v) => v.gym_date === today)
  const currentVisit = todayList.find((v) => !v.checked_out_at)
  const link = (path: string, label = 'View all') => (
    <button className="link" onClick={() => go(path)}>
      {label}
    </button>
  )
  if (state.a.role === 'member') {
    const m = members[0]
    return (
      <>
        <PageHead title={'Hi, ' + state.a.name.split(' ')[0]} sub={date} />
        <div className="memberGrid">
          <section className="iron personal">
            <div className="ironTitle">Visits this month</div>
            <div className="ironMetric">
              <b className="counter">
                {visits.filter((v) => v.gym_date.startsWith(today.slice(0, 7))).length}
              </b>
            </div>
            <div className="ironActions">
              {currentVisit && state.gym.member_checkout ? (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api('checkout', { id: currentVisit.id })
                      await refresh()
                    })
                  }
                >
                  {busy ? 'Checking out…' : 'Check out'}
                </button>
              ) : (
                <button className="btn" onClick={() => go('scan')}>
                  <Icon name="ScanLine" size={19} />
                  Scan to check in
                </button>
              )}
            </div>
          </section>
          <Week state={state} />
          <Card title="My membership" action={link('membership', 'My pass')} cls="planBox">
            <Row
              icon="CreditCard"
              title={m?.plan || 'No plan assigned'}
              sub={m?.expires_on ? 'Expires ' + formatDate(m.expires_on) : ''}
              end={m && <Badge member={m} />}
              onClick={() => go('membership')}
            />
            {error}
            {!!todayList.length && (
              <Row
                icon="BadgeCheck"
                title={todayList[0].checked_out_at ? 'Checked out today' : 'Checked in today'}
                sub={time(todayList[0].checked_out_at || todayList[0].checked_in_at)}
                onClick={() => go('attendance?day=' + today)}
              />
            )}
            <Row
              icon="Bell"
              title="Gym updates"
              sub={state.notes.filter((n) => !n.read_at).length + ' unread'}
              onClick={() => go('notifications')}
            />
          </Card>
          <Card title="Recent visits" action={link('attendance')} cls="recentBox">
            {visits.length ? (
              visits
                .slice(0, 4)
                .map((v) => (
                  <Row
                    key={v.id}
                    icon={v.method === 'qr' ? 'QrCode' : 'UserRound'}
                    title={v.gym_date === today ? 'Today' : formatDate(v.gym_date)}
                    sub={method(v) + ' · ' + time(v.checked_in_at)}
                    onClick={() => go('attendance?day=' + v.gym_date)}
                  />
                ))
            ) : (
              <Empty title="No visits yet" />
            )}
          </Card>
        </div>
        {state.ads?.map((ad) => (
          <Card key={ad.id} title={ad.title} cls="gapTop">
            <p>{ad.body}</p>
          </Card>
        ))}
      </>
    )
  }
  const prev = state.daily
    ? state.daily.find((d) => d.gym_date === shift(today, -1))?.total || 0
    : visits.filter((v) => v.gym_date === shift(today, -1)).length
  const countToday = state.daily?.find((d) => d.gym_date === today)?.total ?? todayList.length
  const change = prev ? Math.round(((countToday - prev) * 100) / prev) : 0
  const expiring = members
    .filter((m) => active(m) && m.validity === 'Expiring soon')
    .sort((a, b) => String(a.expires_on).localeCompare(String(b.expires_on)))
  const add = (cls: string) => (
    <button className={'btn ' + cls} onClick={() => go('members?add=1')}>
      <Icon name="Plus" size={19} />
      Add member
    </button>
  )
  function stat(filter: string, icon: string, label: string, short: string, count: number) {
    return (
      <button className="sumItem" onClick={() => go('members?filter=' + filter)}>
        <span className={'symbol ' + filter}>
          <Icon name={icon} />
        </span>
        <span>
          <span className="long">{label}</span>
          <span className="short">{short}</span>
        </span>
        <b>{count}</b>
        <Icon name="ChevronRight" size={18} />
      </button>
    )
  }
  return (
    <>
      <PageHead title="Gym overview" sub={date} action={add('addDesk')} />
      <div className="ownerGrid">
        <section className="iron">
          <div className="ironTitle">Today’s check-ins</div>
          <div className="ironMetric">
            <button
              className="counter"
              onClick={() => go('attendance?day=' + today)}
              aria-label={'View ' + countToday + ' check-ins today'}
            >
              {countToday}
            </button>
            {!!prev && (
              <div className="ironTrend">
                <b>
                  <Icon name={change < 0 ? 'TrendingDown' : 'TrendingUp'} size={16} />
                  {Math.abs(change)}%
                </b>
                <small>vs yesterday</small>
              </div>
            )}
          </div>
          <div className="ironActions">
            <button className="btn" onClick={() => go('attendance?check=1')}>
              <Icon name="UserRoundCheck" size={19} />
              Check in
            </button>
            <button className="btn showqr" onClick={() => go('qr')}>
              <Icon name="QrCode" size={19} />
              Show QR
            </button>
            {add('addMobile')}
          </div>
        </section>
        <Week state={state} />
        <section className="card totals">
          {stat('all', 'UsersRound', 'Total members', 'Members', state.counts?.total ?? members.length)}
          {stat(
            'active',
            'BadgeCheck',
            'Active plans',
            'Active plans',
            state.counts?.active ?? members.filter(active).length,
          )}
          {stat('expiring', 'Clock3', 'Expiring soon', 'Expiring', state.counts?.expiring ?? expiring.length)}
        </section>
      </div>
      <div className="two">
        <Card title="Recent check-ins" action={link('attendance')}>
          {visits.length ? (
            visits
              .slice(0, 5)
              .map((v) => (
                <VisitRow
                  key={v.id}
                  state={state}
                  visit={v}
                  onClick={() => go('attendance?day=' + v.gym_date)}
                />
              ))
          ) : (
            <Empty title="No check-ins yet" />
          )}
        </Card>
        <Card title="Upcoming renewals" action={link('members?filter=expiring')}>
          {expiring.length ? (
            expiring.slice(0, 4).map((m) => {
              const d = Math.round((Date.parse(m.expires_on!) - Date.parse(today)) / 86400000)
              return (
                <div className="row renewal" key={m.id}>
                  <button className="person" onClick={() => go('members/' + m.id)}>
                    <Avatar person={m} />
                    <span className="grow">
                      <strong>{m.name}</strong>
                      <small className="due">
                        Expires {d === 0 ? 'today' : d === 1 ? 'tomorrow' : 'in ' + d + ' days'}
                      </small>
                    </span>
                  </button>
                  <button className="btn outline small" onClick={() => go('members/' + m.id + '?renew=1')}>
                    Renew
                  </button>
                </div>
              )
            })
          ) : (
            <Empty title="No upcoming renewals" sub="All clear for the next 30 days." />
          )}
        </Card>
      </div>
      <div className="tail">
        <Card title="Memberships">
          {state.plans?.map((p) => (
            <Row
              key={p.id}
              icon="CreditCard"
              title={p.name}
              end={<b>{members.filter((m) => m.plan_id === p.id && active(m)).length}</b>}
              onClick={() => go('members?filter=active&plan=' + p.id)}
            />
          ))}
        </Card>
      </div>
      <button className="link gapTop" onClick={() => setManage(true)}>
        Manage popup
      </button>
      {manage && <PopupManager close={() => setManage(false)} />}
    </>
  )
}
