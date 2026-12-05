import { BellRing, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { FLATMATES } from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { haptics } from '../../lib/haptics'
import { triggerNativeNotification } from '../../lib/scheduleAdjust'
import { playNotificationChime } from '../../lib/sound'
import type { AppNotification } from '../../types/chores'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'

interface NotificationBannerProps {
  notification: AppNotification | null
  onDismiss: (id: string) => void
  onOpenCrew: () => void
}

export function NotificationBanner({
  notification,
  onDismiss,
  onOpenCrew,
}: NotificationBannerProps) {
  const firedIdsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!notification) return
    if (firedIdsRef.current.has(notification.id)) return
    firedIdsRef.current.add(notification.id)

    haptics.pop()
    playNotificationChime()
    const senderName =
      notification.from === 'system'
        ? 'FlatSync'
        : FLATMATES[notification.from].name
    void triggerNativeNotification(
      notification.from === 'system'
        ? notification.title
        : `${senderName} nudged you`,
      notification.body,
      notification.id
    )
  }, [notification])

  const sender =
    notification && notification.from !== 'system'
      ? FLATMATES[notification.from]
      : null

  return (
    <div className="pointer-events-none fixed sm:absolute inset-x-0 top-0 z-50 mx-auto max-w-md px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <AnimatePresence>
        {notification && (
          <motion.div
            key={notification.id}
            initial={{ opacity: 0, y: -24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.96 }}
            transition={SPRINGS.snappy}
            className="pointer-events-auto flex items-center gap-3 rounded-[26px] bg-[#14141B]/95 px-4 py-3.5 text-white shadow-2xl border border-white/15 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => {
                haptics.tick()
                onDismiss(notification.id)
                onOpenCrew()
              }}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              {sender && notification && notification.from !== 'system' ? (
                <FlatmateAvatar id={notification.from} size="sm" />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#B8F34E] text-[#111116]">
                  <BellRing className="h-4 w-4 stroke-[2.5]" />
                </span>
              )}

              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-extrabold text-[#B8F34E]">
                  {sender ? `${sender.name} nudged you` : notification.title}
                </div>
                <div className="truncate text-sm font-bold text-white/95">
                  {notification.body}
                </div>
              </div>
            </button>

            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => {
                haptics.tick()
                onDismiss(notification.id)
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/75 active:scale-90"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
