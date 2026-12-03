import { Bath, CalendarClock, Check, Sofa, Undo2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { displayPerson, formatDuration } from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { FixedChore, FixedZone, FlatmateId } from '../../types/chores'
import { CollapsibleSectionCard, type AttentionState } from './CollapsibleSectionCard'
import { InlineEffortLogger } from './InlineEffortLogger'

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

function formatShortDate(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return `${WEEKDAYS_SHORT[dt.getDay()]}, ${d} ${MONTHS_SHORT[dt.getMonth()]}`
}

interface FixedChoreSectionProps {
  zone: FixedZone
  viewerId: FlatmateId
  open: boolean
  onToggleOpen: () => void
  chores: FixedChore[]
  selectedDateKey: string
  onCompleteChore: (choreId: string, doneBy: FlatmateId, minutes: number) => void
  onUndoChore: (choreId: string) => void
}

export function FixedChoreSection({
  zone,
  viewerId,
  open,
  onToggleOpen,
  chores,
  selectedDateKey,
  onCompleteChore,
  onUndoChore,
}: FixedChoreSectionProps) {
  const [expandedChoreId, setExpandedChoreId] = useState<string | null>(null)
  const isHall = zone === 'hall'

  // Split strictly into Current Day's Work vs Future Scheduled Chores
  const todayChores = chores.filter(
    (c) => c.scheduledDate === selectedDateKey || Boolean(c.completedByDate[selectedDateKey])
  )
  const upcomingChores = chores.filter(
    (c) => c.scheduledDate !== selectedDateKey && !c.completedByDate[selectedDateKey]
  )

  const pendingToday = chores.filter(
    (c) => c.scheduledDate === selectedDateKey && !c.completedByDate[selectedDateKey]
  )
  const myPendingToday = pendingToday.filter((c) => c.assignedTo === viewerId)

  let attentionState: AttentionState = 'calm'
  let attentionLabel = 'None today'

  if (myPendingToday.length > 0) {
    attentionState = 'urgent-me'
    attentionLabel = myPendingToday.length === 1 ? 'Your turn' : `${myPendingToday.length} yours`
  } else if (pendingToday.length > 0) {
    attentionState = 'attention'
    attentionLabel = `${pendingToday.length} due today`
  }

  // Personalized subtitle showing "Me" where relevant
  const subtitle = isHall
    ? 'Shared • Me, ' +
      ['chandru', 'somil', 'mandar']
        .filter((id) => id !== viewerId)
        .map((id) => displayPerson(id as FlatmateId, viewerId))
        .join(' & ')
    : viewerId === 'somil'
      ? 'Shared • Mandar & Chandru only'
      : `Shared • Me & ${viewerId === 'chandru' ? 'Mandar' : 'Chandru'} only`

  return (
    <CollapsibleSectionCard
      title={isHall ? 'Hall Chores' : 'Bathroom Chores'}
      subtitle={subtitle}
      icon={
        isHall ? (
          <Sofa className="h-5 w-5 stroke-[2.3]" />
        ) : (
          <Bath className="h-5 w-5 stroke-[2.3]" />
        )
      }
      iconBgClass={
        isHall ? 'bg-[#F9E8FF] text-[#A229D4]' : 'bg-[#FFF0E5] text-[#E8640C]'
      }
      open={open}
      onToggleOpen={onToggleOpen}
      attentionState={attentionState}
      attentionLabel={attentionLabel}
    >
      {/* 1. HIGHLIGHTED: Current Day's Work */}
      {todayChores.length > 0 && (
        <div className="space-y-2">
          <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-[#5E5CE6]">
            Today&apos;s Work
          </div>

          {todayChores.map((chore) => {
            const record = chore.completedByDate[selectedDateKey]
            const isMine = chore.assignedTo === viewerId
            const isExpanded = expandedChoreId === chore.id
            const assigneeLabel = displayPerson(chore.assignedTo, viewerId)

            return (
              <div
                key={chore.id}
                className={cn(
                  'rounded-[24px] transition-colors duration-100 border',
                  record
                    ? 'bg-[#F0FDF4] border-[#BBF7D0]'
                    : isExpanded
                      ? 'bg-[#14141B] text-white border-[#14141B] shadow-lg'
                      : isMine
                        ? 'bg-[#14141B] text-white border-[#14141B] shadow-md'
                        : 'bg-[#ECEBFF] text-[#111116] border-[#C9C6FF]'
                )}
              >
                <div className="flex items-center justify-between gap-3 px-4 py-4">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick()
                      if (record) {
                        onUndoChore(chore.id)
                        return
                      }
                      setExpandedChoreId((prev) => (prev === chore.id ? null : chore.id))
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          'text-base font-extrabold tracking-tight',
                          record && 'text-[#15803D] line-through decoration-[#15803D]/45'
                        )}
                      >
                        {chore.title}
                      </span>

                      {!record && (
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide',
                            isMine || isExpanded
                              ? 'bg-[#B8F34E] text-[#111116]'
                              : 'bg-[#5E5CE6] text-white'
                          )}
                        >
                          {isMine ? 'Your Turn' : `${assigneeLabel}'s Turn`}
                        </span>
                      )}
                    </div>

                    <div
                      className={cn(
                        'mt-0.5 text-xs font-semibold',
                        record
                          ? 'text-[#15803D]/80'
                          : isMine || isExpanded
                            ? 'text-white/65'
                            : 'text-[#4B4968]'
                      )}
                    >
                      {record
                        ? 'Completed on this day • Tap to undo'
                        : `Scheduled for today • ${chore.cadenceLabel}`}
                    </div>
                  </button>

                  {/* Right Action */}
                  {record ? (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick()
                        onUndoChore(chore.id)
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#16A34A] px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                      <span>
                        {displayPerson(record.doneBy, viewerId)} •{' '}
                        {formatDuration(record.minutes)}
                      </span>
                      <Undo2 className="ml-0.5 h-3 w-3 opacity-75" />
                    </button>
                  ) : (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.93 }}
                      transition={SPRINGS.snappy}
                      onClick={() => {
                        haptics.tick()
                        setExpandedChoreId((prev) => (prev === chore.id ? null : chore.id))
                      }}
                      className={cn(
                        'shrink-0 rounded-full px-4 py-2.5 text-xs font-extrabold transition-colors',
                        isExpanded
                          ? 'bg-white/15 text-white'
                          : isMine
                            ? 'bg-white text-[#111116]'
                            : 'bg-[#14141B] text-white'
                      )}
                    >
                      {isExpanded ? 'Close' : 'Log time'}
                    </motion.button>
                  )}
                </div>

                <AnimatePresence initial={false}>
                  {isExpanded && !record && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRINGS.collapse}
                      className="overflow-hidden border-t border-white/10"
                    >
                      <InlineEffortLogger
                        eligiblePool={chore.eligiblePool}
                        viewerId={viewerId}
                        preferredPerson={chore.assignedTo}
                        onSubmit={(doneBy, minutes) => {
                          onCompleteChore(chore.id, doneBy, minutes)
                          setExpandedChoreId(null)
                        }}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}

      {/* 2. QUIET UPCOMING SCHEDULE: Read-only who + day; early completion is tucked inside on tap */}
      {upcomingChores.length > 0 && (
        <div className="space-y-1.5">
          <div className="px-1 pt-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
            Scheduled Later
          </div>

          {upcomingChores.map((chore) => {
            const isExpanded = expandedChoreId === chore.id
            const assigneeLabel = displayPerson(chore.assignedTo, viewerId)
            const isMineLater = chore.assignedTo === viewerId

            return (
              <div
                key={chore.id}
                className={cn(
                  'rounded-[20px] transition-colors duration-100 border',
                  isExpanded
                    ? 'bg-[#14141B] text-white border-[#14141B] shadow-lg'
                    : 'bg-[#F5F4FA]/85 border-transparent'
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick()
                    setExpandedChoreId((prev) => (prev === chore.id ? null : chore.id))
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                >
                  <div className="min-w-0">
                    <div
                      className={cn(
                        'text-sm font-bold tracking-tight',
                        isExpanded ? 'text-white' : 'text-[#2B2A3A]'
                      )}
                    >
                      {chore.title}
                    </div>
                    <div
                      className={cn(
                        'mt-0.5 text-[11px] font-medium',
                        isExpanded ? 'text-white/55' : 'text-[#7C7B8E]'
                      )}
                    >
                      {isExpanded ? 'Tap again to cancel early log' : chore.cadenceLabel}
                    </div>
                  </div>

                  {/* Quiet Read-Only Schedule Tag (No confusing "Do today" button!) */}
                  {isExpanded ? (
                    <span className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white">
                      Close
                    </span>
                  ) : (
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold',
                        isMineLater
                          ? 'bg-[#ECEBFF] text-[#4946D6]'
                          : 'bg-white/85 text-[#646373]'
                      )}
                    >
                      <CalendarClock className="h-3.5 w-3.5 opacity-75" />
                      <span>
                        {assigneeLabel} • {formatShortDate(chore.scheduledDate)}
                      </span>
                    </span>
                  )}
                </button>

                {/* Exempted Early Action — only appears if user deliberately taps row */}
                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRINGS.collapse}
                      className="overflow-hidden border-t border-white/10"
                    >
                      <InlineEffortLogger
                        eligiblePool={chore.eligiblePool}
                        viewerId={viewerId}
                        contextHint={`Exception: scheduled for ${formatShortDate(chore.scheduledDate)} (${assigneeLabel}) — logging early today`}
                        onSubmit={(doneBy, minutes) => {
                          onCompleteChore(chore.id, doneBy, minutes)
                          setExpandedChoreId(null)
                        }}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}
    </CollapsibleSectionCard>
  )
}
