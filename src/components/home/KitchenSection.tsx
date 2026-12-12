import {
  ChefHat,
  Flame,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import {
  ALL_THREE,
  DAILY_CLEANUP_DEFS,
  MEAL_OPTIONS,
  SESSION_TASK_DEFS,
  addDays,
  formatDuration,
  formatEatersList,
  formatShortDate,
  parseDateKey,
  toDateKey,
} from '../../data/initialChores'
import {
  cookTimeMultiplier,
  effectiveRuleScore,
  formatPts,
  roundPts,
} from '../../data/scoringConfig'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type {
  CookSession,
  DailyCleanupKind,
  DailyKitchenState,
  EffortRecord,
  FlatmateId,
  MealKind,
  ScoringConfig,
  SessionTaskKind,
} from '../../types/chores'
import { FlatmatePicker } from '../ui/FlatmatePicker'
import { SmoothCollapse } from '../ui/SmoothCollapse'
import { CollapsibleSectionCard, type AttentionState } from './CollapsibleSectionCard'
import { InlineEffortLogger } from './InlineEffortLogger'
import { RecordedEntryTray, RecordedSummaryBadge } from './RecordedEntryTray'

function MealIcon({ meal, className }: { meal: MealKind; className?: string }) {
  switch (meal) {
    case 'breakfast':
      return <Sunrise className={cn('h-4 w-4', className)} />
    case 'lunch':
      return <Sun className={cn('h-4 w-4', className)} />
    case 'dinner':
      return <Moon className={cn('h-4 w-4', className)} />
    case 'adhoc':
      return <Flame className={cn('h-4 w-4', className)} />
  }
}

interface KitchenSectionProps {
  viewerId: FlatmateId
  scoringConfig: ScoringConfig
  selectedDateKey: string
  todayKey: string
  kitchenByDate: Record<string, DailyKitchenState>
  open: boolean
  onToggleOpen: () => void
  dayState: DailyKitchenState
  onAddSession: (meal: MealKind, eaters: FlatmateId[]) => void
  onRemoveSession: (sessionId: string) => void
  onAddSessionTaskLogs: (
    sessionId: string,
    taskId: SessionTaskKind,
    contributors: FlatmateId[],
    minutesEach: number
  ) => void
  onAddSessionTaskLogsForDate: (
    dateKey: string,
    sessionId: string,
    taskId: SessionTaskKind,
    contributors: FlatmateId[],
    minutesEach: number
  ) => void
  onUpdateSessionTaskRecord: (
    sessionId: string,
    taskId: SessionTaskKind,
    recordId: string,
    minutes: number
  ) => void
  onRemoveSessionTaskRecord: (
    sessionId: string,
    taskId: SessionTaskKind,
    recordId: string
  ) => void
  onAddDailyCleanupLogs: (
    taskId: DailyCleanupKind,
    contributors: FlatmateId[],
    minutesEach: number
  ) => void
  onAddDailyCleanupLogsForDate: (
    dateKey: string,
    taskId: DailyCleanupKind,
    contributors: FlatmateId[],
    minutesEach: number
  ) => void
  onUpdateDailyCleanupRecord: (
    taskId: DailyCleanupKind,
    recordId: string,
    minutes: number
  ) => void
  onRemoveDailyCleanupRecord: (taskId: DailyCleanupKind, recordId: string) => void
  onToggleClosetManual: () => void
}

type CarriedOverKitchenItem =
  | {
      kind: 'session_dishwash'
      key: string
      sourceDateKey: string
      session: CookSession
    }
  | {
      kind: 'daily_cleanup'
      key: string
      sourceDateKey: string
      taskId: DailyCleanupKind
      title: string
      note: string
    }

const CARRYOVER_LOOKBACK_DAYS = 7

export function KitchenSection({
  viewerId,
  scoringConfig,
  selectedDateKey,
  todayKey,
  kitchenByDate,
  open,
  onToggleOpen,
  dayState,
  onAddSession,
  onRemoveSession,
  onAddSessionTaskLogs,
  onAddSessionTaskLogsForDate,
  onUpdateSessionTaskRecord,
  onRemoveSessionTaskRecord,
  onAddDailyCleanupLogs,
  onAddDailyCleanupLogsForDate,
  onUpdateDailyCleanupRecord,
  onRemoveDailyCleanupRecord,
  onToggleClosetManual,
}: KitchenSectionProps) {
  const [creatorOpen, setCreatorOpen] = useState(false)
  const [selectedMeal, setSelectedMeal] = useState<MealKind>('lunch')
  const [selectedEaters, setSelectedEaters] = useState<FlatmateId[]>(ALL_THREE)
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null)
  const [armedDeleteSessionId, setArmedDeleteSessionId] = useState<string | null>(null)

  const { sessions, dailyCleanup, closetHasItems } = dayState
  const hasCookSessions = sessions.length > 0

  // Carry over unfinished kitchen cleanups (e.g., dishwashing from a past cook session,
  // or missed kitchen top / floor / drying closet) onto Today once the previous day ends.
  const carriedOverItems = useMemo<CarriedOverKitchenItem[]>(() => {
    if (selectedDateKey !== todayKey) return []
    const todayDate = parseDateKey(todayKey)
    const pastKeys: string[] = []
    for (let d = 1; d <= CARRYOVER_LOOKBACK_DAYS; d += 1) {
      pastKeys.push(toDateKey(addDays(todayDate, -d)))
    }

    const items: CarriedOverKitchenItem[] = []

    // 1. Unfinished dishwashing from past cook sessions where cooking actually happened
    for (const dKey of pastKeys) {
      const pastDay = kitchenByDate[dKey]
      if (!pastDay) continue
      for (const s of pastDay.sessions) {
        const hadCooking =
          (s.tasks.prep?.length ?? 0) > 0 || (s.tasks.infrared?.length ?? 0) > 0
        const hasDishwash = (s.tasks.dishwashing?.length ?? 0) > 0
        if (hadCooking && !hasDishwash) {
          items.push({
            kind: 'session_dishwash',
            key: `carry:dish:${dKey}:${s.id}`,
            sourceDateKey: dKey,
            session: s,
          })
        }
      }
    }

    // 2. Most recent unfinished daily cleanup (top / floor / drying closet)
    for (const def of DAILY_CLEANUP_DEFS) {
      if ((dailyCleanup[def.id]?.length ?? 0) > 0) continue
      for (const dKey of pastKeys) {
        const pastDay = kitchenByDate[dKey]
        if (!pastDay) continue
        if ((pastDay.dailyCleanup[def.id]?.length ?? 0) > 0) break
        const required = def.requiresClosetItems
          ? pastDay.closetHasItems
          : pastDay.sessions.length > 0
        if (required) {
          items.push({
            kind: 'daily_cleanup',
            key: `carry:daily:${dKey}:${def.id}`,
            sourceDateKey: dKey,
            taskId: def.id,
            title: def.title,
            note: def.note,
          })
          break
        }
      }
    }

    return items
  }, [selectedDateKey, todayKey, kitchenByDate, dailyCleanup])

  const hasCarriedDishwash = carriedOverItems.some(
    (item) => item.kind === 'session_dishwash'
  )

  const orderedMates = useMemo(
    () => [viewerId, ...ALL_THREE.filter((id) => id !== viewerId)],
    [viewerId]
  )

  const toggleEater = (id: FlatmateId) => {
    haptics.tick()
    setSelectedEaters((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev
      }
      return [...prev, id]
    })
  }

  const handleCreateSession = () => {
    haptics.pop()
    onAddSession(selectedMeal, selectedEaters)
    setCreatorOpen(false)
  }

  // Compute attention state & total minutes across all sessions + daily cleanup
  const allRecords: EffortRecord[] = []
  let pendingDishwash = false
  let hasRejectedForViewer = false

  for (const s of sessions) {
    for (const list of Object.values(s.tasks)) {
      if (list && list.length > 0) {
        allRecords.push(...list)
        if (list.some((r) => r.status === 'rejected' && r.doneBy === viewerId)) {
          hasRejectedForViewer = true
        }
      }
    }
    const hasCooked =
      (s.tasks.prep?.length ?? 0) > 0 || (s.tasks.infrared?.length ?? 0) > 0
    const hasWashed = (s.tasks.dishwashing?.length ?? 0) > 0
    if (hasCooked && !hasWashed) {
      pendingDishwash = true
    }
  }

  for (const list of Object.values(dailyCleanup)) {
    if (list && list.length > 0) {
      allRecords.push(...list)
      if (list.some((r) => r.status === 'rejected' && r.doneBy === viewerId)) {
        hasRejectedForViewer = true
      }
    }
  }

  const totalMinutes = allRecords.reduce((sum, r) => sum + r.minutes, 0)
  const dailySurfacePending =
    hasCookSessions &&
    ((dailyCleanup.kitchen_top?.length ?? 0) === 0 ||
      (dailyCleanup.kitchen_floor?.length ?? 0) === 0)
  const closetNeedsEmptying =
    closetHasItems && (dailyCleanup.drying_closet?.length ?? 0) === 0

  let attentionState: AttentionState = 'calm'
  let attentionLabel = hasCookSessions ? 'All logged' : 'No cooks yet'

  if (hasRejectedForViewer) {
    attentionState = 'urgent-me'
    attentionLabel = 'Needs fix'
  } else if (pendingDishwash || hasCarriedDishwash) {
    attentionState = 'urgent-me'
    attentionLabel = hasCarriedDishwash ? 'Dishwash overdue' : 'Dishwash open'
  } else if (carriedOverItems.length > 0) {
    attentionState = 'attention'
    attentionLabel = `${carriedOverItems.length} carried over`
  } else if (closetNeedsEmptying) {
    attentionState = 'attention'
    attentionLabel = 'Closet full'
  } else if (dailySurfacePending) {
    attentionState = 'attention'
    attentionLabel = 'Cleanup open'
  }

  const subtitle = !hasCookSessions
    ? 'Add a cook session to unlock kitchen tasks'
    : totalMinutes > 0
      ? `${sessions.length} cook${sessions.length > 1 ? 's' : ''} • ${formatDuration(totalMinutes)} logged`
      : `${sessions.length} cook session${sessions.length > 1 ? 's' : ''} active`

  return (
    <CollapsibleSectionCard
      title="Kitchen"
      subtitle={subtitle}
      icon={<ChefHat className="h-5 w-5 stroke-[2.3]" />}
      iconBgClass="bg-[#ECEBFF] text-[#5E5CE6]"
      open={open}
      onToggleOpen={onToggleOpen}
      attentionState={attentionState}
      attentionLabel={attentionLabel}
    >
      {/* Carried Over Unfinished Kitchen Cleanups from Previous Days */}
      {carriedOverItems.length > 0 && (
        <div className="rounded-[26px] bg-[#FFF5EB] p-3.5 space-y-2 border border-[#FFD6AD]">
          <div className="flex items-center justify-between px-1.5 pb-0.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#B84A00]">
              <Flame className="h-3.5 w-3.5 text-[#FF7A21]" />
              Carried Over ({carriedOverItems.length})
            </span>
            <span className="text-[10px] font-bold text-[#B84A00]/75">
              Unfinished from earlier
            </span>
          </div>

          <div className="space-y-1.5">
            {carriedOverItems.map((item) => {
              const isExpanded = expandedRowKey === item.key

              if (item.kind === 'session_dishwash') {
                const mealLabel =
                  MEAL_OPTIONS.find((m) => m.id === item.session.meal)?.label ??
                  item.session.meal
                const eaterCount = item.session.eaters.length
                const isSoloExcluded =
                  eaterCount <= 1 && !scoringConfig.countSoloMeals
                const rule = scoringConfig.sessionTasks.dishwashing
                const eaterMult = roundPts(
                  1 + scoringConfig.cookEaterStep * Math.max(0, eaterCount - 1)
                )
                const calcScore = (minsEach: number, count: number) =>
                  isSoloExcluded
                    ? 0
                    : rule.points *
                      rule.friction *
                      eaterMult *
                      cookTimeMultiplier(minsEach * Math.max(1, count))
                const scoreBadge = isSoloExcluded
                  ? '0 pts (solo)'
                  : `~+${formatPts(calcScore(30, 1))} pts`

                return (
                  <KitchenItemRow
                    key={item.key}
                    title="Dishwashing"
                    subtitle={`${mealLabel} • Eaters: ${formatEatersList(item.session.eaters, viewerId)}`}
                    highlightBadge={`From ${formatShortDate(item.sourceDateKey)}`}
                    scoreBadge={scoreBadge}
                    scoreForMinutes={calcScore}
                    viewerId={viewerId}
                    records={[]}
                    eligiblePool={item.session.eaters}
                    isExpanded={isExpanded}
                    onToggleExpand={() =>
                      setExpandedRowKey((prev) =>
                        prev === item.key ? null : item.key
                      )
                    }
                    onAddContributors={(people, mins) => {
                      onAddSessionTaskLogsForDate(
                        item.sourceDateKey,
                        item.session.id,
                        'dishwashing',
                        people,
                        mins
                      )
                      setExpandedRowKey(null)
                    }}
                    onUpdateRecord={() => {}}
                    onRemoveRecord={() => {}}
                  />
                )
              }

              const cleanupPts = effectiveRuleScore(
                scoringConfig.dailyCleanup[item.taskId]
              )
              return (
                <KitchenItemRow
                  key={item.key}
                  title={item.title}
                  subtitle={item.note}
                  highlightBadge={`From ${formatShortDate(item.sourceDateKey)}`}
                  scoreBadge={`+${formatPts(cleanupPts)} pts`}
                  scoreForMinutes={() => cleanupPts}
                  viewerId={viewerId}
                  records={[]}
                  eligiblePool={ALL_THREE}
                  isExpanded={isExpanded}
                  onToggleExpand={() =>
                    setExpandedRowKey((prev) =>
                      prev === item.key ? null : item.key
                    )
                  }
                  onAddContributors={(people, mins) => {
                    onAddDailyCleanupLogsForDate(
                      item.sourceDateKey,
                      item.taskId,
                      people,
                      mins
                    )
                    setExpandedRowKey(null)
                  }}
                  onUpdateRecord={() => {}}
                  onRemoveRecord={() => {}}
                />
              )
            })}
          </div>
        </div>
      )}

      {/* Empty Initial State OR Top "+ Cook Session" Trigger */}
      {!hasCookSessions && !creatorOpen ? (
        <div className="rounded-[24px] bg-[#F5F4FA] p-5 text-center space-y-3">
          <p className="text-xs font-semibold text-[#646373]">
            No cooking logged for this day yet. Top &amp; floor cleanup activate once a cook session starts.
          </p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            transition={SPRINGS.snappy}
            onClick={() => {
              haptics.tap()
              setSelectedEaters(ALL_THREE)
              setCreatorOpen(true)
            }}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#14141B] px-5 py-3.5 text-sm font-extrabold text-white shadow-sm"
          >
            <Plus className="h-4 w-4 stroke-[2.8]" />
            <span>Add Cook Session</span>
          </motion.button>
        </div>
      ) : (
        !creatorOpen && (
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
              Cook Sessions ({sessions.length})
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={SPRINGS.snappy}
              onClick={() => {
                haptics.tap()
                setSelectedEaters(ALL_THREE)
                setCreatorOpen(true)
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[#14141B] px-3.5 py-1.5 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.8]" />
              <span>Cook Session</span>
            </motion.button>
          </div>
        )
      )}

      {/* Inline "+ Add Cook Session" Builder */}
      <SmoothCollapse open={creatorOpen}>
        <div className="rounded-[26px] bg-[#14141B] p-5 text-white space-y-4 shadow-lg">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-extrabold">New Cook Session</h3>
            <button
              type="button"
              onClick={() => {
                haptics.tick()
                setCreatorOpen(false)
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 1. Meal Selector */}
          <div className="space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/50">
              1. Which meal?
            </span>
            <div className="grid grid-cols-2 gap-2">
              {MEAL_OPTIONS.map((m) => {
                const active = selectedMeal === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      haptics.tick()
                      setSelectedMeal(m.id)
                    }}
                    className={cn(
                      'flex items-center justify-center gap-2 rounded-full py-2.5 text-xs font-extrabold transition-all active:scale-95 border',
                      active
                        ? 'bg-white text-[#111116] border-white shadow-sm'
                        : 'bg-white/8 text-white/75 border-white/10'
                    )}
                  >
                    <MealIcon meal={m.id} />
                    <span>{m.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 2. For Whom? */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/50">
                2. Cooking for whom?
              </span>
              <span className="rounded-full bg-[#B8F34E]/20 px-2.5 py-0.5 text-[10px] font-extrabold text-[#B8F34E]">
                {formatEatersList(selectedEaters, viewerId)}
              </span>
            </div>

            <FlatmatePicker
              mode="multi"
              options={orderedMates}
              viewerId={viewerId}
              selected={selectedEaters}
              onToggle={toggleEater}
            />
            <p className="text-[11px] text-white/50">
              Governs dishwashing duty &amp; who approves tasks in this session.
            </p>
          </div>

          <button
            type="button"
            onClick={handleCreateSession}
            className="w-full rounded-full bg-[#5E5CE6] py-3.5 text-sm font-extrabold text-white shadow-md transition-transform active:scale-96"
          >
            Start {MEAL_OPTIONS.find((m) => m.id === selectedMeal)?.label} Session
          </button>
        </div>
      </SmoothCollapse>

      {/* Active Cook Sessions Sub-sections */}
      <div className="space-y-3">
        {sessions.map((session) => {
          const mealMeta = MEAL_OPTIONS.find((m) => m.id === session.meal)!
          const hasApprovedInside = Object.values(session.tasks).some((list) =>
            list?.some((r) => r.status === 'approved')
          )
          const canRemoveSession = !hasApprovedInside || viewerId === 'chandru'
          const isArmedDelete = armedDeleteSessionId === session.id

          return (
            <div
              key={session.id}
              className="rounded-[26px] bg-[#F5F4FA] p-3.5 space-y-2 border border-white/80"
            >
              {/* Sub-section Header */}
              <div className="flex items-center justify-between gap-2 px-1.5 pb-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#111116] shadow-2xs">
                    <MealIcon meal={session.meal} />
                  </div>
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="font-display text-base font-extrabold text-[#111116]">
                      {mealMeta.label}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#4946D6]">
                      <Users className="h-3 w-3" />
                      <span>{formatEatersList(session.eaters, viewerId)}</span>
                    </span>
                  </div>
                </div>

                {canRemoveSession && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isArmedDelete) {
                        haptics.tick()
                        setArmedDeleteSessionId(session.id)
                        window.setTimeout(() => {
                          setArmedDeleteSessionId((curr) =>
                            curr === session.id ? null : curr
                          )
                        }, 3000)
                        return
                      }
                      haptics.pop()
                      onRemoveSession(session.id)
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors',
                      isArmedDelete
                        ? 'bg-[#EF4444] text-white'
                        : 'text-[#646373] hover:bg-black/5'
                    )}
                  >
                    <Trash2 className="h-3 w-3" />
                    {isArmedDelete && <span>Remove?</span>}
                  </button>
                )}
              </div>

              {/* Per-Session Tasks (Every task supports 1 or multiple people!) */}
              <div className="space-y-1.5">
                {SESSION_TASK_DEFS.map((taskDef) => {
                  const rowKey = `${session.id}:${taskDef.id}`
                  const records = session.tasks[taskDef.id] ?? []
                  const isExpanded = expandedRowKey === rowKey
                  const eligible = taskDef.eatersOnly ? session.eaters : ALL_THREE
                  const eaterCount = session.eaters.length
                  const isSoloExcluded =
                    eaterCount <= 1 && !scoringConfig.countSoloMeals
                  const rule = scoringConfig.sessionTasks[taskDef.id]
                  const eaterMult = roundPts(
                    1 + scoringConfig.cookEaterStep * Math.max(0, eaterCount - 1)
                  )
                  const calcSessionScore = (minsEach: number, count: number) =>
                    isSoloExcluded
                      ? 0
                      : rule.points *
                        rule.friction *
                        eaterMult *
                        cookTimeMultiplier(minsEach * Math.max(1, count))
                  const loggedMins = records.reduce(
                    (sum, r) => sum + Math.max(1, r.minutes),
                    0
                  )
                  const scoreBadge = isSoloExcluded
                    ? '0 pts (solo)'
                    : records.length > 0
                      ? `+${formatPts(calcSessionScore(loggedMins, 1))} pts`
                      : `~+${formatPts(calcSessionScore(30, 1))} pts`

                  return (
                    <KitchenItemRow
                      key={rowKey}
                      title={taskDef.title}
                      subtitle={
                        taskDef.eatersOnly
                          ? `Eaters cleanup: ${formatEatersList(session.eaters, viewerId)}`
                          : taskDef.note
                      }
                      scoreBadge={scoreBadge}
                      scoreForMinutes={calcSessionScore}
                      viewerId={viewerId}
                      records={records}
                      eligiblePool={eligible}
                      isExpanded={isExpanded}
                      onToggleExpand={() =>
                        setExpandedRowKey((prev) => (prev === rowKey ? null : rowKey))
                      }
                      onAddContributors={(people, mins) => {
                        onAddSessionTaskLogs(session.id, taskDef.id, people, mins)
                        setExpandedRowKey(null)
                      }}
                      onUpdateRecord={(recordId, mins) => {
                        onUpdateSessionTaskRecord(
                          session.id,
                          taskDef.id,
                          recordId,
                          mins
                        )
                      }}
                      onRemoveRecord={(recordId) => {
                        onRemoveSessionTaskRecord(session.id, taskDef.id, recordId)
                      }}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Daily Kitchen Cleanup — Activated ONLY when >= 1 cook session exists on this day */}
      {hasCookSessions && (
        <div className="rounded-[26px] bg-[#F5F4FA] p-3.5 space-y-2 border border-white/80">
          <div className="flex items-center justify-between px-1.5 pb-0.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#646373]">
              <Sparkles className="h-3.5 w-3.5 text-[#C855F7]" />
              Daily Kitchen Cleanup
            </span>

            {(dailyCleanup.drying_closet?.length ?? 0) === 0 && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick()
                  onToggleClosetManual()
                }}
                className="text-[11px] font-bold text-[#5E5CE6]"
              >
                {closetHasItems ? 'Set closet empty' : 'Closet has dishes?'}
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {DAILY_CLEANUP_DEFS.map((def) => {
              const rowKey = `daily:${def.id}`
              const records = dailyCleanup[def.id] ?? []
              const hasRecords = records.length > 0
              const lockedCloset =
                Boolean(def.requiresClosetItems) && !closetHasItems && !hasRecords
              const closetReady =
                Boolean(def.requiresClosetItems) && closetHasItems && !hasRecords
              const isExpanded = expandedRowKey === rowKey
              const cleanupPts = effectiveRuleScore(scoringConfig.dailyCleanup[def.id])

              return (
                <KitchenItemRow
                  key={rowKey}
                  title={def.title}
                  subtitle={
                    lockedCloset ? 'Unlocks once dishwashing fills closet' : def.note
                  }
                  scoreBadge={`+${formatPts(cleanupPts)} pts`}
                  scoreForMinutes={() => cleanupPts}
                  viewerId={viewerId}
                  records={records}
                  eligiblePool={ALL_THREE}
                  locked={lockedCloset}
                  highlightBadge={closetReady ? 'Dishes inside' : undefined}
                  isExpanded={isExpanded}
                  onToggleExpand={() => {
                    if (lockedCloset) return
                    setExpandedRowKey((prev) => (prev === rowKey ? null : rowKey))
                  }}
                  onAddContributors={(people, mins) => {
                    onAddDailyCleanupLogs(def.id, people, mins)
                    setExpandedRowKey(null)
                  }}
                  onUpdateRecord={(recordId, mins) => {
                    onUpdateDailyCleanupRecord(def.id, recordId, mins)
                  }}
                  onRemoveRecord={(recordId) => {
                    onRemoveDailyCleanupRecord(def.id, recordId)
                  }}
                />
              )
            })}
          </div>
        </div>
      )}
    </CollapsibleSectionCard>
  )
}

function KitchenItemRow({
  title,
  subtitle,
  scoreBadge,
  scoreForMinutes,
  viewerId,
  records,
  eligiblePool,
  locked = false,
  highlightBadge,
  isExpanded,
  onToggleExpand,
  onAddContributors,
  onUpdateRecord,
  onRemoveRecord,
}: {
  title: string
  subtitle: string
  scoreBadge?: string
  scoreForMinutes?: (minutesEach: number, contributorCount: number) => number
  viewerId: FlatmateId
  records: EffortRecord[]
  eligiblePool: FlatmateId[]
  locked?: boolean
  highlightBadge?: string
  isExpanded: boolean
  onToggleExpand: () => void
  onAddContributors: (people: FlatmateId[], minutesEach: number) => void
  onUpdateRecord: (recordId: string, minutes: number) => void
  onRemoveRecord: (recordId: string) => void
}) {
  const hasRecords = records.length > 0
  const rejectedRec = records.find((r) => r.status === 'rejected')
  const allApproved = hasRecords && records.every((r) => r.status === 'approved')

  return (
    <div
      className={cn(
        'rounded-[20px] transition-colors duration-100 border',
        isExpanded
          ? 'bg-[#14141B] text-white border-[#14141B] shadow-md'
          : rejectedRec
            ? 'bg-[#FEF2F2] border-[#FECACA]'
            : allApproved
              ? 'bg-[#F0FDF4] border-[#BBF7D0]'
              : hasRecords
                ? 'bg-[#FFFBEB] border-[#FDE68A]'
                : locked
                  ? 'bg-white/45 border-transparent opacity-55'
                  : highlightBadge
                    ? 'bg-[#FFF3E6] border-[#FFC896]'
                    : 'bg-white border-transparent'
      )}
    >
      <button
        type="button"
        disabled={locked}
        onClick={() => {
          haptics.tick()
          onToggleExpand()
        }}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-3.5 text-left"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={cn(
                'text-[15px] font-extrabold tracking-tight',
                isExpanded
                  ? 'text-white'
                  : allApproved
                    ? 'text-[#15803D]'
                    : rejectedRec
                      ? 'text-[#B91C1C]'
                      : 'text-[#111116]'
              )}
            >
              {title}
            </span>
            {scoreBadge && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums',
                  isExpanded
                    ? 'bg-[#B8F34E]/20 text-[#B8F34E]'
                    : allApproved
                      ? 'bg-[#DCFCE7] text-[#15803D]'
                      : 'bg-[#ECEBFF] text-[#4946D6]'
                )}
              >
                {scoreBadge}
              </span>
            )}
            {highlightBadge && !isExpanded && (
              <span className="rounded-full bg-[#FF7A21] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                {highlightBadge}
              </span>
            )}
          </div>

          <p
            className={cn(
              'mt-0.5 text-xs font-medium',
              isExpanded
                ? 'text-white/60'
                : rejectedRec
                  ? 'text-[#B91C1C] font-semibold'
                  : 'text-[#646373]'
            )}
          >
            {rejectedRec && rejectedRec.rejectionReason
              ? `Reason: ${rejectedRec.rejectionReason}`
              : subtitle}
          </p>
        </div>

        {/* Right Status / Action */}
        {isExpanded ? (
          <span className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-xs font-extrabold text-white">
            Close
          </span>
        ) : hasRecords ? (
          <RecordedSummaryBadge records={records} viewerId={viewerId} />
        ) : locked ? (
          <span className="shrink-0 rounded-full bg-black/5 px-3 py-1.5 text-xs font-bold text-[#646373]">
            Empty
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-[#F5F4FA] px-3.5 py-2 text-xs font-extrabold text-[#111116]">
            Log
          </span>
        )}
      </button>

      {/* Expandable Multi-Contributor Logger OR Per-Contributor Manage Tray */}
      <SmoothCollapse open={isExpanded}>
        {hasRecords ? (
          <RecordedEntryTray
            records={records}
            viewerId={viewerId}
            eligiblePool={eligiblePool}
            onAddContributors={onAddContributors}
            onUpdateRecord={onUpdateRecord}
            onRemoveRecord={onRemoveRecord}
          />
        ) : (
          <InlineEffortLogger
            eligiblePool={eligiblePool}
            viewerId={viewerId}
            scoreForMinutes={scoreForMinutes}
            onSubmit={onAddContributors}
          />
        )}
      </SmoothCollapse>
    </div>
  )
}
