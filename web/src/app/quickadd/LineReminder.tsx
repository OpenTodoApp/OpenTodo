// The reminder tool of quick add (OpenSpec change quick-add-reminder): a bell after the date
// tool, on the phone's sheet and beside a list's line, that opens one row of presets. A pick
// writes reminder words into the line (lineReminder, D2), so the parser and the reminder chip
// stay the one model; Custom… starts the reminder word for a phrase typed by hand. The presets
// load with the first open (LineReminderPanel); the button and the open state are here.
import { type RefObject, Suspense } from 'react'
import { lazy } from '../../lib/lazy'
import type { Chip, ParseContext } from '../../lib/nlp'
import { Icon } from '../../ui'
import { FIELD_ICON } from './fields'
import { FIELD_NAME } from './FieldRows'
import { useLinePanel } from './LineDatePicker'

const Panel = lazy(() => import('./LineReminderPanel'))

/** The reminder tool's state, and what a pick needs to rewrite the line. */
export type LineReminder = ReturnType<typeof useLineReminder>

export function useLineReminder(line: {
  input: RefObject<HTMLTextAreaElement | null>
  value: string
  chips: readonly Chip[]
  /** The line's parse context; null while recognition is off (no reminder tool then). */
  context: () => Omit<ParseContext, 'dismissed'> | null
  change: (next: string) => void
}) {
  const panel = useLinePanel(line.value)
  return { ...panel, set: line.chips.some((c) => c.kind === 'reminder'), line }
}

/** The presets, under the phone's line or, `floating`, on a floating surface under a list's bell (floating-surfaces D4). */
export function LineReminderPicker({ reminder, floating = false }: { reminder: LineReminder; floating?: boolean }) {
  if (!reminder.open) return null
  return <Suspense fallback={null}><Panel reminder={reminder} floating={floating} /></Suspense>
}

/** Quick add in a list: the bell beside the calendar; a set reminder shows in the default tone. */
export function LineReminderButton({ reminder, onOpen }: { reminder: LineReminder; onOpen?: () => void }) {
  return (
    <button ref={reminder.button} type="button" data-quick-add-reminder onMouseDown={(e) => e.preventDefault()} onClick={() => { onOpen?.(); reminder.toggle() }}
      aria-label={FIELD_NAME.reminder} aria-expanded={reminder.open} aria-controls={reminder.id}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-control hover:bg-hover hover:text-default max-sm:hidden ${reminder.open ? 'bg-selected text-default' : reminder.set ? 'text-default' : 'text-faint'}`} data-set={reminder.set ? '' : undefined}>
      <Icon name={FIELD_ICON.reminder} size={16} />
    </button>
  )
}
