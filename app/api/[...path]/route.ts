const backendOrigin = (process.env.BACKEND_API_ORIGIN || 'https://apii.algions.com').replace(/\/$/, '')
const frontendOrigin = process.env.APP_URL || 'https://gym.algions.com'

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params
  const target = `${backendOrigin}/api/${path.map(segment => encodeURIComponent(segment)).join('/')}${new URL(request.url).search}`
  const headers = new Headers(request.headers)
  headers.delete('host')
  headers.delete('content-length')
  headers.set('origin', frontendOrigin)
  const response = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  })
  const responseHeaders = new Headers(response.headers)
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
