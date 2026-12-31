'use client'
import { useState, useEffect, type FormEvent } from 'react'
import {Team,Business} from './Team'
import { usePathname,useSearchParams } from 'next/navigation'
import { api, formatDate, formatStamp, money } from '../lib/api'
import { PageHead, Card, KV, Sheet, Row, Empty, useAction, useGo, type Props } from './Shared'

type Invoice = {
  id: string
  member_name: string
  member_code: string
  gym_name: string
  description: string
  amount: number
  paid: number
  issued_at: string
  due_on: string
  voided_at: string | null
  receipts: { id: string; method: string; amount: number; reference: string; date: string }[]
}
type Ledger = { invoices: Invoice[]; more: boolean }
type Summary = {
  collected: string
  outstanding: string
  occupancy: number
  retained: number
  cohort: number
  months: { label: string; total: string }[]
  inside: { id: string; name: string; code: string; checked_in_at: string }[]
}
function useData<T>(path: string, live = false) {
  const [data, setData] = useState<T>()
  const [failure, setFailure] = useState('')
  const [revision, refresh] = useState(0)
  useEffect(() => {
    let current = true
    let loading = false
    setData(undefined)
    setFailure('')
    async function load() {
      if (loading) return
      loading = true
      try {
        const result = await api<T>(path)
        if (current) {
          setData(result)
          setFailure('')
        }
      } catch (e) {
        if (current) setFailure(e instanceof Error ? e.message : 'Could not load data.')
      } finally {
        loading = false
      }
    }
    void load()
    const timer = live
      ? setInterval(() => {
          if (!document.hidden) void load()
        }, 30000)
      : undefined
    return () => {
      current = false
      clearInterval(timer)
    }
  }, [path, revision, live])
  const reload = () => refresh((n) => n + 1)
  return {
    data,
    reload,
    status: failure ? (
      <p role="alert" className="error">
        {failure}{' '}
        <button className="link" onClick={reload}>
          Retry
        </button>
      </p>
    ) : !data ? (
      <p role="status">Loading…</p>
    ) : null,
  }
}

function Insights() {
  const { data: s, reload, status } = useData<Summary>('insights', true)
  const { run, busy, error } = useAction()
  const go = useGo()
  const max = Math.max(1, ...(s?.months.map((m) => Number(m.total)) || []))
  return (
    <>
      <PageHead
        title="Insights"
        sub="Collections, returning visitors and check-ins"
        action={
          <button className="btn outline" onClick={reload}>
            Refresh
          </button>
        }
      />
      {status}
      {s && (
        <div className="two equal">
          <div>
            <Card
              title="Collections"
              action={
                <button className="link" onClick={() => go('billing')}>
                  Billing
                </button>
              }
            >
              <KV label="Received this month">{money(Number(s.collected))}</KV>
              <KV label="Total outstanding">{money(Number(s.outstanding))}</KV>
              {s.months.map((m) => (
                <div key={m.label} className="revenueBar">
                  <span>{m.label}</span>
                  <progress aria-label={m.label} max={max} value={Number(m.total)} />
                  <strong>{money(Number(m.total))}</strong>
                </div>
              ))}
            </Card>
            <Card cls="gapTop" title="Visitor retention">
              <KV label="Returned">{s.cohort ? Math.round((s.retained * 100) / s.cohort) + '%' : '—'}</KV>
              <p className="hint">
                {s.retained} of {s.cohort} members who visited in the previous 30 days also visited in the
                latest 30 days, including today.
              </p>
            </Card>
          </div>
          <Card title="At the gym" action={<span className="tag">{s.occupancy} inside</span>}>
            <p className="hint">
              Today’s check-ins without a checkout. Missed checkouts can inflate this count. Updates every 30
              seconds.
            </p>
            {error}
            {s.inside.map((v) => (
              <div className="row" key={v.id}>
                <span className="grow">
                  <strong>{v.name}</strong>
                  <small>
                    {v.code} · {formatStamp(v.checked_in_at)}
                  </small>
                </span>
                <button
                  className="btn outline small"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api('checkout', { id: v.id })
                      reload()
                    })
                  }
                >
                  Check out
                </button>
              </div>
            ))}
            {!s.inside.length && <Empty title="No open check-ins" />}
          </Card>
        </div>
      )}
      <Business/>
      <Team/>
    </>
  )
}

