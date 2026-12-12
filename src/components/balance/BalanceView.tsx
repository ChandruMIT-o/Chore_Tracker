import {
  ChevronDown,
  Clock,
  History,
  Layers,
  SlidersHorizontal,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import {
  FLATMATES,
  displayPerson,
  formatDuration,
  formatShortDate,
} from '../../data/initialChores'
import {
  computeBalanceSummary,
  formatPts,
  type BalanceWindow,
  type BalanceZone,
} from '../../data/scoringConfig'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { useChoreStore } from '../../state/useChoreStore'
import type { FlatmateId } from '../../types/chores'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'
import { SegmentedPill } from '../ui/SegmentedPill'
import { SurfaceCard } from '../ui/SurfaceCard'

type ChoreStore = ReturnType<typeof useChoreStore>

interface BalanceViewProps {
  viewerId: FlatmateId
  store: ChoreStore
  onOpenSettings: () => void
}

const WINDOW_OPTIONS: { id: BalanceWindow; label: string }[] = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
]

const ZONE_SHORT: Record<BalanceZone, string> = {
  kitchen: 'Kitchen',
  hall: 'Hall',
  bathroom: 'Bath',
  garbage: 'Bins',
  adhoc: 'Adhoc',
}

function statusPill(net: number, pct: number): { label: string; tone: string } {
  if (pct >= 105) {
    return { label: `+${formatPts(net)} pts ahead`, tone: 'bg-[#B8F34E] text-[#111116]' }
  }
  if (pct >= 92) {
    return { label: 'On fair share', tone: 'bg-white/14 text-white' }
  }
  return {
    label: `${formatPts(Math.abs(net))} pts behind`,
    tone: 'bg-[#FCA5A5]/20 text-[#FCA5A5]',
  }
}

