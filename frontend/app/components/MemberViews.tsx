'use client'
import {Business} from './Team'
import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { api, formatDate, money } from '../lib/api'
import { Brand, Icon } from './Icon'
import { PageHead, Card, Avatar, Badge, KV, Empty, useAction, type Props } from './Shared'
import { Dashboard } from './Dashboard'
import { Attendance } from './Attendance'
import { PersonalQr, Scanner } from './Scanner'
import { Profile, Settings, Notifications } from './Account'
import { usePortal } from './PortalProvider'

function Membership({ state }: Props) {
  const { name } = usePortal()
  const [sent, setSent] = useState(false)
  const { run, error, busy } = useAction()
  const m = state.members[0]
  if (!m) return <Empty title="Membership unavailable" />
  const plan = state.history.find((p) => p.plan_id === m.plan_id)
  return (
    <>
      <PageHead title="My membership" />
      <div className="memberPass">
        <div className="cardFace">
          <Brand name={name} />
          <div className="idOwner">
            <Avatar person={m} />
            <div className="grow">
              <h2>{m.name}</h2>
              <small>{m.code}</small>
            </div>
          </div>
          <div className="passDetails">
            <div className="grow">
              <small>Plan</small>
              <strong>{m.plan || 'Unassigned'}</strong>
            </div>
            <div>
              <small>{m.validity === 'Expired' ? 'Expired on' : 'Valid until'}</small>
              <strong>{formatDate(m.expires_on)}</strong>
            </div>
          </div>
        </div>
        <Card title="Plan details" cls="details" action={<Badge member={m} />}>
          <KV label="Member since">{formatDate(m.created_at)}</KV>
          <KV label="Plan price">{plan ? money(Number(plan.price_paise)) : '—'}</KV>
          <KV label="Start date">{formatDate(m.starts_on)}</KV>
          <button
            className="btn wide gapTop"
            disabled={busy || sent}
            onClick={() =>
              run(async () => {
                await api('renewalRequest', {})
                setSent(true)
              })
            }
          >
            <Icon name={sent ? 'Check' : 'Repeat2'} />
            {sent ? 'Renewal requested' : 'Request renewal'}
          </button>
          {error}
          <PersonalQr />
        </Card>
      </div>
      {!!state.history.length && (
        <Card title="Membership history" cls="gapTop">
          {state.history.map((h) => (
            <KV key={String(h.id)} label={String(h.plan_name)}>
              {formatDate(String(h.starts_on))} – {formatDate(String(h.expires_on))}
            </KV>
          ))}
        </Card>
      )}
    </>
  )
}

export function MemberViews(props: Props) {
  const page = usePathname().split('/')[2]
  switch (page) {
    case 'membership':
      return <Membership {...props} />
    case 'attendance':
      return <Attendance {...props} />
    case 'reception':
      if(props.state.staff?.reception)return <Scanner {...props} reception/>
      return <Dashboard state={props.state}/>
    case 'business':
      if(props.state.staff?.reporting)return <Business/>
      return <Dashboard state={props.state}/>
    case 'scan':
      return <Scanner {...props} />
    case 'notifications':
      return <Notifications {...props} />
    case 'settings':
      return <Settings {...props} />
    case 'profile':
      return <Profile {...props} />
    default:
      return <Dashboard state={props.state} />
  }
}
