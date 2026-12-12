import { Bath, CalendarClock, Sofa, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { displayPerson, formatShortDate } from '../../data/initialChores'
import {
  effectiveRuleScore,
  formatPts,
  getFixedChoreRule,
} from '../../data/scoringConfig'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type {
  FixedChore,
  FixedZone,
  FlatmateId,
  ScoringConfig,
} from '../../types/chores'
import { SmoothCollapse } from '../ui/SmoothCollapse'
import { CollapsibleSectionCard, type AttentionState } from './CollapsibleSectionCard'
import { InlineEffortLogger } from './InlineEffortLogger'
import { PostponeControl } from './PostponeControl'
import { RecordedEntryTray, RecordedSummaryBadge } from './RecordedEntryTray'

const ZONE_META: Record<
  FixedZone,
  { title: string; icon: ReactNode; iconBgClass: string }
> = {
  hall: {
    title: 'Hall Chores',
    icon: <Sofa className="h-5 w-5 stroke-[2.3]" />,
    iconBgClass: 'bg-[#F9E8FF] text-[#A229D4]',
  },
  bathroom: {
    title: 'Bath Chores',
    icon: <Bath className="h-5 w-5 stroke-[2.3]" />,
    iconBgClass: 'bg-[#FFF0E5] text-[#E8640C]',
  },
  garbage: {
    title: 'Dustbins',
    icon: <Trash2 className="h-5 w-5 stroke-[2.3]" />,
    iconBgClass: 'bg-[#EDFBD8] text-[#4D7C0F]',
  },
}

  function zoneSubtitle(zone: FixedZone, chores: FixedChore[], viewerId: FlatmateId): string {
    if (zone === 'hall') {
      return (
        'Shared • Me, ' +
        (['chandru', 'somil', 'mandar'] as FlatmateId[])
          .filter((id) => id !== viewerId)
          .map((id) => displayPerson(id, viewerId))
          .join(' & ')
      )
    }
    if (zone === 'bathroom') {
      return viewerId === 'somil'
        ? 'Shared • Mandar & Chandru only'
        : `Shared • Me & ${viewerId === 'chandru' ? 'Mandar' : 'Chandru'} only`
    }
    const pool = chores[0]?.eligiblePool ?? []
    return `Fixed rotation • ${pool.map((id) => displayPerson(id, viewerId)).join(' → ')}`
  }

  interface FixedChoreSectionProps {
    zone: FixedZone
    viewerId: FlatmateId
    scoringConfig: ScoringConfig
    open: boolean
    onToggleOpen: () => void
    chores: FixedChore[]
    selectedDateKey: string
    todayKey: string
    onAddChoreLogs: (
      choreId: string,
      contributors: FlatmateId[],
      minutesEach: number
    ) => void
    onUpdateChoreRecord: (choreId: string, recordId: string, minutes: number) => void
    onRemoveChoreRecord: (choreId: string, recordId: string) => void
    /** Only used for chores with maxPostponeDays */
    onRequestPostpone?: (choreId: string, toDate: string) => void
    onClearPostpone?: (choreId: string) => void
  }

  export function FixedChoreSection({
    zone,
    viewerId,
    scoringConfig,
    open,
    onToggleOpen,
    chores,
    selectedDateKey,
    todayKey,
    onAddChoreLogs,
    onUpdateChoreRecord,
    onRemoveChoreRecord,
    onRequestPostpone,
    onClearPostpone,
  }: FixedChoreSectionProps) {
    const [expandedChoreId, setExpandedChoreId] = useState<string | null>(null)
    const meta = ZONE_META[zone]

    const isDueOnSelected = (c: FixedChore) =>
      selectedDateKey === todayKey
        ? Boolean(c.scheduledDate) && c.scheduledDate <= selectedDateKey
        : c.scheduledDate === selectedDateKey

    const todayChores = chores.filter(
      (c) =>
        isDueOnSelected(c) ||
        (c.completedByDate[selectedDateKey]?.length ?? 0) > 0
    )
    const upcomingChores = chores.filter(
      (c) =>
        !isDueOnSelected(c) &&
        (c.completedByDate[selectedDateKey]?.length ?? 0) === 0
    )

    const pendingToday = chores.filter(
      (c) =>
        isDueOnSelected(c) &&
        (c.completedByDate[selectedDateKey]?.length ?? 0) === 0
    )
    const myPendingToday = pendingToday.filter((c) => c.assignedTo === viewerId)
    const myRejectedToday = chores.some((c) =>
      (c.completedByDate[selectedDateKey] ?? []).some(
        (r) => r.status === 'rejected' && r.doneBy === viewerId
      )
    )

    const myPostponeRejected = chores.some(
      (c) =>
        c.postponeRequest?.status === 'rejected' && c.postponeRequest.requestedBy === viewerId
    )

    let attentionState: AttentionState = 'calm'
    let attentionLabel = 'None today'

      if (myRejectedToday || myPostponeRejected) {
        attentionState = 'urgent-me'
        attentionLabel = myRejectedToday ? 'Needs fix' : 'Postpone declined'
      } else if (myPendingToday.length > 0) {
        attentionState = 'urgent-me'
        attentionLabel = myPendingToday.length === 1 ? 'Your turn' : `${myPendingToday.length} yours`
      } else if (pendingToday.length > 0) {
        attentionState = 'attention'
        attentionLabel = `${pendingToday.length} due today`
      }

      return (
        <CollapsibleSectionCard
          title={meta.title}
          subtitle={zoneSubtitle(zone, chores, viewerId)}
          icon={meta.icon}
          iconBgClass={meta.iconBgClass}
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
                const records = chore.completedByDate[selectedDateKey] ?? []
                const hasRecords = records.length > 0
                const rejectedRec = records.find((r) => r.status === 'rejected')
                const allApproved = hasRecords && records.every((r) => r.status === 'approved')
                const isMine = chore.assignedTo === viewerId
                const isExpanded = expandedChoreId === chore.id
                const assigneeLabel = displayPerson(chore.assignedTo, viewerId)
                const chorePts = effectiveRuleScore(
                  getFixedChoreRule(scoringConfig, chore.id)
                )

                return (
                  <div
                    key={chore.id}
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
                        setExpandedChoreId((prev) => (prev === chore.id ? null : chore.id))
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
                            {chore.title}
                          </span>

                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums',
                              isExpanded || (isMine && !hasRecords)
                                ? 'bg-white/15 text-[#B8F34E]'
                                : allApproved
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : 'bg-white/80 text-[#4946D6]'
                            )}
                          >
                            +{formatPts(chorePts)} pts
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
                              {isMine ? 'Your Turn' : `${assigneeLabel}'s Turn`}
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
                          {rejectedRec && rejectedRec.rejectionReason
                            ? `Reason: ${rejectedRec.rejectionReason}`
                            : allApproved
                              ? 'Approved • Tap for details'
                              : hasRecords
                                ? 'Pending peer approval • Tap to manage'
                          : chore.postponeRequest?.status === 'pending'
                          ? `Postpone requested → ${formatShortDate(chore.postponeRequest.toDate)}`
                          : chore.postponedFrom
                          ? `Postponed from ${formatShortDate(chore.postponedFrom)} • ${chore.cadenceLabel}`
                          : `Scheduled for today • ${chore.cadenceLabel}`}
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

                    <SmoothCollapse open={isExpanded}>
                      {hasRecords ? (
                        <RecordedEntryTray
                          records={records}
                          viewerId={viewerId}
                          eligiblePool={chore.eligiblePool}
                          onAddContributors={(people, mins) => {
                            onAddChoreLogs(chore.id, people, mins)
                            setExpandedChoreId(null)
                          }}
                          onUpdateRecord={(recId, mins) =>
                            onUpdateChoreRecord(chore.id, recId, mins)
                          }
                          onRemoveRecord={(recId) =>
                            onRemoveChoreRecord(chore.id, recId)
                          }
                        />
                      ) : (
                        <div className="border-t border-white/10">
                          <InlineEffortLogger
                            eligiblePool={chore.eligiblePool}
                            viewerId={viewerId}
                            preferredPerson={chore.assignedTo}
                            scoreForMinutes={() => chorePts}
                            onSubmit={(people, mins) => {
                              onAddChoreLogs(chore.id, people, mins)
                              setExpandedChoreId(null)
                            }}
                          />
                          {!!chore.maxPostponeDays &&
                            chore.scheduledDate === selectedDateKey &&
                            onRequestPostpone &&
                            onClearPostpone && (
                              <div className="px-4 pb-4">
                                <PostponeControl
                                  chore={chore}
                                  viewerId={viewerId}
                                  onRequest={(toDate) => onRequestPostpone(chore.id, toDate)}
                                  onClear={() => onClearPostpone(chore.id)}
                                />
                              </div>
                            )}
                        </div>
                      )}
                    </SmoothCollapse>
                  </div>
                )
              })}
            </div>
          )}

          {/* 2. QUIET UPCOMING SCHEDULE */}
          {upcomingChores.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1 pt-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
                Scheduled Later
              </div>

              {upcomingChores.map((chore) => {
                const isExpanded = expandedChoreId === chore.id
                const assigneeLabel = displayPerson(chore.assignedTo, viewerId)
                const isMineLater = chore.assignedTo === viewerId
                const chorePts = effectiveRuleScore(
                  getFixedChoreRule(scoringConfig, chore.id)
                )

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
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={cn(
                              'text-sm font-bold tracking-tight',
                              isExpanded ? 'text-white' : 'text-[#2B2A3A]'
                            )}
                          >
                            {chore.title}
                          </span>
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums',
                              isExpanded
                                ? 'bg-white/15 text-[#B8F34E]'
                                : 'bg-white text-[#4946D6]'
                            )}
                          >
                            +{formatPts(chorePts)} pts
                          </span>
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

                    <SmoothCollapse open={isExpanded} className={isExpanded ? 'border-t border-white/10' : ''}>
                      <InlineEffortLogger
                        eligiblePool={chore.eligiblePool}
                        viewerId={viewerId}
                        scoreForMinutes={() => chorePts}
                        contextHint={`Exception: scheduled for ${formatShortDate(chore.scheduledDate)} (${assigneeLabel}) — logging early`}
                        onSubmit={(people, mins) => {
                          onAddChoreLogs(chore.id, people, mins)
                          setExpandedChoreId(null)
                        }}
                      />
                    </SmoothCollapse>
                  </div>
                )
              })}
            </div>
          )}
        </CollapsibleSectionCard>
      )
    }
