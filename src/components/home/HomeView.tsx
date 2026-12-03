import { useEffect, useMemo, useState } from 'react'
import { addDays, createInitialFixedChores, toDateKey } from '../../data/initialChores'
import type {
  EffortRecord,
  FixedChore,
  FlatmateId,
  KitchenTaskKind,
} from '../../types/chores'
import { DateStripHeader } from './DateStripHeader'
import { FixedChoreSection } from './FixedChoreSection'
import { KitchenSection } from './KitchenSection'

const STORAGE_KEY = 'flatsync_home_state_v2'

interface StoredHomeState {
  kitchenByDate: Record<string, Partial<Record<KitchenTaskKind, EffortRecord>>>
  closetFullByDate: Record<string, boolean>
  fixedChores: FixedChore[]
  fixedUndoSnapshots: Record<string, { scheduledDate: string; assignedTo: FlatmateId }>
}

function loadInitialState(today: Date): StoredHomeState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as StoredHomeState
      if (parsed && Array.isArray(parsed.fixedChores)) {
        return parsed
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    kitchenByDate: {},
    closetFullByDate: {},
    fixedChores: createInitialFixedChores(today),
    fixedUndoSnapshots: {},
  }
}

interface HomeViewProps {
  viewerId: FlatmateId
  onChangeViewer: (id: FlatmateId) => void
}

