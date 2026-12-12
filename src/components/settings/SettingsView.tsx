import {
  Check,
  Flame,
  KeyRound,
  LifeBuoy,
  Lock,
  LogOut,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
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
import {
  adminResetFlatmateAccount,
  changeFlatmatePassword,
  fetchFlatSyncAuthStatus,
  saveFlatmateRecoveryWord,
  signOutFlatmate,
  type FlatSyncAccountsMap,
} from '../../lib/auth'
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
import { SmoothCollapse } from '../ui/SmoothCollapse'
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

  // Account & Security controls
  const [pwOpen, setPwOpen] = useState(false)
  const [currPw, setCurrPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwStatus, setPwStatus] = useState<{ ok: boolean; msg: string } | null>(null)
  const [pwSaving, setPwSaving] = useState(false)

  const [recOpen, setRecOpen] = useState(false)
  const [recDraft, setRecDraft] = useState('')
  const [recStatus, setRecStatus] = useState<{ ok: boolean; msg: string } | null>(null)
  const [recSaving, setRecSaving] = useState(false)

  // Admin flatmate account reset status
  const [accounts, setAccounts] = useState<FlatSyncAccountsMap | null>(null)
  const [armedAccountReset, setArmedAccountReset] = useState<FlatmateId | null>(null)
  const [resettingId, setResettingId] = useState<FlatmateId | null>(null)

  useEffect(() => {
    let active = true
    void fetchFlatSyncAuthStatus().then((res) => {
      if (active) setAccounts(res)
    })
    return () => {
      active = false
    }
  }, [])

  const handleChangePassword = async () => {
    setPwStatus(null)
    if (!currPw) {
      setPwStatus({ ok: false, msg: 'Enter your current password.' })
      return
    }
    if (newPw.length < 6) {
      setPwStatus({ ok: false, msg: 'New password must be at least 6 characters.' })
      return
    }
    if (newPw !== confirmPw) {
      setPwStatus({ ok: false, msg: 'New passwords do not match.' })
      return
    }
    setPwSaving(true)
    haptics.pop()
    const res = await changeFlatmatePassword(currPw, newPw)
    setPwSaving(false)
    if (res.ok) {
      setCurrPw('')
      setNewPw('')
      setConfirmPw('')
      setPwStatus({ ok: true, msg: 'Password updated!' })
    } else {
      setPwStatus({ ok: false, msg: res.error ?? 'Could not update password.' })
    }
  }

  const handleSaveRecovery = async () => {
    setRecStatus(null)
    if (recDraft.trim().length < 2) {
      setRecStatus({ ok: false, msg: 'Recovery word must be at least 2 characters.' })
      return
    }
    setRecSaving(true)
    haptics.pop()
    const res = await saveFlatmateRecoveryWord(recDraft)
    setRecSaving(false)
    if (res.ok) {
      setRecDraft('')
      setRecStatus({ ok: true, msg: 'Recovery word saved!' })
      setAccounts((prev) =>
        prev
          ? { ...prev, [viewerId]: { ...prev[viewerId], hasRecovery: true } }
          : prev
      )
    } else {
      setRecStatus({ ok: false, msg: res.error ?? 'Could not save recovery word.' })
    }
  }

  const handleAdminResetAccount = async (targetId: FlatmateId) => {
    if (!isAdmin || targetId === 'chandru') return
    if (armedAccountReset !== targetId) {
      haptics.tick()
      setArmedAccountReset(targetId)
      window.setTimeout(() => {
        setArmedAccountReset((curr) => (curr === targetId ? null : curr))
      }, 3000)
      return
    }
    setArmedAccountReset(null)
    setResettingId(targetId)
    haptics.pop()
    const res = await adminResetFlatmateAccount(targetId)
    setResettingId(null)
    if (res.ok) {
      setAccounts((prev) =>
        prev
          ? { ...prev, [targetId]: { hasPassword: false, hasRecovery: false } }
          : prev
      )
    }
  }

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

      {/* 5. Account & Security (All Flatmates) */}
      <SurfaceCard className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FlatmateAvatar id={viewerId} size="sm" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#111116]">
                {FLATMATES[viewerId].name}
              </div>
              <div className="text-[11px] font-semibold text-[#646373]">
                {accounts?.[viewerId]?.hasRecovery
                  ? 'Password & recovery word active'
                  : 'Signed in with password'}
              </div>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={SPRINGS.snappy}
            onClick={() => {
              haptics.tick()
              void signOutFlatmate()
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#14141B] px-3.5 py-2 text-xs font-extrabold text-white"
          >
            <LogOut className="h-3.5 w-3.5 stroke-[2.4]" />
            <span>Log Out</span>
          </motion.button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              haptics.tick()
              setPwStatus(null)
              setRecOpen(false)
              setPwOpen((prev) => !prev)
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-extrabold transition-colors',
              pwOpen ? 'bg-[#14141B] text-white' : 'bg-[#F5F4FA] text-[#111116]'
            )}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Change Password</span>
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.tick()
              setRecStatus(null)
              setPwOpen(false)
              setRecOpen((prev) => !prev)
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-extrabold transition-colors',
              recOpen ? 'bg-[#14141B] text-white' : 'bg-[#F5F4FA] text-[#111116]'
            )}
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            <span>Recovery Word</span>
          </button>
        </div>

        <SmoothCollapse open={pwOpen}>
          <div className="rounded-[22px] bg-[#F5F4FA] p-3.5 space-y-2.5">
            <input
              type="password"
              placeholder="Current password"
              value={currPw}
              onChange={(e) => setCurrPw(e.target.value)}
              className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#111116] placeholder:text-[#646373]/60 focus:outline-none"
            />
            <input
              type="password"
              placeholder="New password (min 6 chars)"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#111116] placeholder:text-[#646373]/60 focus:outline-none"
            />
            <input
              type="password"
              placeholder="Confirm new password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#111116] placeholder:text-[#646373]/60 focus:outline-none"
            />
            {pwStatus && (
              <div
                className={cn(
                  'flex items-center gap-1.5 text-[11px] font-extrabold',
                  pwStatus.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'
                )}
              >
                {pwStatus.ok && <Check className="h-3.5 w-3.5" />}
                <span>{pwStatus.msg}</span>
              </div>
            )}
            <button
              type="button"
              disabled={pwSaving}
              onClick={() => void handleChangePassword()}
              className="w-full rounded-full bg-[#5E5CE6] py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
            >
              {pwSaving ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </SmoothCollapse>

        <SmoothCollapse open={recOpen}>
          <div className="rounded-[22px] bg-[#F5F4FA] p-3.5 space-y-2.5">
            <p className="text-[11px] font-semibold text-[#646373]">
              Used on the Forgot Password screen to reset your password anytime.
            </p>
            <input
              type="text"
              maxLength={40}
              placeholder="Enter a memorable recovery word"
              value={recDraft}
              onChange={(e) => setRecDraft(e.target.value)}
              className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#111116] placeholder:text-[#646373]/60 focus:outline-none"
            />
            {recStatus && (
              <div
                className={cn(
                  'flex items-center gap-1.5 text-[11px] font-extrabold',
                  recStatus.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'
                )}
              >
                {recStatus.ok && <Check className="h-3.5 w-3.5" />}
                <span>{recStatus.msg}</span>
              </div>
            )}
            <button
              type="button"
              disabled={recSaving}
              onClick={() => void handleSaveRecovery()}
              className="w-full rounded-full bg-[#5E5CE6] py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
            >
              {recSaving ? 'Saving…' : 'Save Recovery Word'}
            </button>
          </div>
        </SmoothCollapse>
      </SurfaceCard>

      {/* 6. Flatmate Accounts (Chandru admin password reset) */}
      {isAdmin && (
        <SurfaceCard className="p-4 space-y-3">
          <div>
            <div className="text-sm font-extrabold text-[#111116]">Flatmate Accounts</div>
            <div className="text-[11px] font-semibold text-[#646373]">
              Reset a flatmate&apos;s password if they forgot it. All chore data stays intact.
            </div>
          </div>

          <div className="space-y-1.5">
            {ALL_THREE.map((id) => {
              const status = accounts?.[id]
              const isSelf = id === viewerId
              const isArmed = armedAccountReset === id
              const isBusy = resettingId === id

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
                        {!status
                          ? 'Checking…'
                          : status.hasPassword
                            ? isSelf
                              ? 'Your admin account'
                              : status.hasRecovery
                                ? 'Password & recovery set'
                                : 'Password set'
                            : 'No password set yet'}
                      </div>
                    </div>
                  </div>

                  {!isSelf && status?.hasPassword && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAdminResetAccount(id)}
                      className={cn(
                        'shrink-0 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-colors disabled:opacity-50',
                        isArmed
                          ? 'bg-[#EF4444] text-white'
                          : 'bg-white text-[#B91C1C] active:bg-[#FEE2E2]'
                      )}
                    >
                      {isBusy
                        ? 'Resetting…'
                        : isArmed
                          ? 'Tap to Confirm'
                          : 'Reset Password'}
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
