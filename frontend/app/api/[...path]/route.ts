const configuredBackendOrigin = process.env.BACKEND_API_URL || process.env.BACKEND_API_ORIGIN || process.env.RENDER_API_ORIGIN
const backendOrigin = configuredBackendOrigin?.replace(/\/$/, '') || ''
const frontendOrigin = process.env.APP_URL || 'https://gym.algions.com'
const internalApiSecret = process.env.INTERNAL_API_SECRET || ''
const allowedGet = new Set(['staff','business','attention','directory','renewals','billing', 'insights', 'visits', 'health', 'public-config', 'state', 'notifications', 'popup'])
const allowedPost = new Set(['staff','followups','preferences', 'invoice', 'payment', 'voidInvoice', 'checkout', 'logout', 'password', 'profile', 'renewalRequest', 'push', 'read', 'deleteNotification', 'announce', 'retry', 'ad', 'archiveAd', 'editAnnouncement', 'deleteAnnouncement', 'scan', 'scanMember', 'memberQr', 'replaceMemberQr', 'revokeMemberQr', 'manual', 'correct', 'create', 'edit', 'renew', 'extend', 'assign', 'status', 'invite', 'deleteMember', 'settings', 'test', 'generate', 'replace', 'revoke', 'plan', 'export'])

function allowed(path: string[], method: string) {
  if (path.length === 1 && method === 'POST' && ['popup','popup-upload'].includes(path[0])) return true
  if (path.length === 2 && path[0] === 'auth' && ['login', 'forgot', 'setup'].includes(path[1])) return method === 'POST'
  if (path.length === 2 && path[0] === 'avatar') return method === 'GET'
  if (path.length === 2 && path[0] === 'qr' && ['pdf', 'png', 'svg'].includes(path[1])) return method === 'GET'
  if (path.length === 2 && path[0] === 'export' && ['csv', 'xlsx', 'pdf'].includes(path[1])) return method === 'GET'
  if (path.length !== 1) return false
  return method === 'GET' ? allowedGet.has(path[0]) : method === 'POST' && allowedPost.has(path[0])
}

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params
  if (request.method === 'POST' && (path[0].startsWith('popup') || ['scanMember','memberQr','replaceMemberQr','revokeMemberQr'].includes(path[0]))) {
    if (request.headers.get('origin') !== frontendOrigin) return new Response(null, {status:403})
    if (Number(request.headers.get('content-length')) > 5242880) return new Response(null, {status:413})
  }
  if (!allowed(path, request.method)) return Response.json({ code: 'NOT_FOUND', error: 'Not found' }, { status: 404 })
  const publicConfig = path.length === 1 && path[0] === 'public-config'
  const siteKey = process.env.TURNSTILE_SITE_KEY?.trim() || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  if (publicConfig && siteKey)
    return Response.json({ turnstileSiteKey: siteKey }, { headers: { 'Cache-Control': 'no-store' } })
  const validOrigin = process.env.NODE_ENV === 'production'
    ? /^https:\/\/[^/]+(?:\/[^/]*)?$/i.test(backendOrigin)
    : /^https?:\/\/[^/]+(?:\/[^/]*)?$/i.test(backendOrigin)
  if (!backendOrigin || !validOrigin || (process.env.NODE_ENV === 'production' && !internalApiSecret))
    return Response.json({ code: 'GATEWAY_MISCONFIGURED', error: 'Gateway unavailable' }, { status: 503 })
  const target = `${backendOrigin}/api/${path.map(segment => encodeURIComponent(segment)).join('/')}${new URL(request.url).search}`
  const headers = new Headers(request.headers)
  headers.delete('host')
  headers.delete('content-length')
  headers.delete('x-internal-api-secret')
  headers.set('origin', frontendOrigin)
  if (internalApiSecret) headers.set('x-internal-api-secret', internalApiSecret)
  const response = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  })
  if (publicConfig) {
    const data = await response.json().catch(() => null)
    return Response.json({ turnstileSiteKey: data?.turnstileSiteKey || '' }, {
      status: response.ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' },
    })
  }
  const responseHeaders = new Headers(response.headers)
  // Node has decompressed the upstream body. Never forward its old byte length.
  responseHeaders.delete('content-encoding')
  responseHeaders.delete('content-length')
  const getSetCookie = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie
  const cookies = getSetCookie
    ? getSetCookie.call(response.headers)
    : response.headers.get('set-cookie') ? [response.headers.get('set-cookie') as string] : []
  responseHeaders.delete('set-cookie')
  for (const cookie of cookies) responseHeaders.append('set-cookie', cookie)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders })
}

export const GET = proxy
export const POST = proxy
