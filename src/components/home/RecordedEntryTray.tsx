import { AlertTriangle, Check, Clock3, Lock, Pencil, Trash2, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { displayPerson, formatDuration } from '../../data/initialChores'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { EffortRecord, FlatmateId } from '../../types/chores'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'
import { InlineEffortLogger } from './InlineEffortLogger'

/**
 * Compact right-side summary pill(s) for 1 or multiple contributors on a task row.
 */
export function RecordedSummaryBadge({
  records,
  viewerId,
}: {
  records: EffortRecord[]
  viewerId: FlatmateId
}) {
  if (records.length === 0) return null

  const hasRejected = records.some((r) => r.status === 'rejected')
  const allApproved = records.every((r) => r.status === 'approved')

  const label =
    records.length === 1
      ? `${displayPerson(records[0].doneBy, viewerId)} • ${formatDuration(records[0].minutes)}`
      : records
          .map(
            (r) => `${displayPerson(r.doneBy, viewerId)} ${formatDuration(r.minutes)}`
          )
          .join(' + ')

  if (hasRejected) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#DC2626] px-3 py-2 text-xs font-extrabold text-white">
        <AlertTriangle className="h-3.5 w-3.5 stroke-[2.6]" />
        <span className="max-w-[140px] truncate">{label}</span>
      </span>
    )
  }

  if (allApproved) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#16A34A] px-3 py-2 text-xs font-extrabold text-white">
        <Check className="h-3.5 w-3.5 stroke-[3]" />
        <span className="max-w-[145px] truncate">{label}</span>
      </span>
    )
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#D97706] px-3 py-2 text-xs font-extrabold text-white">
      <Clock3 className="h-3.5 w-3.5 stroke-[2.6]" />
      <span className="max-w-[145px] truncate">{label}</span>
    </span>
  )
}

interface RecordedEntryTrayProps {
  records: EffortRecord[]
  viewerId: FlatmateId
  eligiblePool: FlatmateId[]
  onAddContributors: (contributors: FlatmateId[], minutesEach: number) => void
  onUpdateRecord: (recordId: string, minutes: number) => void
  onRemoveRecord: (recordId: string) => void
}

export function RecordedEntryTray({
  records,
  viewerId,
  eligiblePool,
  onAddContributors,
  onUpdateRecord,
  onRemoveRecord,
}: RecordedEntryTrayProps) {
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null)
  const [armedUndoId, setArmedUndoId] = useState<string | null>(null)
  const [addingCoWorker, setAddingCoWorker] = useState(false)

  const isAdmin = viewerId === 'chandru'

  useEffect(() => {
    if (!armedUndoId) return
    const timer = window.setTimeout(() => setArmedUndoId(null), 3200)
    return () => window.clearTimeout(timer)
  }, [armedUndoId])

  const loggedIds = new Set(records.map((r) => r.doneBy))
  const remainingPool = eligiblePool.filter((id) => !loggedIds.has(id))

  return (
    <div className="border-t border-white/10 px-4 pb-4 pt-3 space-y-2.5 text-white">
      <div className="px-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white/45">
        Logged Contributions ({records.length})
      </div>

      {/* Individual Contributor Cards */}
      <div className="space-y-2">
        {records.map((rec) => {
          const isOwner = rec.doneBy === viewerId
          const canEdit = rec.status !== 'approved' && (isOwner || isAdmin)
          const canUndo = isAdmin || (isOwner && rec.status !== 'approved')
          const isEditing = editingRecordId === rec.id
          const isArmed = armedUndoId === rec.id

          return (
            <div
              key={rec.id}
              className="rounded-[22px] bg-white/8 border border-white/10 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FlatmateAvatar id={rec.doneBy} size="xs" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-extrabold text-white">
                        {displayPerson(rec.doneBy, viewerId)} • {formatDuration(rec.minutes)}
                      </span>

                      {rec.status === 'approved' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#16A34A]/25 px-2 py-0.5 text-[10px] font-extrabold text-[#86EFAC]">
                          <Lock className="h-2.5 w-2.5" />
                          <span>
                            Approved
                            {rec.approvedBy
                              ? ` by ${displayPerson(rec.approvedBy, viewerId)}`
                              : ''}
                          </span>
                        </span>
                      )}

                      {rec.status === 'pending' && (
                        <span className="rounded-full bg-[#F59E0B]/25 px-2 py-0.5 text-[10px] font-extrabold text-[#FCD34D]">
                          Pending
                        </span>
                      )}

                      {rec.status === 'rejected' && (
                        <span className="rounded-full bg-[#EF4444]/30 px-2 py-0.5 text-[10px] font-extrabold text-[#FCA5A5]">
                          Rejected
                        </span>
                      )}
                    </div>

                    {rec.status === 'rejected' && rec.rejectionReason && (
                      <p className="mt-1 text-xs font-semibold text-[#FCA5A5]">
                        Reason: {rec.rejectionReason}
                      </p>
                    )}
                  </div>
                </div>

                {/* Tactile Pill Action Buttons */}
                <div className="flex shrink-0 items-center gap-1.5">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick()
                        setEditingRecordId((curr) => (curr === rec.id ? null : rec.id))
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-all active:scale-94',
                        isEditing
                          ? 'bg-white text-[#111116]'
                          : 'bg-white/12 text-white/90 active:bg-white/20'
                      )}
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{rec.status === 'rejected' ? 'Fix' : 'Edit'}</span>
                    </button>
                  )}

                  {canUndo && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isArmed) {
                          haptics.tick()
                          setArmedUndoId(rec.id)
                          return
                        }
                        haptics.pop()
                        onRemoveRecord(rec.id)
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-all active:scale-94',
                        isArmed
                          ? 'bg-[#EF4444] text-white'
                          : 'bg-white/12 text-white/80 active:bg-white/20'
                      )}
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{isArmed ? 'Confirm?' : 'Undo'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Time Update for this Contributor */}
              {isEditing && (
                <div className="rounded-2xl bg-black/30 pt-1">
                  <InlineEffortLogger
                    eligiblePool={[rec.doneBy]}
                    viewerId={viewerId}
                    preferredPerson={rec.doneBy}
                    allowMultiple={false}
                    contextHint={
                      rec.status === 'rejected'
                        ? 'Update time & resubmit for approval'
                        : 'Select updated duration'
                    }
                    onSubmit={(_, mins) => {
                      onUpdateRecord(rec.id, mins)
                      setEditingRecordId(null)
                    }}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Add Co-Worker / Shared Contributor Option */}
      {remainingPool.length > 0 && (
        <div className="pt-0.5">
          {!addingCoWorker ? (
            <button
              type="button"
              onClick={() => {
                haptics.tick()
                setAddingCoWorker(true)
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-dashed border-white/20 bg-white/[0.04] py-2.5 text-xs font-extrabold text-white/85 transition-transform active:scale-97 active:bg-white/10"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#B8F34E]" />
              <span>Add co-contributor</span>
            </button>
          ) : (
            <div className="rounded-2xl bg-black/30 pt-1">
              <InlineEffortLogger
                eligiblePool={remainingPool}
                viewerId={viewerId}
                contextHint="Add co-contributor(s) for this task"
                onSubmit={(people, mins) => {
                  onAddContributors(people, mins)
                  setAddingCoWorker(false)
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
