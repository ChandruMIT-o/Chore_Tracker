export type FlatmateId = 'chandru' | 'somil' | 'mandar'

export interface Flatmate {
  id: FlatmateId
  name: string
  short: string
  avatarUrl: string
  isAdmin: boolean
  accentBg: string
  accentText: string
  softBg: string
  dotHex: string
  auraTone: 'iris' | 'orchid' | 'apricot'
}

export interface ProfileClaim {
  uid: string
  claimedAt: string
}

export type ClaimedProfilesMap = Partial<Record<FlatmateId, ProfileClaim>>

export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface EffortRecord {
  id: string
  doneBy: FlatmateId
  minutes: number
  loggedAt: string
  status: ApprovalStatus
  approvedBy?: FlatmateId
  rejectionReason?: string
  rejectedBy?: FlatmateId
}

export type MealKind = 'breakfast' | 'lunch' | 'dinner' | 'adhoc'

export type SessionTaskKind = 'prep' | 'infrared' | 'dishwashing'

export interface CookSession {
  id: string
  dateKey: string
  meal: MealKind
  /** Flatmates eating this meal — governs dishwashing & who approves cooking logs */
  eaters: FlatmateId[]
  /** Each task can be done by 1 or multiple people (array of EffortRecord) */
  tasks: Partial<Record<SessionTaskKind, EffortRecord[]>>
}

export type DailyCleanupKind = 'kitchen_top' | 'kitchen_floor' | 'drying_closet'

export interface DailyKitchenState {
  sessions: CookSession[]
  /** Activated once sessions.length >= 1; each task supports 1 or multiple contributors */
  dailyCleanup: Partial<Record<DailyCleanupKind, EffortRecord[]>>
  closetHasItems: boolean
}

export type FixedZone = 'hall' | 'bathroom' | 'garbage'

/**
 * How the next assignee is picked once a fixed chore is logged:
 * - 'after_contributor': whoever comes after the person who actually did it
 * - 'fixed': strict order — whoever comes after the *assigned* person, no matter who covered
 */
export type RotationMode = 'after_contributor' | 'fixed'

export interface PostponeRequest {
  id: string
  requestedBy: FlatmateId
  /** Scheduled date at the time of the request */
  fromDate: string
  /** Requested new date (YYYY-MM-DD) */
  toDate: string
  requestedAt: string
  status: 'pending' | 'rejected'
  rejectedBy?: FlatmateId
  rejectionReason?: string
}

export interface DayOff {
  id: string
  flatmateId: FlatmateId
  /** Inclusive YYYY-MM-DD */
  startDate: string
  /** Inclusive YYYY-MM-DD */
  endDate: string
  note?: string
  createdAt: string
}

export interface AppNotification {
  id: string
  /** Recipient flatmate */
  to: FlatmateId
  /** Sender flatmate, or 'system' for automatic task reminders */
  from: FlatmateId | 'system'
  title: string
  body: string
  createdAt: string
  read: boolean
  kind: 'nudge' | 'reminder'
  taskTitle?: string
}

export interface ReminderSettings {
  enabled: boolean
  /** Preferred reminder hour label, e.g. '09:00' or '19:00' */
  time: '09:00' | '13:00' | '19:00'
}

export interface FixedChore {
  id: string
  zone: FixedZone
  title: string
  cadenceLabel: string
  cadenceDays: number
  /** Allowed pool: Hall = all 3, Bathroom = only mandar & chandru */
  eligiblePool: FlatmateId[]
  assignedTo: FlatmateId
  /** YYYY-MM-DD scheduled due date (empty string for unflagged on-demand chores like dustbins) */
  scheduledDate: string
  /** On-demand turn tracker (e.g. dustbins: anyone flags it full, 1-tap empty with defaultMinutes) */
  onDemand?: boolean
  /** Default minutes assumed in background when 1-tap completed (e.g. 5m for dustbins) */
  defaultMinutes?: number
  /** Map of YYYY-MM-DD -> array of EffortRecord (supports shared completion) */
  completedByDate: Record<string, EffortRecord[]>
  /** Defaults to 'after_contributor' */
  rotation?: RotationMode
  /** When set, the due date can be pushed by up to N days (needs peer approval) */
  maxPostponeDays?: number
  /** Original due date of the current cycle, set once a postponement is approved */
  postponedFrom?: string
  postponeRequest?: PostponeRequest
  /** Set when auto-adjusted because the originally assigned flatmate locked a day off */
  dayOffAdjusted?: {
    originalAssignee: FlatmateId
    originalDate: string
  }
}

export type AdhocDifficulty = 'light' | 'standard' | 'heavy'

export interface TaskScoreRule {
  /** Base effort points before friction */
  points: number
  /** Friction / ick-factor multiplier (e.g. 1.0, 1.25, 1.5, 2.0) */
  friction: number
}

export interface ScoringConfig {
  sessionTasks: Record<SessionTaskKind, TaskScoreRule>
  dailyCleanup: Record<DailyCleanupKind, TaskScoreRule>
  fixedChores: Record<string, TaskScoreRule>
  /** Added multiplier per extra eater beyond 1 (e.g. 0.4 => 2 eaters = 1.4x, 3 eaters = 1.8x) */
  cookEaterStep: number
  /** Whether solo meals (1 eater) count toward shared fairness */
  countSoloMeals: boolean
  /** Base points per 15 minutes for adhoc tasks */
  adhocPointsPer15m: number
  /** Friction multiplier by adhoc difficulty tag */
  adhocDifficultyFriction: Record<AdhocDifficulty, number>
}

export interface AdhocTask {
  id: string
  dateKey: string
  /** Original planned date when auto-carried over to a newer day */
  carriedOverFrom?: string
  title: string
  /** null = anyone can pick it up */
  plannedFor: FlatmateId | null
  createdBy: FlatmateId
  createdAt: string
  difficulty?: AdhocDifficulty
  records: EffortRecord[]
}

export interface PendingApprovalItem {
  key: string
  kind: 'effort' | 'postpone'
  dateKey: string
  zoneLabel: string
  taskTitle: string
  /** Who logged the effort / asked for the postponement */
  requestedBy: FlatmateId
  requestedAt: string
  /** Short right-side detail, e.g. "30m" or "→ Fri, 5 Dec" */
  detail: string
  /** Exact flatmates allowed to approve/reject this specific entry */
  eligibleApprovers: FlatmateId[]
  onApprove: (approverId: FlatmateId) => void
  onReject: (rejectorId: FlatmateId, reason: string) => void
}
