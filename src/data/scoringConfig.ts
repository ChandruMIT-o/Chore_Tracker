import {
  ALL_THREE,
  DAILY_CLEANUP_DEFS,
  MEAL_OPTIONS,
  SESSION_TASK_DEFS,
  addDays,
  toDateKey,
} from './initialChores'
import { isFlatmateAway } from '../lib/scheduleAdjust'
import type {
  AdhocDifficulty,
  AdhocTask,
  DailyKitchenState,
  DayOff,
  EffortRecord,
  FixedChore,
  FlatmateId,
  ScoringConfig,
  TaskScoreRule,
} from '../types/chores'

export const FRICTION_STEPS = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5] as const

export const ADHOC_DIFFICULTY_OPTIONS: {
  id: AdhocDifficulty
  label: string
  hint: string
}[] = [
  { id: 'light', label: 'Light', hint: 'Quick / low friction' },
  { id: 'standard', label: 'Standard', hint: 'Normal effort' },
  { id: 'heavy', label: 'Heavy', hint: 'Messy or draining' },
]

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  sessionTasks: {
    prep: { points: 10, friction: 1.0 },
    infrared: { points: 12, friction: 1.25 },
    dishwashing: { points: 10, friction: 1.5 },
  },
  dailyCleanup: {
    kitchen_top: { points: 8, friction: 1.25 },
    kitchen_floor: { points: 10, friction: 1.25 },
    drying_closet: { points: 5, friction: 1.0 },
  },
  fixedChores: {
    'hall-sweep': { points: 12, friction: 1.25 },
    'hall-tv-table': { points: 6, friction: 1.0 },
    'hall-mop': { points: 18, friction: 1.75 },
    'bath-basin': { points: 10, friction: 1.5 },
    'bath-floor': { points: 15, friction: 1.75 },
    'bath-toilet': { points: 15, friction: 2.0 },
    'bin-kitchen': { points: 6, friction: 1.25 },
    'bin-hall': { points: 5, friction: 1.0 },
  },
  cookEaterStep: 0.4,
  countSoloMeals: false,
  adhocPointsPer15m: 5,
  adhocDifficultyFriction: {
    light: 1.0,
    standard: 1.5,
    heavy: 2.0,
  },
}

export function roundPts(value: number): number {
  return Math.round(value * 10) / 10
}

export function formatPts(value: number): string {
  const rounded = roundPts(value)
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1)
}

export function effectiveRuleScore(rule: TaskScoreRule): number {
  return roundPts(rule.points * rule.friction)
}

/**
 * Sub-linear time multiplier anchored at 30m = 1.0x, capped at 2.0x.
 * 15m -> 0.7x | 30m -> 1.0x | 45m -> 1.3x | 60m -> 1.6x | 80m+ -> 2.0x
 */
export function cookTimeMultiplier(totalMinutes: number): number {
  const raw = 0.4 + 0.6 * (Math.max(5, totalMinutes) / 30)
  return roundPts(Math.min(2.0, Math.max(0.55, raw)))
}

export function getFixedChoreRule(config: ScoringConfig, choreId: string): TaskScoreRule {
  return config.fixedChores[choreId] ?? { points: 10, friction: 1.0 }
}

/** Merges stored partial config with defaults so newly added chores always have rules */
export function mergeScoringConfig(raw?: Partial<ScoringConfig> | null): ScoringConfig {
  if (!raw) return DEFAULT_SCORING_CONFIG
  return {
    sessionTasks: {
      ...DEFAULT_SCORING_CONFIG.sessionTasks,
      ...(raw.sessionTasks ?? {}),
    },
    dailyCleanup: {
      ...DEFAULT_SCORING_CONFIG.dailyCleanup,
      ...(raw.dailyCleanup ?? {}),
    },
    fixedChores: {
      ...DEFAULT_SCORING_CONFIG.fixedChores,
      ...(raw.fixedChores ?? {}),
    },
    cookEaterStep:
      typeof raw.cookEaterStep === 'number'
        ? raw.cookEaterStep
        : DEFAULT_SCORING_CONFIG.cookEaterStep,
    countSoloMeals:
      typeof raw.countSoloMeals === 'boolean'
        ? raw.countSoloMeals
        : DEFAULT_SCORING_CONFIG.countSoloMeals,
    adhocPointsPer15m:
      typeof raw.adhocPointsPer15m === 'number'
        ? raw.adhocPointsPer15m
        : DEFAULT_SCORING_CONFIG.adhocPointsPer15m,
    adhocDifficultyFriction: {
      ...DEFAULT_SCORING_CONFIG.adhocDifficultyFriction,
      ...(raw.adhocDifficultyFriction ?? {}),
    },
  }
}

export type BalanceWindow = '7d' | '30d' | 'all'
export type BalanceZone = 'kitchen' | 'hall' | 'bathroom' | 'garbage' | 'adhoc'

