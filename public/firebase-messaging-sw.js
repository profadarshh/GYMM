self.addEventListener('push', event => {
  const data = event.data?.json() || {}
  const message = data.notification || data.data || {}
  event.waitUntil(self.registration.showNotification(message.title || 'Gym update', { body: message.body || '', icon: '/icon.svg', data: { url: message.url || '/' } }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = event.notification.data?.url || '/'
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    const existing = clients.find(client => 'focus' in client)
    return existing ? existing.navigate(url).then(client => client.focus()) : self.clients.openWindow(url)
  }))
})
