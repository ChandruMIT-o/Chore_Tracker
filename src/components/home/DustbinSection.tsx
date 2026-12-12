import { Check, Flame, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { displayPerson } from '../../data/initialChores'
import {
  effectiveRuleScore,
  formatPts,
  getFixedChoreRule,
} from '../../data/scoringConfig'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { FixedChore, FlatmateId, ScoringConfig } from '../../types/chores'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'
import { SmoothCollapse } from '../ui/SmoothCollapse'
import { CollapsibleSectionCard, type AttentionState } from './CollapsibleSectionCard'
import { RecordedEntryTray, RecordedSummaryBadge } from './RecordedEntryTray'

interface DustbinSectionProps {
  viewerId: FlatmateId
  scoringConfig: ScoringConfig
  open: boolean
  onToggleOpen: () => void
  chores: FixedChore[]
  selectedDateKey: string
  onMarkFull: (choreId: string) => void
  onClearFlag: (choreId: string) => void
  onMarkEmptied: (choreId: string, doneBy: FlatmateId, defaultMinutes: number) => void
  onUpdateRecord: (choreId: string, recordId: string, minutes: number) => void
  onRemoveRecord: (choreId: string, recordId: string) => void
}

export function DustbinSection({
  viewerId,
  scoringConfig,
  open,
  onToggleOpen,
  chores,
  selectedDateKey,
  onMarkFull,
  onClearFlag,
  onMarkEmptied,
  onUpdateRecord,
  onRemoveRecord,
}: DustbinSectionProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const flaggedChores = chores.filter(
    (c) => Boolean(c.scheduledDate) && (c.completedByDate[selectedDateKey]?.length ?? 0) === 0
  )
  const myFlagged = flaggedChores.filter((c) => c.assignedTo === viewerId)
  const myRejected = chores.some((c) =>
    (c.completedByDate[selectedDateKey] ?? []).some(
      (r) => r.status === 'rejected' && r.doneBy === viewerId
    )
  )

  let attentionState: AttentionState = 'calm'
  let attentionLabel = 'Not full'
  if (myRejected) {
    attentionState = 'urgent-me'
    attentionLabel = 'Needs fix'
  } else if (myFlagged.length > 0) {
    attentionState = 'urgent-me'
    attentionLabel = myFlagged.length === 1 ? 'Your turn' : `${myFlagged.length} full`
  } else if (flaggedChores.length > 0) {
    attentionState = 'attention'
    attentionLabel = `${flaggedChores.length} full`
  }

  const pool = chores[0]?.eligiblePool ?? []
  const subtitle = `Turn order • ${pool.map((id) => displayPerson(id, viewerId)).join(' → ')}`

  return (
    <CollapsibleSectionCard
      title="Dustbins"
      subtitle={subtitle}
      icon={<Trash2 className="h-5 w-5 stroke-[2.3]" />}
      iconBgClass="bg-[#EDFBD8] text-[#4D7C0F]"
      open={open}
      onToggleOpen={onToggleOpen}
      attentionState={attentionState}
      attentionLabel={attentionLabel}
    >
      <div className="space-y-2">
        {chores.map((chore) => {
          const records = chore.completedByDate[selectedDateKey] ?? []
          const hasRecords = records.length > 0
          const allApproved = hasRecords && records.every((r) => r.status === 'approved')
          const rejectedRec = records.find((r) => r.status === 'rejected')
          const isFlagged = Boolean(chore.scheduledDate) && !hasRecords
          const isMine = chore.assignedTo === viewerId
          const isExpanded = expandedId === chore.id
          const assigneeLabel = displayPerson(chore.assignedTo, viewerId)
          const defaultMins = chore.defaultMinutes ?? 5
          const binPts = effectiveRuleScore(
            getFixedChoreRule(scoringConfig, chore.id)
          )

          return (
            <div
              key={chore.id}
              className={cn(
                'rounded-[24px] transition-colors duration-150 border',
                isExpanded
                  ? 'bg-[#14141B] text-white border-[#14141B] shadow-lg'
                  : rejectedRec
                    ? 'bg-[#FEF2F2] text-[#111116] border-[#FECACA]'
                    : allApproved
                      ? 'bg-[#F0FDF4] text-[#111116] border-[#BBF7D0]'
                      : hasRecords
                        ? 'bg-[#FFFBEB] text-[#111116] border-[#FDE68A]'
                        : isFlagged && isMine
                          ? 'bg-[#14141B] text-white border-[#14141B] shadow-md'
                          : isFlagged
                            ? 'bg-[#FFF0E5] text-[#111116] border-[#FFD3B0]'
                            : 'bg-[#F5F4FA] text-[#111116] border-transparent'
              )}
            >
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!hasRecords) return
                    haptics.tick()
                    setExpandedId((prev) => (prev === chore.id ? null : chore.id))
                  }}
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-3 text-left',
                    !hasRecords && 'cursor-default'
                  )}
                >
                  <FlatmateAvatar id={chore.assignedTo} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          'text-sm font-extrabold tracking-tight',
                          !isExpanded && allApproved && 'text-[#15803D]',
                          !isExpanded && rejectedRec && 'text-[#B91C1C]'
                        )}
                      >
                        {chore.title}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums',
                          isExpanded || (isFlagged && isMine)
                            ? 'bg-white/15 text-[#B8F34E]'
                            : allApproved
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : 'bg-white text-[#4946D6]'
                        )}
                      >
                        +{formatPts(binPts)} pts
                      </span>
                      {isFlagged && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide',
                            isMine
                              ? 'bg-[#B8F34E] text-[#111116]'
                              : 'bg-[#FF7A21] text-white'
                          )}
                        >
                          <Flame className="h-2.5 w-2.5" />
                          Full
                        </span>
                      )}
                    </div>
                    <div
                      className={cn(
                        'mt-0.5 text-xs font-semibold',
                        isExpanded || (isFlagged && isMine)
                          ? 'text-white/65'
                          : 'text-[#646373]'
                      )}
                    >
                      {hasRecords
                        ? allApproved
                          ? 'Emptied & approved • Tap to view'
                          : 'Pending approval • Tap to manage'
                        : isFlagged
                          ? isMine
                            ? 'Your turn to empty today'
                            : `Assigned to ${assigneeLabel} today`
                          : `Next turn: ${assigneeLabel}`}
                    </div>
                  </div>
                </button>

                {/* Right 1-Tap Action (No duration picker needed — 5m assumed in background) */}
                {hasRecords ? (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick()
                      setExpandedId((prev) => (prev === chore.id ? null : chore.id))
                    }}
                    className="shrink-0"
                  >
                    <RecordedSummaryBadge records={records} viewerId={viewerId} />
                  </button>
                ) : isFlagged ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Cancel full flag"
                      onClick={() => {
                        haptics.tick()
                        onClearFlag(chore.id)
                      }}
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-full transition-transform active:scale-92',
                        isMine
                          ? 'bg-white/12 text-white/75'
                          : 'bg-white/80 text-[#646373]'
                      )}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.pop()
                        onMarkEmptied(chore.id, viewerId, defaultMins)
                      }}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-extrabold shadow-xs transition-transform active:scale-94',
                        isMine
                          ? 'bg-[#B8F34E] text-[#111116]'
                          : 'bg-[#14141B] text-white'
                      )}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                      <span>Emptied</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.pop()
                      onMarkFull(chore.id)
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#14141B] px-3.5 py-2 text-xs font-extrabold text-white transition-transform active:scale-94"
                  >
                    <Flame className="h-3.5 w-3.5 text-[#FF8A3D]" />
                    <span>Mark Full</span>
                  </button>
                )}
              </div>

              {hasRecords && (
                <SmoothCollapse open={isExpanded}>
                  <RecordedEntryTray
                    records={records}
                    viewerId={viewerId}
                    eligiblePool={chore.eligiblePool}
                    onAddContributors={(people, mins) => {
                      onMarkEmptied(chore.id, people[0] ?? viewerId, mins)
                      setExpandedId(null)
                    }}
                    onUpdateRecord={(recId, mins) => onUpdateRecord(chore.id, recId, mins)}
                    onRemoveRecord={(recId) => onRemoveRecord(chore.id, recId)}
                  />
                </SmoothCollapse>
              )}
            </div>
          )
        })}
      </div>
    </CollapsibleSectionCard>
  )
}
