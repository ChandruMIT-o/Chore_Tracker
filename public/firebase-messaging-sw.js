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
  const title = payload.notification?.title || payload.data?.title || 'FlatSync'
  const body = payload.notification?.body || payload.data?.body || 'You have a chore update.'

  self.registration.showNotification(title, {
    body,
    icon: '/pwa-icon.svg',
    badge: '/pwa-icon.svg',
    tag: payload.data?.tag || 'flatsync-push',
    data: { url: '/' },
  })
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || '/'
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) return client.focus()
      }
      if (clients.openWindow) return clients.openWindow(targetUrl)
    })
  )
})
