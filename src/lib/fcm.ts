import { arrayUnion, doc, setDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { getMessaging, getToken, isSupported } from 'firebase/messaging'
import type { FlatmateId } from '../types/chores'
import { db, ensureSignedIn, firebaseApp, functions } from './firebase'

const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim()

export function hasVapidKey(): boolean {
  return Boolean(VAPID_KEY)
}

/**
 * Registers this device's FCM Web Push token under `fcmTokens/{flatmateId}`
 * so Cloud Functions can send native Android notifications even when closed.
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
  if (!VAPID_KEY) {
    return { ok: false, reason: 'Missing VITE_FIREBASE_VAPID_KEY' }
  }

  try {
    const supported = await isSupported()
    if (!supported) return { ok: false, reason: 'FCM unsupported in this browser' }

    const user = await ensureSignedIn()
    if (!user) return { ok: false, reason: 'Auth unavailable' }

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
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
    return { ok: false, reason: 'Registration failed' }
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
