export type Account = {
  id: string
  role: 'admin' | 'member' | 'staff'
  name: string
  email: string
  phone?: string
  status: string
  code?: string
  push?: boolean
  avatar?: boolean | string
}

export type Gym = {
  member_checkout?:boolean
  name: string
  address?: string
  contact?: string
  today: string
  brand_color?: string
  brand_on_color?: string
  brand_name?: string
  reminders?: string
  radius_m?: number
  accuracy?: number
  latitude?: number | null
  longitude?: number | null
}

export type Member = Account & {
  created_at?: string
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
  auto_closed?:boolean
  gym_date: string
  checked_in_at: string
  checked_out_at?: string | null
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
export type Campaign = {
  id: string
  title: string
  body: string
  target?: string | null
  due?: string
  sent?: string
}

export type PortalState = {
  a: Account
  gym: Gym
  counts?:{total:number;active:number;expiring:number}
  staff?:{reception:boolean;reporting:boolean}
  members: Member[]
  visits: Visit[]
  daily?: Array<{gym_date:string;total:number}>
  preferences?: {dark:boolean;accent:string;still:boolean;alerts:boolean} | null
  history: Array<Record<string, string | number | boolean | null>>
  notes: Notice[]
  ads: Array<{ id: string; title: string; body: string }>
  plans?: Plan[]
  logs?: Array<Record<string, string | number | null>>
  campaigns?: Campaign[]
  advertisements?: Array<Record<string, string | number | boolean | null>>
  jobs?: DeliveryJob[]
  qr?: { payload: string; created_at: string } | null
  svg?: string | null
  deviceEnabled?: boolean
  firebase?: Record<string, string> | null
  vapid?: string
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: unknown,
  ) {
    super(message)
  }
}

export async function api<T = Record<string, unknown>>(
  path: string,
  body?: unknown,
  timeout = 35000,
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(`/api/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      if (response.status === 401 && !path.startsWith('auth/') && path.split('?')[0] !== 'state')
        window.dispatchEvent(new Event('gym-session-ended'))
      throw new ApiError(
        data?.error || 'Request failed. Try again later.',
        response.status,
        data?.code,
        data?.details,
      )
    }
    if (!data) throw Error('Unexpected server response. Please try again.')
    return data as T
  } catch (error) {
    if (controller.signal.aborted) throw Error('The server took too long to respond. Please retry.')
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export const formatDate = (
  value?: string | null,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
) =>
  value
    ? new Date(value.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
    : '—'

export const shift = (value: string, count: number) => {
  const date = new Date(value.slice(0, 10) + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

export const formatStamp = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      }).format(new Date(value))
    : '—'

export const money = (paise?: number) => (paise == null ? '—' : `₹${(paise / 100).toLocaleString('en-IN')}`)
