export type FlatmateId = 'chandru' | 'somil' | 'mandar'

export interface Flatmate {
  id: FlatmateId
  name: string
  short: string
  isAdmin: boolean
  accentBg: string
  accentText: string
  softBg: string
  dotHex: string
  auraTone: 'iris' | 'orchid' | 'apricot'
}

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

export type FixedZone = 'hall' | 'bathroom'

export interface FixedChore {
  id: string
  zone: FixedZone
  title: string
  cadenceLabel: string
  cadenceDays: number
  /** Allowed pool: Hall = all 3, Bathroom = only mandar & chandru */
  eligiblePool: FlatmateId[]
  assignedTo: FlatmateId
  /** YYYY-MM-DD scheduled due date */
  scheduledDate: string
  /** Map of YYYY-MM-DD -> array of EffortRecord (supports shared completion) */
  completedByDate: Record<string, EffortRecord[]>
}

export interface PendingApprovalItem {
  key: string
  dateKey: string
  zoneLabel: string
  taskTitle: string
  record: EffortRecord
  /** Exact flatmates allowed to approve/reject this specific entry */
  eligibleApprovers: FlatmateId[]
  onApprove: (approverId: FlatmateId) => void
  onReject: (rejectorId: FlatmateId, reason: string) => void
}
