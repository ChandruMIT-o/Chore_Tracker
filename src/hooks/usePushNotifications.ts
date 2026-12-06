import { useCallback, useEffect, useState } from 'react'
import { hasVapidKey, registerDevicePushToken } from '../lib/fcm'
import {
  getNotificationSupport,
  triggerNativeNotification,
} from '../lib/scheduleAdjust'
import type { FlatmateId } from '../types/chores'

export interface PushNotificationState {
  supported: boolean
  secureContext: boolean
  permission: NotificationPermission | 'unsupported'
  hasVapid: boolean
  pushRegistered: boolean
  pushReason: string | null
  requesting: boolean
  requestPermission: () => Promise<{
    permission: NotificationPermission | 'unsupported'
    pushRegistered: boolean
  }>
  refreshPermission: () => NotificationPermission | 'unsupported'
}

export function usePushNotifications(viewerId: FlatmateId): PushNotificationState {
  const initialSupport = getNotificationSupport()
  const [supported] = useState(initialSupport.supported)
  const [secureContext] = useState(initialSupport.secureContext)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    initialSupport.permission
  )
  const [pushRegistered, setPushRegistered] = useState(false)
  const [pushReason, setPushReason] = useState<string | null>(null)
  const [requesting, setRequesting] = useState(false)
  const hasVapid = hasVapidKey()

  const syncToken = useCallback(async (): Promise<boolean> => {
    if (!hasVapid) {
      setPushRegistered(false)
      setPushReason('Missing VITE_FIREBASE_VAPID_KEY')
      return false
    }
    const res = await registerDevicePushToken(viewerId)
    setPushRegistered(res.ok)
    setPushReason(res.ok ? null : (res.reason ?? 'Registration failed'))
    return res.ok
  }, [viewerId, hasVapid])

  const refreshPermission = useCallback(() => {
    const next = getNotificationSupport().permission
    setPermission(next)
    return next
  }, [])

  // Auto-register FCM token on app launch whenever OS permission is already granted
  useEffect(() => {
    if (permission !== 'granted') return
    let active = true
    void syncToken().then((ok) => {
      if (!active) return
      setPushRegistered(ok)
    })
    return () => {
      active = false
    }
  }, [permission, syncToken])

  // Re-check permission whenever user returns from browser/phone settings
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return
      const next = getNotificationSupport().permission
      setPermission((prev) => (prev === next ? prev : next))
    }
    window.addEventListener('focus', handleVisibilityOrFocus)
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
    }
  }, [])

  const requestPermission = useCallback(async () => {
    if (!supported || !secureContext) {
      return { permission, pushRegistered: false }
    }
    setRequesting(true)
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      if (result === 'granted') {
        const ok = await syncToken()
        void triggerNativeNotification(
          'FlatSync Alerts Enabled',
          'You will now receive nudges & chore reminders even when the app is closed.'
        )
        return { permission: result, pushRegistered: ok }
      }
      return { permission: result, pushRegistered: false }
    } catch {
      return { permission, pushRegistered: false }
    } finally {
      setRequesting(false)
    }
  }, [supported, secureContext, permission, syncToken])

  return {
    supported,
    secureContext,
    permission,
    hasVapid,
    pushRegistered: permission === 'granted' && pushRegistered,
    pushReason,
    requesting,
    requestPermission,
    refreshPermission,
  }
}
