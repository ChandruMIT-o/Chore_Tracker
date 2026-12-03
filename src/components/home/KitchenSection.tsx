import { Check, ChefHat, Sparkles, Undo2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import {
  ALL_THREE,
  KITCHEN_TASKS,
  displayPerson,
  formatDuration,
} from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type {
  EffortRecord,
  FlatmateId,
  KitchenTaskDef,
  KitchenTaskKind,
} from '../../types/chores'
import { CollapsibleSectionCard, type AttentionState } from './CollapsibleSectionCard'
import { InlineEffortLogger } from './InlineEffortLogger'

interface KitchenSectionProps {
  viewerId: FlatmateId
  open: boolean
  onToggleOpen: () => void
  dayCompletions: Partial<Record<KitchenTaskKind, EffortRecord>>
  closetHasItems: boolean
  onToggleClosetManual: () => void
  onCompleteTask: (taskId: KitchenTaskKind, doneBy: FlatmateId, minutes: number) => void
  onUndoTask: (taskId: KitchenTaskKind) => void
}

export function KitchenSection({
  viewerId,
  open,
  onToggleOpen,
  dayCompletions,
  closetHasItems,
  onToggleClosetManual,
  onCompleteTask,
  onUndoTask,
}: KitchenSectionProps) {
  const [expandedTask, setExpandedTask] = useState<KitchenTaskKind | null>(null)

  const cookingTasks = KITCHEN_TASKS.filter((t) => t.group === 'cooking')
  const cleanupTasks = KITCHEN_TASKS.filter((t) => t.group === 'cleanup')

  const entries = Object.values(dayCompletions).filter(Boolean) as EffortRecord[]
  const doneCount = entries.length
  const totalMinutes = entries.reduce((sum, item) => sum + item.minutes, 0)
  const totalActive = closetHasItems || dayCompletions.drying_closet ? 6 : 5

  // Compute smart attention indicator for collapsible header
  const cookedWithoutDishwash =
    Boolean(dayCompletions.prep || dayCompletions.infrared) && !dayCompletions.dishwashing
  const closetPending = closetHasItems && !dayCompletions.drying_closet
  const dailySurfaceLeft = !dayCompletions.kitchen_top || !dayCompletions.kitchen_floor

  let attentionState: AttentionState = 'calm'
  let attentionLabel = 'All done'

  if (cookedWithoutDishwash) {
    attentionState = 'urgent-me'
    attentionLabel = 'Dishwash needed'
  } else if (closetPending) {
    attentionState = 'attention'
    attentionLabel = 'Closet full'
  } else if (dailySurfaceLeft || doneCount === 0) {
    attentionState = 'attention'
    attentionLabel = `${totalActive - doneCount} open`
  }

  const subtitle =
    totalMinutes > 0
      ? `${doneCount}/${totalActive} logged • ${formatDuration(totalMinutes)} today`
      : 'Cooking phases & daily cleanup'

  return (
    <CollapsibleSectionCard
      title="Kitchen"
      subtitle={subtitle}
      icon={<ChefHat className="h-5 w-5 stroke-[2.3]" />}
      iconBgClass="bg-[#ECEBFF] text-[#5E5CE6]"
      open={open}
      onToggleOpen={onToggleOpen}
      attentionState={attentionState}
      attentionLabel={attentionLabel}
    >
      {/* Cooking Phases */}
      <div className="space-y-1.5">
        <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
          Cooking Phases
        </div>
        {cookingTasks.map((task) => (
          <KitchenTaskRow
            key={task.id}
            task={task}
            viewerId={viewerId}
            record={dayCompletions[task.id]}
            isExpanded={expandedTask === task.id}
            onToggleExpand={() =>
              setExpandedTask((prev) => (prev === task.id ? null : task.id))
            }
            onLog={(person, minutes) => {
              onCompleteTask(task.id, person, minutes)
              setExpandedTask(null)
            }}
            onUndo={() => onUndoTask(task.id)}
          />
        ))}
      </div>

      {/* Cleanup */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between px-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]">
            <Sparkles className="h-3.5 w-3.5 text-[#C855F7]" />
            Cleanup
          </span>
          {!dayCompletions.drying_closet && (
            <button
              type="button"
              onClick={() => {
                haptics.tick()
                onToggleClosetManual()
              }}
              className="text-[11px] font-bold text-[#5E5CE6] active:opacity-70"
            >
              {closetHasItems ? 'Set closet empty' : 'Closet has dishes?'}
            </button>
          )}
        </div>

        {cleanupTasks.map((task) => {
          const lockedCloset =
            task.requiresClosetItems && !closetHasItems && !dayCompletions.drying_closet

          return (
            <KitchenTaskRow
              key={task.id}
              task={task}
              viewerId={viewerId}
              record={dayCompletions[task.id]}
              lockedCloset={lockedCloset}
              closetReady={Boolean(
                task.requiresClosetItems && closetHasItems && !dayCompletions.drying_closet
              )}
              isExpanded={expandedTask === task.id}
              onToggleExpand={() => {
                if (lockedCloset) return
                setExpandedTask((prev) => (prev === task.id ? null : task.id))
              }}
              onLog={(person, minutes) => {
                onCompleteTask(task.id, person, minutes)
                setExpandedTask(null)
              }}
              onUndo={() => onUndoTask(task.id)}
            />
          )
        })}
      </div>
    </CollapsibleSectionCard>
  )
}

function KitchenTaskRow({
  task,
  viewerId,
  record,
  lockedCloset = false,
  closetReady = false,
  isExpanded,
  onToggleExpand,
  onLog,
  onUndo,
}: {
  task: KitchenTaskDef
  viewerId: FlatmateId
  record?: EffortRecord
  lockedCloset?: boolean
  closetReady?: boolean
  isExpanded: boolean
  onToggleExpand: () => void
  onLog: (person: FlatmateId, minutes: number) => void
  onUndo: () => void
}) {
  return (
    <div
      className={cn(
        'rounded-[22px] transition-colors duration-100 border',
        record
          ? 'bg-[#F0FDF4] border-[#BBF7D0]'
          : lockedCloset
            ? 'bg-[#F5F4FA]/55 border-transparent opacity-55'
            : isExpanded
              ? 'bg-[#14141B] text-white border-[#14141B] shadow-lg'
              : closetReady
                ? 'bg-[#FFF3E6] border-[#FFC896]'
                : 'bg-[#F5F4FA] border-transparent'
      )}
    >
      <button
        type="button"
        disabled={lockedCloset}
        onClick={() => {
          if (record) {
            haptics.tick()
            onUndo()
            return
          }
          haptics.tick()
          onToggleExpand()
        }}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'text-[15px] font-extrabold tracking-tight',
                record
                  ? 'text-[#15803D] line-through decoration-[#15803D]/45'
                  : isExpanded
                    ? 'text-white'
                    : 'text-[#111116]'
              )}
            >
              {task.title}
            </span>
            {closetReady && !isExpanded && (
              <span className="rounded-full bg-[#FF7A21] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                Dishes inside
              </span>
            )}
          </div>
          <p
            className={cn(
              'mt-0.5 truncate text-xs font-medium',
              isExpanded ? 'text-white/60' : 'text-[#646373]'
            )}
          >
            {lockedCloset ? 'Unlocks after dishwashing' : task.note}
          </p>
        </div>

        {/* Right Badge */}
        {record ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#16A34A] px-3.5 py-2 text-xs font-extrabold text-white">
            <Check className="h-3.5 w-3.5 stroke-[3]" />
            <span>
              {displayPerson(record.doneBy, viewerId)} • {formatDuration(record.minutes)}
            </span>
            <Undo2 className="ml-0.5 h-3 w-3 opacity-75" />
          </span>
        ) : lockedCloset ? (
          <span className="shrink-0 rounded-full bg-white/80 px-3 py-1.5 text-xs font-bold text-[#646373]">
            Empty
          </span>
        ) : (
          <span
            className={cn(
              'shrink-0 rounded-full px-3.5 py-2 text-xs font-extrabold transition-colors',
              isExpanded ? 'bg-white/15 text-white' : 'bg-white text-[#111116] shadow-2xs'
            )}
          >
            {isExpanded ? 'Close' : 'Log'}
          </span>
        )}
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && !record && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRINGS.collapse}
            className="overflow-hidden"
          >
            <InlineEffortLogger
              eligiblePool={ALL_THREE}
              viewerId={viewerId}
              onSubmit={onLog}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
