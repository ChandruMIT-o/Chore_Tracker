import { useState } from 'react'
import { toDateKey } from '../../data/initialChores'
import type { useChoreStore } from '../../state/useChoreStore'
import type { FlatmateId } from '../../types/chores'
import { DateStripHeader } from './DateStripHeader'
import { FixedChoreSection } from './FixedChoreSection'
import { KitchenSection } from './KitchenSection'

type ChoreStore = ReturnType<typeof useChoreStore>

interface HomeViewProps {
  viewerId: FlatmateId
  onChangeViewer: (id: FlatmateId) => void
  store: ChoreStore
}

export function HomeView({ viewerId, onChangeViewer, store }: HomeViewProps) {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const selectedDateKey = toDateKey(selectedDate)

  const hallChores = store.fixedChores.filter((c) => c.zone === 'hall')
  const bathroomChores = store.fixedChores.filter((c) => c.zone === 'bathroom')
  const dayKitchen = store.getKitchenDay(selectedDateKey)

  const [openSections, setOpenSections] = useState<{
    kitchen: boolean
    hall: boolean
    bathroom: boolean
  }>(() => ({
    kitchen: true,
    hall: hallChores.some((c) => c.scheduledDate === selectedDateKey),
    bathroom: bathroomChores.some((c) => c.scheduledDate === selectedDateKey),
  }))

  const handleSelectDate = (nextDate: Date) => {
    setSelectedDate(nextDate)
    const key = toDateKey(nextDate)
    setOpenSections((prev) => ({
      kitchen: prev.kitchen,
      hall: store.fixedChores.some(
        (c) =>
          c.zone === 'hall' &&
          (c.scheduledDate === key || (c.completedByDate[key]?.length ?? 0) > 0)
      ),
      bathroom: store.fixedChores.some(
        (c) =>
          c.zone === 'bathroom' &&
          (c.scheduledDate === key || (c.completedByDate[key]?.length ?? 0) > 0)
      ),
    }))
  }

  return (
    <div className="space-y-2">
      {/* Top: Swipeable Month Date Strip + Active User ("Me") + Right Calendar */}
      <DateStripHeader
        selectedDate={selectedDate}
        today={store.today}
        onSelectDate={handleSelectDate}
        viewerId={viewerId}
        onChangeViewer={onChangeViewer}
      />

      {/* Dynamic Kitchen Section */}
      <KitchenSection
        viewerId={viewerId}
        open={openSections.kitchen}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, kitchen: !prev.kitchen }))
        }
        dayState={dayKitchen}
        onAddSession={(meal, eaters) =>
          store.addCookSession(selectedDateKey, meal, eaters)
        }
        onRemoveSession={(sessionId) =>
          store.removeCookSession(selectedDateKey, sessionId)
        }
        onAddSessionTaskLogs={(sessionId, taskId, people, mins) =>
          store.addSessionTaskLogs(selectedDateKey, sessionId, taskId, people, mins)
        }
        onUpdateSessionTaskRecord={(sessionId, taskId, recordId, mins) =>
          store.updateSessionTaskRecord(
            selectedDateKey,
            sessionId,
            taskId,
            recordId,
            mins
          )
        }
        onRemoveSessionTaskRecord={(sessionId, taskId, recordId) =>
          store.removeSessionTaskRecord(selectedDateKey, sessionId, taskId, recordId)
        }
        onAddDailyCleanupLogs={(taskId, people, mins) =>
          store.addDailyCleanupLogs(selectedDateKey, taskId, people, mins)
        }
        onUpdateDailyCleanupRecord={(taskId, recordId, mins) =>
          store.updateDailyCleanupRecord(selectedDateKey, taskId, recordId, mins)
        }
        onRemoveDailyCleanupRecord={(taskId, recordId) =>
          store.removeDailyCleanupRecord(selectedDateKey, taskId, recordId)
        }
        onToggleClosetManual={() => store.toggleClosetManual(selectedDateKey)}
      />

      {/* Hall Chores (Shared between all 3) */}
      <FixedChoreSection
        zone="hall"
        viewerId={viewerId}
        open={openSections.hall}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, hall: !prev.hall }))
        }
        chores={hallChores}
        selectedDateKey={selectedDateKey}
        onAddChoreLogs={(choreId, people, mins) =>
          store.addFixedChoreLogs(selectedDate, choreId, people, mins)
        }
        onUpdateChoreRecord={(choreId, recId, mins) =>
          store.updateFixedChoreRecord(selectedDateKey, choreId, recId, mins)
        }
        onRemoveChoreRecord={(choreId, recId) =>
          store.removeFixedChoreRecord(selectedDateKey, choreId, recId)
        }
      />

      {/* Bathroom Chores (Strictly between Mandar and Chandru) */}
      <FixedChoreSection
        zone="bathroom"
        viewerId={viewerId}
        open={openSections.bathroom}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, bathroom: !prev.bathroom }))
        }
        chores={bathroomChores}
        selectedDateKey={selectedDateKey}
        onAddChoreLogs={(choreId, people, mins) =>
          store.addFixedChoreLogs(selectedDate, choreId, people, mins)
        }
        onUpdateChoreRecord={(choreId, recId, mins) =>
          store.updateFixedChoreRecord(selectedDateKey, choreId, recId, mins)
        }
        onRemoveChoreRecord={(choreId, recId) =>
          store.removeFixedChoreRecord(selectedDateKey, choreId, recId)
        }
      />
    </div>
  )
}
