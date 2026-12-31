'use client'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError, type Visit, type Member, formatDate, formatStamp } from '../lib/api'
import { Icon } from './Icon'
import { Avatar, Card, KV, PageHead, Row, Sheet, useAction, useGo, type Props } from './Shared'
import { usePortal } from './PortalProvider'

type Scan = {
  member: Member
  attendance?: Visit
  checked_in_at?: string
  verified?: boolean
  status?: string
}

export function PersonalQr({ id }: { id?: string }) {
  const [qr, setQr] = useState<{ image: string; expires_at: string }>()
  const { run, error, busy } = useAction()
  return (
    <>
      <button
        className="btn outline wide gapTop"
        disabled={busy}
        onClick={() =>
          run(async () => {
            if (confirm('Create a member QR? This replaces the previous code. Keep the image private.'))
              setQr(await api('memberQr', id ? { id } : {}))
          })
        }
      >
        <Icon name="QrCode" />
        Create member QR
      </button>
      {id && (
        <button
          className="link gapTop"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (confirm('Revoke this member’s QR?')) {
                await api('revokeMemberQr', { id })
                setQr(undefined)
              }
            })
          }
        >
          Revoke member QR
        </button>
      )}
      {error}
      {qr && (
        <Sheet title="Member QR" close={() => setQr(undefined)}>
          <img className="wide" alt="Personal check-in QR" src={qr.image} />
          <p>Expires {formatDate(qr.expires_at)}</p>
          <a className="btn wide" href={qr.image} download="member-qr.png">
            Save QR image
          </a>
        </Sheet>
      )}
    </>
  )
}

