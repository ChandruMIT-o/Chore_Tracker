import { useEffect, useMemo, useState } from 'react'
import {
  DAILY_CLEANUP_DEFS,
  MEAL_OPTIONS,
  SESSION_TASK_DEFS,
  addDays,
  createInitialFixedChores,
  formatDuration,
  formatShortDate,
  getEligibleApprovers,
  toDateKey,
} from '../data/initialChores'
import type {
  AdhocTask,
  CookSession,
  DailyCleanupKind,
  DailyKitchenState,
  EffortRecord,
  FixedChore,
  FixedZone,
  FlatmateId,
  MealKind,
  PendingApprovalItem,
  SessionTaskKind,
} from '../types/chores'

const STORAGE_KEY = 'flatsync_chore_store_v4'

const ZONE_LABELS: Record<FixedZone, string> = {
  hall: 'Hall Chore',
  bathroom: 'Bathroom Chore',
  garbage: 'Dustbin',
}

interface FixedUndoSnapshot {
  scheduledDate: string
  assignedTo: FlatmateId
  postponedFrom?: string
}

interface StoredChoreData {
  kitchenByDate: Record<string, DailyKitchenState>
  fixedChores: FixedChore[]
  fixedUndoSnapshots: Record<string, FixedUndoSnapshot>
  adhocTasks: AdhocTask[]
}

