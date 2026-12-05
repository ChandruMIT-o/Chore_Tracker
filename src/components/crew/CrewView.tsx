import {
  Bell,
  BellOff,
  BellRing,
  CalendarOff,
  Check,
  ChevronDown,
  Plane,
  Plus,
  Send,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import {
  ALL_THREE,
  FLATMATES,
  addDays,
  displayPerson,
  formatShortDate,
  toDateKey,
} from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { getDueTasksForFlatmate } from '../../hooks/useTaskReminders'
import { cn } from '../../lib/cn'
import { hasVapidKey, registerDevicePushToken } from '../../lib/fcm'
import { haptics } from '../../lib/haptics'
import {
  getActiveDayOff,
  getNotificationSupport,
  previewDayOffImpact,
  triggerNativeNotification,
} from '../../lib/scheduleAdjust'
import type { useChoreStore } from '../../state/useChoreStore'
import type { FlatmateId, ReminderSettings } from '../../types/chores'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'
import { SurfaceCard } from '../ui/SurfaceCard'

type ChoreStore = ReturnType<typeof useChoreStore>

interface CrewViewProps {
  viewerId: FlatmateId
  store: ChoreStore
}

const QUICK_NUDGES = [
  'Dishes waiting in sink',
  'Please approve my log',
  'Your chore is due today',
] as const

const REMINDER_TIMES: { id: ReminderSettings['time']; label: string }[] = [
  { id: '09:00', label: '9 AM' },
  { id: '13:00', label: '1 PM' },
  { id: '19:00', label: '7 PM' },
]

export function CrewView({ viewerId, store }: CrewViewProps) {
  const todayKey = toDateKey(store.today)
  const tomorrowKey = toDateKey(addDays(store.today, 1))

  // Nudge composer state
  const [nudgeTarget, setNudgeTarget] = useState<FlatmateId | null>(null)
  const [nudgeDraft, setNudgeDraft] = useState('')
  const [nudgeTaskTitle, setNudgeTaskTitle] = useState<string | undefined>(undefined)
  const [sentBannerFor, setSentBannerFor] = useState<FlatmateId | null>(null)

  // Day off composer state
  const [dayOffOpen, setDayOffOpen] = useState(false)
  const [offWho, setOffWho] = useState<FlatmateId>(viewerId)
  const [offStart, setOffStart] = useState(todayKey)
  const [offEnd, setOffEnd] = useState(todayKey)
  const [offNote, setOffNote] = useState('')

  // Alerts drawer & native permission state
  const myNotifications = useMemo(
    () => store.notifications.filter((n) => n.to === viewerId),
    [store.notifications, viewerId]
  )
  const unreadCount = myNotifications.filter((n) => !n.read).length
  const [alertsOpen, setAlertsOpen] = useState(unreadCount > 0)
  const [notifPerm, setNotifPerm] = useState(
    () => getNotificationSupport().permission
  )
  const notifSupport = getNotificationSupport()
  const [pushRegistered, setPushRegistered] = useState(false)

  // Auto-register this phone's FCM token whenever permission is already granted
  useEffect(() => {
    if (notifPerm !== 'granted' || !hasVapidKey()) return
    let active = true
    void registerDevicePushToken(viewerId).then((res) => {
      if (active && res.ok) setPushRegistered(true)
    })
    return () => {
      active = false
    }
  }, [viewerId, notifPerm])

  const orderedMates = useMemo(
    () => [viewerId, ...ALL_THREE.filter((id) => id !== viewerId)],
    [viewerId]
  )

  const upcomingDayOffs = useMemo(
    () =>
      store.dayOffs
        .filter((d) => d.endDate >= todayKey)
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [store.dayOffs, todayKey]
  )

  const draftImpacts = useMemo(() => {
    if (!dayOffOpen) return []
    const cleanStart = offStart <= offEnd ? offStart : offEnd
    const cleanEnd = offStart <= offEnd ? offEnd : offStart
    return previewDayOffImpact(
      { flatmateId: offWho, startDate: cleanStart, endDate: cleanEnd, note: offNote },
      store.fixedChores,
      store.dayOffs
    )
  }, [dayOffOpen, offWho, offStart, offEnd, offNote, store.fixedChores, store.dayOffs])

  const requestOsPermission = async () => {
    if (!notifSupport.supported || !notifSupport.secureContext) return
    try {
      const result = await Notification.requestPermission()
      setNotifPerm(result)
      if (result === 'granted') {
        haptics.pop()
        const reg = await registerDevicePushToken(viewerId)
        if (reg.ok) setPushRegistered(true)
        void triggerNativeNotification(
          'FlatSync Alerts Enabled',
          'You will now receive task reminders & flatmate nudges.'
        )
      }
    } catch {
      // ignore
    }
  }

  const handleToggleReminders = async () => {
    haptics.tick()
    const nextEnabled = !store.reminderSettings.enabled
    store.updateReminderSettings({ enabled: nextEnabled })
    if (nextEnabled && notifSupport.supported && notifPerm === 'default') {
      await requestOsPermission()
    }
  }

  const handleSendNudge = (to: FlatmateId, body: string, taskTitle?: string) => {
    const clean = body.trim()
    if (!clean) return
    haptics.pop()
    store.sendNudge(viewerId, to, clean, taskTitle)
    setNudgeDraft('')
    setNudgeTaskTitle(undefined)
    setNudgeTarget(null)
    setSentBannerFor(to)
    window.setTimeout(() => {
      setSentBannerFor((curr) => (curr === to ? null : curr))
    }, 2200)
  }

  const handleLockDayOff = () => {
    haptics.pop()
    store.addDayOff(offWho, offStart, offEnd, offNote)
    setOffNote('')
    setDayOffOpen(false)
  }

  const applyWeekendPreset = () => {
    haptics.tick()
    const dow = store.today.getDay()
    const daysToSat = (6 - dow + 7) % 7
    const sat = addDays(store.today, daysToSat)
    const sun = addDays(sat, 1)
    setOffStart(toDateKey(sat))
    setOffEnd(toDateKey(sun))
  }

  return (
    <div className="space-y-2.5">
      {/* Header Card */}
      <section className="rounded-[32px] glass-card border border-white/95 p-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#111116]">
            Crew
          </h1>
          <p className="text-xs font-semibold text-[#646373]">
            Day offs &amp; instant flatmate pings
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          transition={SPRINGS.snappy}
          onClick={handleToggleReminders}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition-colors',
            store.reminderSettings.enabled
              ? 'bg-[#14141B] text-white'
              : 'bg-[#F0EFF7] text-[#646373]'
          )}
        >
          {store.reminderSettings.enabled ? (
            <Bell className="h-3.5 w-3.5 text-[#B8F34E]" />
          ) : (
            <BellOff className="h-3.5 w-3.5" />
          )}
          <span>{store.reminderSettings.enabled ? 'Alerts On' : 'Muted'}</span>
        </motion.button>
      </section>

      {/* Crew Roster + Anyone-Can-Nudge-Anyone */}
      <SurfaceCard tone="ink" className="p-4 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
            Flatmates
          </span>
          <span className="text-[11px] font-semibold text-white/45">
            Tap Nudge to ping anyone
          </span>
        </div>

        <div className="space-y-2">
          {orderedMates.map((mateId) => {
            const activeOff = getActiveDayOff(mateId, todayKey, store.dayOffs)
            const dueTasks = getDueTasksForFlatmate(mateId, store)
            const isNudging = nudgeTarget === mateId
            const justSent = sentBannerFor === mateId

            return (
              <div
                key={mateId}
                className={cn(
                  'rounded-[24px] transition-colors duration-150',
                  isNudging ? 'bg-white/12' : 'bg-white/[0.06]'
                )}
              >
                <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FlatmateAvatar id={mateId} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-white">
                          {displayPerson(mateId, viewerId)}
                        </span>
                        {activeOff && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FCD34D]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#FCD34D]">
                            <Plane className="h-2.5 w-2.5" />
                            Away
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs font-semibold text-white/55">
                        {activeOff
                          ? `Off until ${formatShortDate(activeOff.endDate)}`
                          : dueTasks.length > 0
                            ? `${dueTasks.length} due: ${dueTasks[0].title}`
                            : 'No tasks due today'}
                      </div>
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    transition={SPRINGS.snappy}
                    onClick={() => {
                      haptics.tick()
                      setNudgeTarget((prev) => (prev === mateId ? null : mateId))
                      setNudgeDraft('')
                      setNudgeTaskTitle(undefined)
                    }}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition-colors',
                      justSent
                        ? 'bg-[#B8F34E] text-[#111116]'
                        : isNudging
                          ? 'bg-white text-[#111116]'
                          : 'bg-white/12 text-white'
                    )}
                  >
                    {justSent ? (
                      <>
                        <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                        <span>Sent</span>
                      </>
                    ) : (
                      <>
                        <BellRing className="h-3.5 w-3.5" />
                        <span>{isNudging ? 'Close' : 'Nudge'}</span>
                      </>
                    )}
                  </motion.button>
                </div>

                {/* Inline Nudge Composer */}
                <AnimatePresence initial={false}>
                  {isNudging && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRINGS.collapse}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-white/10 px-3.5 py-3 space-y-2.5">
                        {/* 1-tap due task chips + quick nudges */}
                        <div className="flex flex-wrap gap-1.5">
                          {dueTasks.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() =>
                                handleSendNudge(
                                  mateId,
                                  `Friendly ping: ${t.title} is due today!`,
                                  t.title
                                )
                              }
                              className="rounded-full bg-[#B8F34E] px-3 py-1.5 text-[11px] font-extrabold text-[#111116] active:scale-95"
                            >
                              Ping: {t.title}
                            </button>
                          ))}
                          {QUICK_NUDGES.map((msg) => (
                            <button
                              key={msg}
                              type="button"
                              onClick={() => {
                                haptics.tick()
                                setNudgeDraft(msg)
                                setNudgeTaskTitle(undefined)
                              }}
                              className={cn(
                                'rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors',
                                nudgeDraft === msg
                                  ? 'bg-white text-[#111116]'
                                  : 'bg-white/10 text-white/75'
                              )}
                            >
                              {msg}
                            </button>
                          ))}
                        </div>

                        {/* Custom message + Send */}
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={80}
                            placeholder={`Message ${displayPerson(mateId, viewerId)}…`}
                            value={nudgeDraft}
                            onChange={(e) => setNudgeDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                handleSendNudge(mateId, nudgeDraft, nudgeTaskTitle)
                              }
                            }}
                            className="min-w-0 flex-1 rounded-2xl bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white placeholder:text-white/40 focus:bg-white/15 focus:outline-none"
                          />
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            transition={SPRINGS.snappy}
                            disabled={nudgeDraft.trim().length === 0}
                            onClick={() =>
                              handleSendNudge(mateId, nudgeDraft, nudgeTaskTitle)
                            }
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#5E5CE6] text-white disabled:opacity-35"
                            aria-label="Send notification"
                          >
                            <Send className="h-4 w-4" />
                          </motion.button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </SurfaceCard>

      {/* Day Offs Card — Lock away dates & auto-adjust chores */}
      <SurfaceCard className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#FFF0E5] text-[#D95B00]">
              <CalendarOff className="h-4 w-4 stroke-[2.4]" />
            </span>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#111116]">
                Day Offs
              </h2>
              <p className="text-[11px] font-semibold text-[#646373]">
                Scheduled chores adjust automatically
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={SPRINGS.snappy}
            onClick={() => {
              haptics.tap()
              setOffWho(viewerId)
              setOffStart(todayKey)
              setOffEnd(todayKey)
              setDayOffOpen((prev) => !prev)
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#14141B] px-3.5 py-2 text-xs font-extrabold text-white"
          >
            {dayOffOpen ? (
              <X className="h-3.5 w-3.5 stroke-[2.6]" />
            ) : (
              <Plus className="h-3.5 w-3.5 stroke-[2.6]" />
            )}
            <span>{dayOffOpen ? 'Close' : 'Lock Off'}</span>
          </motion.button>
        </div>

        {/* Inline Day Off Creator */}
        <AnimatePresence initial={false}>
          {dayOffOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SPRINGS.collapse}
              className="overflow-hidden"
            >
              <div className="rounded-[24px] bg-[#14141B] p-4 text-white space-y-3.5">
                {/* Who */}
                <div className="grid grid-cols-3 gap-1.5">
                  {orderedMates.map((id) => {
                    const mate = FLATMATES[id]
                    const active = offWho === id
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          haptics.tick()
                          setOffWho(id)
                        }}
                        className={cn(
                          'rounded-2xl py-2.5 text-xs font-extrabold transition-all',
                          active
                            ? cn(mate.accentBg, mate.accentText, 'ring-2 ring-white/80')
                            : 'bg-white/10 text-white/60'
                        )}
                      >
                        {displayPerson(id, viewerId)}
                      </button>
                    )
                  })}
                </div>

                {/* Quick date presets */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick()
                      setOffStart(todayKey)
                      setOffEnd(todayKey)
                    }}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-[11px] font-bold',
                      offStart === todayKey && offEnd === todayKey
                        ? 'bg-[#B8F34E] text-[#111116]'
                        : 'bg-white/10 text-white/75'
                    )}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick()
                      setOffStart(tomorrowKey)
                      setOffEnd(tomorrowKey)
                    }}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-[11px] font-bold',
                      offStart === tomorrowKey && offEnd === tomorrowKey
                        ? 'bg-[#B8F34E] text-[#111116]'
                        : 'bg-white/10 text-white/75'
                    )}
                  >
                    Tomorrow
                  </button>
                  <button
                    type="button"
                    onClick={applyWeekendPreset}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white/75 active:bg-white/20"
                  >
                    This Weekend
                  </button>
                </div>

                {/* From -> To inputs */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                      From
                    </span>
                    <input
                      type="date"
                      value={offStart}
                      min={todayKey}
                      onChange={(e) => {
                        setOffStart(e.target.value)
                        if (e.target.value > offEnd) setOffEnd(e.target.value)
                      }}
                      className="w-full rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                      To
                    </span>
                    <input
                      type="date"
                      value={offEnd}
                      min={offStart}
                      onChange={(e) => setOffEnd(e.target.value)}
                      className="w-full rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white focus:outline-none"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  maxLength={36}
                  placeholder="Optional note (e.g. Home visit)"
                  value={offNote}
                  onChange={(e) => setOffNote(e.target.value)}
                  className="w-full rounded-2xl bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white placeholder:text-white/40 focus:outline-none"
                />

                {/* Live Auto-Adjustment Preview */}
                <div className="rounded-2xl bg-white/8 px-3 py-2.5 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#B8F34E]">
                    {draftImpacts.length === 0
                      ? 'No scheduled chores affected'
                      : `${draftImpacts.length} chore${draftImpacts.length === 1 ? '' : 's'} will auto-adjust`}
                  </div>
                  {draftImpacts.map((imp) => (
                    <div
                      key={imp.choreId}
                      className="text-[11px] font-semibold text-white/80"
                    >
                      {imp.choreTitle} →{' '}
                      <span className="font-extrabold text-white">
                        {displayPerson(imp.toAssignee, viewerId)}
                      </span>
                      {imp.toDate !== imp.fromDate && (
                        <span> ({formatShortDate(imp.toDate)})</span>
                      )}
                    </div>
                  ))}
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRINGS.snappy}
                  onClick={handleLockDayOff}
                  className="w-full rounded-2xl bg-[#5E5CE6] py-3 text-sm font-extrabold text-white"
                >
                  Lock Day Off
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active & Upcoming Day Offs */}
        {upcomingDayOffs.length === 0 ? (
          <p className="rounded-[20px] bg-[#F5F4FA] px-4 py-3 text-center text-xs font-semibold text-[#646373]">
            Everyone is in town. Lock a day off anytime to auto-shift chores.
          </p>
        ) : (
          <div className="space-y-1.5">
            {upcomingDayOffs.map((off) => {
              const mate = FLATMATES[off.flatmateId]
              const singleDay = off.startDate === off.endDate
              const canRemove = off.flatmateId === viewerId || viewerId === 'chandru'

              return (
                <div
                  key={off.id}
                  className="flex items-center justify-between gap-2 rounded-[20px] bg-[#F5F4FA] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#111116]">
                      <span
                        style={{ backgroundColor: mate.dotHex }}
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                      />
                      <span>{displayPerson(off.flatmateId, viewerId)}</span>
                      {off.note && (
                        <span className="truncate text-xs font-semibold text-[#646373]">
                          • {off.note}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-semibold text-[#646373]">
                      {singleDay
                        ? formatShortDate(off.startDate)
                        : `${formatShortDate(off.startDate)} → ${formatShortDate(off.endDate)}`}
                    </div>
                  </div>

                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick()
                        store.removeDayOff(off.id)
                      }}
                      className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#646373] active:bg-[#FEE2E2] active:text-[#B91C1C]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </SurfaceCard>

      {/* Alerts & Reminders Collapsible Drawer */}
      <SurfaceCard className="p-0">
        <button
          type="button"
          onClick={() => {
            haptics.tick()
            setAlertsOpen((prev) => !prev)
          }}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#ECEBFF] text-[#5E5CE6]">
              <BellRing className="h-5 w-5 stroke-[2.2]" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-[#111116]">Alerts</span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#B8F34E] px-2 py-0.5 text-[10px] font-extrabold text-[#111116]">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="text-xs font-semibold text-[#646373]">
                Your pings &amp; daily task reminders
              </div>
            </div>
          </div>
          <ChevronDown
            className={cn(
              'h-5 w-5 shrink-0 text-[#646373] transition-transform duration-150',
              alertsOpen && 'rotate-180 text-[#111116]'
            )}
          />
        </button>

        <AnimatePresence initial={false}>
          {alertsOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SPRINGS.collapse}
              className="overflow-hidden"
            >
              <div className="space-y-3 px-4 pb-4">
                {/* Reminder Time + OS Push Setup */}
                <div className="rounded-[20px] bg-[#F5F4FA] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#111116]">
                      Daily Reminder Time
                    </span>
                    <div className="flex gap-1">
                      {REMINDER_TIMES.map((slot) => (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => {
                            haptics.tick()
                            store.updateReminderSettings({ time: slot.id })
                          }}
                          className={cn(
                            'rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-colors',
                            store.reminderSettings.time === slot.id
                              ? 'bg-[#14141B] text-white'
                              : 'bg-white text-[#646373]'
                          )}
                        >
                          {slot.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] font-semibold text-[#646373]">
                      {notifPerm === 'granted'
                        ? pushRegistered
                          ? 'Background phone push active'
                          : hasVapidKey()
                            ? 'Phone notifications enabled'
                            : 'Phone alerts on (add VAPID key for closed-app push)'
                        : notifSupport.supported && notifSupport.secureContext
                          ? 'Enable phone push notifications'
                          : 'In-app mobile banners active'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {notifSupport.supported &&
                        notifSupport.secureContext &&
                        notifPerm !== 'granted' && (
                          <button
                            type="button"
                            onClick={requestOsPermission}
                            className="rounded-full bg-[#5E5CE6] px-3 py-1 text-[11px] font-extrabold text-white"
                          >
                            Allow
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => {
                          haptics.pop()
                          const due = getDueTasksForFlatmate(viewerId, store)
                          store.pushSystemReminder(
                            viewerId,
                            'Task Reminder',
                            due.length > 0
                              ? `${due[0].title} is waiting for you today.`
                              : 'All caught up! Test reminder working.',
                            due[0]?.title
                          )
                        }}
                        className="rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-[#111116]"
                      >
                        Test
                      </button>
                    </div>
                  </div>
                </div>

                {/* Notification Feed */}
                {myNotifications.length === 0 ? (
                  <p className="rounded-2xl bg-[#F5F4FA] p-4 text-center text-xs font-semibold text-[#646373]">
                    No notifications yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex justify-end gap-2 px-1">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tick()
                            store.markAllNotificationsRead(viewerId)
                          }}
                          className="text-[11px] font-extrabold text-[#5E5CE6]"
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick()
                          store.clearNotifications(viewerId)
                        }}
                        className="text-[11px] font-extrabold text-[#646373]"
                      >
                        Clear
                      </button>
                    </div>

                    {myNotifications.slice(0, 12).map((n) => {
                      const sender = n.from === 'system' ? null : FLATMATES[n.from]
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.read) {
                              haptics.tick()
                              store.markNotificationRead(n.id)
                            }
                          }}
                          className={cn(
                            'flex w-full items-start justify-between gap-3 rounded-[20px] px-3.5 py-2.5 text-left transition-colors',
                            n.read ? 'bg-[#F5F4FA]/70' : 'bg-[#ECEBFF]'
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#111116]">
                              <span
                                style={sender ? { backgroundColor: sender.dotHex } : undefined}
                                className="h-2 w-2 shrink-0 rounded-full bg-[#5E5CE6]"
                              />
                              <span>
                                {sender ? `${sender.name} nudged you` : n.title}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs font-semibold text-[#4B4968]">
                              {n.body}
                            </div>
                          </div>
                          {!n.read && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#5E5CE6]" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </SurfaceCard>
    </div>
  )
}
