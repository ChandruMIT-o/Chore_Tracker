import { useEffect, useMemo, useState } from 'react'
import {
  DAILY_CLEANUP_DEFS,
  MEAL_OPTIONS,
  SESSION_TASK_DEFS,
  addDays,
  createInitialFixedChores,
  getEligibleApprovers,
  toDateKey,
} from '../data/initialChores'
import type {
  CookSession,
  DailyCleanupKind,
  DailyKitchenState,
  EffortRecord,
  FixedChore,
  FlatmateId,
  MealKind,
  PendingApprovalItem,
  SessionTaskKind,
} from '../types/chores'

const STORAGE_KEY = 'flatsync_chore_store_v4'

interface StoredChoreData {
  kitchenByDate: Record<string, DailyKitchenState>
  fixedChores: FixedChore[]
  fixedUndoSnapshots: Record<string, { scheduledDate: string; assignedTo: FlatmateId }>
}

const EMPTY_DAY_KITCHEN: DailyKitchenState = {
  sessions: [],
  dailyCleanup: {},
  closetHasItems: false,
}

/**
 * Equal status for everyone: all newly logged work starts as 'pending'
 * so peers (or Chandru as admin for others' tasks) review & approve it.
 */
function makeRecord(doneBy: FlatmateId, minutes: number): EffortRecord {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    doneBy,
    minutes,
    loggedAt: new Date().toISOString(),
    status: 'pending',
  }
}

function mergeContributors(
  existing: EffortRecord[] | undefined,
  contributors: FlatmateId[],
  minutesEach: number
): EffortRecord[] {
  const base = [...(existing ?? [])]
  for (const personId of contributors) {
    const idx = base.findIndex((r) => r.doneBy === personId)
    const fresh = makeRecord(personId, minutesEach)
    if (idx >= 0) {
      base[idx] = fresh
    } else {
      base.push(fresh)
    }
  }
  return base
}

function loadInitialData(today: Date): StoredChoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as StoredChoreData
      if (parsed && Array.isArray(parsed.fixedChores) && parsed.kitchenByDate) {
        return parsed
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    kitchenByDate: {},
    fixedChores: createInitialFixedChores(today),
    fixedUndoSnapshots: {},
  }
}

