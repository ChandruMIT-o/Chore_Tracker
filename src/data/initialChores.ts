import type { FixedChore, Flatmate, FlatmateId, KitchenTaskDef } from '../types/chores'

export const FLATMATES: Record<FlatmateId, Flatmate> = {
  chandru: {
    id: 'chandru',
    name: 'Chandru',
    short: 'C',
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
    accentBg: 'bg-[#FF8A3D]',
    accentText: 'text-white',
    softBg: 'bg-[#FFF0E5] text-[#B84B00]',
    dotHex: '#FF7A21',
    auraTone: 'apricot',
  },
}

export const ALL_THREE: FlatmateId[] = ['chandru', 'somil', 'mandar']
export const BATHROOM_CREW: FlatmateId[] = ['mandar', 'chandru']

export const PRE_DIALS = [
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '45m', minutes: 45 },
  { label: '1h', minutes: 60 },
] as const

/** Returns "Me" when personId matches the phone owner's viewerId, otherwise their name */
export function displayPerson(personId: FlatmateId, viewerId: FlatmateId): string {
  return personId === viewerId ? 'Me' : FLATMATES[personId].name
}

/** Formats minutes cleanly: e.g. 15 -> "15m", 60 -> "1h", 75 -> "1h 15m" */
export function formatDuration(mins: number): string {
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  const rem = mins % 60
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`
}

export const KITCHEN_TASKS: KitchenTaskDef[] = [
  {
    id: 'prep',
    title: 'Prep Work',
    note: 'Chopping + putting things back in place',
    group: 'cooking',
    frequencyTag: 'Meal',
  },
  {
    id: 'infrared',
    title: 'On the Infrared',
    note: 'Active stove cooking',
    group: 'cooking',
    frequencyTag: 'Meal',
  },
  {
    id: 'dishwashing',
    title: 'Dishwashing',
    note: 'After cooking • fills drying closet',
    group: 'cleanup',
    frequencyTag: 'Post-meal',
  },
  {
    id: 'drying_closet',
    title: 'Empty Drying Closet',
    note: 'Put dry utensils back in place',
    group: 'cleanup',
    frequencyTag: 'Closet',
    requiresClosetItems: true,
  },
  {
    id: 'kitchen_top',
    title: 'Kitchen Top',
    note: 'Wipe counter & induction slab',
    group: 'cleanup',
    frequencyTag: 'Daily',
  },
  {
    id: 'kitchen_floor',
    title: 'Kitchen Floor',
    note: 'Sweep / spot clean kitchen floor',
    group: 'cleanup',
    frequencyTag: 'Daily',
  },
]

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

export function createInitialFixedChores(today: Date): FixedChore[] {
  const dayOfWeek = today.getDay()
  const daysUntilSat = (6 - dayOfWeek + 7) % 7
  const daysUntilSun = (7 - dayOfWeek + 7) % 7

  const todayKey = toDateKey(today)
  const satDate = toDateKey(addDays(today, daysUntilSat === 0 ? 1 : daysUntilSat))
  const sunDate = toDateKey(addDays(today, daysUntilSun === 0 ? 2 : daysUntilSun))
  const midMonthDate = toDateKey(addDays(today, 9))

  return [
    // 4) Hall Chores — Shared between all 3 (Chandru, Somil, Mandar)
    {
      id: 'hall-sweep',
      zone: 'hall',
      title: 'Sweep the Hall',
      cadenceLabel: 'Every 7 days',
      cadenceDays: 7,
      eligiblePool: ALL_THREE,
      assignedTo: 'chandru', // Shows "Me" due today when viewing as Chandru!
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

    // 5) Bathroom Chores — ONLY between Mandar and Chandru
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
  ]
}
