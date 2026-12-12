import { Check, Clock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FLATMATES, PRE_DIALS, displayPerson } from '../../data/initialChores'
import { formatPts } from '../../data/scoringConfig'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { FlatmateId } from '../../types/chores'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'

interface InlineEffortLoggerProps {
  eligiblePool: FlatmateId[]
  viewerId: FlatmateId
  preferredPerson?: FlatmateId
  /** Set false when editing a single existing contributor's record */
  allowMultiple?: boolean
  contextHint?: string
  /** Optional dynamic score estimator: returns total points added for this log */
  scoreForMinutes?: (minutesEach: number, contributorCount: number) => number
  onSubmit: (contributors: FlatmateId[], minutesEach: number) => void
}

export function InlineEffortLogger({
  eligiblePool,
  viewerId,
  preferredPerson,
  allowMultiple = true,
  contextHint,
  scoreForMinutes,
  onSubmit,
}: InlineEffortLoggerProps) {
  const orderedPool = useMemo(() => {
    if (!eligiblePool.includes(viewerId)) return eligiblePool
    return [viewerId, ...eligiblePool.filter((id) => id !== viewerId)]
  }, [eligiblePool, viewerId])

  const initialPerson: FlatmateId = useMemo(() => {
    if (preferredPerson && eligiblePool.includes(preferredPerson)) return preferredPerson
    if (eligiblePool.includes(viewerId)) return viewerId
    return eligiblePool[0]
  }, [eligiblePool, preferredPerson, viewerId])

  const [selectedPeople, setSelectedPeople] = useState<FlatmateId[]>([initialPerson])
  const [customMinutes, setCustomMinutes] = useState<string>('')

  const togglePerson = (id: FlatmateId) => {
    haptics.tick()
    if (!allowMultiple) {
      setSelectedPeople([id])
      return
    }
    setSelectedPeople((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev
      }
      return [...prev, id]
    })
  }

  const parsedCustom = parseInt(customMinutes, 10)
  const customValid = Number.isFinite(parsedCustom) && parsedCustom > 0

  const handleCustomSubmit = () => {
    if (!customValid) return
    haptics.pop()
    onSubmit(selectedPeople, Math.min(parsedCustom, 360))
  }

  return (
    <div className="space-y-3.5 px-4 pb-4 pt-3 text-white">
      {contextHint && (
        <div className="rounded-2xl bg-white/8 px-3 py-2 text-[11px] font-bold text-white/70">
          {contextHint}
        </div>
      )}

      {/* 1. Who did it? (Avatar pills) */}
      {orderedPool.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/50">
              {allowMultiple && orderedPool.length > 1 ? 'Who did it' : 'Contributor'}
            </span>
            {selectedPeople.length > 1 && (
              <span className="rounded-full bg-[#B8F34E]/20 px-2.5 py-0.5 text-[10px] font-extrabold text-[#B8F34E]">
                Shared by {selectedPeople.length}
              </span>
            )}
          </div>

          <div
            className={cn(
              'grid gap-2',
              orderedPool.length === 1
                ? 'grid-cols-1'
                : orderedPool.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-3'
            )}
          >
            {orderedPool.map((id) => {
              const active = selectedPeople.includes(id)
              const mate = FLATMATES[id]
              const label = displayPerson(id, viewerId)
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => togglePerson(id)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-full py-2 pl-2 pr-3 text-xs font-extrabold transition-all active:scale-95 border',
                    active
                      ? cn(mate.accentBg, mate.accentText, 'border-white/80 shadow-md')
                      : 'bg-white/8 text-white/75 border-white/10 active:bg-white/15'
                  )}
                >
                  <FlatmateAvatar id={id} size="xs" />
                  <span className="truncate">{label}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 stroke-[3]" />}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* 2. Duration (Crisp tactile pills + unified custom capsule) */}
      <div className="space-y-2">
        <span className="block px-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white/50">
          {selectedPeople.length > 1 ? 'Tap duration per person' : 'Tap duration to log'}
        </span>

        <div className="grid grid-cols-4 gap-2">
          {PRE_DIALS.map((dial) => {
            const totalPts = scoreForMinutes
              ? scoreForMinutes(dial.minutes, selectedPeople.length)
              : null
            const perPersonPts =
              totalPts !== null && selectedPeople.length > 1
                ? totalPts / selectedPeople.length
                : totalPts

            return (
              <button
                key={dial.minutes}
                type="button"
                onClick={() => {
                  haptics.pop()
                  onSubmit(selectedPeople, dial.minutes)
                }}
                className="flex flex-col items-center justify-center rounded-2xl bg-white py-2 text-sm font-extrabold tabular-nums text-[#111116] shadow-sm transition-transform active:scale-92 active:bg-[#B8F34E]"
              >
                <span>{dial.label}</span>
                {perPersonPts !== null && (
                  <span className="text-[10px] font-extrabold text-[#4946D6]">
                    +{formatPts(perPersonPts)}
                    {selectedPeople.length > 1 ? '/ea' : ' pt'}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Unified Custom Duration Capsule */}
        <div className="flex items-center gap-2 rounded-full border border-white/12 bg-white/8 p-1 pl-3.5">
          <Clock className="h-4 w-4 shrink-0 text-white/45" />
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={360}
            placeholder="Custom mins…"
            value={customMinutes}
            onChange={(e) => setCustomMinutes(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCustomSubmit()
            }}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-sm font-bold text-white placeholder:text-white/40 focus:outline-none"
          />
          <button
            type="button"
            disabled={!customValid}
            onClick={handleCustomSubmit}
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full px-4 py-2 text-xs font-extrabold tabular-nums transition-all active:scale-94',
              customValid
                ? 'bg-[#B8F34E] text-[#111116] shadow-sm'
                : 'bg-white/10 text-white/35'
            )}
          >
            <Check className="h-3.5 w-3.5 stroke-[2.8]" />
            <span>
              {customValid && scoreForMinutes
                ? `Log +${formatPts(
                    scoreForMinutes(
                      Math.min(parsedCustom, 360),
                      selectedPeople.length
                    ) / Math.max(1, selectedPeople.length)
                  )}${selectedPeople.length > 1 ? '/ea' : ' pt'}`
                : 'Log'}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
