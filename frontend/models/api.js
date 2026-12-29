export async function api(path, b) {
  const r = await fetch(
    '/api/' + path,
    { signal: AbortSignal.timeout(90000), ...(b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : {}) },
  )
  const data = await r.json().catch(() => ({}))
  if (r.status === 401 && (path.startsWith('state') || path === 'notifications')) {
    window.dispatchEvent(new Event('sessionexpired'))
  }
  if (!r.ok) throw Error(data.error || 'Request failed. Try again later.')
  return data
}
