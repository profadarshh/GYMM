self.addEventListener('push', event => {
  const data = event.data?.json() || {}
  const message = data.notification || data.data || {}
  event.waitUntil(self.registration.showNotification(message.title || 'Gym update', { body: message.body || '', icon: '/icon.svg' }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/'))
})