export interface FlatmateBalanceStats {
  id: FlatmateId
  /** Total approved effort points earned */
  earned: number
  /** Expected fair share across all pools & meals this person participated in */
  expected: number
  /** earned - expected (+ ahead, - behind) */
  net: number
  /** Normalized fairness score: 100% = pulling exact expected share */
  fairnessPct: number
  /** Points currently waiting for peer approval */
  pendingPoints: number
  /** Total approved minutes logged */
  approvedMinutes: number
  /** Number of approved task logs */
  approvedCount: number
  /** Approved points broken down by zone */
  byZone: Record<BalanceZone, number>
}

export interface PoolFairnessBreakdown {
  id: 'shared' | 'bathroom'
  label: string
  subtitle: string
  members: FlatmateId[]
  totalPoints: number
  earnedByMember: Partial<Record<FlatmateId, number>>
  expectedByMember: Partial<Record<FlatmateId, number>>
}

export interface ScoredActivityItem {
  id: string
  dateKey: string
  loggedAt: string
  zone: BalanceZone
  zoneLabel: string
  taskTitle: string
  doneBy: FlatmateId
  minutes: number
  points: number
  formula: string
  poolSize: number
}

export interface BalanceSummary {
  stats: Record<FlatmateId, FlatmateBalanceStats>
  ranked: FlatmateBalanceStats[]
  pools: PoolFairnessBreakdown[]
  totalApprovedPoints: number
  totalPendingPoints: number
  totalApprovedTasks: number
  recentActivity: ScoredActivityItem[]
}

function emptyStats(id: FlatmateId): FlatmateBalanceStats {
  return {
    id,
    earned: 0,
    expected: 0,
    net: 0,
    fairnessPct: 100,
    pendingPoints: 0,
    approvedMinutes: 0,
    approvedCount: 0,
    byZone: {
      kitchen: 0,
      hall: 0,
      bathroom: 0,
      garbage: 0,
      adhoc: 0,
    },
  }
}

function isWithinWindow(dateKey: string, window: BalanceWindow, today: Date): boolean {
  if (window === 'all') return true
  const days = window === '7d' ? 6 : 29
  const cutoffKey = toDateKey(addDays(today, -days))
  return dateKey >= cutoffKey
}

/**
 * Splits a fixed task total score across its approved contributors proportionally
 * by logged minutes (if 1 contributor, they get 100%).
 */
function distributeTaskScore(
  records: EffortRecord[],
  totalScore: number,
  eligiblePool: FlatmateId[],
  zone: BalanceZone,
  meta: {
    idPrefix: string
    dateKey: string
    zoneLabel: string
    taskTitle: string
    formula: string
  },
  stats: Record<FlatmateId, FlatmateBalanceStats>,
  poolTracker: PoolFairnessBreakdown,
  activity: ScoredActivityItem[]
) {
  if (totalScore <= 0 || eligiblePool.length === 0) return

  const approved = records.filter((r) => r.status === 'approved')
  const pending = records.filter((r) => r.status === 'pending')

  // Pending preview points (split evenly across pending logs if nothing approved yet, or proportional)
  if (pending.length > 0) {
    const pendingShare = totalScore / Math.max(1, approved.length + pending.length)
    for (const rec of pending) {
      stats[rec.doneBy].pendingPoints += pendingShare
    }
  }

  if (approved.length === 0) return

  const totalMins = approved.reduce((sum, r) => sum + Math.max(1, r.minutes), 0)

  for (const rec of approved) {
    const weight = Math.max(1, rec.minutes) / totalMins
    const sharePts = totalScore * weight
    const target = stats[rec.doneBy]
    target.earned += sharePts
    target.approvedMinutes += rec.minutes
    target.approvedCount += 1
    target.byZone[zone] += sharePts

    poolTracker.earnedByMember[rec.doneBy] =
      (poolTracker.earnedByMember[rec.doneBy] ?? 0) + sharePts

    activity.push({
      id: `${meta.idPrefix}:${rec.id}`,
      dateKey: meta.dateKey,
      loggedAt: rec.loggedAt,
      zone,
      zoneLabel: meta.zoneLabel,
      taskTitle: meta.taskTitle,
      doneBy: rec.doneBy,
      minutes: rec.minutes,
      points: roundPts(sharePts),
      formula:
        approved.length > 1
          ? `${meta.formula} • ${Math.round(weight * 100)}% split`
          : meta.formula,
      poolSize: eligiblePool.length,
    })
  }

  // Normalize by Expected Share: divide this completed task's score across the eligible pool
  const expectedEach = totalScore / eligiblePool.length
  poolTracker.totalPoints += totalScore
  for (const memberId of eligiblePool) {
    stats[memberId].expected += expectedEach
    poolTracker.expectedByMember[memberId] =
      (poolTracker.expectedByMember[memberId] ?? 0) + expectedEach
  }
}

