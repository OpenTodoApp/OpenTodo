// Quick add in a list (OpenSpec change add-task-button, design D2; add-row-c D4): beside the field, the
// calendar and the reminder's bell (quick-add-reminder), then ⋯, whose small card holds one button per field a mouse would
// otherwise type: Priority, Project and Label. Each starts its token at the end of the line and opens the line's own
// suggestions, as the phone's tool row does, so the parse stays the one model. A set priority or project has its words
// selected instead; Label always starts a new `@`, since a task takes several labels. A click keeps the focus in the field.
// A set tool takes the accent, and ⋯ does when one inside is set; no button in sight ever moves.
import { useEffect, useRef, useState } from 'react'
import type { Chip } from '../../lib/nlp'
import { t } from '../../lib/i18n'
import { Icon } from '../../ui'
import { FIELD_ICON, fieldOf, type FieldKind, type FieldRow } from './fields'
import { FIELD_NAME } from './FieldRows'
import { LineDateButton, type LineDate } from './LineDatePicker'
import { LineReminderButton, type LineReminder } from './LineReminder'

const LINE_TOOLS: FieldKind[] = ['priority', 'project', 'label']

export function LineTools({ chips, date, reminder, onEdit }: { chips: readonly Chip[]; date?: LineDate; reminder?: LineReminder; onEdit: (row: FieldRow, from: HTMLElement) => void }) {
  const [open, setOpen] = useState(false)
  const group = useRef<HTMLSpanElement>(null)
  // Escape or a press outside closes the card first; the row keeps its focus.
  useEffect(() => {
    if (!open) return
    // Escape is heard on the row's own form (not the window: the shortcut dispatcher owns that), before the field's.
    const form = group.current?.closest('form')
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false) } }
    const press = (e: PointerEvent) => { if (!group.current?.contains(e.target as Node)) setOpen(false) }
    form?.addEventListener('keydown', key, true)
    document.addEventListener('pointerdown', press, true)
    return () => { form?.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', press, true) }
  }, [open])
  const tools = LINE_TOOLS.map((kind) => {
    const chipIndex = chips.findIndex((c) => fieldOf(c.kind) === kind)
    return { kind, chipIndex, chip: chipIndex >= 0 ? chips[chipIndex] : undefined }
  })
  return (
    <span ref={group} className="relative flex items-center" role="group" aria-label={t('Add details')} data-quick-add-tools data-more-open={open || undefined}>
      {date && <LineDateButton date={date} onOpen={reminder?.hide} />}
      {reminder && <LineReminderButton reminder={reminder} onOpen={date?.hide} />}
      <button type="button" data-quick-add-more data-set={tools.some((x) => x.chip) ? '' : undefined} aria-label={t('More details')} aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}
        className="inline-flex h-7 w-7 items-center justify-center rounded-control text-faint hover:bg-hover hover:text-default max-sm:hidden">
        <Icon name="ellipsis" size={16} />
      </button>
      {/* Always rendered, shown while open: hidden, its buttons leave the tab order. */}
      <span className="quick-add-more-card" data-more-pop>
          {tools.map(({ kind, chip, chipIndex }) => (
            <button key={kind} type="button" data-quick-add-tool={kind} data-set={chip ? '' : undefined} aria-label={FIELD_NAME[kind]}
              onMouseDown={(e) => e.preventDefault()} onClick={(e) => { setOpen(false); onEdit(chip && kind !== 'label' ? { kind, chip, chipIndex } : { kind }, e.currentTarget) }}
              className={`flex h-8 w-full items-center gap-2 rounded-control px-2 text-body hover:bg-hover ${chip ? '' : 'text-default'}`}>
              <Icon name={FIELD_ICON[kind]} size={16} className={chip ? '' : 'text-faint'} />
              <span>{FIELD_NAME[kind]}</span>
            </button>
          ))}
      </span>
    </span>
  )
}
