import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FLATMATES, toDateKey } from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import { APP_VERSION } from '../../lib/version'
import type { SyncStatus } from '../../state/useChoreStore'
import type { FlatmateId } from '../../types/chores'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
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
const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

interface DateStripHeaderProps {
  selectedDate: Date
  today: Date
  onSelectDate: (date: Date) => void
  viewerId: FlatmateId
  syncStatus?: SyncStatus
  syncError?: string | null
}

export function DateStripHeader({
  selectedDate,
  today,
  onSelectDate,
  viewerId,
  syncStatus = 'connecting',
  syncError,
}: DateStripHeaderProps) {
  const [monthPickerOpen, setMonthPickerOpen] = useState(false)
  const [showSyncInfo, setShowSyncInfo] = useState(false)
  const [pickerYear, setPickerYear] = useState(selectedDate.getFullYear())
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const prevMonthRef = useRef<string>('')

  const viewYear = selectedDate.getFullYear()
  const viewMonth = selectedDate.getMonth()
  const selectedKey = toDateKey(selectedDate)
  const todayKey = toDateKey(today)
  const isTodaySelected = selectedKey === todayKey
  const viewer = FLATMATES[viewerId]

  const monthDays = useMemo(() => {
    const count = new Date(viewYear, viewMonth + 1, 0).getDate()
    return Array.from({ length: count }, (_, idx) => {
      const dateObj = new Date(viewYear, viewMonth, idx + 1)
      return {
        date: dateObj,
        dayNumber: idx + 1,
        weekday: WEEKDAYS[dateObj.getDay()],
        key: toDateKey(dateObj),
      }
    })
  }, [viewYear, viewMonth])

  // Center pill immediately on first mount / month switch; nearest-nudge on single day tap
  useEffect(() => {
    const node = itemRefs.current[selectedKey]
    if (!node) return
    const monthTag = `${viewYear}-${viewMonth}`
    const monthChanged = prevMonthRef.current !== monthTag
    prevMonthRef.current = monthTag

    node.scrollIntoView({
      behavior: monthChanged ? 'smooth' : 'auto',
      inline: monthChanged ? 'center' : 'nearest',
      block: 'nearest',
    })
  }, [selectedKey, viewMonth, viewYear])

  const handleSelectMonth = (monthIndex: number) => {
    haptics.tap()
    const maxDayInTarget = new Date(pickerYear, monthIndex + 1, 0).getDate()
    if (pickerYear === today.getFullYear() && monthIndex === today.getMonth()) {
      onSelectDate(new Date(today))
    } else {
      const targetDay = Math.min(selectedDate.getDate(), maxDayInTarget)
      onSelectDate(new Date(pickerYear, monthIndex, targetDay))
    }
    setMonthPickerOpen(false)
  }

  return (
    <section className="relative z-30 rounded-[32px] glass-card border border-white/95 pt-4 pb-3.5">
      {/* Top Row: Month Title (Left) + Viewer Identity & Calendar Month Buttons (Right) */}
      <div className="mb-3 flex items-center justify-between gap-2 px-4">
        <div className="min-w-0 flex items-center gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
              <span>
                {isTodaySelected
                  ? 'Today'
                  : `${WEEKDAYS[selectedDate.getDay()]}, ${selectedDate.getDate()}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (syncStatus === 'offline' || syncError) {
                    haptics.tick()
                    setShowSyncInfo((prev) => !prev)
                  }
                }}
                title={syncError ?? (syncStatus === 'synced' ? 'Live synced' : syncStatus)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold normal-case tracking-normal',
                  syncStatus === 'synced'
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : syncStatus === 'offline'
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-[#ECEBFF] text-[#4946D6]'
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    syncStatus === 'synced'
                      ? 'bg-[#16A34A]'
                      : syncStatus === 'offline'
                        ? 'bg-[#DC2626]'
                        : 'bg-[#5E5CE6] animate-pulse'
                  )}
                />
                {syncStatus === 'synced'
                  ? 'Live'
                  : syncStatus === 'offline'
                    ? 'Offline'
                    : 'Syncing'}
              </button>
              <span className="text-[9px] font-bold normal-case tracking-normal text-[#646373]/70">
                {APP_VERSION}
              </span>
            </div>
            <h1 className="font-display truncate text-xl font-extrabold tracking-tight text-[#111116]">
              {MONTHS_FULL[viewMonth]} {viewYear}
            </h1>
          </div>

          {!isTodaySelected && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={SPRINGS.snappy}
              onClick={() => {
                haptics.tap()
                setPickerYear(today.getFullYear())
                onSelectDate(new Date(today))
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ECEBFF] px-2.5 py-1.5 text-xs font-extrabold text-[#4946D6]"
            >
              <RotateCcw className="h-3 w-3 stroke-[2.5]" />
              <span>Today</span>
            </motion.button>
          )}
        </div>

        {/* Right Controls: Signed-in Profile Chip (read-only) + Calendar Month Selector */}
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex h-11 items-center gap-2 rounded-2xl bg-[#F5F4FA] pl-2 pr-3 text-xs font-extrabold text-[#111116]">
            <FlatmateAvatar id={viewerId} size="xs" />
            <span>{viewer.name}</span>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            transition={SPRINGS.snappy}
            onClick={() => {
              haptics.tap()
              setPickerYear(viewYear)
              setMonthPickerOpen((prev) => !prev)
            }}
            aria-label="Select Month"
            className={cn(
              'flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-extrabold transition-colors border',
              monthPickerOpen
                ? 'bg-[#14141B] text-white border-[#14141B]'
                : 'bg-[#ECEBFF] text-[#111116] border-white'
            )}
          >
            <Calendar className="h-4 w-4 stroke-[2.4]" />
            <span>{MONTHS_SHORT[viewMonth]}</span>
          </motion.button>
        </div>
      </div>

      {/* Tappable Sync Error Detail (mobile diagnostic) */}
      {showSyncInfo && syncError && (
        <div className="mx-4 mb-2.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[11px] font-bold text-[#B91C1C]">
          Sync error: {syncError}
        </div>
      )}

      {/* Horizontal Swipeable Date Capsules (matching context\image copy 2.png) */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar px-3.5 py-0.5 snap-x snap-mandatory touch-pan-x">
        {monthDays.map((item) => {
          const isSelected = item.key === selectedKey
          const isToday = item.key === todayKey

          return (
            <motion.button
              key={item.key}
              ref={(el) => {
                itemRefs.current[item.key] = el
              }}
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={SPRINGS.snappy}
              onClick={() => {
                haptics.tick()
                onSelectDate(item.date)
              }}
              className={cn(
                'snap-center flex shrink-0 flex-col items-center justify-between rounded-full px-2 pt-2.5 pb-2 min-w-[54px] h-[84px] transition-colors duration-100',
                isSelected ? 'bg-[#E2E0FF]' : 'bg-[#EEF0FB]/90'
              )}
            >
              <span
                className={cn(
                  'text-xs font-bold tracking-tight',
                  isSelected ? 'text-[#111116]' : 'text-[#3A3952]/80'
                )}
              >
                {item.weekday}
              </span>

              <span
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold tabular-nums transition-transform duration-100',
                  isSelected
                    ? 'bg-[#14141B] text-white scale-105 shadow-md shadow-black/20'
                    : isToday
                      ? 'bg-white text-[#5E5CE6] ring-2 ring-[#5E5CE6]/45'
                      : 'bg-white text-[#25243B]'
                )}
              >
                {item.dayNumber}
              </span>
            </motion.button>
          )
        })}
      </div>

      {/* Snappy Month Calendar Popover */}
      <AnimatePresence>
        {monthPickerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.1 }}
              onClick={() => setMonthPickerOpen(false)}
              className="fixed inset-0 z-30 bg-[#111116]/20"
            />
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.97 }}
              transition={SPRINGS.collapse}
              className="absolute inset-x-2 top-[calc(100%+6px)] z-40 rounded-[28px] bg-[#14141B] p-5 text-white shadow-2xl border border-white/12 will-change-transform"
            >
              {/* Year Stepper */}
              <div className="mb-3.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick()
                    setPickerYear((y) => y - 1)
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 active:scale-90"
                  aria-label="Previous year"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="font-display text-lg font-extrabold tracking-tight">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tick()
                    setPickerYear((y) => y + 1)
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 active:scale-90"
                  aria-label="Next year"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              {/* 12-Month Grid */}
              <div className="grid grid-cols-4 gap-2">
                {MONTHS_SHORT.map((label, idx) => {
                  const isActiveMonth = idx === viewMonth && pickerYear === viewYear
                  const isRealCurrentMonth =
                    idx === today.getMonth() && pickerYear === today.getFullYear()

                  return (
                    <motion.button
                      key={label}
                      type="button"
                      whileTap={{ scale: 0.93 }}
                      transition={SPRINGS.snappy}
                      onClick={() => handleSelectMonth(idx)}
                      className={cn(
                        'rounded-2xl py-3 text-sm font-extrabold transition-colors',
                        isActiveMonth
                          ? 'bg-white text-[#111116] shadow-sm'
                          : isRealCurrentMonth
                            ? 'bg-[#5E5CE6]/35 text-white ring-1 ring-[#5E5CE6]'
                            : 'bg-white/8 text-white/80'
                      )}
                    >
                      {label}
                    </motion.button>
                  )
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </section>
  )
}
