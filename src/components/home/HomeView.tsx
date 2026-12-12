import { useState } from 'react'
import { toDateKey } from '../../data/initialChores'
import type { useChoreStore } from '../../state/useChoreStore'
import type { FixedZone, FlatmateId } from '../../types/chores'
import { AdhocSection } from './AdhocSection'
import { DateStripHeader } from './DateStripHeader'
import { DustbinSection } from './DustbinSection'
import { FixedChoreSection } from './FixedChoreSection'
import { KitchenSection } from './KitchenSection'

type ChoreStore = ReturnType<typeof useChoreStore>

interface HomeViewProps {
  viewerId: FlatmateId
  store: ChoreStore
  onOtherDayChange?: (isOtherDay: boolean) => void
}

export function HomeView({ viewerId, store, onOtherDayChange }: HomeViewProps) {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const selectedDateKey = toDateKey(selectedDate)
  const todayKey = toDateKey(store.today)

  const hallChores = store.fixedChores.filter((c) => c.zone === 'hall')
  const bathroomChores = store.fixedChores.filter((c) => c.zone === 'bathroom')
  const garbageChores = store.fixedChores.filter((c) => c.zone === 'garbage')
  const dayKitchen = store.getKitchenDay(selectedDateKey)

  /** Auto-open a zone only when something is due / logged on that date */
  const zoneActiveOn = (zone: FixedZone, key: string) =>
    store.fixedChores.some(
      (c) =>
        c.zone === zone &&
        ((c.onDemand
          ? Boolean(c.scheduledDate)
          : key === todayKey
            ? Boolean(c.scheduledDate) && c.scheduledDate <= key
            : c.scheduledDate === key) ||
          (c.completedByDate[key]?.length ?? 0) > 0)
    )
  const adhocActiveOn = (key: string) => store.adhocTasks.some((t) => t.dateKey === key)

  const [openSections, setOpenSections] = useState<{
    kitchen: boolean
    hall: boolean
    bathroom: boolean
    garbage: boolean
    adhoc: boolean
  }>(() => ({
    kitchen: true,
    hall: zoneActiveOn('hall', selectedDateKey),
    bathroom: zoneActiveOn('bathroom', selectedDateKey),
    garbage: zoneActiveOn('garbage', selectedDateKey),
    adhoc: adhocActiveOn(selectedDateKey),
  }))

  const handleSelectDate = (nextDate: Date) => {
    setSelectedDate(nextDate)
    const key = toDateKey(nextDate)
    onOtherDayChange?.(key !== todayKey)
    setOpenSections((prev) => ({
      kitchen: prev.kitchen,
      hall: zoneActiveOn('hall', key),
      bathroom: zoneActiveOn('bathroom', key),
      garbage: zoneActiveOn('garbage', key),
      adhoc: adhocActiveOn(key),
    }))
  }

  return (
    <div className="space-y-2">
      {/* Top: Swipeable Month Date Strip + Signed-in Profile + Right Calendar */}
      <DateStripHeader
        selectedDate={selectedDate}
        today={store.today}
        onSelectDate={handleSelectDate}
        viewerId={viewerId}
        syncStatus={store.syncStatus}
        syncError={store.syncError}
      />

      {/* Dynamic Kitchen Section */}
      <KitchenSection
        viewerId={viewerId}
        scoringConfig={store.scoringConfig}
        selectedDateKey={selectedDateKey}
        todayKey={todayKey}
        kitchenByDate={store.kitchenByDate}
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
        onAddSessionTaskLogsForDate={(dateKey, sessionId, taskId, people, mins) =>
          store.addSessionTaskLogs(dateKey, sessionId, taskId, people, mins)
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
        onAddDailyCleanupLogsForDate={(dateKey, taskId, people, mins) =>
          store.addDailyCleanupLogs(dateKey, taskId, people, mins)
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
        scoringConfig={store.scoringConfig}
        open={openSections.hall}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, hall: !prev.hall }))
        }
        chores={hallChores}
        selectedDateKey={selectedDateKey}
        todayKey={todayKey}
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
        scoringConfig={store.scoringConfig}
        open={openSections.bathroom}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, bathroom: !prev.bathroom }))
        }
        chores={bathroomChores}
        selectedDateKey={selectedDateKey}
        todayKey={todayKey}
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

      {/* Dustbins (On-demand turn rotation — mark full, 1-tap emptied = 5m) */}
      <DustbinSection
        viewerId={viewerId}
        scoringConfig={store.scoringConfig}
        open={openSections.garbage}
        onToggleOpen={() =>
          setOpenSections((prev) => ({ ...prev, garbage: !prev.garbage }))
        }
        chores={garbageChores}
        selectedDateKey={selectedDateKey}
        onMarkFull={(choreId) =>
          store.flagOnDemandChore(choreId, selectedDateKey, viewerId)
        }
        onClearFlag={(choreId) => store.clearOnDemandFlag(choreId)}
        onMarkEmptied={(choreId, doneBy, mins) =>
          store.addFixedChoreLogs(selectedDate, choreId, [doneBy], mins)
        }
        onUpdateRecord={(choreId, recId, mins) =>
          store.updateFixedChoreRecord(selectedDateKey, choreId, recId, mins)
        }
        onRemoveRecord={(choreId, recId) =>
          store.removeFixedChoreRecord(selectedDateKey, choreId, recId)
        }
      />

      {/* Adhoc one-off tasks planner */}
      <AdhocSection
        viewerId={viewerId}
        scoringConfig={store.scoringConfig}
        open={openSections.adhoc}
        onToggleOpen={() => setOpenSections((prev) => ({ ...prev, adhoc: !prev.adhoc }))}
        tasks={store.adhocTasks}
        selectedDateKey={selectedDateKey}
        onAddTask={(title, plannedFor, difficulty) =>
          store.addAdhocTask(selectedDateKey, title, plannedFor, viewerId, difficulty)
        }
        onRemoveTask={store.removeAdhocTask}
        onAddLogs={store.addAdhocLogs}
        onUpdateRecord={store.updateAdhocRecord}
        onRemoveRecord={store.removeAdhocRecord}
      />
    </div>
  )
}
