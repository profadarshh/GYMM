'use client'
import { StaffManagement } from './Team'
import { useState, useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { api, formatDate, formatStamp, money, type Member, type Plan } from '../lib/api'
import { Icon } from './Icon'
import {
  Avatar,
  PageHead,
  Card,
  Sheet,
  Row,
  KV,
  Empty,
  Badge,
  active,
  useAction,
  useGo,
  type Props,
} from './Shared'
import { Attendance } from './Attendance'
import { Dashboard } from './Dashboard'
import { Notifications, Profile, Settings } from './Account'
import { PersonalQr, QRPage } from './Scanner'
import { Reports } from './Reports'

function Editor({ state, refresh, member, close }: { member?: Member; close: () => void } & Props) {
  const { run, busy, error } = useAction()
  return (
    <Sheet title={member ? 'Edit member' : 'Add member'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const data = Object.fromEntries(new FormData(e.currentTarget))
          void run(async () => {
            await api(member ? 'edit' : 'create', { ...data, id: member?.id })
            await refresh()
            close()
          })
        }}
      >
        <label>
          Full name
          <input name="name" defaultValue={member?.name} maxLength={80} required />
        </label>
        <label>
          Email address
          <input name="email" type="email" defaultValue={member?.email} readOnly={!!member} required />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" defaultValue={member?.phone} required />
        </label>
        {!member && (
          <>
            <label>
              Plan
              <select name="plan" required defaultValue="">
                <option value="">Choose a plan</option>
                {state.plans
                  ?.filter((p) => !p.archived)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {money(p.price_paise)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Start date
              <input name="start" type="date" required defaultValue={state.gym.today} />
              <small>Paid plans create an unpaid invoice in Billing.</small>
            </label>
          </>
        )}
        <label>
          Notes
          <textarea name="notes" defaultValue={member?.notes} maxLength={1000} />
        </label>
        {error}
        <button className="btn wide" disabled={busy}>
          {member ? 'Save changes' : 'Add member'}
        </button>
      </form>
    </Sheet>
  )
}

function MemberDetails({ member: m, close, ...props }: Props & { member: Member; close: () => void }) {
  const params = useSearchParams()
  const [mode, setMode] = useState(params.has('renew') ? 'renew' : 'details')
  const { run, busy, error } = useAction()
  const plans = props.state.plans?.filter((p) => !p.archived) || []
  const [plan, setPlan] = useState(plans.find((p) => p.id === m.plan_id) || plans[0])
  function change(op: string, body = {}) {
    void run(async () => {
      await api(op, { id: m.id, ...body })
      await props.refresh()
      close()
    })
  }
  if (mode === 'edit') return <Editor member={m} {...props} close={close} />
  if (mode === 'renew')
    return (
      <Sheet title="Renew membership" close={close}>
        <div className="miniuser">
          <Avatar person={m} />
          <h3>{m.name}</h3>
        </div>
        <label>
          Plan
          <select value={plan?.id} onChange={(e) => setPlan(plans.find((p) => p.id === e.target.value)!)}>
            {plans.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {plan ? (
          <>
            <KV label="Duration">{duration(plan)}</KV>
            <KV label="Amount">{money(plan.price_paise)}</KV>
            {!!plan.price_paise && (
              <p className="hint">Renewing creates an invoice. Record payment in Billing.</p>
            )}
            <button
              className="btn wide gapTop"
              disabled={busy}
              onClick={() => change('renew', { plan: plan.id, previousExpiry: m.expires_on ?? null })}
            >
              Renew membership
            </button>
          </>
        ) : (
          <Empty title="Create a plan first" />
        )}
        {error}
      </Sheet>
    )
  return (
    <Sheet title="Member details" close={close}>
      <div className="identity">
        <Avatar person={m} />
        <h2>{m.name}</h2>
        <small>{m.code}</small>
        <Badge member={m} />
      </div>
      <KV label="Email">{m.email}</KV>
      <KV label="Phone">{m.phone || '—'}</KV>
      <KV label="Plan">{m.plan || 'Unassigned'}</KV>
      <KV label="Expiry">{formatDate(m.expires_on)}</KV>
      <div className="pair gapTop">
        <button className="btn outline" onClick={() => setMode('edit')}>
          Edit member
        </button>
        <button className="btn" onClick={() => setMode('renew')}>
          Renew
        </button>
      </div>
      <PersonalQr id={m.id} />
      {m.status === 'pending' ? (
        <Row
          icon="Mail"
          title="Resend invitation"
          onClick={() => {
            if (confirm('Resend invitation?')) change('invite')
          }}
        />
      ) : (
        <Row
          icon="CirclePause"
          title={m.status === 'active' ? 'Suspend account' : 'Activate account'}
          onClick={() => {
            if (confirm('Change account status for ' + m.name + '?'))
              change('status', { status: m.status === 'active' ? 'suspended' : 'active' })
          }}
        />
      )}
      {error}
    </Sheet>
  )
}
function Members(props: Props) {
  const {
    state: { members, plans },
    refresh,
  } = props
  const params = useSearchParams(),
    go = useGo()
  const id = usePathname().split('/')[3]
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(params.get('filter') || 'all')
  const [plan, setPlan] = useState(params.get('plan') || '')
  const [mode, setMode] = useState(params.has('add') ? 'add' : '')
  const [sort, setSort] = useState(filter === 'expiring' ? 'Expiry' : 'Newest')
  const { run, error } = useAction()
  const close = () => {
    setMode('')
    if (id || params.has('add')) go('members')
  }
  const remote = props.state.counts
  const [offset, page] = useState(0)
  const [result, received] = useState<{ rows: Member[]; total: number; key: string }>()
  const [selected, select] = useState<Member>()
  const [failure, fail] = useState('')
  const key = new URLSearchParams({ search: query, filter, plan, sort }).toString()
  useEffect(() => {
    page(0)
  }, [key, remote])
  useEffect(() => {
    if (!remote) return
    let live = true
    const timer = setTimeout(
      () => {
        fail('')
        api<{ rows: Member[]; total: number }>('directory?' + key + '&offset=' + offset)
          .then((data) => {
            if (live)
              received((prev) => ({
                ...data,
                key,
                rows: offset && prev?.key === key ? [...prev.rows.slice(0, offset), ...data.rows] : data.rows,
              }))
          })
          .catch((e) => {
            if (live) fail(e.message)
          })
      },
      query ? 250 : 0,
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [remote, key, offset, query])
  useEffect(() => {
    if (!remote || !id) return
    let live = true
    api<{ rows: Member[] }>('directory?id=' + encodeURIComponent(id))
      .then((data) => {
        if (live) select(data.rows[0])
      })
      .catch((e) => {
        if (live) fail(e.message)
      })
    return () => {
      live = false
    }
  }, [id, remote])
  const member = remote ? (selected?.id === id ? selected : undefined) : members.find((m) => m.id === id)
  const [visible, setVisible] = useState(50)
  const list = remote
    ? result?.key === key
      ? result.rows
      : []
    : members.filter(
        (m) =>
          (!plan || m.plan_id === plan) &&
          [m.name, m.email, m.phone, m.code].join(' ').toLowerCase().includes(query.trim().toLowerCase()) &&
          (filter === 'all' ||
            (filter === 'active' && active(m)) ||
            (filter === 'expiring' && active(m) && m.validity === 'Expiring soon') ||
            (filter === 'expired' && m.validity === 'Expired') ||
            (filter !== 'active' && (filter === m.status || filter === m.validity?.toLowerCase()))),
      )
  if (!remote && sort === 'Name') list.sort((a, b) => a.name.localeCompare(b.name))
  if (!remote && sort === 'Expiry')
    list.sort((a, b) => (a.expires_on || 'z').localeCompare(b.expires_on || 'z'))
  return (
    <>
      <PageHead
        title="Members"
        sub={(remote?.total ?? members.length) + ' members'}
        action={
          <button className="btn" onClick={() => setMode('add')}>
            <Icon name="Plus" size={19} />
            Add member
          </button>
        }
      />
      <div className="toolbar">
        <div className="search">
          <Icon name="Search" />
          <input
            type="search"
            placeholder="Find a member"
            aria-label="Find a member"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button className="btn outline" onClick={() => setMode('filters')}>
          <Icon name="SlidersHorizontal" size={19} />
          Filters
        </button>
        <button className="ico" aria-label="Refresh members" onClick={() => run(refresh)}>
          <Icon name="RefreshCw" />
        </button>
      </div>
      <div className="chips">
        {['All', 'Active', 'Expiring', 'Expired'].map((k) => (
          <button
            key={k}
            className={filter === k.toLowerCase() ? 'active' : ''}
            onClick={() => setFilter(k.toLowerCase())}
          >
            {k}
          </button>
        ))}
      </div>
      <section className="card" id="results">
        <div className="ph resulthead">
          <small>
            {plans?.find((p) => p.id === plan)?.name || filter[0]?.toUpperCase() + filter.slice(1)} (
            {remote ? (result?.total ?? 0) : list.length})
          </small>
          {(query || filter !== 'all' || plan) && (
            <button
              className="link"
              onClick={() => {
                setQuery('')
                setFilter('all')
                setPlan('')
              }}
            >
              Clear
            </button>
          )}
          <button className="link small" onClick={() => setMode('sort')}>
            <Icon name="ArrowUpDown" size={16} />
            {sort}
          </button>
        </div>
        {error}
        {!!list.length && (
          <div className="columnHead memberLine">
            {['Member', 'Email address', 'Plan', 'Expiry', 'Status'].map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
        )}
        {(remote ? list : list.slice(0, visible)).map((m) => (
          <button key={m.id} className="row memberLine" onClick={() => go('members/' + m.id)}>
            <Avatar person={m} />
            <span className="grow">
              <strong>{m.name}</strong>
              <small className="desktopDetail">{m.code}</small>
              <small className="mobileDetail">
                {query ? m.email + ' · ' : ''}
                {m.plan || 'Unassigned'} · {formatDate(m.expires_on)}
              </small>
            </span>
            <span className="desktopDetail emailCol">{m.email}</span>
            <span className="desktopDetail">{m.plan || 'Unassigned'}</span>
            <span className="desktopDetail">{formatDate(m.expires_on)}</span>
            <Badge member={m} />
            <Icon name="ChevronRight" size={17} />
          </button>
        ))}
        {failure && <p role="alert">{failure}</p>}
        {remote && list.length > 0 && list.length < (result?.total || 0) && (
          <button className="btn outline wide" onClick={() => page(list.length)}>
            Show more members
          </button>
        )}
        {!remote && visible < list.length && (
          <button className="btn outline wide" onClick={() => setVisible(visible + 50)}>
            Show more members
          </button>
        )}
        {!list.length && (!remote || result?.key === key) && (
          <Empty title="No members found" sub="Try another name or clear filters." icon="Search" />
        )}
      </section>
      {member && <MemberDetails member={member} {...props} close={close} />}
      {mode === 'add' && <Editor {...props} close={close} />}
      {mode === 'filters' && (
        <Sheet title="Filters" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              close()
            }}
          >
            <label>
              Status
              <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                {[
                  'All',
                  'Active',
                  'Expiring',
                  'Expired',
                  'Upcoming',
                  'Pending',
                  'Suspended',
                  'Unassigned',
                ].map((t) => (
                  <option key={t} value={t.toLowerCase()}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Plan
              <select value={plan} onChange={(e) => setPlan(e.target.value)}>
                <option value="">All plans</option>
                {plans?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn">Show members</button>
          </form>
        </Sheet>
      )}
      {mode === 'sort' && (
        <Sheet title="Sort by" close={close}>
          {['Newest', 'Name', 'Expiry'].map((t) => (
            <Row
              key={t}
              title={t}
              icon="ArrowUpDown"
              onClick={() => {
                setSort(t)
                close()
              }}
            />
          ))}
        </Sheet>
      )}
    </>
  )
}
function duration(p: Plan) {
  const n = p.months || p.duration_days
  return n + ' ' + (p.months ? 'month' : 'day') + (n === 1 ? '' : 's')
}

function Plans({ state, refresh }: Props) {
  const [edit, setEdit] = useState<Partial<Plan>>()
  const { run, busy, error } = useAction()
  const go = useGo()
  const plans = state.plans?.filter((p) => !p.archived) || []
  return (
    <>
      <PageHead
        title="Plans"
        sub={plans.length + ' membership options'}
        action={
          <button className="btn" onClick={() => setEdit({})}>
            <Icon name="Plus" size={19} />
            New plan
          </button>
        }
      />
      <div className="planGrid">
        {plans.map((p) => {
          const count = state.members.filter((m) => m.plan_id === p.id).length
          const [n, unit] = duration(p).split(' ')
          return (
            <section className="card package" key={p.id}>
              <div className="packInfo">
                <div className="duration">
                  {n}
                  <small>{unit}</small>
                </div>
                <div className="grow">
                  <h2>{p.name}</h2>
                  <strong>{money(p.price_paise)}</strong>
                </div>
                <button className="ico" aria-label={'Edit ' + p.name} onClick={() => setEdit(p)}>
                  <Icon name="Pencil" />
                </button>
              </div>
              <button className="packLink" onClick={() => go('members?plan=' + p.id)}>
                <Icon name="UsersRound" size={17} />
                {count} {count === 1 ? 'member' : 'members'}
                <Icon name="ChevronRight" size={17} />
              </button>
            </section>
          )
        })}
      </div>
      {edit && (
        <Sheet title={edit.id ? 'Edit plan' : 'New plan'} close={() => setEdit(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const data = Object.fromEntries(new FormData(e.currentTarget))
              void run(async () => {
                await api('plan', { ...data, id: edit.id })
                await refresh()
                setEdit(undefined)
              })
            }}
          >
            <label>
              Plan name
              <input name="name" required defaultValue={edit.name} />
            </label>
            <label>
              Duration
              <input
                type="number"
                name="duration"
                min="1"
                max="3650"
                required
                defaultValue={edit.months || edit.duration_days || 1}
              />
            </label>
            <label>
              Unit
              <select name="unit" defaultValue={edit.id && !edit.months ? 'Days' : 'Months'}>
                <option>Months</option>
                <option>Days</option>
              </select>
            </label>
            <label>
              Price (₹)
              <input
                name="price"
                type="number"
                min="0"
                step=".01"
                required
                defaultValue={edit.price_paise == null ? '' : edit.price_paise / 100}
              />
            </label>
            {error}
            <button className="btn wide" disabled={busy}>
              Save plan
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}

export function OwnerViews(props: Props) {
  const page = usePathname().split('/')[2]
  switch (page) {
    case 'staff':
      return <StaffManagement />
    case 'members':
      return <Members {...props} />
    case 'attendance':
      return <Attendance {...props} />
    case 'plans':
      return <Plans {...props} />
    case 'qr':
      return <QRPage {...props} />
    case 'reports':
      return <Reports {...props} />
    case 'notifications':
      return <Notifications {...props} />
    case 'settings':
      return <Settings {...props} />
    case 'profile':
      return <Profile {...props} />
    case 'activity':
      return (
        <>
          <PageHead title="Activity" />
          <Card title="Activity log">
            {props.state.logs?.length ? (
              props.state.logs.map((entry) => (
                <Row
                  key={String(entry.id)}
                  icon="History"
                  title={String(entry.operation)}
                  sub={String(entry.actor || 'System')}
                  end={<small>{formatStamp(String(entry.created_at))}</small>}
                />
              ))
            ) : (
              <Empty title="No recent activity" />
            )}
          </Card>
        </>
      )
    default:
      return <Dashboard state={props.state} />
  }
}
