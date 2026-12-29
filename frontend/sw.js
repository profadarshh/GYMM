const CACHE = 'muscle-factory-shell-v2'
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['/', '/index.html', '/styles.css', '/icon.svg'])).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  e.respondWith(fetch(e.request).then((response) => { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(e.request, copy)); return response }).catch(() => caches.match(e.request).then((cached) => cached || caches.match('/index.html'))))
})
self.addEventListener('push', (e) => {
  let raw = {}
  try { raw = e.data?.json?.() || {} } catch { raw = { body: e.data?.text?.() || '' } }
  const payload = raw.data || raw
  e.waitUntil(self.registration.showNotification(payload.title || 'Muscle Factory', { body: payload.body || 'You have a new gym update.', icon: '/icon.svg', badge: '/icon.svg', tag: 'muscle-factory-update', data: { url: '/?portal=member&inbox=1' } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.openWindow(e.notification.data?.url || '/?portal=member&inbox=1'))
})
