import { BellOff, BellRing, RefreshCw, ShieldAlert, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { SPRINGS } from '../../design-system/tokens'
import { haptics } from '../../lib/haptics'

export type NotificationPromptReason =
  | 'os-default'
  | 'os-denied'
  | 'in-app-muted'
  | 'ios-install'
  | 'insecure-context'

interface NotificationPromptModalProps {
  open: boolean
  reason: NotificationPromptReason | null
  requesting: boolean
  onEnable: () => void
  onRefresh: () => void
  onDismiss: () => void
}

export function NotificationPromptModal({
  open,
  reason,
  requesting,
  onEnable,
  onRefresh,
  onDismiss,
}: NotificationPromptModalProps) {
  const isDenied = reason === 'os-denied'
  const isMuted = reason === 'in-app-muted'
  const isIosInstall = reason === 'ios-install'
  const isInsecure = reason === 'insecure-context'

  const title = isMuted
    ? 'Notifications Are Muted'
    : isDenied
      ? 'Notifications Are Blocked'
      : isIosInstall
        ? 'Install App for Push Alerts'
        : isInsecure
          ? 'Open via HTTPS for Alerts'
          : 'Turn On Push Alerts'

  const description = isMuted
    ? 'Your in-app alerts are turned off. Enable them so flatmate nudges and chore reminders reach you right away.'
    : isDenied
      ? 'FlatSync cannot deliver nudges while notifications are blocked in your browser or phone settings.'
      : isIosInstall
        ? 'On iPhone/iPad, tap Share → Add to Home Screen, then open FlatSync from your Home Screen to enable push nudges.'
        : isInsecure
          ? 'Background push notifications require the live HTTPS app (flatsync-csm.web.app).'
          : 'Allow notifications so flatmate nudges and daily chore pings reach your phone even when FlatSync is closed.'

  return (
    <AnimatePresence>
      {open && reason && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notif-modal-title"
          className="fixed sm:absolute inset-0 z-50 flex items-end sm:items-center justify-center p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => {
              haptics.tick()
              onDismiss()
            }}
            className="absolute inset-0 bg-[#111116]/55 backdrop-blur-xs"
          />

          {/* Obsidian Modal Card */}
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 22, scale: 0.96 }}
            transition={SPRINGS.snappy}
            className="relative z-10 w-full max-w-[360px] rounded-[34px] bg-[#14141B] p-6 text-white shadow-2xl border border-white/12 will-change-transform"
          >
            <button
              type="button"
              aria-label="Close notification prompt"
              onClick={() => {
                haptics.tick()
                onDismiss()
              }}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/70 active:scale-90"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Brand Logo + Alert Status Badge */}
            <div className="mb-4 flex items-center gap-3">
              <div className="relative flex h-13 w-13 items-center justify-center rounded-[20px] bg-[#B8F34E] shadow-lg shadow-[#B8F34E]/20">
                <img
                  src="/logo.svg"
                  alt="FlatSync"
                  className="h-7 w-7 object-contain"
                />
                <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#14141B] ring-2 ring-[#14141B]">
                  {isDenied || isMuted ? (
                    <BellOff className="h-3.5 w-3.5 text-[#FCD34D]" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5 text-[#B8F34E]" />
                  )}
                </span>
              </div>
              <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#B8F34E]">
                {isDenied ? 'Action Needed' : 'Alerts Off'}
              </span>
            </div>

            <h2
              id="notif-modal-title"
              className="font-display text-2xl font-extrabold tracking-tight text-white"
            >
              {title}
            </h2>
            <p className="mt-2 text-xs font-semibold leading-relaxed text-white/70">
              {description}
            </p>

            {isDenied && (
              <div className="mt-4 rounded-2xl bg-white/[0.07] border border-white/10 p-3.5 space-y-1.5 text-[11px] font-semibold text-white/80">
                <div className="flex items-center gap-1.5 font-extrabold text-[#FCD34D]">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>How to re-enable</span>
                </div>
                <p>
                  1. Tap the lock / settings icon in your browser bar (or Phone Settings → Apps → FlatSync).
                </p>
                <p>
                  2. Open <span className="font-extrabold text-white">Notifications</span> and switch it to <span className="font-extrabold text-[#B8F34E]">Allow</span>.
                </p>
              </div>
            )}

            <div className="mt-5 space-y-2">
              {isDenied ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRINGS.snappy}
                  onClick={() => {
                    haptics.pop()
                    onRefresh()
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#B8F34E] py-3.5 text-sm font-extrabold text-[#111116] shadow-md"
                >
                  <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                  <span>I&apos;ve Enabled It</span>
                </motion.button>
              ) : isIosInstall || isInsecure ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRINGS.snappy}
                  onClick={() => {
                    haptics.tick()
                    onDismiss()
                  }}
                  className="w-full rounded-full bg-[#B8F34E] py-3.5 text-sm font-extrabold text-[#111116]"
                >
                  Got It
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  disabled={requesting}
                  whileTap={{ scale: 0.96 }}
                  transition={SPRINGS.snappy}
                  onClick={() => {
                    haptics.pop()
                    onEnable()
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#B8F34E] py-3.5 text-sm font-extrabold text-[#111116] shadow-md disabled:opacity-60"
                >
                  <BellRing className="h-4 w-4 stroke-[2.6]" />
                  <span>
                    {requesting
                      ? 'Enabling…'
                      : isMuted
                        ? 'Turn Alerts On'
                        : 'Enable Notifications'}
                  </span>
                </motion.button>
              )}

              {!isIosInstall && !isInsecure && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick()
                    onDismiss()
                  }}
                  className="w-full rounded-full py-2.5 text-xs font-bold text-white/55 active:text-white"
                >
                  Not now
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
