self.addEventListener('push', (e) =>
  e.waitUntil(
    self.registration.showNotification(e.data.json().data?.title || 'Gym', {
      body: 'Open your account for updates.',
    }),
  ),
)
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.openWindow('/?portal=member&inbox=1'))
})
