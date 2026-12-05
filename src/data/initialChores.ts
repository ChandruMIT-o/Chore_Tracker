import type {
  DailyCleanupKind,
  FixedChore,
  Flatmate,
  FlatmateId,
  MealKind,
  SessionTaskKind,
} from '../types/chores'

export const FLATMATES: Record<FlatmateId, Flatmate> = {
  chandru: {
    id: 'chandru',
    name: 'Chandru',
    short: 'C',
    avatarUrl: '/chandru.png',
    isAdmin: true,
    accentBg: 'bg-[#5E5CE6]',
    accentText: 'text-white',
    softBg: 'bg-[#ECEBFF] text-[#3B38B8]',
    dotHex: '#5E5CE6',
    auraTone: 'iris',
  },
  somil: {
    id: 'somil',
    name: 'Somil',
    short: 'S',
    avatarUrl: '/somil.png',
    isAdmin: false,
    accentBg: 'bg-[#DF88FF]',
    accentText: 'text-[#111116]',
    softBg: 'bg-[#F9E8FF] text-[#8624AD]',
    dotHex: '#C855F7',
    auraTone: 'orchid',
  },
  mandar: {
    id: 'mandar',
    name: 'Mandar',
    short: 'M',
    avatarUrl: '/mandar.png',
    isAdmin: false,
    accentBg: 'bg-[#FF8A3D]',
    accentText: 'text-white',
    softBg: 'bg-[#FFF0E5] text-[#B84B00]',
    dotHex: '#FF7A21',
    auraTone: 'apricot',
  },
}

export const ALL_THREE: FlatmateId[] = ['chandru', 'somil', 'mandar']
export const BATHROOM_CREW: FlatmateId[] = ['mandar', 'chandru']

export const MEAL_OPTIONS: { id: MealKind; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'adhoc', label: 'Adhoc' },
]

export const SESSION_TASK_DEFS: {
  id: SessionTaskKind
  title: string
  note: string
  eatersOnly?: boolean
}[] = [
    {
      id: 'prep',
      title: 'Prep Work',
      note: 'Chopping + putting things back in place',
    },
    {
      id: 'infrared',
      title: 'On the Infrared',
      note: 'Active stove cooking',
    },
    {
      id: 'dishwashing',
      title: 'Dishwashing',
      note: 'After this cook • scoped to meal eaters',
      eatersOnly: true,
    },
  ]

export const DAILY_CLEANUP_DEFS: {
  id: DailyCleanupKind
  title: string
  note: string
  requiresClosetItems?: boolean
}[] = [
    {
      id: 'kitchen_top',
      title: 'Kitchen Top',
      note: 'Once a day • wipe counter & induction slab',
    },
    {
      id: 'kitchen_floor',
      title: 'Kitchen Floor',
      note: 'Once a day • sweep / clean kitchen floor',
    },
    {
      id: 'drying_closet',
      title: 'Empty Drying Closet',
      note: 'Put dry utensils back in place',
      requiresClosetItems: true,
    },
  ]

export const PRE_DIALS = [
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '45m', minutes: 45 },
  { label: '1h', minutes: 60 },
] as const

/** Returns "Me" when personId matches viewerId, otherwise their name */
export function displayPerson(personId: FlatmateId, viewerId: FlatmateId): string {
  return personId === viewerId ? 'Me' : FLATMATES[personId].name
}

/** Formats a list of flatmates relative to viewerId: e.g. "Me & Somil" or "All 3" */
export function formatEatersList(eaters: FlatmateId[], viewerId: FlatmateId): string {
  if (eaters.length === 3) return 'All 3'
  const sorted = eaters.includes(viewerId)
    ? [viewerId, ...eaters.filter((id) => id !== viewerId)]
    : eaters
  const names = sorted.map((id) => displayPerson(id, viewerId))
  if (names.length === 1) return `Only ${names[0]}`
  return `${names[0]} & ${names[1]}`
}

/**
 * Computes who is allowed to approve a specific EffortRecord:
 * - Never the person who logged the work (`doneBy`)
 * - Bathroom: strictly the other member of BATHROOM_CREW (if Chandru logged -> only Mandar; if Mandar logged -> only Chandru)
 * - Kitchen Cook Session: the other people in `session.eaters` (plus Chandru as admin if `doneBy !== 'chandru'`; if solo meal, other flatmates)
 * - Hall / Daily Kitchen: other members of the shared pool (plus Chandru as admin if `doneBy !== 'chandru'`)
 */
