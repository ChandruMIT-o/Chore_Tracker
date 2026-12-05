import { useEffect, useMemo } from 'react'
import { toDateKey } from '../data/initialChores'
import { isFlatmateAway } from '../lib/scheduleAdjust'
import type { useChoreStore } from '../state/useChoreStore'
import type { FlatmateId } from '../types/chores'

type ChoreStore = ReturnType<typeof useChoreStore>

export interface DueTaskSummary {
  id: string
  title: string
  overdue: boolean
}

export function getDueTasksForFlatmate(
  flatmateId: FlatmateId,
  store: ChoreStore
): DueTaskSummary[] {
  const todayKey = toDateKey(store.today)
  if (isFlatmateAway(flatmateId, todayKey, store.dayOffs)) return []

  const due: DueTaskSummary[] = []

  for (const chore of store.fixedChores) {
    if (chore.assignedTo !== flatmateId) continue
    if (!chore.scheduledDate || chore.scheduledDate > todayKey) continue
    if ((chore.completedByDate[todayKey]?.length ?? 0) > 0) continue
    due.push({
      id: chore.id,
      title: chore.title,
      overdue: chore.scheduledDate < todayKey,
    })
  }

  for (const task of store.adhocTasks) {
    if (task.plannedFor !== flatmateId) continue
    if (task.dateKey > todayKey) continue
    if (task.records.length > 0) continue
    due.push({
      id: task.id,
      title: task.title,
      overdue: task.dateKey < todayKey,
    })
  }

  return due
}

/**
 * Automatically reminds the active viewer once per day when they have due tasks
 * and reminders are enabled.
 */
export function useTaskReminders(viewerId: FlatmateId, store: ChoreStore) {
  const todayKey = toDateKey(store.today)
  const dueTasks = useMemo(
    () => getDueTasksForFlatmate(viewerId, store),
    [viewerId, store]
  )

  useEffect(() => {
    if (!store.reminderSettings.enabled) return
    if (dueTasks.length === 0) return

    const storageFlag = `flatsync_reminded_${viewerId}_${todayKey}`
    try {
      if (localStorage.getItem(storageFlag) === '1') return
      localStorage.setItem(storageFlag, '1')
    } catch {
      return
    }

    const titles = dueTasks.map((t) => t.title)
    const body =
      titles.length === 1
        ? `${titles[0]} is due today.`
        : `${titles.length} tasks due: ${titles.slice(0, 2).join(', ')}${titles.length > 2 ? '…' : ''}`

    store.pushSystemReminder(
      viewerId,
      'Task Reminder',
      body,
      titles[0]
    )
  }, [viewerId, todayKey, dueTasks, store])

  return dueTasks
}