function Billing({ state }: Props) {
  const params=useSearchParams()
  const admin = state.a.role === 'admin'
  const [page, setPage] = useState(0)
  const [due, setDue] = useState(false)
  const [search, setSearch] = useState(params.get('search')||'')
  const [selected, select] = useState('')
  const [request, setRequest] = useState('')
  const { run, busy, error } = useAction()
  const { data, reload, status } = useData<Ledger>(
    'billing?' + new URLSearchParams({ page: String(page), due: due ? '1' : '0', search }),
  )
  const bill = data?.invoices.find((b) => b.id === selected)
  const balance = bill ? bill.amount - bill.paid : 0
  const open = (id: string) => {
    setRequest(crypto.randomUUID())
    select(id)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    const amount = Math.round(Number(fields.amount) * 100)
    void run(async () => {
      await api(bill ? 'payment' : 'invoice', { ...fields, amount, request, id: bill?.id })
      select('')
      setPage(0)
      setSearch('')
      setDue(false)
      reload()
    })
  }
  return (
    <>
      <PageHead
        title="Billing"
        sub={admin ? 'Invoices and payments received' : 'Your invoices and receipts'}
        action={
          admin && (
            <button className="btn" onClick={() => open('new')}>
              New invoice
            </button>
          )
        }
      />
      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(String(new FormData(e.currentTarget).get('query') || ''))
          setPage(0)
        }}
      >
        <div className="search">
          <input
            key={search}
            name="query"
            defaultValue={search}
            type="search"
            aria-label="Find invoice"
            placeholder="Name, code or invoice number"
          />
        </div>
        <button className="btn outline">Search</button>
      </form>
      <div className="chips">
        {['All invoices', 'Outstanding'].map((label, i) => (
          <button
            key={label}
            className={due === !!i ? 'active' : ''}
            onClick={() => {
              setDue(!!i)
              setPage(0)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {status}
      <Card title={due ? 'Outstanding' : 'Invoices'}>
        {data?.invoices.map((i) => (
          <Row
            key={i.id}
            title={'#' + i.id + ' · ' + i.member_name}
            icon="CreditCard"
            sub={i.description + ' · Due ' + formatDate(i.due_on)}
            end={
              <span className="tag">
                {i.voided_at ? 'Void' : i.paid === i.amount ? 'Paid' : money(i.amount - i.paid) + ' due'}
              </span>
            }
            onClick={() => open(i.id)}
          />
        ))}
        {data && !data.invoices.length && <Empty title="No invoices found" />}
        {(page > 0 || data?.more) && (
          <div className="pair">
            <button className="link" disabled={!page} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <button className="link" disabled={!data?.more} onClick={() => setPage(page + 1)}>
              Next
            </button>
          </div>
        )}
      </Card>
      {selected === 'new' && admin && (
        <Sheet
          title="New invoice"
          close={() => {
            if (!busy) select('')
          }}
        >
          <form onSubmit={submit}>
            <label>
              Member
              <select name="member" required defaultValue="">
                <option disabled value="">
                  Choose member
                </option>
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.code}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Description
              <input name="description" required maxLength={120} placeholder="Monthly membership" />
            </label>
            <label>
              Amount (₹)
              <input required type="number" name="amount" min="0.01" max="21474836.47" step="0.01" />
            </label>
            <label>
              Due date
              <input type="date" name="due" required defaultValue={state.gym.today} />
            </label>
            <p className="hint">This creates a charge. Membership dates stay unchanged.</p>
            {error}
            <button disabled={busy} className="btn">
              Issue invoice
            </button>
          </form>
        </Sheet>
      )}
      {bill && (
        <Sheet
          title={'Invoice #' + bill.id}
          close={() => {
            if (!busy) select('')
          }}
        >
          <section className="invoicePaper">
            <h2>{bill.gym_name}</h2>
            <KV label="Invoice">
              #{bill.id} {bill.voided_at ? '· Void' : ''}
            </KV>
            <KV label="Member">
              {bill.member_name} · {bill.member_code}
            </KV>
            <KV label="Issued">{formatStamp(bill.issued_at)}</KV>
            <KV label="Due date">{formatDate(bill.due_on)}</KV>
            <KV label="Description">{bill.description}</KV>
            <KV label="Total">{money(bill.amount)}</KV>
            {bill.receipts.map((r) => (
              <KV key={r.id} label={'Receipt #' + r.id}>
                {money(r.amount)} · {r.method}
                <br />
                {formatStamp(r.date)} {r.reference}
              </KV>
            ))}
            <KV label="Balance">{bill.voided_at ? 'Void' : money(balance)}</KV>
          </section>
          <button className="btn outline wide" onClick={() => window.print()}>
            Print or save PDF
          </button>
          {admin && balance > 0 && !bill.voided_at && (
            <form className="gapTop" onSubmit={submit}>
              <label>
                Received (₹)
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  required
                  min="0.01"
                  max={balance / 100}
                  defaultValue={balance / 100}
                />
              </label>
              <label>
                Method
                <select name="method">
                  {['Cash', 'UPI', 'Card', 'Transfer'].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label>
                Reference (optional)
                <input name="reference" maxLength={80} />
              </label>
              <p className="hint">Record money already received. This does not charge the member.</p>
              {error}
              <button className="btn" disabled={busy}>
                Record payment
              </button>
              {!bill.paid && (
                <button
                  type="button"
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Void this unpaid invoice?'))
                      void run(async () => {
                        await api('voidInvoice', { id: bill.id })
                        select('')
                        reload()
                      })
                  }}
                >
                  Void invoice
                </button>
              )}
            </form>
          )}
        </Sheet>
      )}
    </>
  )
}
export default function Operations(props: Props) {
  return usePathname().endsWith('/insights') ? <Insights /> : <Billing {...props} />
}
