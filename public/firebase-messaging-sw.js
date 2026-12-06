/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js')

firebase.initializeApp({
  apiKey: 'AIzaSyA4VNt4lv12rpBdSbimakp2CfcfQ3T4G7I',
  authDomain: 'crypto-quest-01.firebaseapp.com',
  projectId: 'crypto-quest-01',
  storageBucket: 'crypto-quest-01.firebasestorage.app',
  messagingSenderId: '17430405498',
  appId: '1:17430405498:web:43c8b3d6e716d5af43b6c3',
})

const messaging = firebase.messaging()

messaging.onBackgroundMessage((payload) => {
  // When `notification` / `webpush.notification` is present, FCM displays it natively.
  if (payload.notification) return

  const title = payload.data?.title || 'FlatSync'
  const body = payload.data?.body || 'You have a chore update.'

  self.registration.showNotification(title, {
    body,
    icon: '/pwa-icon.svg',
    badge: '/pwa-icon.svg',
    tag: payload.data?.tag || 'flatsync-push',
    silent: false,
    renotify: true,
    vibrate: [200, 90, 220],
    data: { url: '/' },
  })
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const rawUrl = event.notification.data?.url || '/'
  const targetUrl = new URL(rawUrl, self.location.origin).href
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus()
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl)
    })
  )
})
