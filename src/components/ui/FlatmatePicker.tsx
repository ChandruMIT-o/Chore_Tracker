import { Check, Sparkles } from 'lucide-react'
import { FLATMATES, displayPerson } from '../../data/initialChores'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { FlatmateId } from '../../types/chores'
import { FlatmateAvatar } from './FlatmateAvatar'

interface FlatmatePickerBaseProps {
  options: FlatmateId[]
  viewerId: FlatmateId
}

interface MultiPickerProps extends FlatmatePickerBaseProps {
  mode: 'multi'
  selected: FlatmateId[]
  onToggle: (id: FlatmateId) => void
  includeAnyone?: false
}

interface SinglePickerProps extends FlatmatePickerBaseProps {
  mode: 'single'
  selected: FlatmateId | null
  onSelect: (id: FlatmateId | null) => void
  includeAnyone?: boolean
}

type FlatmatePickerProps = MultiPickerProps | SinglePickerProps

/**
 * Tactile avatar-pill flatmate selector used on dark obsidian builder cards
 * (Kitchen "For whom", Adhoc "Who's on it", Crew "Day Offs").
 */
export function FlatmatePicker(props: FlatmatePickerProps) {
  const { options, viewerId } = props
  const includeAnyone = props.mode === 'single' && Boolean(props.includeAnyone)

  return (
    <div
      className={cn(
        'grid gap-2',
        includeAnyone
          ? 'grid-cols-2'
          : options.length === 2
            ? 'grid-cols-2'
            : 'grid-cols-3'
      )}
    >
      {includeAnyone && props.mode === 'single' && (
        <button
          type="button"
          onClick={() => {
            haptics.tick()
            props.onSelect(null)
          }}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-full py-2.5 px-3 text-xs font-extrabold transition-all active:scale-95 border',
            props.selected === null
              ? 'bg-[#B8F34E] text-[#111116] border-white/80 shadow-md'
              : 'bg-white/8 text-white/70 border-white/10 active:bg-white/15'
          )}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>Anyone</span>
          {props.selected === null && <Check className="h-3.5 w-3.5 shrink-0 stroke-[3]" />}
        </button>
      )}

      {options.map((id) => {
        const mate = FLATMATES[id]
        const active =
          props.mode === 'multi'
            ? props.selected.includes(id)
            : props.selected === id

        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              haptics.tick()
              if (props.mode === 'multi') {
                props.onToggle(id)
              } else {
                props.onSelect(id)
              }
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-full py-2 pl-2 pr-3 text-xs font-extrabold transition-all active:scale-95 border',
              active
                ? cn(mate.accentBg, mate.accentText, 'border-white/80 shadow-md')
                : 'bg-white/8 text-white/70 border-white/10 active:bg-white/15'
            )}
          >
            <FlatmateAvatar id={id} size="xs" />
            <span className="truncate">{displayPerson(id, viewerId)}</span>
            {active && <Check className="h-3.5 w-3.5 shrink-0 stroke-[3]" />}
          </button>
        )
      })}
    </div>
  )
}
