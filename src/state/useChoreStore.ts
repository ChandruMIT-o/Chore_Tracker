import { doc, onSnapshot, runTransaction, setDoc } from 'firebase/firestore'
import { useEffect, useMemo, useRef, useState } from 'react'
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
import {
  DEFAULT_SCORING_CONFIG,
  mergeScoringConfig,
} from '../data/scoringConfig'
import { callSendNudgePush } from '../lib/fcm'
import { db, ensureSignedIn } from '../lib/firebase'
import {
  isFlatmateAway,
  reconcileChoreWithDayOffs,
} from '../lib/scheduleAdjust'
import type {
  AdhocDifficulty,
  AdhocTask,
  AppNotification,
  ClaimedProfilesMap,
  CookSession,
  DailyCleanupKind,
  DailyKitchenState,
  DayOff,
  EffortRecord,
  FixedChore,
  FixedZone,
  FlatmateId,
  MealKind,
  PendingApprovalItem,
  ReminderSettings,
  ScoringConfig,
  SessionTaskKind,
} from '../types/chores'

const STORAGE_KEY = 'flatsync_chore_store_v5'
const LEGACY_STORAGE_KEYS = ['flatsync_chore_store_v4']
const FLAT_DOC_COLLECTION = 'flats'
const FLAT_DOC_ID = 'main'
const WRITE_DEBOUNCE_MS = 350

export type SyncStatus = 'connecting' | 'synced' | 'offline'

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
  scoringConfig: ScoringConfig
  dayOffs: DayOff[]
  notifications: AppNotification[]
  reminderSettings: ReminderSettings
  claimedProfiles: ClaimedProfilesMap
}

const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: true,
  time: '09:00',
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

function hydrateChoreData(
  parsed: Partial<StoredChoreData> | null | undefined,
  defaults: FixedChore[]
): StoredChoreData | null {
  if (!parsed || !Array.isArray(parsed.fixedChores) || !parsed.kitchenByDate) {
    return null
  }
  const knownIds = new Set(parsed.fixedChores.map((c) => c.id))
  const missing = defaults.filter((c) => !knownIds.has(c.id))
  const fixedChores = [...parsed.fixedChores, ...missing].map((c) => {
    if (c.zone === 'garbage') {
      return {
        ...c,
        onDemand: true,
        defaultMinutes: c.defaultMinutes ?? 5,
        cadenceDays: 0,
        cadenceLabel: 'On demand • Turn rotation',
        maxPostponeDays: undefined,
      }
    }
    return c
  })
  return {
    kitchenByDate: parsed.kitchenByDate,
    fixedChores,
    fixedUndoSnapshots: parsed.fixedUndoSnapshots ?? {},
    adhocTasks: Array.isArray(parsed.adhocTasks) ? parsed.adhocTasks : [],
    scoringConfig: mergeScoringConfig(parsed.scoringConfig),
    dayOffs: Array.isArray(parsed.dayOffs) ? parsed.dayOffs : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    reminderSettings: parsed.reminderSettings ?? DEFAULT_REMINDER_SETTINGS,
    claimedProfiles:
      parsed.claimedProfiles && typeof parsed.claimedProfiles === 'object'
        ? parsed.claimedProfiles
        : {},
  }
}

function loadInitialData(today: Date): StoredChoreData {
  const defaults = createInitialFixedChores(today)
  try {
    for (const oldKey of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(oldKey)
    }
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const hydrated = hydrateChoreData(
        JSON.parse(raw) as Partial<StoredChoreData>,
        defaults
      )
      if (hydrated) return hydrated
    }
  } catch {
    // ignore storage errors
  }

  return {
    kitchenByDate: {},
    fixedChores: defaults,
    fixedUndoSnapshots: {},
    adhocTasks: [],
    scoringConfig: DEFAULT_SCORING_CONFIG,
    dayOffs: [],
    notifications: [],
    reminderSettings: DEFAULT_REMINDER_SETTINGS,
    claimedProfiles: {},
  }
}