function ScanControl({ state, refresh,reception }: Props & {reception?:boolean}) {
  const owner = state.a.role === 'admin'||reception
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const generation = useRef(0)
  const [status, setStatus] = useState<'idle' | 'camera' | 'checking'>('idle')
  const [error, setError] = useState('')
  const [result, setResult] = useState<Scan>()
  function stop() {
    generation.current++
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
  }
  useEffect(() => () => stop(), [])
  async function confirmScan(payload: string) {
    stop()
    setStatus('checking')
    try {
      let response: Scan
      if (owner) response = await api<Scan>('scanMember', { memberToken: payload })
      else {
        if (!navigator.geolocation) throw Error('Enable location access to check in.')
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0,
          }),
        )
        if (!video.current) return
        response = await api<Scan>('scan', {
          payload,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          time: pos.timestamp,
        })
      }
      if (
        response.verified !== true ||
        response.status !== 'recorded' ||
        !response.attendance?.id ||
        !response.member?.id ||
        response.member.id !== response.attendance.member_id
      )
        throw Error('Attendance could not be confirmed. Check the attendance log.')
      setResult(response)
      await refresh().catch(() => setError('Attendance saved. Refresh to update the dashboard.'))
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ATTENDANCE_ALREADY_MARKED' && (e.details as Scan)?.member)
        setResult({ member: (e.details as Scan).member, checked_in_at: (e.details as Scan).checked_in_at })
      else setError(e instanceof Error ? e.message : 'Check location permissions and try again.')
    } finally {
      setStatus('idle')
    }
  }
  async function decode(source: HTMLImageElement | HTMLVideoElement, w: number, h: number) {
    if (!w || !h) return ''
    const scale = Math.min(1, 1200 / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return (await import('jsqr')).default(data, width, height)?.data || ''
  }
  async function upload(file: File) {
    setError('')
    setStatus('checking')
    const url = URL.createObjectURL(file)
    try {
      if (file.size > 8388608 || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw Error()
      const image = new Image()
      image.src = url
      await image.decode()
      const token = await decode(image, image.naturalWidth, image.naturalHeight)
      if (!token) throw Error()
      if (video.current) await confirmScan(token)
    } catch {
      setError('Choose a clear PNG, JPEG or WebP QR image under 8 MB.')
      setStatus('idle')
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  async function start() {
    const session = ++generation.current
    setError('')
    setStatus('camera')
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      const screen = video.current
      if (!screen || generation.current !== session) {
        camera.getTracks().forEach((t) => t.stop())
        return
      }
      stream.current = camera
      screen.srcObject = camera
      await screen.play()
      while (generation.current === session) {
        const value = await decode(screen, screen.videoWidth, screen.videoHeight)
        if (generation.current !== session) return
        if (value) {
          await confirmScan(value)
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
    } catch {
      if (generation.current === session) {
        stop()
        setError('Camera unavailable. Allow camera access and try again.')
        setStatus('idle')
      }
    }
  }
  const verified = result?.verified === true
  return (
    <>
      <video className="cameraView" ref={video} muted playsInline hidden={status !== 'camera'} />
      {status === 'camera' ? (
        <button
          className="btn outline wide"
          onClick={() => {
            stop()
            setStatus('idle')
          }}
        >
          Stop camera
        </button>
      ) : (
        <button className="btn wide" disabled={status === 'checking'} onClick={start}>
          <Icon name="ScanLine" />
          {status === 'checking' ? 'Verifying…' : owner ? 'Scan member QR' : 'Start camera'}
        </button>
      )}
      {owner && (
        <label className="fileField gapTop">
          Upload member QR
          <input
            type="file"
            id="member-qr-file"
            accept="image/png,image/webp,image/jpeg"
            disabled={status !== 'idle'}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void upload(file)
            }}
          />
        </label>
      )}
      <p role="alert" className="error">
        {error}
      </p>
      {result && (
        <Sheet
          title={verified ? 'Check-in confirmed' : 'Attendance already marked'}
          close={() => setResult(undefined)}
        >
          <div className={'attendanceVerified ' + (verified ? '' : 'already')}>
            <div className="verifyPhoto">
              <Avatar person={result.member} />
            </div>
            <div className={verified ? 'successMark' : 'infoMark'}>{verified ? '✓' : 'i'}</div>
            {verified && <strong className="verifiedLabel">VERIFIED</strong>}
            <h2>{result.member.name}</h2>
            <p>{result.member.code}</p>
            <KV label="Check-in time">
              {formatStamp(result.attendance?.checked_in_at || result.checked_in_at)}
            </KV>
            <KV label="Membership">{result.member.validity}</KV>
          </div>
        </Sheet>
      )}
    </>
  )
}

export function Scanner(props: Props & {reception?:boolean}) {
  return (
    <>
      <PageHead title={props.reception?"Reception":"Scan to check in"} />
      <section className="card compact qrpanel">
        <div className="scanner">
          <Icon name="ScanLine" size={92} />
        </div>
        <h2>{props.reception?'Scan a member QR code':'Scan the gym QR code'}</h2>
        <p>{props.reception?'Confirm the member photo after scanning.':'Allow camera and location access to check in.'}</p>
        <ScanControl {...props} />
      </section>
    </>
  )
}
export function QRPage(props: Props) {
  const {
    state: { qr, gym },
    refresh,
  } = props
  const { name } = usePortal()
  const [display, setDisplay] = useState(false)
  const { run, error, busy } = useAction()
  const go = useGo()
  const code = (
    <div className="qrwrap">
      <img
        className="code"
        src={'/api/qr/png?v=' + encodeURIComponent(qr?.created_at || '')}
        alt="Gym attendance QR code"
      />
      <h2>{name}</h2>
      <p>Open the member view and tap Scan.</p>
    </div>
  )
  function change(op: string) {
    void run(async () => {
      if (op !== 'generate' && !confirm('This will invalidate the current gym QR code. Continue?')) return
      await api(op, {})
      await refresh()
    })
  }
  return (
    <>
      <PageHead
        title="QR code"
        sub="Gym check-in"
        action={
          <button className="btn" disabled={!qr} onClick={() => setDisplay(true)}>
            <Icon name="Maximize" size={19} />
            Display
          </button>
        }
      />
      <div className="two equal qrSplit">
        <div>
          <Card title="Scan to check in" cls="qrpanel">
            {qr ? (
              code
            ) : (
              <button className="btn wide" disabled={busy} onClick={() => change('generate')}>
                Generate QR code
              </button>
            )}
          </Card>
          <Card title="Member check-in" cls="gapTop">
            <ScanControl {...props} />
          </Card>
        </div>
        <div>
          <Card title="QR settings">
            <KV label="Check-in radius">{gym.radius_m} m</KV>
            <KV label="Active since">{formatDate(qr?.created_at)}</KV>
            <Row icon="MapPin" title="Change radius" onClick={() => go('settings?gym=1')} />
            {qr && (
              <>
                <Row icon="RefreshCw" title="Replace code" onClick={() => change('replace')} />
                <Row icon="Ban" title="Revoke code" onClick={() => change('revoke')} />
              </>
            )}
            {error}
          </Card>
          {qr && (
            <Card title="Download" cls="gapTop">
              {['PNG image', 'SVG vector', 'PDF poster'].map((label, i) => (
                <Row
                  key={label}
                  icon={['Image', 'FileText', 'Download'][i]}
                  title={label}
                  onClick={() => location.assign('/api/qr/' + label.slice(0, 3).toLowerCase())}
                />
              ))}
            </Card>
          )}
        </div>
      </div>
      {display && (
        <Sheet title="Scan to check in" close={() => setDisplay(false)}>
          {code}
        </Sheet>
      )}
    </>
  )
}
