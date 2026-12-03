import { Check, Clock } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { FLATMATES, PRE_DIALS, displayPerson } from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { FlatmateId } from '../../types/chores'

interface InlineEffortLoggerProps {
  eligiblePool: FlatmateId[]
  viewerId: FlatmateId
  preferredPerson?: FlatmateId
  contextHint?: string
  onSubmit: (doneBy: FlatmateId, minutes: number) => void
}

export function InlineEffortLogger({
  eligiblePool,
  viewerId,
  preferredPerson,
  contextHint,
  onSubmit,
}: InlineEffortLoggerProps) {
  // Put "Me" (viewerId) first if eligible so logging your own work is effortless
  const orderedPool = useMemo(() => {
    if (!eligiblePool.includes(viewerId)) return eligiblePool
    return [viewerId, ...eligiblePool.filter((id) => id !== viewerId)]
  }, [eligiblePool, viewerId])

  const initialPerson: FlatmateId = useMemo(() => {
    if (preferredPerson && eligiblePool.includes(preferredPerson)) return preferredPerson
    if (eligiblePool.includes(viewerId)) return viewerId
    return eligiblePool[0]
  }, [eligiblePool, preferredPerson, viewerId])

  const [selectedPerson, setSelectedPerson] = useState<FlatmateId>(initialPerson)
  const [customMinutes, setCustomMinutes] = useState<string>('')

  const handleCustomSubmit = () => {
    const parsed = parseInt(customMinutes, 10)
    if (!Number.isFinite(parsed) || parsed <= 0) return
    haptics.pop()
    onSubmit(selectedPerson, Math.min(parsed, 360))
  }

  return (
    <div className="space-y-3 px-4 pb-4 pt-1 text-white">
      {contextHint && (
        <div className="text-[11px] font-bold text-white/55">{contextHint}</div>
      )}

      {/* 1. Who did it? ("Me" highlighted & ordered first when eligible) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
          Who did it
        </span>
        <div
          className={cn(
            'grid gap-1.5',
            orderedPool.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
          )}
        >
          {orderedPool.map((id) => {
            const active = selectedPerson === id
            const mate = FLATMATES[id]
            const label = displayPerson(id, viewerId)
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  haptics.tick()
                  setSelectedPerson(id)
                }}
                className={cn(
                  'rounded-2xl py-2.5 px-3 text-xs font-extrabold transition-all',
                  active
                    ? cn(mate.accentBg, mate.accentText, 'shadow-sm ring-2 ring-white/80')
                    : 'bg-white/10 text-white/70 active:bg-white/18'
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      {/* 2. How long did it take? (1-tap Pre-dials + Custom numeric input) */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
          How long it took (tap to save)
        </span>

        {/* Pre-dials: 15m, 30m, 45m, 1h */}
        <div className="grid grid-cols-4 gap-1.5">
          {PRE_DIALS.map((dial) => (
            <motion.button
              key={dial.minutes}
              type="button"
              whileTap={{ scale: 0.93 }}
              transition={SPRINGS.snappy}
              onClick={() => {
                haptics.pop()
                onSubmit(selectedPerson, dial.minutes)
              }}
              className="rounded-2xl bg-white py-3 text-sm font-extrabold text-[#111116] shadow-xs active:bg-[#ECEBFF]"
            >
              {dial.label}
            </motion.button>
          ))}
        </div>

        {/* Custom Minutes Row */}
        <div className="flex items-center gap-2 pt-0.5">
          <div className="relative flex flex-1 items-center">
            <Clock className="pointer-events-none absolute left-3.5 h-4 w-4 text-white/45" />
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={360}
              placeholder="Custom mins (e.g. 20)"
              value={customMinutes}
              onChange={(e) => setCustomMinutes(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCustomSubmit()
              }}
              className="w-full rounded-2xl bg-white/10 py-2.5 pl-9 pr-3 text-sm font-bold text-white placeholder:text-white/40 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/40"
            />
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            disabled={!customMinutes || parseInt(customMinutes, 10) <= 0}
            onClick={handleCustomSubmit}
            className={cn(
              'inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition-colors',
              customMinutes && parseInt(customMinutes, 10) > 0
                ? 'bg-[#B8F34E] text-[#111116]'
                : 'bg-white/10 text-white/35'
            )}
          >
            <Check className="h-4 w-4 stroke-[2.8]" />
            <span>Save</span>
          </motion.button>
        </div>
      </div>
    </div>
  )
}