export function BalanceView({ viewerId, store, onOpenSettings }: BalanceViewProps) {
  const [windowRange, setWindowRange] = useState<BalanceWindow>('30d')
  const [expandedMate, setExpandedMate] = useState<FlatmateId | null>(null)
  const [openDrawer, setOpenDrawer] = useState<'pools' | 'history' | null>(null)

  const summary = useMemo(
    () =>
      computeBalanceSummary({
        kitchenByDate: store.kitchenByDate,
        fixedChores: store.fixedChores,
        adhocTasks: store.adhocTasks,
        dayOffs: store.dayOffs,
        config: store.scoringConfig,
        window: windowRange,
        today: store.today,
      }),
    [
      store.kitchenByDate,
      store.fixedChores,
      store.adhocTasks,
      store.dayOffs,
      store.scoringConfig,
      windowRange,
      store.today,
    ]
  )

  const myStats = summary.stats[viewerId]
  const hasData = summary.totalApprovedPoints > 0
  const myStatus = statusPill(myStats.net, myStats.fairnessPct)

  // 0%–150% scale so 100% fair-share target sits cleanly at 66.7%
  const BAR_MAX = 150
  const TARGET_LEFT = `${(100 / BAR_MAX) * 100}%`

  const toggleDrawer = (which: 'pools' | 'history') => {
    haptics.tick()
    setOpenDrawer((prev) => (prev === which ? null : which))
  }

  return (
    <div className="space-y-2.5">
      {/* Compact Header + Window Switcher */}
      <section className="rounded-[32px] glass-card border border-white/95 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#111116]">
            Balance
          </h1>

          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            transition={SPRINGS.snappy}
            onClick={() => {
              haptics.tap()
              onOpenSettings()
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#14141B] px-3.5 py-2 text-xs font-extrabold text-white"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#B8F34E]" />
            <span>{viewerId === 'chandru' ? 'Rules' : 'Scoring'}</span>
          </motion.button>
        </div>

        <SegmentedPill
          options={WINDOW_OPTIONS}
          value={windowRange}
          onChange={setWindowRange}
          layoutGroupId="balance-window"
        />
      </section>

      {/* Hero Obsidian Card: Your Score + Interactive Crew Bars */}
      <SurfaceCard tone="ink" className="p-5 space-y-5">
        {/* Personalized Headline */}
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/45">
              Your Fair Share
            </div>
            <div className="mt-1 flex items-center gap-2.5">
              <span className="font-display text-4xl font-extrabold tabular-nums text-white">
                {hasData ? `${myStats.fairnessPct}%` : '—'}
              </span>
              {hasData && (
                <span
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-extrabold tabular-nums',
                    myStatus.tone
                  )}
                >
                  {myStatus.label}
                </span>
              )}
            </div>
            {hasData && (
              <p className="mt-1 text-xs font-semibold text-white/55 tabular-nums">
                Contributed{' '}
                <span className="font-extrabold text-white">{formatPts(myStats.earned)} pts</span>
                {' '}vs Expected{' '}
                <span className="font-extrabold text-white/85">{formatPts(myStats.expected)} pts</span>
              </p>
            )}
          </div>

          {summary.totalPendingPoints > 0 && (
            <span className="rounded-full bg-[#FCD34D]/15 px-2.5 py-1 text-[11px] font-extrabold text-[#FCD34D] tabular-nums">
              +{formatPts(summary.totalPendingPoints)} pending
            </span>
          )}
        </div>

        {/* Crew Bars — tap any flatmate for details */}
        {!hasData ? (
          <div className="rounded-[22px] bg-white/6 p-5 text-center space-y-1">
            <Clock className="mx-auto h-5 w-5 text-white/40" />
            <p className="text-sm font-extrabold text-white/90">No approved chores yet</p>
            <p className="text-xs font-semibold text-white/50">
              Approve logged chores to see normalized scores.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
              <span>Tap a flatmate for breakdown</span>
              <span>100% = Fair</span>
            </div>

            {summary.ranked.map((row) => {
              const mate = FLATMATES[row.id]
              const isOpen = expandedMate === row.id
              const clamped = Math.min(BAR_MAX, Math.max(4, row.fairnessPct))
              const widthPct = `${(clamped / BAR_MAX) * 100}%`
              const activeZones = (Object.entries(row.byZone) as [BalanceZone, number][]).filter(
                ([, pts]) => pts > 0
              )

              return (
                <div
                  key={row.id}
                  className={cn(
                    'rounded-[22px] transition-colors duration-150',
                    isOpen ? 'bg-white/10' : 'bg-white/[0.04]'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick()
                      setExpandedMate((prev) => (prev === row.id ? null : row.id))
                    }}
                    className="w-full px-3.5 py-3 text-left space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2 font-extrabold text-white min-w-0">
                        <FlatmateAvatar id={row.id} size="xs" />
                        <span className="truncate">{displayPerson(row.id, viewerId)}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-bold tabular-nums text-white/60">
                          <span className="text-white">{formatPts(row.earned)}</span>
                          {' / '}
                          {formatPts(row.expected)} pts
                        </span>
                        <span className="w-10 text-right font-extrabold tabular-nums text-white">
                          {row.fairnessPct}%
                        </span>
                        <ChevronDown
                          className={cn(
                            'h-4 w-4 text-white/45 transition-transform duration-150',
                            isOpen && 'rotate-180 text-white'
                          )}
                        />
                      </div>
                    </div>

                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        style={{ left: TARGET_LEFT }}
                        className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-white/50"
                      />
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: widthPct }}
                        transition={SPRINGS.liquid}
                        style={{ backgroundColor: mate.dotHex }}
                        className="h-full rounded-full"
                      />
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={SPRINGS.collapse}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-white/10 px-3.5 py-3 space-y-2.5">
                          <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="rounded-xl bg-white/6 py-2">
                              <div className="text-[10px] font-bold text-white/45">Earned</div>
                              <div className="text-xs font-extrabold tabular-nums text-white">
                                {formatPts(row.earned)}
                              </div>
                            </div>
                            <div className="rounded-xl bg-white/6 py-2">
                              <div className="text-[10px] font-bold text-white/45">Expected</div>
                              <div className="text-xs font-extrabold tabular-nums text-white">
                                {formatPts(row.expected)}
                              </div>
                            </div>
                            <div className="rounded-xl bg-white/6 py-2">
                              <div className="text-[10px] font-bold text-white/45">Logged</div>
                              <div className="text-xs font-extrabold tabular-nums text-white">
                                {formatDuration(row.approvedMinutes)}
                              </div>
                            </div>
                          </div>

                          {activeZones.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {activeZones.map(([zone, pts]) => (
                                <span
                                  key={zone}
                                  className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/80 tabular-nums"
                                >
                                  {ZONE_SHORT[zone]} {formatPts(pts)}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        )}
      </SurfaceCard>

      {/* Progressive Disclosure 1: Pools (Collapsed by default) */}
      <SurfaceCard className="p-0">
        <button
          type="button"
          onClick={() => toggleDrawer('pools')}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#ECEBFF] text-[#5E5CE6]">
              <Layers className="h-5 w-5 stroke-[2.2]" />
            </span>
            <div className="min-w-0">
              <div className="text-base font-extrabold text-[#111116]">Pools</div>
              <div className="text-xs font-semibold text-[#646373]">
                Shared (All 3) &amp; Bathroom (Chandru + Mandar)
              </div>
            </div>
          </div>
          <ChevronDown
            className={cn(
              'h-5 w-5 shrink-0 text-[#646373] transition-transform duration-150',
              openDrawer === 'pools' && 'rotate-180 text-[#111116]'
            )}
          />
        </button>

        <AnimatePresence initial={false}>
          {openDrawer === 'pools' && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SPRINGS.collapse}
              className="overflow-hidden"
            >
              <div className="space-y-2.5 px-4 pb-4">
                {summary.pools.map((pool) => (
                  <div
                    key={pool.id}
                    className="rounded-[22px] bg-[#F5F4FA] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-[#111116]">{pool.label}</span>
                      <span className="text-xs font-extrabold tabular-nums text-[#646373]">
                        {formatPts(pool.totalPoints)} pts
                      </span>
                    </div>

                    <div
                      className={cn(
                        'grid gap-1.5',
                        pool.members.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                      )}
                    >
                      {pool.members.map((memberId) => {
                        const earned = pool.earnedByMember[memberId] ?? 0
                        const expected = pool.expectedByMember[memberId] ?? 0
                        const hasActivity = earned > 0 || expected > 0
                        const pct =
                          expected > 0
                            ? Math.round((earned / expected) * 100)
                            : earned > 0
                              ? Math.round(100 + earned)
                              : 0
                        const mate = FLATMATES[memberId]

                        return (
                          <div
                            key={memberId}
                            className="rounded-2xl bg-white px-2.5 py-2 text-center"
                          >
                            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold text-[#111116]">
                              <span
                                style={{ backgroundColor: mate.dotHex }}
                                className="h-2 w-2 rounded-full"
                              />
                              <span>{displayPerson(memberId, viewerId)}</span>
                            </div>
                            <div className="mt-0.5 text-sm font-extrabold tabular-nums text-[#111116]">
                              {pool.totalPoints > 0 && hasActivity ? `${pct}%` : '—'}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </SurfaceCard>

      {/* Progressive Disclosure 2: Score History (Collapsed by default) */}
      <SurfaceCard className="p-0">
        <button
          type="button"
          onClick={() => toggleDrawer('history')}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8F8EC] text-[#15803D]">
              <History className="h-5 w-5 stroke-[2.2]" />
            </span>
            <div className="min-w-0">
              <div className="text-base font-extrabold text-[#111116]">Score History</div>
              <div className="text-xs font-semibold text-[#646373]">
                {summary.recentActivity.length === 0
                  ? 'No approved entries in this period'
                  : `${summary.recentActivity.length} approved • ${formatPts(summary.totalApprovedPoints)} pts`}
              </div>
            </div>
          </div>
          <ChevronDown
            className={cn(
              'h-5 w-5 shrink-0 text-[#646373] transition-transform duration-150',
              openDrawer === 'history' && 'rotate-180 text-[#111116]'
            )}
          />
        </button>

        <AnimatePresence initial={false}>
          {openDrawer === 'history' && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SPRINGS.collapse}
              className="overflow-hidden"
            >
              <div className="space-y-2 px-4 pb-4">
                {summary.recentActivity.length === 0 ? (
                  <p className="rounded-2xl bg-[#F5F4FA] p-4 text-center text-xs font-semibold text-[#646373]">
                    Approved tasks will show up here with their score math.
                  </p>
                ) : (
                  summary.recentActivity.slice(0, 15).map((item) => {
                    const mate = FLATMATES[item.doneBy]
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-[20px] bg-[#F5F4FA] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              style={{ backgroundColor: mate.dotHex }}
                              className="h-2 w-2 shrink-0 rounded-full"
                            />
                            <span className="truncate text-sm font-extrabold text-[#111116]">
                              {item.taskTitle}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] font-semibold text-[#646373]">
                            {displayPerson(item.doneBy, viewerId)} • {formatShortDate(item.dateKey)} •{' '}
                            {formatDuration(item.minutes)}
                          </div>
                          <div className="text-[10px] font-bold text-[#4946D6]">
                            {item.formula}
                          </div>
                        </div>

                        <span className="shrink-0 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#15803D]">
                          +{formatPts(item.points)}
                        </span>
                      </div>
                    )
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </SurfaceCard>
    </div>
  )
}
