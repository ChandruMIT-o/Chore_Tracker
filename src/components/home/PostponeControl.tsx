import { CalendarClock, Clock3, Undo2, X } from 'lucide-react'
import { motion } from 'motion/react'
import {
  FLATMATES,
  addDays,
  diffDays,
  displayPerson,
  formatShortDate,
  parseDateKey,
  toDateKey,
} from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { haptics } from '../../lib/haptics'
import type { FixedChore, FlatmateId } from '../../types/chores'

interface PostponeControlProps {
  chore: FixedChore
  viewerId: FlatmateId
  onRequest: (toDate: string) => void
  onClear: () => void
}

/**
 * Lets a flatmate push a due chore by 1..maxPostponeDays (counted from the
 * original due date, so repeated requests can't stack beyond the limit).
 * The request goes to the approval drawer for the rest of the pool.
 */
export function PostponeControl({ chore, viewerId, onRequest, onClear }: PostponeControlProps) {
  const maxDays = chore.maxPostponeDays ?? 0
  if (maxDays <= 0) return null

  const req = chore.postponeRequest
  const canManage = (id: FlatmateId) => id === viewerId || viewerId === 'chandru'

  if (req?.status === 'pending') {
    const approvers = chore.eligiblePool
      .filter((id) => id !== req.requestedBy)
      .map((id) => (id === viewerId ? 'you' : FLATMATES[id].name))
      .join(' or ')
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FCD34D]/15 px-3.5 py-3">
        <div className="flex min-w-0 items-start gap-2">
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[#FCD34D]" />
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white">
              Postpone to {formatShortDate(req.toDate)} requested
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-white/55">
              By {displayPerson(req.requestedBy, viewerId)} • Waiting on {approvers}
            </div>
          </div>
        </div>
        {canManage(req.requestedBy) && (
          <button
            type="button"
            onClick={() => {
              haptics.tick()
              onClear()
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-extrabold text-white"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Withdraw
          </button>
        )}
      </div>
    )
  }

  const baseDate = chore.postponedFrom ?? chore.scheduledDate
  const options: string[] = []
  for (let i = 1; i <= maxDays; i++) {
    const key = toDateKey(addDays(parseDateKey(baseDate), i))
    if (key > chore.scheduledDate) options.push(key)
  }

  const viewerInPool = chore.eligiblePool.includes(viewerId)

  return (
    <div className="space-y-2">
      {req?.status === 'rejected' && (
        <div className="flex items-start justify-between gap-3 rounded-2xl bg-[#EF4444]/15 px-3.5 py-3">
          <div className="min-w-0 text-[11px] font-semibold text-white/75">
            <span className="font-extrabold text-[#FCA5A5]">Postpone declined</span>
            {req.rejectedBy && ` by ${displayPerson(req.rejectedBy, viewerId)}`}
            {req.rejectionReason && ` — “${req.rejectionReason}”`}
          </div>
          {canManage(req.requestedBy) && (
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => {
                haptics.tick()
                onClear()
              }}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {viewerInPool && options.length > 0 && (
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/50">
            <CalendarClock className="h-3.5 w-3.5" />
            Can&apos;t do it today? Postpone (needs approval)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {options.map((key) => {
              const days = diffDays(chore.scheduledDate, key)
              return (
                <motion.button
                  key={key}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={SPRINGS.snappy}
                  onClick={() => {
                    haptics.pop()
                    onRequest(key)
                  }}
                  className="rounded-2xl bg-white/10 px-3 py-2.5 text-left active:bg-white/18"
                >
                  <div className="text-xs font-extrabold text-white">
                    +{days} day{days > 1 ? 's' : ''}
                  </div>
                  <div className="text-[11px] font-semibold text-white/55">
                    {formatShortDate(key)}
                  </div>
                </motion.button>
              )
            })}
          </div>
        </div>
      )}

      {chore.postponedFrom && options.length === 0 && (
        <div className="text-[11px] font-semibold text-white/50">
          Already postponed the max {maxDays} days from {formatShortDate(chore.postponedFrom)}.
        </div>
      )}
    </div>
  )
}
