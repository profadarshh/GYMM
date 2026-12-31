const CACHE = 'algions-next-v2'
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([caches.delete('algions-next-v1'), self.clients.claim()]))
})
self.addEventListener('fetch', event => {
  // Never intercept Turnstile, API traffic, or third-party resources.
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin ||
      !url.pathname.startsWith('/_next/static/')) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    const cached = await cache.match(event.request)
    if (cached) return cached
    const response = await fetch(event.request)
    if (response.ok && !response.redirected) await cache.put(event.request, response.clone()).catch(() => {})
    return response
  })())
})