export function useChoreStore() {
  const today = useMemo(() => new Date(), [])
  const [data, setData] = useState<StoredChoreData>(() => loadInitialData(new Date()))

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      // ignore storage quota errors
    }
  }, [data])

  const getKitchenDay = (dateKey: string): DailyKitchenState =>
    data.kitchenByDate[dateKey] ?? EMPTY_DAY_KITCHEN

  const addCookSession = (dateKey: string, meal: MealKind, eaters: FlatmateId[]) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey] ?? EMPTY_DAY_KITCHEN
      const newSession: CookSession = {
        id: `cook-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dateKey,
        meal,
        eaters,
        tasks: {},
      }
      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            sessions: [...curr.sessions, newSession],
          },
        },
      }
    })
  }

  const removeCookSession = (dateKey: string, sessionId: string) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey]
      if (!curr) return prev
      const remaining = curr.sessions.filter((s) => s.id !== sessionId)
      const anyDishwashLeft = remaining.some(
        (s) => (s.tasks.dishwashing?.length ?? 0) > 0
      )

      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            sessions: remaining,
            dailyCleanup: remaining.length === 0 ? {} : curr.dailyCleanup,
            closetHasItems:
              remaining.length === 0 ? false : anyDishwashLeft || curr.closetHasItems,
          },
        },
      }
    })
  }

  const addSessionTaskLogs = (
    dateKey: string,
    sessionId: string,
    taskId: SessionTaskKind,
    contributors: FlatmateId[],
    minutesEach: number
  ) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey] ?? EMPTY_DAY_KITCHEN
      const nextCloset = taskId === 'dishwashing' ? true : curr.closetHasItems

      const nextSessions = curr.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              tasks: {
                ...s.tasks,
                [taskId]: mergeContributors(s.tasks[taskId], contributors, minutesEach),
              },
            }
          : s
      )

      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            closetHasItems: nextCloset,
            sessions: nextSessions,
          },
        },
      }
    })
  }

  const updateSessionTaskRecord = (
    dateKey: string,
    sessionId: string,
    taskId: SessionTaskKind,
    recordId: string,
    minutes: number
  ) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey]
      if (!curr) return prev

      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            sessions: curr.sessions.map((s) => {
              if (s.id !== sessionId) return s
              const list = s.tasks[taskId] ?? []
              return {
                ...s,
                tasks: {
                  ...s.tasks,
                  [taskId]: list.map((r) =>
                    r.id === recordId
                      ? {
                          ...r,
                          minutes,
                          status: 'pending',
                          rejectionReason: undefined,
                        }
                      : r
                  ),
                },
              }
            }),
          },
        },
      }
    })
  }

  const removeSessionTaskRecord = (
    dateKey: string,
    sessionId: string,
    taskId: SessionTaskKind,
    recordId: string
  ) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey]
      if (!curr) return prev

      const nextSessions = curr.sessions.map((s) => {
        if (s.id !== sessionId) return s
        const filtered = (s.tasks[taskId] ?? []).filter((r) => r.id !== recordId)
        const nextTasks = { ...s.tasks }
        if (filtered.length === 0) {
          delete nextTasks[taskId]
        } else {
          nextTasks[taskId] = filtered
        }
        return { ...s, tasks: nextTasks }
      })

      const anyDishwashLeft = nextSessions.some(
        (s) => (s.tasks.dishwashing?.length ?? 0) > 0
      )

      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            closetHasItems:
              taskId === 'dishwashing' && !anyDishwashLeft ? false : curr.closetHasItems,
            sessions: nextSessions,
          },
        },
      }
    })
  }

  const addDailyCleanupLogs = (
    dateKey: string,
    taskId: DailyCleanupKind,
    contributors: FlatmateId[],
    minutesEach: number
  ) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey] ?? EMPTY_DAY_KITCHEN
      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            closetHasItems: taskId === 'drying_closet' ? false : curr.closetHasItems,
            dailyCleanup: {
              ...curr.dailyCleanup,
              [taskId]: mergeContributors(
                curr.dailyCleanup[taskId],
                contributors,
                minutesEach
              ),
            },
          },
        },
      }
    })
  }

  const updateDailyCleanupRecord = (
    dateKey: string,
    taskId: DailyCleanupKind,
    recordId: string,
    minutes: number
  ) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey]
      if (!curr) return prev
      const list = curr.dailyCleanup[taskId] ?? []
      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            dailyCleanup: {
              ...curr.dailyCleanup,
              [taskId]: list.map((r) =>
                r.id === recordId
                  ? { ...r, minutes, status: 'pending', rejectionReason: undefined }
                  : r
              ),
            },
          },
        },
      }
    })
  }

  const removeDailyCleanupRecord = (
    dateKey: string,
    taskId: DailyCleanupKind,
    recordId: string
  ) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey]
      if (!curr) return prev
      const filtered = (curr.dailyCleanup[taskId] ?? []).filter((r) => r.id !== recordId)
      const nextDaily = { ...curr.dailyCleanup }
      if (filtered.length === 0) {
        delete nextDaily[taskId]
      } else {
        nextDaily[taskId] = filtered
      }
      const anyDishwash = curr.sessions.some(
        (s) => (s.tasks.dishwashing?.length ?? 0) > 0
      )

      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            closetHasItems:
              taskId === 'drying_closet' && filtered.length === 0 && anyDishwash
                ? true
                : curr.closetHasItems,
            dailyCleanup: nextDaily,
          },
        },
      }
    })
  }

  const toggleClosetManual = (dateKey: string) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey] ?? EMPTY_DAY_KITCHEN
      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            closetHasItems: !curr.closetHasItems,
          },
        },
      }
    })
  }

  const addFixedChoreLogs = (
    selectedDate: Date,
    choreId: string,
    contributors: FlatmateId[],
    minutesEach: number
  ) => {
    const dateKey = toDateKey(selectedDate)
    setData((prev) => {
      const snapshotKey = `${choreId}:${dateKey}`
      const nextSnapshots = { ...prev.fixedUndoSnapshots }

      const nextFixed = prev.fixedChores.map((chore) => {
        if (chore.id !== choreId) return chore

        const existing = chore.completedByDate[dateKey] ?? []
        const alreadyHadRecords = existing.length > 0

        if (!alreadyHadRecords) {
          nextSnapshots[snapshotKey] = {
            scheduledDate: chore.scheduledDate,
            assignedTo: chore.assignedTo,
          }
        }

        const pool = chore.eligiblePool
        const lastPerson = contributors[contributors.length - 1]
        const doneIndex = pool.indexOf(lastPerson)
        const nextAssignee =
          doneIndex >= 0 ? pool[(doneIndex + 1) % pool.length] : pool[0]
        const nextDue = toDateKey(addDays(selectedDate, chore.cadenceDays))

        return {
          ...chore,
          assignedTo: alreadyHadRecords ? chore.assignedTo : nextAssignee,
          scheduledDate: alreadyHadRecords ? chore.scheduledDate : nextDue,
          completedByDate: {
            ...chore.completedByDate,
            [dateKey]: mergeContributors(existing, contributors, minutesEach),
          },
        }
      })

      return {
        ...prev,
        fixedChores: nextFixed,
        fixedUndoSnapshots: nextSnapshots,
      }
    })
  }

  const updateFixedChoreRecord = (
    dateKey: string,
    choreId: string,
    recordId: string,
    minutes: number
  ) => {
    setData((prev) => ({
      ...prev,
      fixedChores: prev.fixedChores.map((chore) => {
        if (chore.id !== choreId) return chore
        const list = chore.completedByDate[dateKey] ?? []
        return {
          ...chore,
          completedByDate: {
            ...chore.completedByDate,
            [dateKey]: list.map((r) =>
              r.id === recordId
                ? { ...r, minutes, status: 'pending', rejectionReason: undefined }
                : r
            ),
          },
        }
      }),
    }))
  }

  const removeFixedChoreRecord = (
    dateKey: string,
    choreId: string,
    recordId: string
  ) => {
    setData((prev) => {
      const snapshotKey = `${choreId}:${dateKey}`
      const snap = prev.fixedUndoSnapshots[snapshotKey]
      const nextSnapshots = { ...prev.fixedUndoSnapshots }

      const nextFixed = prev.fixedChores.map((chore) => {
        if (chore.id !== choreId) return chore
        const filtered = (chore.completedByDate[dateKey] ?? []).filter(
          (r) => r.id !== recordId
        )
        const nextCompleted = { ...chore.completedByDate }

        if (filtered.length === 0) {
          delete nextCompleted[dateKey]
          delete nextSnapshots[snapshotKey]
          return {
            ...chore,
            scheduledDate: snap ? snap.scheduledDate : chore.scheduledDate,
            assignedTo: snap ? snap.assignedTo : chore.assignedTo,
            completedByDate: nextCompleted,
          }
        }

        nextCompleted[dateKey] = filtered
        return { ...chore, completedByDate: nextCompleted }
      })

      return {
        ...prev,
        fixedChores: nextFixed,
        fixedUndoSnapshots: nextSnapshots,
      }
    })
  }

  const decideSessionRecord = (
    dateKey: string,
    sessionId: string,
    taskId: SessionTaskKind,
    recordId: string,
    status: 'approved' | 'rejected',
    actorId: FlatmateId,
    rejectionReason?: string
  ) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey]
      if (!curr) return prev
      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            sessions: curr.sessions.map((s) => {
              if (s.id !== sessionId) return s
              const list = s.tasks[taskId] ?? []
              return {
                ...s,
                tasks: {
                  ...s.tasks,
                  [taskId]: list.map((r) =>
                    r.id === recordId
                      ? {
                          ...r,
                          status,
                          approvedBy: status === 'approved' ? actorId : undefined,
                          rejectedBy: status === 'rejected' ? actorId : undefined,
                          rejectionReason: status === 'rejected' ? rejectionReason : undefined,
                        }
                      : r
                  ),
                },
              }
            }),
          },
        },
      }
    })
  }

  const decideDailyCleanupRecord = (
    dateKey: string,
    taskId: DailyCleanupKind,
    recordId: string,
    status: 'approved' | 'rejected',
    actorId: FlatmateId,
    rejectionReason?: string
  ) => {
    setData((prev) => {
      const curr = prev.kitchenByDate[dateKey]
      if (!curr) return prev
      const list = curr.dailyCleanup[taskId] ?? []
      return {
        ...prev,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [dateKey]: {
            ...curr,
            dailyCleanup: {
              ...curr.dailyCleanup,
              [taskId]: list.map((r) =>
                r.id === recordId
                  ? {
                      ...r,
                      status,
                      approvedBy: status === 'approved' ? actorId : undefined,
                      rejectedBy: status === 'rejected' ? actorId : undefined,
                      rejectionReason: status === 'rejected' ? rejectionReason : undefined,
                    }
                  : r
              ),
            },
          },
        },
      }
    })
  }

  const decideFixedRecord = (
    dateKey: string,
    choreId: string,
    recordId: string,
    status: 'approved' | 'rejected',
    actorId: FlatmateId,
    rejectionReason?: string
  ) => {
    setData((prev) => ({
      ...prev,
      fixedChores: prev.fixedChores.map((chore) => {
        if (chore.id !== choreId) return chore
        const list = chore.completedByDate[dateKey] ?? []
        return {
          ...chore,
          completedByDate: {
            ...chore.completedByDate,
            [dateKey]: list.map((r) =>
              r.id === recordId
                ? {
                    ...r,
                    status,
                    approvedBy: status === 'approved' ? actorId : undefined,
                    rejectedBy: status === 'rejected' ? actorId : undefined,
                    rejectionReason: status === 'rejected' ? rejectionReason : undefined,
                  }
                : r
            ),
          },
        }
      }),
    }))
  }

  // All pending approvals across Kitchen, Hall, and Bathroom with exact eligibleApprovers
  const pendingApprovals: PendingApprovalItem[] = useMemo(() => {
    const items: PendingApprovalItem[] = []

    for (const [dateKey, dayState] of Object.entries(data.kitchenByDate)) {
      const dayEatersSet = new Set<FlatmateId>()
      for (const s of dayState.sessions) {
        for (const e of s.eaters) dayEatersSet.add(e)
      }
      const dayEaters = Array.from(dayEatersSet)

      for (const session of dayState.sessions) {
        const mealLabel =
          MEAL_OPTIONS.find((m) => m.id === session.meal)?.label ?? session.meal
        for (const def of SESSION_TASK_DEFS) {
          const list = session.tasks[def.id] ?? []
          for (const rec of list) {
            if (rec.status === 'pending') {
              items.push({
                key: `session:${session.id}:${def.id}:${rec.id}`,
                dateKey,
                zoneLabel: `Kitchen • ${mealLabel}`,
                taskTitle: def.title,
                record: rec,
                eligibleApprovers: getEligibleApprovers({
                  doneBy: rec.doneBy,
                  scope: 'cook_session',
                  eaters: session.eaters,
                }),
                onApprove: (actorId) =>
                  decideSessionRecord(
                    dateKey,
                    session.id,
                    def.id,
                    rec.id,
                    'approved',
                    actorId
                  ),
                onReject: (actorId, reason) =>
                  decideSessionRecord(
                    dateKey,
                    session.id,
                    def.id,
                    rec.id,
                    'rejected',
                    actorId,
                    reason
                  ),
              })
            }
          }
        }
      }

      for (const def of DAILY_CLEANUP_DEFS) {
        const list = dayState.dailyCleanup[def.id] ?? []
        for (const rec of list) {
          if (rec.status === 'pending') {
            items.push({
              key: `daily:${dateKey}:${def.id}:${rec.id}`,
              dateKey,
              zoneLabel: 'Kitchen • Daily',
              taskTitle: def.title,
              record: rec,
              eligibleApprovers: getEligibleApprovers({
                doneBy: rec.doneBy,
                scope: 'daily_kitchen',
                eaters: dayEaters,
              }),
              onApprove: (actorId) =>
                decideDailyCleanupRecord(dateKey, def.id, rec.id, 'approved', actorId),
              onReject: (actorId, reason) =>
                decideDailyCleanupRecord(
                  dateKey,
                  def.id,
                  rec.id,
                  'rejected',
                  actorId,
                  reason
                ),
            })
          }
        }
      }
    }

    for (const chore of data.fixedChores) {
      for (const [dateKey, list] of Object.entries(chore.completedByDate)) {
        for (const rec of list) {
          if (rec.status === 'pending') {
            items.push({
              key: `fixed:${chore.id}:${dateKey}:${rec.id}`,
              dateKey,
              zoneLabel: chore.zone === 'hall' ? 'Hall Chore' : 'Bathroom Chore',
              taskTitle: chore.title,
              record: rec,
              eligibleApprovers: getEligibleApprovers({
                doneBy: rec.doneBy,
                scope: chore.zone,
              }),
              onApprove: (actorId) =>
                decideFixedRecord(dateKey, chore.id, rec.id, 'approved', actorId),
              onReject: (actorId, reason) =>
                decideFixedRecord(dateKey, chore.id, rec.id, 'rejected', actorId, reason),
            })
          }
        }
      }
    }

    return items.sort((a, b) => b.record.loggedAt.localeCompare(a.record.loggedAt))
  }, [data])

  return {
    today,
    fixedChores: data.fixedChores,
    pendingApprovals,
    getKitchenDay,
    addCookSession,
    removeCookSession,
    addSessionTaskLogs,
    updateSessionTaskRecord,
    removeSessionTaskRecord,
    addDailyCleanupLogs,
    updateDailyCleanupRecord,
    removeDailyCleanupRecord,
    toggleClosetManual,
    addFixedChoreLogs,
    updateFixedChoreRecord,
    removeFixedChoreRecord,
  }
}