export function getEligibleApprovers(params: {
  doneBy: FlatmateId
  scope: 'bathroom' | 'hall' | 'garbage' | 'adhoc' | 'cook_session' | 'daily_kitchen'
  eaters?: FlatmateId[]
}): FlatmateId[] {
  const { doneBy, scope, eaters } = params

  if (scope === 'bathroom') {
    // Strictly between Mandar and Chandru only
    return BATHROOM_CREW.filter((id) => id !== doneBy)
  }

    if (scope === 'hall' || scope === 'garbage' || scope === 'adhoc') {
      return ALL_THREE.filter((id) => id !== doneBy)
    }

    // Cook session or daily kitchen: depends on who the cooking was happening for
    const mealParticipants = eaters && eaters.length > 0 ? eaters : ALL_THREE
    const othersInMeal = mealParticipants.filter((id) => id !== doneBy)

    const approverSet = new Set<FlatmateId>(othersInMeal)
    // Chandru is admin and can always approve other people's entries
    if (doneBy !== 'chandru') {
      approverSet.add('chandru')
    }

    // Edge case: solo meal cooked by someone only for themselves -> allow other flatmates so it's never stuck
    if (approverSet.size === 0) {
      for (const id of ALL_THREE) {
        if (id !== doneBy) approverSet.add(id)
      }
    }

    return Array.from(approverSet)
  }

  export function formatDuration(mins: number): string {
    if (mins < 60) return `${mins}m`
    const h = Math.floor(mins / 60)
    const rem = mins % 60
    return rem === 0 ? `${h}h` : `${h}h ${rem}m`
  }

  export function toDateKey(date: Date): string {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  export function addDays(base: Date, offset: number): Date {
    const next = new Date(base)
    next.setDate(next.getDate() + offset)
    return next
  }

  export function parseDateKey(yyyyMmDd: string): Date {
    const [y, m, d] = yyyyMmDd.split('-').map(Number)
    return new Date(y, m - 1, d)
  }

  const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
  const MONTHS_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ] as const

  /** "Fri, 5 Dec" */
  export function formatShortDate(yyyyMmDd: string): string {
    const dt = parseDateKey(yyyyMmDd)
    return `${WEEKDAYS_SHORT[dt.getDay()]}, ${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]}`
  }

  /** Whole-day difference b - a for YYYY-MM-DD keys */
  export function diffDays(aKey: string, bKey: string): number {
    const ms = parseDateKey(bKey).getTime() - parseDateKey(aKey).getTime()
    return Math.round(ms / 86_400_000)
  }

  /** Quick-pick titles for the adhoc planner */
  export const ADHOC_SUGGESTIONS = [
    'Grocery run',
    'Water can refill',
    'Clean the fridge',
    'Gas / utility call',
    'Fix something',
    'Deep clean',
  ] as const

  export function createInitialFixedChores(today: Date): FixedChore[] {
    const dayOfWeek = today.getDay()
    const daysUntilSat = (6 - dayOfWeek + 7) % 7
    const daysUntilSun = (7 - dayOfWeek + 7) % 7

    const todayKey = toDateKey(today)
    const satDate = toDateKey(addDays(today, daysUntilSat === 0 ? 1 : daysUntilSat))
    const sunDate = toDateKey(addDays(today, daysUntilSun === 0 ? 2 : daysUntilSun))
    const midMonthDate = toDateKey(addDays(today, 9))

    return [
      {
        id: 'hall-sweep',
        zone: 'hall',
        title: 'Sweep the Hall',
        cadenceLabel: 'Every 7 days',
        cadenceDays: 7,
        eligiblePool: ALL_THREE,
        assignedTo: 'chandru',
        scheduledDate: todayKey,
        completedByDate: {},
      },
      {
        id: 'hall-tv-table',
        zone: 'hall',
        title: 'Clean TV Glass Table',
        cadenceLabel: 'Every 7 days',
        cadenceDays: 7,
        eligiblePool: ALL_THREE,
        assignedTo: 'somil',
        scheduledDate: satDate,
        completedByDate: {},
      },
      {
        id: 'hall-mop',
        zone: 'hall',
        title: 'Mop the Hall',
        cadenceLabel: 'Once a month',
        cadenceDays: 30,
        eligiblePool: ALL_THREE,
        assignedTo: 'mandar',
        scheduledDate: midMonthDate,
        completedByDate: {},
      },
      {
        id: 'bath-basin',
        zone: 'bathroom',
        title: 'Clean the Basin',
        cadenceLabel: 'Once a week',
        cadenceDays: 7,
        eligiblePool: BATHROOM_CREW,
        assignedTo: 'mandar',
        scheduledDate: satDate,
        completedByDate: {},
      },
      {
        id: 'bath-floor',
        zone: 'bathroom',
        title: 'Bathroom Floor Cleaning',
        cadenceLabel: 'Once a week',
        cadenceDays: 7,
        eligiblePool: BATHROOM_CREW,
        assignedTo: 'chandru',
        scheduledDate: sunDate,
        completedByDate: {},
      },
      {
        id: 'bath-toilet',
        zone: 'bathroom',
        title: 'Clean the Toilet',
        cadenceLabel: 'Once a week',
        cadenceDays: 7,
        eligiblePool: BATHROOM_CREW,
        assignedTo: 'mandar',
        scheduledDate: sunDate,
        completedByDate: {},
      },
      {
        id: 'bin-kitchen',
        zone: 'garbage',
        title: 'Kitchen Dustbin',
        cadenceLabel: 'On demand • Turn rotation',
        cadenceDays: 0,
        eligiblePool: ALL_THREE,
        assignedTo: 'chandru',
        scheduledDate: '',
        completedByDate: {},
        rotation: 'fixed',
        onDemand: true,
        defaultMinutes: 5,
      },
      {
        id: 'bin-hall',
        zone: 'garbage',
        title: 'Hall Dustbin',
        cadenceLabel: 'On demand • Turn rotation',
        cadenceDays: 0,
        eligiblePool: ALL_THREE,
        assignedTo: 'somil',
        scheduledDate: '',
        completedByDate: {},
        rotation: 'fixed',
        onDemand: true,
        defaultMinutes: 5,
      },
    ]
  }
