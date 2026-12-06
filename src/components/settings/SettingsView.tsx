import {
  Flame,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import {
  ALL_THREE,
  DAILY_CLEANUP_DEFS,
  FLATMATES,
  SESSION_TASK_DEFS,
} from '../../data/initialChores'
import {
  ADHOC_DIFFICULTY_OPTIONS,
  FRICTION_STEPS,
  effectiveRuleScore,
  formatPts,
  getFixedChoreRule,
  roundPts,
} from '../../data/scoringConfig'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import { APP_VERSION } from '../../lib/version'
import type { useChoreStore } from '../../state/useChoreStore'
import type {
  FixedZone,
  FlatmateId,
  TaskScoreRule,
} from '../../types/chores'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'
import { SurfaceCard } from '../ui/SurfaceCard'

type ChoreStore = ReturnType<typeof useChoreStore>

interface SettingsViewProps {
  viewerId: FlatmateId
  store: ChoreStore
}

const FIXED_ZONE_GROUPS: { zone: FixedZone; title: string; badge: string }[] = [
  { zone: 'hall', title: 'Hall Chores', badge: 'All 3' },
  { zone: 'bathroom', title: 'Bathroom Chores', badge: 'Chandru & Mandar' },
  { zone: 'garbage', title: 'Dustbins', badge: 'All 3' },
]

function stepFriction(current: number, dir: -1 | 1): number {
  const idx = FRICTION_STEPS.findIndex((v) => Math.abs(v - current) < 0.01)
  if (idx === -1) {
    return dir > 0 ? 1.25 : 1
  }
  const nextIdx = Math.min(FRICTION_STEPS.length - 1, Math.max(0, idx + dir))
  return FRICTION_STEPS[nextIdx]
}

interface RuleEditorRowProps {
  title: string
  subtitle?: string
  rule: TaskScoreRule
  editable: boolean
  onChange: (next: TaskScoreRule) => void
}

function RuleEditorRow({
  title,
  subtitle,
  rule,
  editable,
  onChange,
}: RuleEditorRowProps) {
  const effective = effectiveRuleScore(rule)

  return (
    <div className="rounded-[22px] bg-[#F5F4FA] p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-[#111116]">{title}</div>
          {subtitle && (
            <div className="text-[11px] font-semibold text-[#646373]">{subtitle}</div>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-[#14141B] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#B8F34E]">
          {formatPts(effective)} pts
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {/* Points Stepper */}
        <div className="flex items-center justify-between rounded-2xl bg-white px-2.5 py-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#646373]">
            Pts
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!editable || rule.points <= 1}
              aria-label={`Decrease points for ${title}`}
              onClick={() => {
                haptics.tick()
                onChange({ ...rule, points: Math.max(1, rule.points - 1) })
              }}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F4FA] text-[#111116] disabled:opacity-35 active:scale-90"
            >
              <Minus className="h-3.5 w-3.5 stroke-[2.6]" />
            </button>
            <span className="w-7 text-center text-sm font-extrabold tabular-nums text-[#111116]">
              {rule.points}
            </span>
            <button
              type="button"
              disabled={!editable || rule.points >= 50}
              aria-label={`Increase points for ${title}`}
              onClick={() => {
                haptics.tick()
                onChange({ ...rule, points: Math.min(50, rule.points + 1) })
              }}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F4FA] text-[#111116] disabled:opacity-35 active:scale-90"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.6]" />
            </button>
          </div>
        </div>

        {/* Friction Stepper */}
        <div className="flex items-center justify-between rounded-2xl bg-white px-2.5 py-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#646373]">
            Fric
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!editable || rule.friction <= FRICTION_STEPS[0]}
              aria-label={`Decrease friction for ${title}`}
              onClick={() => {
                haptics.tick()
                onChange({ ...rule, friction: stepFriction(rule.friction, -1) })
              }}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F4FA] text-[#111116] disabled:opacity-35 active:scale-90"
            >
              <Minus className="h-3.5 w-3.5 stroke-[2.6]" />
            </button>
            <span className="w-10 text-center text-xs font-extrabold tabular-nums text-[#4946D6]">
              {rule.friction}×
            </span>
            <button
              type="button"
              disabled={!editable || rule.friction >= FRICTION_STEPS[FRICTION_STEPS.length - 1]}
              aria-label={`Increase friction for ${title}`}
              onClick={() => {
                haptics.tick()
                onChange({ ...rule, friction: stepFriction(rule.friction, 1) })
              }}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F4FA] text-[#111116] disabled:opacity-35 active:scale-90"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.6]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function SettingsView({ viewerId, store }: SettingsViewProps) {
  const isAdmin = viewerId === 'chandru'
  const config = store.scoringConfig
  const [armedReset, setArmedReset] = useState(false)
  const [armedClear, setArmedClear] = useState(false)
  const [clearedToast, setClearedToast] = useState(false)

  const handleReset = () => {
    if (!isAdmin) return
    if (!armedReset) {
      haptics.tick()
      setArmedReset(true)
      window.setTimeout(() => setArmedReset(false), 3000)
      return
    }
    haptics.pop()
    store.resetScoringConfig(viewerId)
    setArmedReset(false)
  }

  const handleClearData = () => {
    if (!isAdmin) return
    if (!armedClear) {
      haptics.tick()
      setArmedClear(true)
      window.setTimeout(() => setArmedClear(false), 3000)
      return
    }
    haptics.pop()
    store.clearAllData(viewerId)
    setArmedClear(false)
    setClearedToast(true)
    window.setTimeout(() => setClearedToast(false), 2500)
  }

  return (
    <div className="space-y-2.5">
      {/* Header Card */}
      <section className="rounded-[32px] glass-card border border-white/95 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
              Effort Formula Config
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#111116]">
              Scoring Rules
            </h1>
          </div>

          {isAdmin && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              transition={SPRINGS.snappy}
              onClick={handleReset}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-extrabold transition-colors',
                armedReset
                  ? 'bg-[#EF4444] text-white'
                  : 'bg-[#F5F4FA] text-[#111116]'
              )}
            >
              <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>{armedReset ? 'Tap to Reset' : 'Defaults'}</span>
            </motion.button>
          )}
        </div>

        {/* Admin / Read-Only Banner */}
        {isAdmin ? (
          <div className="flex items-center gap-2.5 rounded-2xl bg-[#14141B] px-3.5 py-3 text-white">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#B8F34E]" />
            <div className="text-xs font-semibold leading-snug text-white/85">
              <span className="font-extrabold text-white">Admin Mode (Chandru):</span> Changes
              recalculate Balance scores immediately across all tasks.
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-3 text-[#92400E]">
            <Lock className="h-5 w-5 shrink-0 text-[#D97706]" />
            <div className="text-xs font-semibold leading-snug">
              <span className="font-extrabold">View Only:</span> Only Chandru can edit points and
              friction multipliers.
            </div>
          </div>
        )}
      </section>

      {/* 1. Cook Session Rules */}
      <SurfaceCard className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ECEBFF] text-[#5E5CE6]">
              <UtensilsCrossed className="h-4 w-4 stroke-[2.4]" />
            </span>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#111116]">
                Cook Sessions
              </h2>
              <p className="text-[11px] font-semibold text-[#646373]">
                30m base × friction × time (15m=0.7×, 60m=1.6×) × eaters
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {SESSION_TASK_DEFS.map((def) => (
            <RuleEditorRow
              key={def.id}
              title={def.title}
              subtitle={def.note}
              rule={config.sessionTasks[def.id]}
              editable={isAdmin}
              onChange={(nextRule) =>
                store.updateScoringConfig(viewerId, (prev) => ({
                  ...prev,
                  sessionTasks: { ...prev.sessionTasks, [def.id]: nextRule },
                }))
              }
            />
          ))}
        </div>

        {/* Eater Scaling & Solo Meals */}
        <div className="grid grid-cols-1 gap-2 pt-1">
          <div className="flex items-center justify-between gap-2 rounded-[20px] bg-[#14141B] px-3.5 py-3 text-white">
            <div className="min-w-0">
              <div className="text-xs font-extrabold">Extra Eater Boost</div>
              <div className="text-[11px] font-semibold text-white/60 tabular-nums">
                2 eaters = {roundPts(1 + config.cookEaterStep)}× • 3 eaters ={' '}
                {roundPts(1 + config.cookEaterStep * 2)}×
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!isAdmin || config.cookEaterStep <= 0}
                onClick={() => {
                  haptics.tick()
                  store.updateScoringConfig(viewerId, (prev) => ({
                    ...prev,
                    cookEaterStep: roundPts(Math.max(0, prev.cookEaterStep - 0.1)),
                  }))
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-11 text-center text-xs font-extrabold tabular-nums text-[#B8F34E]">
                +{config.cookEaterStep.toFixed(1)}×
              </span>
              <button
                type="button"
                disabled={!isAdmin || config.cookEaterStep >= 1}
                onClick={() => {
                  haptics.tick()
                  store.updateScoringConfig(viewerId, (prev) => ({
                    ...prev,
                    cookEaterStep: roundPts(Math.min(1, prev.cookEaterStep + 0.1)),
                  }))
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => {
              haptics.tick()
              store.updateScoringConfig(viewerId, (prev) => ({
                ...prev,
                countSoloMeals: !prev.countSoloMeals,
              }))
            }}
            className="flex items-center justify-between rounded-[20px] bg-[#F5F4FA] px-3.5 py-3 text-left disabled:opacity-65"
          >
            <div>
              <div className="text-xs font-extrabold text-[#111116]">Count Solo Meals</div>
              <div className="text-[11px] font-semibold text-[#646373]">
                {config.countSoloMeals
                  ? 'Solo meals add points (1×) to Balance'
                  : 'Excluded — cooking just for yourself = 0 pts'}
              </div>
            </div>
            <span
              className={cn(
                'rounded-full px-3 py-1 text-[11px] font-extrabold',
                config.countSoloMeals
                  ? 'bg-[#5E5CE6] text-white'
                  : 'bg-white text-[#646373]'
              )}
            >
              {config.countSoloMeals ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </SurfaceCard>

      {/* 2. Daily Kitchen Cleanup */}
      <SurfaceCard className="p-4 space-y-3">
        <div>
          <h2 className="font-display text-base font-extrabold text-[#111116]">
            Daily Kitchen Cleanup
          </h2>
          <p className="text-[11px] font-semibold text-[#646373]">
            Expected share split among everyone who ate that day
          </p>
        </div>

        <div className="space-y-2">
          {DAILY_CLEANUP_DEFS.map((def) => (
            <RuleEditorRow
              key={def.id}
              title={def.title}
              subtitle={def.note}
              rule={config.dailyCleanup[def.id]}
              editable={isAdmin}
              onChange={(nextRule) =>
                store.updateScoringConfig(viewerId, (prev) => ({
                  ...prev,
                  dailyCleanup: { ...prev.dailyCleanup, [def.id]: nextRule },
                }))
              }
            />
          ))}
        </div>
      </SurfaceCard>

      {/* 3. Fixed Chores by Zone */}
      {FIXED_ZONE_GROUPS.map((group) => {
        const chores = store.fixedChores.filter((c) => c.zone === group.zone)
        return (
          <SurfaceCard key={group.zone} className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-[#111116]">
                {group.title}
              </h2>
              <span className="rounded-full bg-[#ECEBFF] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-[#4946D6]">
                {group.badge}
              </span>
            </div>

            <div className="space-y-2">
              {chores.map((chore) => (
                <RuleEditorRow
                  key={chore.id}
                  title={chore.title}
                  subtitle={chore.cadenceLabel}
                  rule={getFixedChoreRule(config, chore.id)}
                  editable={isAdmin}
                  onChange={(nextRule) =>
                    store.updateScoringConfig(viewerId, (prev) => ({
                      ...prev,
                      fixedChores: { ...prev.fixedChores, [chore.id]: nextRule },
                    }))
                  }
                />
              ))}
            </div>
          </SurfaceCard>
        )
      })}

      {/* 4. Adhoc Task Rules */}
      <SurfaceCard className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6F4FF] text-[#0B6BCB]">
            <Sparkles className="h-4 w-4 stroke-[2.4]" />
          </span>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#111116]">
              Adhoc Tasks
            </h2>
            <p className="text-[11px] font-semibold text-[#646373]">
              (Logged mins ÷ 15) × base rate × friction tag
            </p>
          </div>
        </div>

        {/* Base rate per 15m */}
        <div className="flex items-center justify-between rounded-[20px] bg-[#14141B] px-3.5 py-3 text-white">
          <div>
            <div className="text-xs font-extrabold">Base Rate per 15m</div>
            <div className="text-[11px] font-semibold text-white/60">
              Scales linearly with logged minutes
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!isAdmin || config.adhocPointsPer15m <= 1}
              onClick={() => {
                haptics.tick()
                store.updateScoringConfig(viewerId, (prev) => ({
                  ...prev,
                  adhocPointsPer15m: Math.max(1, prev.adhocPointsPer15m - 1),
                }))
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-12 text-center text-sm font-extrabold tabular-nums text-[#B8F34E]">
              {config.adhocPointsPer15m} pt
            </span>
            <button
              type="button"
              disabled={!isAdmin || config.adhocPointsPer15m >= 25}
              onClick={() => {
                haptics.tick()
                store.updateScoringConfig(viewerId, (prev) => ({
                  ...prev,
                  adhocPointsPer15m: Math.min(25, prev.adhocPointsPer15m + 1),
                }))
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Difficulty Friction Multipliers */}
        <div className="space-y-2">
          {ADHOC_DIFFICULTY_OPTIONS.map((opt) => {
            const mult = config.adhocDifficultyFriction[opt.id]
            const sample30m = roundPts(2 * config.adhocPointsPer15m * mult)
            return (
              <div
                key={opt.id}
                className="flex items-center justify-between gap-2 rounded-[20px] bg-[#F5F4FA] px-3.5 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#111116]">
                    <Flame className="h-3.5 w-3.5 text-[#5E5CE6]" />
                    <span>{opt.label}</span>
                  </div>
                  <div className="text-[11px] font-semibold text-[#646373]">
                    {opt.hint} • 30m = {formatPts(sample30m)} pts
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!isAdmin || mult <= FRICTION_STEPS[0]}
                    onClick={() => {
                      haptics.tick()
                      store.updateScoringConfig(viewerId, (prev) => ({
                        ...prev,
                        adhocDifficultyFriction: {
                          ...prev.adhocDifficultyFriction,
                          [opt.id]: stepFriction(mult, -1),
                        },
                      }))
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111116] disabled:opacity-35"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-11 text-center text-xs font-extrabold tabular-nums text-[#4946D6]">
                    {mult}×
                  </span>
                  <button
                    type="button"
                    disabled={!isAdmin || mult >= FRICTION_STEPS[FRICTION_STEPS.length - 1]}
                    onClick={() => {
                      haptics.tick()
                      store.updateScoringConfig(viewerId, (prev) => ({
                        ...prev,
                        adhocDifficultyFriction: {
                          ...prev.adhocDifficultyFriction,
                          [opt.id]: stepFriction(mult, 1),
                        },
                      }))
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111116] disabled:opacity-35"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </SurfaceCard>

      {/* 5. Claimed Devices (Chandru admin recovery) */}
      {isAdmin && (
        <SurfaceCard className="p-4 space-y-3">
          <div>
            <div className="text-sm font-extrabold text-[#111116]">Claimed Profiles</div>
            <div className="text-[11px] font-semibold text-[#646373]">
              Release a slot only if someone switches phones or clears browser data.
            </div>
          </div>

          <div className="space-y-1.5">
            {ALL_THREE.map((id) => {
              const claim = store.claimedProfiles[id]
              const isSelf = id === viewerId
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-2 rounded-[20px] bg-[#F5F4FA] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FlatmateAvatar id={id} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#111116]">
                        {FLATMATES[id].name}
                      </div>
                      <div className="text-[11px] font-semibold text-[#646373]">
                        {claim ? (isSelf ? 'Locked to this device' : 'Claimed') : 'Unclaimed'}
                      </div>
                    </div>
                  </div>

                  {claim && !isSelf && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick()
                        store.releaseProfileClaim(viewerId, id)
                      }}
                      className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#B91C1C] active:bg-[#FEE2E2]"
                    >
                      Release
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </SurfaceCard>
      )}

      {/* 6. Danger Zone (Chandru only) */}
      {isAdmin && (
        <SurfaceCard className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-[#111116]">Clear All User Data</div>
            <div className="text-[11px] font-semibold text-[#646373]">
              {clearedToast
                ? 'All logged chores & history wiped.'
                : 'Wipes kitchen logs, completions & adhoc tasks. Keeps rules.'}
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={SPRINGS.snappy}
            onClick={handleClearData}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-extrabold transition-colors',
              armedClear
                ? 'bg-[#EF4444] text-white'
                : 'bg-[#FEE2E2] text-[#B91C1C]'
            )}
          >
            <Trash2 className="h-3.5 w-3.5 stroke-[2.4]" />
            <span>{armedClear ? 'Tap to Wipe' : 'Clear Data'}</span>
          </motion.button>
        </SurfaceCard>
      )}

      {/* App Version Footer */}
      <div className="flex items-center justify-center gap-2 pb-2 pt-1 text-[11px] font-bold text-[#646373]/75">
        <img src="/logo.svg" alt="" className="h-4 w-4 object-contain opacity-75" />
        <span>FlatSync {APP_VERSION}</span>
      </div>
    </div>
  )
}