const EMPTY_DAY_KITCHEN: DailyKitchenState = {
  sessions: [],
  dailyCleanup: {},
  closetHasItems: false,
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function applyDecision(
  r: EffortRecord,
  status: 'approved' | 'rejected',
  actorId: FlatmateId,
  rejectionReason?: string
): EffortRecord {
  return {
    ...r,
    status,
    approvedBy: status === 'approved' ? actorId : undefined,
    rejectedBy: status === 'rejected' ? actorId : undefined,
    rejectionReason: status === 'rejected' ? rejectionReason : undefined,
  }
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
  const defaults = createInitialFixedChores(today)
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredChoreData>
      if (parsed && Array.isArray(parsed.fixedChores) && parsed.kitchenByDate) {
        // Merge in any default chores added after this data was first saved
        const knownIds = new Set(parsed.fixedChores.map((c) => c.id))
        const missing = defaults.filter((c) => !knownIds.has(c.id))
        return {
          kitchenByDate: parsed.kitchenByDate,
          fixedChores: [...parsed.fixedChores, ...missing],
          fixedUndoSnapshots: parsed.fixedUndoSnapshots ?? {},
          adhocTasks: Array.isArray(parsed.adhocTasks) ? parsed.adhocTasks : [],
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    kitchenByDate: {},
    fixedChores: defaults,
    fixedUndoSnapshots: {},
    adhocTasks: [],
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
            postponedFrom: chore.postponedFrom,
          }
        }

        const pool = chore.eligiblePool
        // 'fixed' rotation follows the assigned order; otherwise the person after whoever did it
        const anchor =
          chore.rotation === 'fixed'
            ? chore.assignedTo
            : contributors[contributors.length - 1]
        const anchorIndex = pool.indexOf(anchor)
        const nextAssignee =
        anchorIndex >= 0 ? pool[(anchorIndex + 1) % pool.length] : pool[0]
        const nextDue = toDateKey(addDays(selectedDate, chore.cadenceDays))

        if (alreadyHadRecords) {
          return {
            ...chore,
            completedByDate: {
              ...chore.completedByDate,
              [dateKey]: mergeContributors(existing, contributors, minutesEach),
            },
          }
        }

        return {
          ...chore,
          assignedTo: nextAssignee,
          scheduledDate: nextDue,
          // Cycle is done: any postponement state belongs to the old cycle
          postponedFrom: undefined,
          postponeRequest: undefined,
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
            postponedFrom: snap ? snap.postponedFrom : chore.postponedFrom,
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

  // ---------- Postponements (fixed chores with maxPostponeDays) ----------

  const updateChore = (choreId: string, fn: (chore: FixedChore) => FixedChore) => {
    setData((prev) => ({
      ...prev,
      fixedChores: prev.fixedChores.map((c) => (c.id === choreId ? fn(c) : c)),
    }))
  }

  const requestPostpone = (choreId: string, requestedBy: FlatmateId, toDate: string) => {
    updateChore(choreId, (chore) => ({
      ...chore,
      postponeRequest: {
        id: makeId('pp'),
        requestedBy,
        fromDate: chore.scheduledDate,
        toDate,
        requestedAt: new Date().toISOString(),
        status: 'pending',
      },
    }))
  }

  /** Withdraw a pending request or dismiss a rejected one */
  const clearPostponeRequest = (choreId: string) => {
    updateChore(choreId, (chore) => ({ ...chore, postponeRequest: undefined }))
  }

  const decidePostpone = (
    choreId: string,
    requestId: string,
    status: 'approved' | 'rejected',
    actorId: FlatmateId,
    rejectionReason?: string
  ) => {
    updateChore(choreId, (chore) => {
      const req = chore.postponeRequest
      if (!req || req.id !== requestId || req.status !== 'pending') return chore
      if (status === 'approved') {
        return {
          ...chore,
          scheduledDate: req.toDate,
          postponedFrom: chore.postponedFrom ?? req.fromDate,
          postponeRequest: undefined,
        }
      }
      return {
        ...chore,
        postponeRequest: { ...req, status: 'rejected', rejectedBy: actorId, rejectionReason },
      }
    })
  }

  // ---------- Adhoc tasks ----------

  const updateAdhoc = (taskId: string, fn: (task: AdhocTask) => AdhocTask) => {
    setData((prev) => ({
      ...prev,
      adhocTasks: prev.adhocTasks.map((t) => (t.id === taskId ? fn(t) : t)),
    }))
  }

  const addAdhocTask = (
    dateKey: string,
    title: string,
    plannedFor: FlatmateId | null,
    createdBy: FlatmateId
  ) => {
    const task: AdhocTask = {
      id: makeId('adhoc'),
      dateKey,
      title: title.trim(),
      plannedFor,
      createdBy,
      createdAt: new Date().toISOString(),
      records: [],
    }
    setData((prev) => ({ ...prev, adhocTasks: [...prev.adhocTasks, task] }))
  }

  const removeAdhocTask = (taskId: string) => {
    setData((prev) => ({
      ...prev,
      adhocTasks: prev.adhocTasks.filter((t) => t.id !== taskId),
    }))
  }

  const addAdhocLogs = (taskId: string, contributors: FlatmateId[], minutesEach: number) => {
    updateAdhoc(taskId, (t) => ({
      ...t,
      records: mergeContributors(t.records, contributors, minutesEach),
    }))
  }

  const updateAdhocRecord = (taskId: string, recordId: string, minutes: number) => {
    updateAdhoc(taskId, (t) => ({
      ...t,
      records: t.records.map((r) =>
        r.id === recordId ? { ...r, minutes, status: 'pending', rejectionReason: undefined } : r
      ),
    }))
  }

  const removeAdhocRecord = (taskId: string, recordId: string) => {
    updateAdhoc(taskId, (t) => ({
      ...t,
      records: t.records.filter((r) => r.id !== recordId),
    }))
  }

  const decideAdhocRecord = (
    taskId: string,
    recordId: string,
    status: 'approved' | 'rejected',
    actorId: FlatmateId,
    rejectionReason?: string
  ) => {
    updateAdhoc(taskId, (t) => ({
      ...t,
      records: t.records.map((r) =>
        r.id === recordId ? applyDecision(r, status, actorId, rejectionReason) : r
      ),
    }))
  }

  // All pending approvals across Kitchen, Hall, Bathroom, Dustbins & Adhoc with exact eligibleApprovers
  const pendingApprovals: PendingApprovalItem[] = useMemo(() => {
    const items: PendingApprovalItem[] = []
    const effortFields = (rec: EffortRecord) => ({
      kind: 'effort' as const,
      requestedBy: rec.doneBy,
      requestedAt: rec.loggedAt,
      detail: formatDuration(rec.minutes),
    })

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
                ...effortFields(rec),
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
              ...effortFields(rec),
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
              zoneLabel: ZONE_LABELS[chore.zone],
              taskTitle: chore.title,
              ...effortFields(rec),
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

      const req = chore.postponeRequest
      if (req && req.status === 'pending') {
        items.push({
          key: `postpone:${chore.id}:${req.id}`,
          kind: 'postpone',
          dateKey: req.fromDate,
          zoneLabel: `${ZONE_LABELS[chore.zone]} • Postpone`,
          taskTitle: chore.title,
          requestedBy: req.requestedBy,
          requestedAt: req.requestedAt,
          detail: `→ ${formatShortDate(req.toDate)}`,
          eligibleApprovers: chore.eligiblePool.filter((id) => id !== req.requestedBy),
          onApprove: (actorId) => decidePostpone(chore.id, req.id, 'approved', actorId),
          onReject: (actorId, reason) =>
            decidePostpone(chore.id, req.id, 'rejected', actorId, reason),
        })
      }
    }

    for (const task of data.adhocTasks) {
      for (const rec of task.records) {
        if (rec.status === 'pending') {
          items.push({
            key: `adhoc:${task.id}:${rec.id}`,
            dateKey: task.dateKey,
            zoneLabel: 'Adhoc Task',
            taskTitle: task.title,
            ...effortFields(rec),
            eligibleApprovers: getEligibleApprovers({ doneBy: rec.doneBy, scope: 'adhoc' }),
            onApprove: (actorId) => decideAdhocRecord(task.id, rec.id, 'approved', actorId),
            onReject: (actorId, reason) =>
              decideAdhocRecord(task.id, rec.id, 'rejected', actorId, reason),
          })
        }
      }
    }

    return items.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
  }, [data])

  return {
    today,
    fixedChores: data.fixedChores,
    adhocTasks: data.adhocTasks,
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
    requestPostpone,
    clearPostponeRequest,
    addAdhocTask,
    removeAdhocTask,
    addAdhocLogs,
    updateAdhocRecord,
    removeAdhocRecord,
  }
}
