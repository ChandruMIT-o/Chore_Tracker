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
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import {
  ALL_THREE,
  DAILY_CLEANUP_DEFS,
  FLATMATES,
  MEAL_OPTIONS,
  SESSION_TASK_DEFS,
  displayPerson,
  formatDuration,
  formatEatersList,
} from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type {
  DailyCleanupKind,
  DailyKitchenState,
  EffortRecord,
  FlatmateId,
  MealKind,
  SessionTaskKind,
} from '../../types/chores'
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
  onUpdateDailyCleanupRecord: (
    taskId: DailyCleanupKind,
    recordId: string,
    minutes: number
  ) => void
  onRemoveDailyCleanupRecord: (taskId: DailyCleanupKind, recordId: string) => void
  onToggleClosetManual: () => void
}

export function KitchenSection({
  viewerId,
  open,
  onToggleOpen,
  dayState,
  onAddSession,
  onRemoveSession,
  onAddSessionTaskLogs,
  onUpdateSessionTaskRecord,
  onRemoveSessionTaskRecord,
  onAddDailyCleanupLogs,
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
  } else if (pendingDishwash) {
    attentionState = 'urgent-me'
    attentionLabel = 'Dishwash open'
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
      <AnimatePresence initial={false}>
        {creatorOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRINGS.collapse}
            className="overflow-hidden"
          >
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

              {/* 1. Meal Selector (Clean Lucide Icons, Zero Emojis) */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                  1. Which meal?
                </span>
                <div className="grid grid-cols-2 gap-1.5">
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
                          'flex items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold transition-colors',
                          active
                            ? 'bg-white text-[#111116] shadow-xs'
                            : 'bg-white/10 text-white/75'
                        )}
                      >
                        <MealIcon meal={m.id} />
                        <span>{m.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* 2. For Who & All? */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                    2. Cooking for whom?
                  </span>
                  <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-extrabold text-[#B8F34E]">
                    {formatEatersList(selectedEaters, viewerId)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {orderedMates.map((id) => {
                    const active = selectedEaters.includes(id)
                    const mate = FLATMATES[id]
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleEater(id)}
                        className={cn(
                          'rounded-2xl py-3 text-xs font-extrabold transition-all',
                          active
                            ? cn(mate.accentBg, mate.accentText, 'ring-2 ring-white/85')
                            : 'bg-white/10 text-white/55'
                        )}
                      >
                        {displayPerson(id, viewerId)}
                      </button>
                    )
                  })}
                </div>
                <p className="text-[11px] text-white/50">
                  Governs dishwashing duty &amp; who approves tasks in this session.
                </p>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRINGS.snappy}
                onClick={handleCreateSession}
                className="w-full rounded-2xl bg-[#5E5CE6] py-3.5 text-sm font-extrabold text-white shadow-md"
              >
                Start {MEAL_OPTIONS.find((m) => m.id === selectedMeal)?.label} Session
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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

                  return (
                    <KitchenItemRow
                      key={rowKey}
                      title={taskDef.title}
                      subtitle={
                        taskDef.eatersOnly
                          ? `Eaters cleanup: ${formatEatersList(session.eaters, viewerId)}`
                          : taskDef.note
                      }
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

              return (
                <KitchenItemRow
                  key={rowKey}
                  title={def.title}
                  subtitle={
                    lockedCloset ? 'Unlocks once dishwashing fills closet' : def.note
                  }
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
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRINGS.collapse}
            className="overflow-hidden"
          >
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
                onSubmit={onAddContributors}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
