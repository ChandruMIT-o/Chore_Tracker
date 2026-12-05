import { CalendarClock, ListPlus, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import {
  ADHOC_SUGGESTIONS,
  ALL_THREE,
  FLATMATES,
  addDays,
  displayPerson,
  formatShortDate,
  parseDateKey,
  toDateKey,
} from '../../data/initialChores'
import { ADHOC_DIFFICULTY_OPTIONS } from '../../data/scoringConfig'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { AdhocDifficulty, AdhocTask, FlatmateId } from '../../types/chores'
import { CollapsibleSectionCard, type AttentionState } from './CollapsibleSectionCard'
import { InlineEffortLogger } from './InlineEffortLogger'
import { RecordedEntryTray, RecordedSummaryBadge } from './RecordedEntryTray'

const UPCOMING_WINDOW_DAYS = 7

interface AdhocSectionProps {
  viewerId: FlatmateId
  open: boolean
  onToggleOpen: () => void
  /** All adhoc tasks (section filters by date itself) */
  tasks: AdhocTask[]
  selectedDateKey: string
  onAddTask: (title: string, plannedFor: FlatmateId | null, difficulty: AdhocDifficulty) => void
  onRemoveTask: (taskId: string) => void
  onAddLogs: (taskId: string, contributors: FlatmateId[], minutesEach: number) => void
  onUpdateRecord: (taskId: string, recordId: string, minutes: number) => void
  onRemoveRecord: (taskId: string, recordId: string) => void
}

export function AdhocSection({
  viewerId,
  open,
  onToggleOpen,
  tasks,
  selectedDateKey,
  onAddTask,
  onRemoveTask,
  onAddLogs,
  onUpdateRecord,
  onRemoveRecord,
}: AdhocSectionProps) {
  const [creatorOpen, setCreatorOpen] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [plannedFor, setPlannedFor] = useState<FlatmateId | null>(null)
  const [difficulty, setDifficulty] = useState<AdhocDifficulty>('standard')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null)

  const orderedMates = useMemo(
    () => [viewerId, ...ALL_THREE.filter((id) => id !== viewerId)],
    [viewerId]
  )

  const dayTasks = tasks.filter((t) => t.dateKey === selectedDateKey)
  const upcoming = useMemo(() => {
    const endKey = toDateKey(addDays(parseDateKey(selectedDateKey), UPCOMING_WINDOW_DAYS))
    return tasks
      .filter((t) => t.dateKey > selectedDateKey && t.dateKey <= endKey && t.records.length === 0)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
  }, [tasks, selectedDateKey])

  const openTasks = dayTasks.filter((t) => t.records.length === 0)
  const mineOpen = openTasks.filter((t) => t.plannedFor === viewerId)
  const myRejected = dayTasks.some((t) =>
    t.records.some((r) => r.status === 'rejected' && r.doneBy === viewerId)
  )

  let attentionState: AttentionState = 'calm'
  let attentionLabel = dayTasks.length === 0 ? 'Nothing planned' : 'All logged'
  if (myRejected) {
    attentionState = 'urgent-me'
    attentionLabel = 'Needs fix'
  } else if (mineOpen.length > 0) {
    attentionState = 'urgent-me'
    attentionLabel = mineOpen.length === 1 ? 'Your turn' : `${mineOpen.length} yours`
  } else if (openTasks.length > 0) {
    attentionState = 'attention'
    attentionLabel = `${openTasks.length} open`
  }

  const subtitle =
    dayTasks.length > 0
      ? `${dayTasks.length} planned • ${dayTasks.length - openTasks.length} logged`
      : upcoming.length > 0
        ? `${upcoming.length} coming up this week`
        : 'One-off jobs that still count as effort'

  const titleValid = titleDraft.trim().length >= 2

  const resetCreator = () => {
    setTitleDraft('')
    setPlannedFor(null)
    setDifficulty('standard')
    setCreatorOpen(false)
  }

  const handleCreate = () => {
    if (!titleValid) return
    haptics.pop()
    onAddTask(titleDraft, plannedFor, difficulty)
    resetCreator()
  }

  return (
    <CollapsibleSectionCard
      title="Adhoc Tasks"
      subtitle={subtitle}
      icon={<ListPlus className="h-5 w-5 stroke-[2.3]" />}
      iconBgClass="bg-[#E6F4FF] text-[#0B6BCB]"
      open={open}
      onToggleOpen={onToggleOpen}
      attentionState={attentionState}
      attentionLabel={attentionLabel}
    >
      {/* Header row / empty state trigger */}
      {!creatorOpen &&
        (dayTasks.length === 0 ? (
          <div className="rounded-[24px] bg-[#F5F4FA] p-5 text-center space-y-3">
            <p className="text-xs font-semibold text-[#646373]">
              Grocery run, fridge clean-up, plumber visit… plan anything outside the routine for
              this day.
            </p>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRINGS.snappy}
              onClick={() => {
                haptics.tap()
                setCreatorOpen(true)
              }}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#14141B] px-5 py-3.5 text-sm font-extrabold text-white shadow-sm"
            >
              <Plus className="h-4 w-4 stroke-[2.8]" />
              <span>Plan a Task</span>
            </motion.button>
          </div>
        ) : (
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
              Planned ({dayTasks.length})
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={SPRINGS.snappy}
              onClick={() => {
                haptics.tap()
                setCreatorOpen(true)
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[#14141B] px-3.5 py-1.5 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.8]" />
              <span>Task</span>
            </motion.button>
          </div>
        ))}

      {/* Inline creator */}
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
                <div>
                  <h3 className="font-display text-lg font-extrabold">New Adhoc Task</h3>
                  <p className="text-[11px] font-semibold text-white/50">
                    For {formatShortDate(selectedDateKey)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => {
                    haptics.tick()
                    resetCreator()
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 1. What */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                  1. What needs doing?
                </span>
                <input
                  type="text"
                  autoFocus
                  maxLength={48}
                  placeholder="e.g. Grocery run"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreate()
                  }}
                  className="w-full rounded-2xl bg-white/10 px-3.5 py-3 text-sm font-bold text-white placeholder:text-white/40 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/40"
                />
                <div className="flex flex-wrap gap-1.5">
                  {ADHOC_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        haptics.tick()
                        setTitleDraft(s)
                      }}
                      className={cn(
                        'rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors',
                        titleDraft === s
                          ? 'bg-white text-[#111116]'
                          : 'bg-white/10 text-white/70 active:bg-white/18'
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Who */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                  2. Who&apos;s on it?
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick()
                      setPlannedFor(null)
                    }}
                    className={cn(
                      'inline-flex items-center justify-center gap-1 rounded-2xl py-3 text-xs font-extrabold transition-all',
                      plannedFor === null
                        ? 'bg-[#B8F34E] text-[#111116] ring-2 ring-white/85'
                        : 'bg-white/10 text-white/55'
                    )}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Anyone
                  </button>
                  {orderedMates.map((id) => {
                    const active = plannedFor === id
                    const mate = FLATMATES[id]
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          haptics.tick()
                          setPlannedFor(id)
                        }}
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
              </div>

              {/* 3. Friction / Difficulty */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                  3. Friction level
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {ADHOC_DIFFICULTY_OPTIONS.map((opt) => {
                    const active = difficulty === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          haptics.tick()
                          setDifficulty(opt.id)
                        }}
                        className={cn(
                          'rounded-2xl py-2.5 px-2 text-center transition-all',
                          active
                            ? 'bg-white text-[#111116] ring-2 ring-[#B8F34E]'
                            : 'bg-white/10 text-white/65'
                        )}
                      >
                        <div className="text-xs font-extrabold">{opt.label}</div>
                      </button>
                    )
                  })}
                </div>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRINGS.snappy}
                disabled={!titleValid}
                onClick={handleCreate}
                className={cn(
                  'w-full rounded-2xl py-3.5 text-sm font-extrabold shadow-md transition-colors',
                  titleValid ? 'bg-[#5E5CE6] text-white' : 'bg-white/10 text-white/35'
                )}
              >
                Add to {formatShortDate(selectedDateKey)}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tasks for the selected day */}
      {dayTasks.length > 0 && (
        <div className="space-y-2">
          {dayTasks.map((task) => {
            const records = task.records
            const hasRecords = records.length > 0
            const rejectedRec = records.find((r) => r.status === 'rejected')
            const allApproved = hasRecords && records.every((r) => r.status === 'approved')
            const isMine = task.plannedFor === viewerId
            const isExpanded = expandedId === task.id
            const canDelete =
              !records.some((r) => r.status === 'approved') || viewerId === 'chandru'
            const isArmed = armedDeleteId === task.id
            const ownerLabel =
              task.plannedFor === null
                ? 'Anyone'
                : isMine
                  ? 'Your Turn'
                  : `${displayPerson(task.plannedFor, viewerId)}'s Turn`

            return (
              <div
                key={task.id}
                className={cn(
                  'rounded-[24px] transition-colors duration-100 border',
                  isExpanded
                    ? 'bg-[#14141B] text-white border-[#14141B] shadow-lg'
                    : rejectedRec
                      ? 'bg-[#FEF2F2] text-[#111116] border-[#FECACA]'
                      : allApproved
                        ? 'bg-[#F0FDF4] text-[#111116] border-[#BBF7D0]'
                        : hasRecords
                          ? 'bg-[#FFFBEB] text-[#111116] border-[#FDE68A]'
                          : isMine
                            ? 'bg-[#14141B] text-white border-[#14141B] shadow-md'
                            : 'bg-[#ECEBFF] text-[#111116] border-[#C9C6FF]'
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick()
                    setExpandedId((prev) => (prev === task.id ? null : task.id))
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          'text-base font-extrabold tracking-tight',
                          !isExpanded && allApproved && 'text-[#15803D]',
                          !isExpanded && rejectedRec && 'text-[#B91C1C]'
                        )}
                      >
                        {task.title}
                      </span>
                      {!hasRecords && (
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide',
                            isMine || isExpanded
                              ? 'bg-[#B8F34E] text-[#111116]'
                              : 'bg-[#5E5CE6] text-white'
                          )}
                        >
                          {ownerLabel}
                        </span>
                      )}
                    </div>
                    <div
                      className={cn(
                        'mt-0.5 text-xs font-semibold',
                        isExpanded
                          ? 'text-white/60'
                          : rejectedRec
                            ? 'text-[#B91C1C]'
                            : hasRecords
                              ? 'text-[#646373]'
                              : isMine
                                ? 'text-white/65'
                                : 'text-[#4B4968]'
                      )}
                    >
                      {rejectedRec?.rejectionReason
                        ? `Reason: ${rejectedRec.rejectionReason}`
                        : allApproved
                          ? 'Approved • Tap for details'
                          : hasRecords
                            ? 'Pending peer approval • Tap to manage'
                            : `Planned by ${displayPerson(task.createdBy, viewerId)}`}
                    </div>
                  </div>

                  {isExpanded ? (
                    <span className="shrink-0 rounded-full bg-white/15 px-3.5 py-2 text-xs font-extrabold text-white">
                      Close
                    </span>
                  ) : hasRecords ? (
                    <RecordedSummaryBadge records={records} viewerId={viewerId} />
                  ) : (
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-4 py-2.5 text-xs font-extrabold',
                        isMine ? 'bg-white text-[#111116]' : 'bg-[#14141B] text-white'
                      )}
                    >
                      Log time
                    </span>
                  )}
                </button>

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
                          eligiblePool={ALL_THREE}
                          onAddContributors={(people, mins) => {
                            onAddLogs(task.id, people, mins)
                            setExpandedId(null)
                          }}
                          onUpdateRecord={(recId, mins) => onUpdateRecord(task.id, recId, mins)}
                          onRemoveRecord={(recId) => onRemoveRecord(task.id, recId)}
                        />
                      ) : (
                        <div className="border-t border-white/10">
                          <InlineEffortLogger
                            eligiblePool={ALL_THREE}
                            viewerId={viewerId}
                            preferredPerson={task.plannedFor ?? undefined}
                            onSubmit={(people, mins) => {
                              onAddLogs(task.id, people, mins)
                              setExpandedId(null)
                            }}
                          />
                        </div>
                      )}

                      {canDelete && (
                        <div className="flex justify-end px-4 pb-3">
                          <button
                            type="button"
                            onClick={() => {
                              if (!isArmed) {
                                haptics.tick()
                                setArmedDeleteId(task.id)
                                window.setTimeout(() => {
                                  setArmedDeleteId((curr) => (curr === task.id ? null : curr))
                                }, 3000)
                                return
                              }
                              haptics.pop()
                              onRemoveTask(task.id)
                              setExpandedId(null)
                            }}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors',
                              isArmed ? 'bg-[#EF4444] text-white' : 'bg-white/10 text-white/60'
                            )}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {isArmed ? 'Tap again to delete' : 'Delete task'}
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}

      {/* Quiet look-ahead */}
      {upcoming.length > 0 && (
        <div className="space-y-1.5">
          <div className="px-1 pt-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
            Coming Up
          </div>
          {upcoming.map((task) => (
            <div
              key={task.id}
              className="flex items-center justify-between gap-3 rounded-[20px] bg-[#F5F4FA]/85 px-4 py-3"
            >
              <span className="min-w-0 truncate text-sm font-bold text-[#2B2A3A]">
                {task.title}
              </span>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold',
                  task.plannedFor === viewerId
                    ? 'bg-[#ECEBFF] text-[#4946D6]'
                    : 'bg-white/85 text-[#646373]'
                )}
              >
                <CalendarClock className="h-3.5 w-3.5 opacity-75" />
                {task.plannedFor ? displayPerson(task.plannedFor, viewerId) : 'Anyone'} •{' '}
                {formatShortDate(task.dateKey)}
              </span>
            </div>
          ))}
        </div>
      )}
    </CollapsibleSectionCard>
  )
}
