export type Account = {
  id: string
  role: 'admin' | 'member'
  name: string
  email: string
  phone?: string
  status: string
  code?: string
  push?: boolean
}

export type Gym = {
  name: string
  address?: string
  contact?: string
  today: string
  brand_color?: string
  brand_on_color?: string
  brand_name?: string
  radius_m?: number
  accuracy?: number
  latitude?: number | null
  longitude?: number | null
}

export type Member = Account & {
  validity?: string
  plan?: string
  plan_id?: string
  starts_on?: string
  expires_on?: string
  notes?: string
}

export type Visit = {
  id: string
  member_id: string
  gym_date: string
  checked_in_at: string
  method: 'qr' | 'manual'
  reason?: string
}

export type Plan = {
  id: string
  name: string
  duration_days: number
  price_paise: number
  months?: number
  archived?: boolean
}

export type Notice = { id: string; title: string; body: string; created_at: string; read_at?: string | null }
export type DeliveryJob = { id: string; channel: string; status: string; title?: string; target?: string }
export type Campaign = { id: string; title: string; body: string; target?: string | null; due?: string; sent?: string }

export type PortalState = {
  a: Account
  gym: Gym
  members: Member[]
  visits: Visit[]
  history: Array<Record<string, string | number | boolean | null>>
  notes: Notice[]
  ads: Array<{ id: string; title: string; body: string }>
  plans?: Plan[]
  logs?: Array<Record<string, string | number | null>>
  campaigns?: Campaign[]
  advertisements?: Array<Record<string, string | number | boolean | null>>
  jobs?: DeliveryJob[]
  qr?: { payload: string; created_at: string }[]
  svg?: string | null
  deviceEnabled?: boolean
  firebase?: Record<string, string> | null
  vapid?: string
}

export async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed. Try again later.') as Error & { status?: number }
    error.status = response.status
    throw error
  }
  return data as T
}

export const formatDate = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(`${value}T00:00:00`))
    : '—'

export const formatStamp = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(value))
    : '—'

export const money = (paise?: number) => paise == null ? '—' : `₹${(paise / 100).toLocaleString('en-IN')}`
