export type FlatmateId = 'chandru' | 'somil' | 'mandar'

export interface Flatmate {
  id: FlatmateId
  name: string
  short: string
  accentBg: string
  accentText: string
  softBg: string
  dotHex: string
  auraTone: 'iris' | 'orchid' | 'apricot'
}

export interface EffortRecord {
  doneBy: FlatmateId
  minutes: number
}

export type KitchenTaskKind =
  | 'prep'
  | 'infrared'
  | 'kitchen_top'
  | 'kitchen_floor'
  | 'dishwashing'
  | 'drying_closet'

export interface KitchenTaskDef {
  id: KitchenTaskKind
  title: string
  note: string
  group: 'cooking' | 'cleanup'
  frequencyTag: string
  requiresClosetItems?: boolean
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
  /** Map of YYYY-MM-DD -> EffortRecord (who + how many minutes) */
  completedByDate: Record<string, EffortRecord>
}
