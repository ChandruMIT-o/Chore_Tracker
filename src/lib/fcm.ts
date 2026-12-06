import { arrayUnion, doc, setDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { getMessaging, getToken, isSupported } from 'firebase/messaging'
import type { FlatmateId } from '../types/chores'
import { db, ensureSignedIn, firebaseApp, functions } from './firebase'

const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim()

// Dedicated scope so firebase-messaging-sw.js never collides with vite-plugin-pwa's /sw.js
const FCM_SW_URL = '/firebase-messaging-sw.js'
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope'

export function hasVapidKey(): boolean {
  return Boolean(VAPID_KEY)
}

async function getActiveFcmServiceWorker(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register(FCM_SW_URL, {
    scope: FCM_SW_SCOPE,
  })

  if (registration.active) return registration

  const worker = registration.installing ?? registration.waiting
  if (!worker) return registration

  await new Promise<void>((resolve) => {
    const onStateChange = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        worker.removeEventListener('statechange', onStateChange)
        resolve()
      }
    }
    worker.addEventListener('statechange', onStateChange)
  })

  return registration
}

/**
 * Registers this device's FCM Web Push token under `fcmTokens/{flatmateId}`
 * so Cloud Functions can send native notifications even when the app is closed.
 */
export async function registerDevicePushToken(
  flatmateId: FlatmateId
): Promise<{ ok: boolean; reason?: string }> {
  if (typeof window === 'undefined' || !window.isSecureContext) {
    return { ok: false, reason: 'Requires HTTPS' }
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return { ok: false, reason: 'Permission not granted' }
  }
  if (!('serviceWorker' in navigator)) {
    return { ok: false, reason: 'Service Worker unsupported' }
  }
  if (!VAPID_KEY) {
    return { ok: false, reason: 'Missing VITE_FIREBASE_VAPID_KEY' }
  }

  try {
    const supported = await isSupported()
    if (!supported) return { ok: false, reason: 'FCM unsupported in this browser' }

    const user = await ensureSignedIn()
    if (!user) return { ok: false, reason: 'Auth unavailable' }

    const registration = await getActiveFcmServiceWorker()
    const messaging = getMessaging(firebaseApp)
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    })

    if (!token) return { ok: false, reason: 'No FCM token returned' }

    await setDoc(
      doc(db, 'fcmTokens', flatmateId),
      {
        flatmateId,
        tokens: arrayUnion(token),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    )

    return { ok: true }
  } catch (err) {
    console.warn('[FlatSync] Push registration skipped:', err)
    const msg = err instanceof Error ? err.message : 'Registration failed'
    return { ok: false, reason: msg }
  }
}

interface NudgePushPayload {
  from: FlatmateId
  to: FlatmateId
  title: string
  body: string
  taskTitle?: string
}

const sendNudgeCallable = httpsCallable<NudgePushPayload, { sent: number }>(
  functions,
  'sendNudgePush'
)

/**
 * Calls the `sendNudgePush` Cloud Function to trigger a real native push
 * notification on the recipient's phone. Non-blocking & silent on failure.
 */
export async function callSendNudgePush(payload: NudgePushPayload): Promise<number> {
  try {
    const user = await ensureSignedIn()
    if (!user) return 0
    const res = await sendNudgeCallable(payload)
    return res.data?.sent ?? 0
  } catch (err) {
    console.warn('[FlatSync] Remote push unavailable:', err)
    return 0
  }
}
