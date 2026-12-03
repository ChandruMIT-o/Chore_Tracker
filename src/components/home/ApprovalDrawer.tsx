import { Check, Clock3, MessageSquareWarning, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { FLATMATES, displayPerson, formatDuration } from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { FlatmateId, PendingApprovalItem } from '../../types/chores'

interface ApprovalDrawerProps {
  viewerId: FlatmateId
  items: PendingApprovalItem[]
  onClose: () => void
}

export function ApprovalDrawer({ viewerId, items, onClose }: ApprovalDrawerProps) {
  const [rejectingKey, setRejectingKey] = useState<string | null>(null)
  const [reasonDraft, setReasonDraft] = useState<string>('')

  const reasonValid = reasonDraft.trim().length >= 3

  // Items this viewer is allowed to approve right now
  const actionableForMe = items.filter((item) =>
    item.eligibleApprovers.includes(viewerId)
  )
  // Viewer's own logs waiting on peer approval
  const myPendingLogs = items.filter((item) => item.record.doneBy === viewerId)

  return (
    <div className="space-y-4">
      {/* Drawer Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#B8F34E] text-[#111116]">
            <ShieldCheck className="h-5 w-5 stroke-[2.4]" />
          </div>
          <div>
            <h3 className="font-display text-xl font-extrabold tracking-tight text-white">
              Approvals
            </h3>
            <p className="text-xs font-medium text-white/60">
              {actionableForMe.length > 0
                ? `${actionableForMe.length} waiting for your review`
                : 'Peer verification queue'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.tick()
            onClose()
          }}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/80 active:scale-90"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-[58vh] space-y-4 overflow-y-auto no-scrollbar pr-0.5">
        {/* 1. Tasks Waiting on Viewer ("Me") to Approve */}
        {actionableForMe.length > 0 ? (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#B8F34E]">
              Needs Your Approval ({actionableForMe.length})
            </div>

            {actionableForMe.map((item) => {
              const mate = FLATMATES[item.record.doneBy]
              const isRejecting = rejectingKey === item.key

              return (
                <div
                  key={item.key}
                  className="rounded-[24px] bg-white/8 p-4 border border-white/10 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                          {item.zoneLabel}
                        </span>
                        <span className="text-[11px] text-white/40">• {item.dateKey}</span>
                      </div>
                      <div className="mt-0.5 text-base font-extrabold text-white">
                        {item.taskTitle}
                      </div>
                    </div>

                    <span
                      className={cn(
                        'shrink-0 rounded-full px-3 py-1 text-xs font-extrabold',
                        mate.accentBg,
                        mate.accentText
                      )}
                    >
                      {displayPerson(item.record.doneBy, viewerId)} •{' '}
                      {formatDuration(item.record.minutes)}
                    </span>
                  </div>

                  {!isRejecting ? (
                    <div className="grid grid-cols-2 gap-2">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        transition={SPRINGS.snappy}
                        onClick={() => {
                          haptics.pop()
                          item.onApprove(viewerId)
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#22C55E] py-3 text-xs font-extrabold text-white shadow-xs"
                      >
                        <Check className="h-4 w-4 stroke-[2.8]" />
                        <span>Approve &amp; Lock</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        transition={SPRINGS.snappy}
                        onClick={() => {
                          haptics.tick()
                          setRejectingKey(item.key)
                          setReasonDraft('')
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white/12 py-3 text-xs font-extrabold text-white"
                      >
                        <MessageSquareWarning className="h-4 w-4" />
                        <span>Not Approved</span>
                      </motion.button>
                    </div>
                  ) : (
                    <AnimatePresence initial={false}>
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={SPRINGS.collapse}
                        className="space-y-2 pt-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          placeholder="Write valid reason (required)..."
                          value={reasonDraft}
                          onChange={(e) => setReasonDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && reasonValid) {
                              haptics.pop()
                              item.onReject(viewerId, reasonDraft.trim())
                              setRejectingKey(null)
                              setReasonDraft('')
                            }
                          }}
                          className="w-full rounded-2xl bg-black/40 border border-white/20 px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#EF4444]"
                        />

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick()
                              setRejectingKey(null)
                              setReasonDraft('')
                            }}
                            className="rounded-xl px-3 py-2 text-xs font-bold text-white/65"
                          >
                            Cancel
                          </button>

                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            disabled={!reasonValid}
                            onClick={() => {
                              if (!reasonValid) return
                              haptics.pop()
                              item.onReject(viewerId, reasonDraft.trim())
                              setRejectingKey(null)
                              setReasonDraft('')
                            }}
                            className={cn(
                              'rounded-xl px-4 py-2 text-xs font-extrabold transition-colors',
                              reasonValid
                                ? 'bg-[#EF4444] text-white'
                                : 'bg-white/10 text-white/30'
                            )}
                          >
                            Reject with Reason
                          </motion.button>
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-3xl bg-white/6 px-5 py-6 text-center">
            <p className="font-display text-base font-bold text-white">
              Nothing waiting on you to approve
            </p>
            <p className="mt-1 text-xs text-white/55">
              Roommate logs assigned to your shared zones appear here.
            </p>
          </div>
        )}

        {/* 2. Viewer's Own Pending Logs Awaiting Roommates */}
        {myPendingLogs.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/45">
              Your Logs Awaiting Peer Approval ({myPendingLogs.length})
            </div>

            {myPendingLogs.map((item) => {
              const approverNames = item.eligibleApprovers
                .map((id) => FLATMATES[id].name)
                .join(' or ')

              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-3 border border-white/8"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      {item.taskTitle} ({formatDuration(item.record.minutes)})
                    </div>
                    <div className="mt-0.5 text-[11px] text-white/50">
                      {item.zoneLabel} • Waiting on {approverNames}
                    </div>
                  </div>
                  <Clock3 className="h-4 w-4 shrink-0 text-[#FCD34D]" />
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