export function HomeView({ viewerId, onChangeViewer }: HomeViewProps) {
  const today = useMemo(() => new Date(), [])
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const [state, setState] = useState<StoredHomeState>(() => loadInitialState(new Date()))

  // Collapsible section states (sections with work due today start open; 0-due sections start collapsed!)
  const selectedDateKey = toDateKey(selectedDate)
  const hallChores = state.fixedChores.filter((c) => c.zone === 'hall')
  const bathroomChores = state.fixedChores.filter((c) => c.zone === 'bathroom')

  const [openSections, setOpenSections] = useState<{
    kitchen: boolean
    hall: boolean
    bathroom: boolean
  }>(() => ({
    kitchen: true,
    hall: hallChores.some((c) => c.scheduledDate === selectedDateKey),
    bathroom: bathroomChores.some((c) => c.scheduledDate === selectedDateKey),
  }))

  // When user swipes/taps to another date, smartly expand sections that have scheduled work on that date
  const handleSelectDate = (nextDate: Date) => {
    setSelectedDate(nextDate)
    const key = toDateKey(nextDate)
    setOpenSections((prev) => ({
      kitchen: prev.kitchen,
      hall: state.fixedChores.some(
        (c) => c.zone === 'hall' && (c.scheduledDate === key || Boolean(c.completedByDate[key]))
      ),
      bathroom: state.fixedChores.some(
        (c) =>
          c.zone === 'bathroom' && (c.scheduledDate === key || Boolean(c.completedByDate[key]))
      ),
    }))
  }

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage quota issues
    }
  }, [state])

  const dayKitchen = state.kitchenByDate[selectedDateKey] ?? {}
  const closetHasItems = Boolean(state.closetFullByDate[selectedDateKey])

  const handleCompleteKitchen = (
    taskId: KitchenTaskKind,
    doneBy: FlatmateId,
    minutes: number
  ) => {
    setState((prev) => {
      const prevDay = prev.kitchenByDate[selectedDateKey] ?? {}
      const nextCloset = { ...prev.closetFullByDate }

      if (taskId === 'dishwashing') {
        nextCloset[selectedDateKey] = true
      } else if (taskId === 'drying_closet') {
        nextCloset[selectedDateKey] = false
      }

      return {
        ...prev,
        closetFullByDate: nextCloset,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [selectedDateKey]: {
            ...prevDay,
            [taskId]: { doneBy, minutes },
          },
        },
      }
    })
  }

  const handleUndoKitchen = (taskId: KitchenTaskKind) => {
    setState((prev) => {
      const prevDay = { ...(prev.kitchenByDate[selectedDateKey] ?? {}) }
      delete prevDay[taskId]

      const nextCloset = { ...prev.closetFullByDate }
      if (taskId === 'dishwashing' && !prevDay.drying_closet) {
        nextCloset[selectedDateKey] = false
      } else if (taskId === 'drying_closet' && prevDay.dishwashing) {
        nextCloset[selectedDateKey] = true
      }

      return {
        ...prev,
        closetFullByDate: nextCloset,
        kitchenByDate: {
          ...prev.kitchenByDate,
          [selectedDateKey]: prevDay,
        },
      }
    })
  }

  const handleToggleClosetManual = () => {
    setState((prev) => ({
      ...prev,
      closetFullByDate: {
        ...prev.closetFullByDate,
        [selectedDateKey]: !prev.closetFullByDate[selectedDateKey],
      },
    }))
  }

  const handleCompleteFixed = (choreId: string, doneBy: FlatmateId, minutes: number) => {
    setState((prev) => {
      const snapshotKey = `${choreId}:${selectedDateKey}`
      const nextSnapshots = { ...prev.fixedUndoSnapshots }

      const nextFixed = prev.fixedChores.map((chore) => {
        if (chore.id !== choreId) return chore

        nextSnapshots[snapshotKey] = {
          scheduledDate: chore.scheduledDate,
          assignedTo: chore.assignedTo,
        }

        const pool = chore.eligiblePool
        const doneIndex = pool.indexOf(doneBy)
        const nextAssignee =
          doneIndex >= 0 ? pool[(doneIndex + 1) % pool.length] : pool[0]
        const nextDue = toDateKey(addDays(selectedDate, chore.cadenceDays))

        return {
          ...chore,
          assignedTo: nextAssignee,
          scheduledDate: nextDue,
          completedByDate: {
            ...chore.completedByDate,
            [selectedDateKey]: { doneBy, minutes },
          },
        }
      })

      return {
        ...prev,
        fixedChores: nextFixed,
        fixedUndoSnapshots: nextSnapshots,
      }
    })
  }

  const handleUndoFixed = (choreId: string) => {
    setState((prev) => {
      const snapshotKey = `${choreId}:${selectedDateKey}`
      const snap = prev.fixedUndoSnapshots[snapshotKey]
      const nextSnapshots = { ...prev.fixedUndoSnapshots }
      delete nextSnapshots[snapshotKey]

      const nextFixed = prev.fixedChores.map((chore) => {
        if (chore.id !== choreId) return chore
        const nextCompleted = { ...chore.completedByDate }
        delete nextCompleted[selectedDateKey]

        return {
          ...chore,
          scheduledDate: snap ? snap.scheduledDate : chore.scheduledDate,
          assignedTo: snap ? snap.assignedTo : chore.assignedTo,
          completedByDate: nextCompleted,
        }
      })

      return {
        ...prev,
        fixedChores: nextFixed,
        fixedUndoSnapshots: nextSnapshots,
      }
    })
  }

  return (
    <div className="space-y-2">
      {/* Top: Date Strip + Active User ("Me") Switcher + Right Month Calendar */}
      <DateStripHeader
        selectedDate={selectedDate}
        today={today}
        onSelectDate={handleSelectDate}
        viewerId={viewerId}
        onChangeViewer={onChangeViewer}
      />

      {/* Collapsible Kitchen Section */}
      <KitchenSection
        viewerId={viewerId}
        open={openSections.kitchen}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, kitchen: !prev.kitchen }))
        }
        dayCompletions={dayKitchen}
        closetHasItems={closetHasItems}
        onToggleClosetManual={handleToggleClosetManual}
        onCompleteTask={handleCompleteKitchen}
        onUndoTask={handleUndoKitchen}
      />

      {/* Collapsible Hall Chores Section */}
      <FixedChoreSection
        zone="hall"
        viewerId={viewerId}
        open={openSections.hall}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, hall: !prev.hall }))
        }
        chores={hallChores}
        selectedDateKey={selectedDateKey}
        onCompleteChore={handleCompleteFixed}
        onUndoChore={handleUndoFixed}
      />

      {/* Collapsible Bathroom Chores Section (Mandar & Chandru only) */}
      <FixedChoreSection
        zone="bathroom"
        viewerId={viewerId}
        open={openSections.bathroom}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, bathroom: !prev.bathroom }))
        }
        chores={bathroomChores}
        selectedDateKey={selectedDateKey}
        onCompleteChore={handleCompleteFixed}
        onUndoChore={handleUndoFixed}
      />
    </div>
  )
}
