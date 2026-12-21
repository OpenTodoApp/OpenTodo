// Quick add in a list (OpenSpec change add-task-button, design D2): beside the field, the
// calendar, the reminder's bell (quick-add-reminder) and one compact button per field a mouse would otherwise type: Priority,
// Project and Label. Each starts its token at the end of the line and opens the line's own suggestions, as the phone's tool row does, so
// the parse stays the one model. A set priority or project has its words selected
// instead; Label always starts a new `@`, since a task takes several labels. A click keeps the focus in the field.
import type { Chip } from '../../lib/nlp'
import { t } from '../../lib/i18n'
import { Icon } from '../../ui'
import { FIELD_ICON, fieldOf, type FieldKind, type FieldRow } from './fields'
import { FIELD_NAME } from './FieldRows'
import { LineDateButton, type LineDate } from './LineDatePicker'
import { LineReminderButton, type LineReminder } from './LineReminder'

const LINE_TOOLS: FieldKind[] = ['priority', 'project', 'label']

export function LineTools({ chips, date, reminder, onEdit }: { chips: readonly Chip[]; date?: LineDate; reminder?: LineReminder; onEdit: (row: FieldRow, from: HTMLElement) => void }) {
  return (
    <span className="flex items-center" role="group" aria-label={t('Add details')} data-quick-add-tools>
      {date && <LineDateButton date={date} onOpen={reminder?.hide} />}
      {reminder && <LineReminderButton reminder={reminder} onOpen={date?.hide} />}
      {LINE_TOOLS.map((kind) => {
        const chipIndex = chips.findIndex((c) => fieldOf(c.kind) === kind)
        const chip = chipIndex >= 0 ? chips[chipIndex] : undefined
        return (
          <button key={kind} type="button" data-quick-add-tool={kind} data-set={chip ? '' : undefined} aria-label={FIELD_NAME[kind]}
            onMouseDown={(e) => e.preventDefault()} onClick={(e) => onEdit(chip && kind !== 'label' ? { kind, chip, chipIndex } : { kind }, e.currentTarget)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-control hover:bg-hover hover:text-default max-sm:hidden ${chip ? 'text-default' : 'text-faint'}`}>
            <Icon name={FIELD_ICON[kind]} size={16} />
          </button>
        )
      })}
    </span>
  )
}