export function computeBalanceSummary(params: {
  kitchenByDate: Record<string, DailyKitchenState>
  fixedChores: FixedChore[]
  adhocTasks: AdhocTask[]
  dayOffs?: DayOff[]
  config: ScoringConfig
  window: BalanceWindow
  today: Date
}): BalanceSummary {
  const { kitchenByDate, fixedChores, adhocTasks, dayOffs = [], config, window, today } = params

  const activePoolOn = (pool: FlatmateId[], dateKey: string): FlatmateId[] => {
    if (dayOffs.length === 0) return pool
    const present = pool.filter((id) => !isFlatmateAway(id, dateKey, dayOffs))
    return present.length > 0 ? present : pool
  }

  const stats: Record<FlatmateId, FlatmateBalanceStats> = {
    chandru: emptyStats('chandru'),
    somil: emptyStats('somil'),
    mandar: emptyStats('mandar'),
  }

  const sharedPool: PoolFairnessBreakdown = {
    id: 'shared',
    label: 'Shared Flat Pool',
    subtitle: 'Kitchen, Hall, Dustbins & Adhoc • All 3',
    members: [...ALL_THREE],
    totalPoints: 0,
    earnedByMember: { chandru: 0, somil: 0, mandar: 0 },
    expectedByMember: { chandru: 0, somil: 0, mandar: 0 },
  }

  const bathroomPool: PoolFairnessBreakdown = {
    id: 'bathroom',
    label: 'Bathroom Pool',
    subtitle: 'Basin, Floor & Toilet • Chandru & Mandar',
    members: ['chandru', 'mandar'],
    totalPoints: 0,
    earnedByMember: { chandru: 0, mandar: 0 },
    expectedByMember: { chandru: 0, mandar: 0 },
  }

  const activity: ScoredActivityItem[] = []

  // 1. Kitchen Cook Sessions & Daily Cleanup
  for (const [dateKey, dayState] of Object.entries(kitchenByDate)) {
    if (!isWithinWindow(dateKey, window, today)) continue

    const dayEatersSet = new Set<FlatmateId>()
    for (const s of dayState.sessions) {
      for (const e of s.eaters) dayEatersSet.add(e)
    }
    const dayEaters =
      dayEatersSet.size > 0
        ? Array.from(dayEatersSet)
        : activePoolOn(ALL_THREE, dateKey)

    for (const session of dayState.sessions) {
      const eaterCount = session.eaters.length
      if (eaterCount <= 1 && !config.countSoloMeals) continue

      const eaterMult = roundPts(1 + config.cookEaterStep * Math.max(0, eaterCount - 1))
      const mealLabel =
        MEAL_OPTIONS.find((m) => m.id === session.meal)?.label ?? session.meal
      const pool = eaterCount > 0 ? session.eaters : [...ALL_THREE]

      for (const def of SESSION_TASK_DEFS) {
        const list = session.tasks[def.id] ?? []
        if (list.length === 0) continue

        const rule = config.sessionTasks[def.id]
        const approvedMins = list
          .filter((r) => r.status === 'approved')
          .reduce((sum, r) => sum + Math.max(1, r.minutes), 0)
        const pendingMins = list
          .filter((r) => r.status === 'pending')
          .reduce((sum, r) => sum + Math.max(1, r.minutes), 0)
        const basisMins = approvedMins > 0 ? approvedMins : pendingMins || 30
        const timeMult = cookTimeMultiplier(basisMins)
        const totalScore = rule.points * rule.friction * eaterMult * timeMult
        const formula = `${rule.points}pt × ${rule.friction}× × ${timeMult}× (${basisMins}m) × ${eaterMult}× (${eaterCount}p)`

        distributeTaskScore(
          list,
          totalScore,
          pool,
          'kitchen',
          {
            idPrefix: `session:${session.id}:${def.id}`,
            dateKey,
            zoneLabel: `Kitchen • ${mealLabel}`,
            taskTitle: def.title,
            formula,
          },
          stats,
          sharedPool,
          activity
        )
      }
    }

    for (const def of DAILY_CLEANUP_DEFS) {
      const list = dayState.dailyCleanup[def.id] ?? []
      if (list.length === 0) continue

      const rule = config.dailyCleanup[def.id]
      const totalScore = rule.points * rule.friction
      const formula = `${rule.points}pt × ${rule.friction}× friction`

      distributeTaskScore(
        list,
        totalScore,
        dayEaters,
        'kitchen',
        {
          idPrefix: `daily:${dateKey}:${def.id}`,
          dateKey,
          zoneLabel: 'Kitchen • Daily',
          taskTitle: def.title,
          formula,
        },
        stats,
        sharedPool,
        activity
      )
    }
  }

  // 2. Fixed Chores (Hall, Bathroom, Garbage)
  const zoneLabels = {
    hall: 'Hall Chore',
    bathroom: 'Bathroom Chore',
    garbage: 'Dustbin',
  } as const

  for (const chore of fixedChores) {
    const rule = getFixedChoreRule(config, chore.id)
    const totalScore = rule.points * rule.friction
    const formula = `${rule.points}pt × ${rule.friction}× friction`
    const poolTracker = chore.zone === 'bathroom' ? bathroomPool : sharedPool

    for (const [dateKey, list] of Object.entries(chore.completedByDate)) {
      if (!isWithinWindow(dateKey, window, today)) continue
      if (list.length === 0) continue

      distributeTaskScore(
        list,
        totalScore,
        activePoolOn(chore.eligiblePool, dateKey),
        chore.zone,
        {
          idPrefix: `fixed:${chore.id}:${dateKey}`,
          dateKey,
          zoneLabel: zoneLabels[chore.zone],
          taskTitle: chore.title,
          formula,
        },
        stats,
        poolTracker,
        activity
      )
    }
  }

  // 3. Adhoc Tasks (Time × PointsPer15m × Difficulty Friction)
  for (const task of adhocTasks) {
    if (!isWithinWindow(task.dateKey, window, today)) continue
    const difficulty: AdhocDifficulty = task.difficulty ?? 'standard'
    const friction = config.adhocDifficultyFriction[difficulty]

    for (const rec of task.records) {
      const score = (rec.minutes / 15) * config.adhocPointsPer15m * friction

      if (rec.status === 'pending') {
        stats[rec.doneBy].pendingPoints += score
        continue
      }
      if (rec.status !== 'approved') continue

      const target = stats[rec.doneBy]
      target.earned += score
      target.approvedMinutes += rec.minutes
      target.approvedCount += 1
      target.byZone.adhoc += score

      sharedPool.totalPoints += score
      sharedPool.earnedByMember[rec.doneBy] =
        (sharedPool.earnedByMember[rec.doneBy] ?? 0) + score

      const activeAdhocPool = activePoolOn(ALL_THREE, task.dateKey)
      const expectedEach = score / activeAdhocPool.length
      for (const memberId of activeAdhocPool) {
        stats[memberId].expected += expectedEach
        sharedPool.expectedByMember[memberId] =
          (sharedPool.expectedByMember[memberId] ?? 0) + expectedEach
      }

      activity.push({
        id: `adhoc:${task.id}:${rec.id}`,
        dateKey: task.dateKey,
        loggedAt: rec.loggedAt,
        zone: 'adhoc',
        zoneLabel: `Adhoc • ${difficulty}`,
        taskTitle: task.title,
        doneBy: rec.doneBy,
        minutes: rec.minutes,
        points: roundPts(score),
        formula: `${rec.minutes}m (${config.adhocPointsPer15m}pt/15m) × ${friction}×`,
        poolSize: activeAdhocPool.length,
      })
    }
  }

  // Finalize rounded numbers & normalized fairness %
  let totalApprovedPoints = 0
  let totalPendingPoints = 0
  let totalApprovedTasks = 0

  for (const id of ALL_THREE) {
    const s = stats[id]
    s.earned = roundPts(s.earned)
    s.expected = roundPts(s.expected)
    s.net = roundPts(s.earned - s.expected)
    s.fairnessPct =
      s.expected > 0
        ? Math.round((s.earned / s.expected) * 100)
        : s.earned > 0
          ? Math.round(100 + s.earned)
          : 100
    s.pendingPoints = roundPts(s.pendingPoints)
    s.byZone = {
      kitchen: roundPts(s.byZone.kitchen),
      hall: roundPts(s.byZone.hall),
      bathroom: roundPts(s.byZone.bathroom),
      garbage: roundPts(s.byZone.garbage),
      adhoc: roundPts(s.byZone.adhoc),
    }

    totalApprovedPoints += s.earned
    totalPendingPoints += s.pendingPoints
    totalApprovedTasks += s.approvedCount
  }

  sharedPool.totalPoints = roundPts(sharedPool.totalPoints)
  bathroomPool.totalPoints = roundPts(bathroomPool.totalPoints)

  const ranked = ALL_THREE.map((id) => stats[id]).sort((a, b) => {
    if (b.net !== a.net) return b.net - a.net
    return b.fairnessPct - a.fairnessPct
  })

  activity.sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))

  return {
    stats,
    ranked,
    pools: [sharedPool, bathroomPool],
    totalApprovedPoints: roundPts(totalApprovedPoints),
    totalPendingPoints: roundPts(totalPendingPoints),
    totalApprovedTasks,
    recentActivity: activity,
  }
}