/** Strips undefined keys so Firestore accepts every nested record cleanly */
function sanitizeForFirestore(payload: StoredChoreData): Record<string, unknown> {
  return {
    ...(JSON.parse(JSON.stringify(payload)) as Record<string, unknown>),
    updatedAt: new Date().toISOString(),
  }
}

export function useChoreStore() {
  const today = useMemo(() => new Date(), [])
  const [data, setData] = useState<StoredChoreData>(() => loadInitialData(new Date()))
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [authUid, setAuthUid] = useState<string | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const remoteHydratedRef = useRef(false)
  const isRemoteUpdateRef = useRef(false)
  const writeTimerRef = useRef<number | null>(null)
  const latestDataRef = useRef<StoredChoreData>(data)

  useEffect(() => {
    latestDataRef.current = data
  }, [data])

  // Real-time single-document Firestore sync (`flats/main`) — 1 read per open, 1 listener total
  useEffect(() => {
    let unsubscribe: (() => void) | null = null
    let cancelled = false

    const connect = async () => {
      const user = await ensureSignedIn()
      if (cancelled) return
      if (!user) {
        setSyncStatus('offline')
        setSyncError('Anonymous Auth is not enabled in Firebase Console')
        setAuthReady(true)
        return
      }
      setAuthUid(user.uid)

      const ref = doc(db, FLAT_DOC_COLLECTION, FLAT_DOC_ID)
      unsubscribe = onSnapshot(
        ref,
        (snap) => {
          if (cancelled) return
          setAuthReady(true)

          // Never seed from a local cache miss — wait for the live server response
          if (!snap.exists()) {
            if (snap.metadata.fromCache) {
              return
            }
            setSyncStatus('synced')
            setSyncError(null)
            remoteHydratedRef.current = true
            void setDoc(
              ref,
              sanitizeForFirestore({ ...latestDataRef.current, claimedProfiles: {} })
            ).catch((err) => {
              console.warn('[FlatSync] Initial Firestore seed failed:', err)
              setSyncStatus('offline')
              setSyncError(err?.code ?? 'Seed write failed')
            })
            return
          }

          if (!snap.metadata.fromCache) {
            setSyncStatus('synced')
            setSyncError(null)
          }

          // Ignore our own pending local echo
          if (snap.metadata.hasPendingWrites) {
            remoteHydratedRef.current = true
            return
          }

          // Cancel any queued local write so a remote update is never clobbered
          if (writeTimerRef.current !== null) {
            window.clearTimeout(writeTimerRef.current)
            writeTimerRef.current = null
          }

          const remote = hydrateChoreData(
            snap.data() as Partial<StoredChoreData>,
            createInitialFixedChores(today)
          )
          remoteHydratedRef.current = true
          if (remote) {
            isRemoteUpdateRef.current = true
            setData(remote)
          }
        },
        (err) => {
          console.warn('[FlatSync] Firestore listener error:', err?.code ?? err)
          if (!cancelled) {
            setSyncStatus('offline')
            setSyncError(err?.code ?? 'Firestore connection failed')
            setAuthReady(true)
          }
        }
      )
    }

    void connect()

    return () => {
      cancelled = true
      if (unsubscribe) unsubscribe()
      if (writeTimerRef.current !== null) {
        window.clearTimeout(writeTimerRef.current)
      }
    }
  }, [today])

  // Local mirror + debounced single-doc Firestore write (coalesces rapid edits into 1 write)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      // ignore storage quota errors
    }

    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false
      return
    }
    if (!remoteHydratedRef.current) return

    if (writeTimerRef.current !== null) {
      window.clearTimeout(writeTimerRef.current)
    }
    writeTimerRef.current = window.setTimeout(() => {
      writeTimerRef.current = null
      const ref = doc(db, FLAT_DOC_COLLECTION, FLAT_DOC_ID)
      void setDoc(ref, sanitizeForFirestore(latestDataRef.current)).catch((err) => {
        console.warn('[FlatSync] Firestore write failed:', err)
        setSyncStatus('offline')
        setSyncError(err?.code ?? 'Write failed')
      })
    }, WRITE_DEBOUNCE_MS)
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
        const nextDue = chore.onDemand
          ? ''
          : toDateKey(addDays(selectedDate, chore.cadenceDays))

        if (alreadyHadRecords) {
          return {
            ...chore,
            completedByDate: {
              ...chore.completedByDate,
              [dateKey]: mergeContributors(existing, contributors, minutesEach),
            },
          }
        }

        const nextCycleChore: FixedChore = {
          ...chore,
          assignedTo: nextAssignee,
          scheduledDate: nextDue,
          // Cycle is done: any postponement or day-off state belongs to the old cycle
          postponedFrom: undefined,
          postponeRequest: undefined,
          dayOffAdjusted: undefined,
          completedByDate: {
            ...chore.completedByDate,
            [dateKey]: mergeContributors(existing, contributors, minutesEach),
          },
        }

        return reconcileChoreWithDayOffs(nextCycleChore, prev.dayOffs)
      })

      return {
        ...prev,
        fixedChores: nextFixed,
        fixedUndoSnapshots: nextSnapshots,
      }
    })
  }

  /** Flags an on-demand chore (e.g. Dustbin) as full on `dateKey` for the current turn holder */
  const flagOnDemandChore = (
    choreId: string,
    dateKey: string,
    flaggedBy: FlatmateId
  ) => {
    setData((prev) => {
      let assignedTarget: FlatmateId | null = null
      let choreTitle = ''

      const nextFixed = prev.fixedChores.map((chore) => {
        if (chore.id !== choreId) return chore
        choreTitle = chore.title
        const flagged: FixedChore = {
          ...chore,
          scheduledDate: dateKey,
        }
        const reconciled = reconcileChoreWithDayOffs(flagged, prev.dayOffs)
        assignedTarget = reconciled.assignedTo
        return reconciled
      })

      // Also notify the turn holder if someone else flagged it full
      let nextNotifications = prev.notifications
      if (assignedTarget && assignedTarget !== flaggedBy) {
        const item: AppNotification = {
          id: makeId('ntf'),
          from: flaggedBy,
          to: assignedTarget,
          title: `${choreTitle} is full`,
          body: `It's your turn to empty ${choreTitle} today.`,
          createdAt: new Date().toISOString(),
          read: false,
          kind: 'nudge',
          taskTitle: choreTitle,
        }
        nextNotifications = [item, ...prev.notifications].slice(0, 60)
        void callSendNudgePush({
          from: flaggedBy,
          to: assignedTarget,
          title: item.title,
          body: item.body,
          taskTitle: choreTitle,
        })
      }

      return {
        ...prev,
        fixedChores: nextFixed,
        notifications: nextNotifications,
      }
    })
  }

  /** Clears a mistakenly flagged on-demand chore back to idle */
  const clearOnDemandFlag = (choreId: string) => {
    setData((prev) => ({
      ...prev,
      fixedChores: prev.fixedChores.map((chore) =>
        chore.id === choreId ? { ...chore, scheduledDate: '' } : chore
      ),
    }))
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
    createdBy: FlatmateId,
    difficulty: AdhocDifficulty = 'standard'
  ) => {
    const task: AdhocTask = {
      id: makeId('adhoc'),
      dateKey,
      title: title.trim(),
      plannedFor,
      createdBy,
      createdAt: new Date().toISOString(),
      difficulty,
      records: [],
    }
    setData((prev) => ({ ...prev, adhocTasks: [...prev.adhocTasks, task] }))
  }

  // ---------- Admin Scoring Config (Chandru only) ----------

  const updateScoringConfig = (
    actorId: FlatmateId,
    updater: (prev: ScoringConfig) => ScoringConfig
  ) => {
    if (actorId !== 'chandru') return
    setData((prev) => ({
      ...prev,
      scoringConfig: updater(prev.scoringConfig),
    }))
  }

  const resetScoringConfig = (actorId: FlatmateId) => {
    if (actorId !== 'chandru') return
    setData((prev) => ({
      ...prev,
      scoringConfig: DEFAULT_SCORING_CONFIG,
    }))
  }

  const clearAllData = (actorId: FlatmateId) => {
    if (actorId !== 'chandru') return
    setData((prev) => ({
      kitchenByDate: {},
      fixedChores: createInitialFixedChores(new Date()),
      fixedUndoSnapshots: {},
      adhocTasks: [],
      scoringConfig: prev.scoringConfig,
      dayOffs: [],
      notifications: [],
      reminderSettings: prev.reminderSettings,
      claimedProfiles: prev.claimedProfiles,
    }))
  }

  // ---------- One-Time Profile Claiming ----------

  const claimProfile = async (
    targetId: FlatmateId
  ): Promise<{ ok: boolean; error?: string }> => {
    const nowIso = new Date().toISOString()

    // If online with Firebase Auth, claim atomically via Firestore transaction
    if (authUid && syncStatus === 'synced') {
      const ref = doc(db, FLAT_DOC_COLLECTION, FLAT_DOC_ID)
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref)
          const currentDoc = snap.exists()
            ? (snap.data() as Partial<StoredChoreData>)
            : latestDataRef.current
          const existingClaims: ClaimedProfilesMap = {
            ...(currentDoc.claimedProfiles ?? {}),
          }
          const existing = existingClaims[targetId]
          if (existing && existing.uid !== authUid) {
            throw new Error('ALREADY_CLAIMED')
          }

          const nextClaims: ClaimedProfilesMap = {
            ...existingClaims,
            [targetId]: { uid: authUid, claimedAt: nowIso },
          }

          if (snap.exists()) {
            tx.update(ref, {
              claimedProfiles: nextClaims,
              updatedAt: nowIso,
            })
          } else {
            tx.set(
              ref,
              sanitizeForFirestore({
                ...latestDataRef.current,
                claimedProfiles: nextClaims,
              })
            )
          }
        })

        setData((prev) => ({
          ...prev,
          claimedProfiles: {
            ...prev.claimedProfiles,
            [targetId]: { uid: authUid, claimedAt: nowIso },
          },
        }))
        return { ok: true }
      } catch (err) {
        if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
          return { ok: false, error: 'Already claimed on another device.' }
        }
        console.warn('[FlatSync] Claim transaction failed:', err)
        return { ok: false, error: 'Could not claim right now. Try again.' }
      }
    }

    // Offline / local fallback
    const localUid = authUid ?? 'local-device'
    const existing = latestDataRef.current.claimedProfiles[targetId]
    if (existing && existing.uid !== localUid) {
      return { ok: false, error: 'Already claimed on another device.' }
    }
    setData((prev) => ({
      ...prev,
      claimedProfiles: {
        ...prev.claimedProfiles,
        [targetId]: { uid: localUid, claimedAt: nowIso },
      },
    }))
    return { ok: true }
  }

  /** Admin-only (Chandru): release a claimed slot if a flatmate gets a new phone */
  const releaseProfileClaim = (actorId: FlatmateId, targetId: FlatmateId) => {
    if (actorId !== 'chandru') return
    setData((prev) => {
      const nextClaims = { ...prev.claimedProfiles }
      delete nextClaims[targetId]
      return {
        ...prev,
        claimedProfiles: nextClaims,
      }
    })
  }

  // ---------- Crew Day Offs (auto-adjusts scheduled tasks) ----------

  const addDayOff = (
    flatmateId: FlatmateId,
    startDate: string,
    endDate: string,
    note?: string
  ) => {
    const cleanStart = startDate <= endDate ? startDate : endDate
    const cleanEnd = startDate <= endDate ? endDate : startDate
    const entry: DayOff = {
      id: makeId('off'),
      flatmateId,
      startDate: cleanStart,
      endDate: cleanEnd,
      note: note?.trim() || undefined,
      createdAt: new Date().toISOString(),
    }

    setData((prev) => {
      const nextDayOffs = [...prev.dayOffs, entry]
      const nextFixed = prev.fixedChores.map((chore) =>
        reconcileChoreWithDayOffs(chore, nextDayOffs)
      )
      const nextAdhoc = prev.adhocTasks.map((task) => {
        if (
          task.plannedFor === flatmateId &&
          task.records.length === 0 &&
          isFlatmateAway(flatmateId, task.dateKey, nextDayOffs)
        ) {
          return { ...task, plannedFor: null }
        }
        return task
      })

      return {
        ...prev,
        dayOffs: nextDayOffs,
        fixedChores: nextFixed,
        adhocTasks: nextAdhoc,
      }
    })
  }

  const removeDayOff = (dayOffId: string) => {
    setData((prev) => {
      const target = prev.dayOffs.find((d) => d.id === dayOffId)
      const nextDayOffs = prev.dayOffs.filter((d) => d.id !== dayOffId)

      const nextFixed = prev.fixedChores.map((chore) => {
        if (
          target &&
          chore.dayOffAdjusted?.originalAssignee === target.flatmateId &&
          !isFlatmateAway(
            target.flatmateId,
            chore.dayOffAdjusted.originalDate,
            nextDayOffs
          )
        ) {
          return {
            ...chore,
            assignedTo: chore.dayOffAdjusted.originalAssignee,
            scheduledDate: chore.dayOffAdjusted.originalDate,
            dayOffAdjusted: undefined,
          }
        }
        return reconcileChoreWithDayOffs(chore, nextDayOffs)
      })

      return {
        ...prev,
        dayOffs: nextDayOffs,
        fixedChores: nextFixed,
      }
    })
  }

  // ---------- Notifications & Nudges (anyone can ping anyone) ----------

  const sendNudge = (
    from: FlatmateId,
    to: FlatmateId,
    body: string,
    taskTitle?: string
  ): Promise<number> => {
    const cleanBody = body.trim()
    if (!cleanBody) return Promise.resolve(0)
    const item: AppNotification = {
      id: makeId('ntf'),
      from,
      to,
      title: taskTitle ? `Reminder: ${taskTitle}` : 'FlatSync Nudge',
      body: cleanBody,
      createdAt: new Date().toISOString(),
      read: false,
      kind: 'nudge',
      taskTitle,
    }
    setData((prev) => ({
      ...prev,
      notifications: [item, ...prev.notifications].slice(0, 60),
    }))

    // Trigger native background push via Cloud Function (returns delivered device count)
    return callSendNudgePush({
      from,
      to,
      title: item.title,
      body: item.body,
      taskTitle,
    })
  }

  const pushSystemReminder = (
    to: FlatmateId,
    title: string,
    body: string,
    taskTitle?: string
  ) => {
    const item: AppNotification = {
      id: makeId('rem'),
      from: 'system',
      to,
      title,
      body,
      createdAt: new Date().toISOString(),
      read: false,
      kind: 'reminder',
      taskTitle,
    }
    setData((prev) => ({
      ...prev,
      notifications: [item, ...prev.notifications].slice(0, 60),
    }))
  }

  const markNotificationRead = (id: string) => {
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }))
  }

  const markAllNotificationsRead = (viewerId: FlatmateId) => {
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.to === viewerId ? { ...n, read: true } : n
      ),
    }))
  }

  const clearNotifications = (viewerId: FlatmateId) => {
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => n.to !== viewerId),
    }))
  }

  const updateReminderSettings = (patch: Partial<ReminderSettings>) => {
    setData((prev) => ({
      ...prev,
      reminderSettings: { ...prev.reminderSettings, ...patch },
    }))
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
    syncStatus,
    syncError,
    authUid,
    authReady,
    kitchenByDate: data.kitchenByDate,
    fixedChores: data.fixedChores,
    adhocTasks: data.adhocTasks,
    scoringConfig: data.scoringConfig,
    dayOffs: data.dayOffs,
    notifications: data.notifications,
    reminderSettings: data.reminderSettings,
    claimedProfiles: data.claimedProfiles,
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
    flagOnDemandChore,
    clearOnDemandFlag,
    updateFixedChoreRecord,
    removeFixedChoreRecord,
    requestPostpone,
    clearPostponeRequest,
    addAdhocTask,
    removeAdhocTask,
    addAdhocLogs,
    updateAdhocRecord,
    removeAdhocRecord,
    updateScoringConfig,
    resetScoringConfig,
    clearAllData,
    claimProfile,
    releaseProfileClaim,
    addDayOff,
    removeDayOff,
    sendNudge,
    pushSystemReminder,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    updateReminderSettings,
  }
}
