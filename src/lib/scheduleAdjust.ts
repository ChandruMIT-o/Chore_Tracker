import { addDays, parseDateKey, toDateKey } from '../data/initialChores'
import type { DayOff, FixedChore, FlatmateId } from '../types/chores'

export function isFlatmateAway(
  flatmateId: FlatmateId,
  dateKey: string,
  dayOffs: DayOff[]
): boolean {
  return dayOffs.some(
    (d) => d.flatmateId === flatmateId && d.startDate <= dateKey && dateKey <= d.endDate
  )
}

export function getActiveDayOff(
  flatmateId: FlatmateId,
  dateKey: string,
  dayOffs: DayOff[]
): DayOff | undefined {
  return dayOffs.find(
    (d) => d.flatmateId === flatmateId && d.startDate <= dateKey && dateKey <= d.endDate
  )
}

/**
 * Finds the next available member in `pool` on `dateKey`, starting from `preferred`
 * (or the next person after `preferred` if `preferred` is away).
 */
function pickAvailableOnDate(
  pool: FlatmateId[],
  preferred: FlatmateId,
  dateKey: string,
  dayOffs: DayOff[]
): FlatmateId | null {
  const startIdx = Math.max(0, pool.indexOf(preferred))
  for (let offset = 0; offset < pool.length; offset += 1) {
    const candidate = pool[(startIdx + offset) % pool.length]
    if (!isFlatmateAway(candidate, dateKey, dayOffs)) {
      return candidate
    }
  }
  return null
}

/**
 * Adjusts a single FixedChore if its current assignee is away on its scheduledDate:
 * 1. First tries to hand off to the next available member in `eligiblePool` on the same date.
 * 2. If everyone in `eligiblePool` is away on that date, shifts `scheduledDate` forward
 *    day-by-day (up to 30 days) until someone in the pool is back.
 */
export function reconcileChoreWithDayOffs(
  chore: FixedChore,
  dayOffs: DayOff[]
): FixedChore {
  if (!chore.scheduledDate) return chore
  if (!isFlatmateAway(chore.assignedTo, chore.scheduledDate, dayOffs)) {
    return chore
  }

  const originalAssignee = chore.dayOffAdjusted?.originalAssignee ?? chore.assignedTo
  const originalDate = chore.dayOffAdjusted?.originalDate ?? chore.scheduledDate

  // 1. Try another eligible pool member on the same date
  const sameDayCover = pickAvailableOnDate(
    chore.eligiblePool,
    chore.assignedTo,
    chore.scheduledDate,
    dayOffs
  )
  if (sameDayCover) {
    return {
      ...chore,
      assignedTo: sameDayCover,
      dayOffAdjusted: { originalAssignee, originalDate },
    }
  }

  // 2. Everyone in the pool is away -> shift forward to first available date
  const baseDate = parseDateKey(chore.scheduledDate)
  for (let d = 1; d <= 30; d += 1) {
    const candidateKey = toDateKey(addDays(baseDate, d))
    const cover = pickAvailableOnDate(
      chore.eligiblePool,
      chore.assignedTo,
      candidateKey,
      dayOffs
    )
    if (cover) {
      return {
        ...chore,
        assignedTo: cover,
        scheduledDate: candidateKey,
        dayOffAdjusted: { originalAssignee, originalDate },
      }
    }
  }

  return chore
}

export interface DayOffImpactItem {
  choreId: string
  choreTitle: string
  fromAssignee: FlatmateId
  toAssignee: FlatmateId
  fromDate: string
  toDate: string
}

/** Previews which fixed chores will be reassigned or shifted if `draft` is locked in */
export function previewDayOffImpact(
  draft: Omit<DayOff, 'id' | 'createdAt'>,
  fixedChores: FixedChore[],
  existingDayOffs: DayOff[]
): DayOffImpactItem[] {
  const simulated: DayOff[] = [
    ...existingDayOffs,
    { ...draft, id: 'preview', createdAt: '' },
  ]
  const impacts: DayOffImpactItem[] = []

  for (const chore of fixedChores) {
    const adjusted = reconcileChoreWithDayOffs(chore, simulated)
    if (
      adjusted.assignedTo !== chore.assignedTo ||
      adjusted.scheduledDate !== chore.scheduledDate
    ) {
      impacts.push({
        choreId: chore.id,
        choreTitle: chore.title,
        fromAssignee: chore.assignedTo,
        toAssignee: adjusted.assignedTo,
        fromDate: chore.scheduledDate,
        toDate: adjusted.scheduledDate,
      })
    }
  }

  return impacts
}

/**
 * Triggers a native browser / PWA notification when permission is granted.
 * Uses ServiceWorkerRegistration.showNotification on Android Chrome when available.
 */
export async function triggerNativeNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission !== 'granted') return false

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready
      if (reg && 'showNotification' in reg) {
        const opts: NotificationOptions & {
          vibrate?: number[]
          renotify?: boolean
        } = {
          body,
          icon: '/pwa-icon.svg',
          badge: '/pwa-icon.svg',
          tag: tag ?? `flatsync-${Date.now()}`,
          silent: false,
          renotify: true,
          vibrate: [200, 90, 220],
          data: { url: '/' },
        }
        await reg.showNotification(title, opts)
        return true
      }
    }
    const n = new Notification(title, { body, icon: '/pwa-icon.svg', tag, silent: false })
    n.onclick = () => {
      window.focus()
      n.close()
    }
    return true
  } catch {
    return false
  }
}

export function getNotificationSupport(): {
  supported: boolean
  permission: NotificationPermission | 'unsupported'
  secureContext: boolean
} {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported', secureContext: false }
  }
  return {
    supported: true,
    permission: Notification.permission,
    secureContext: window.isSecureContext,
  }
}
