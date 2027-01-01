'use client'
import { usePathname } from 'next/navigation'
import { Business } from './Team'
import { PageHead, Card, Row, useGo, type Props } from './Shared'
import { Scanner } from './Scanner'
import { Profile, Settings, Notifications } from './Account'

export default function StaffViews(props: Props) {
  const page = usePathname().split('/')[2]
  const go = useGo()
  const access = props.state.staff
  switch (page) {
    case 'notifications':
      return <Notifications {...props} />
    case 'settings':
      return <Settings {...props} />
    case 'profile':
      return <Profile {...props} />
    case 'reception':
      if (access?.reception) return <Scanner {...props} reception />
      break
    case 'business':
      if (access?.reporting)
        return (
          <>
            <PageHead title="Reporting" />
            <Business />
          </>
        )
  }
  return (
    <>
      <PageHead title="Staff" sub={props.state.a.name} />
      <Card title="Your tools">
        {access?.reception && (
          <Row icon="QrCode" title="Reception" sub="Scan member QR codes" onClick={() => go('reception')} />
        )}
        {access?.reporting && (
          <Row
            icon="Activity"
            title="Reporting"
            sub="View activity and payment totals"
            onClick={() => go('business')}
          />
        )}
        {!access?.reception && !access?.reporting && (
          <p className="hint">Contact the owner to enable staff access.</p>
        )}
      </Card>
    </>
  )
}
