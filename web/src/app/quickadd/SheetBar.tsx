// Quick add on a phone (OpenSpec change palette-quick-add, design D7;
// natural-language-capture "Quick add tools on a phone"): under the line, one neutral
// chip per understood attribute (× keeps its words as text), the day the list gives a
// task (Today's today, Upcoming's tomorrow) as a set date chip whose × leaves the task
// undated, Today, Tomorrow and Next week as dashed chips while there is no date (phone-delight D6), and a dashed
// placeholder for the project and the label while the line sets none; then a tool row that starts
// a token at the end of the line, a Notes tool that opens the notes field
// (quick-add-notes D2), and the send button. The date and the reminder (quick-add-reminder)
// tools open their pickers above the chips, one at a time. The buttons never take focus from the
// fields, so the keyboard stays up.
import { distinctChoices, logicalToday, quickChoices } from '../../lib/dates'
import { findLabel, type Chip, type LabelRef, type ProjectRef } from '../../lib/nlp'
import type { Due } from '../../lib/types'
import { t } from '../../lib/i18n'
import { Icon } from '../../ui'
import { chipText } from '../ParseChips'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { ProjectMark } from '../ProjectMark'
import { FIELD_ICON, fieldOf, type FieldKind, type QuickAddProject } from './fields'
import { FIELD_NAME } from './FieldRows'
import { LineDatePicker, type LineDate } from './LineDatePicker'
import { LineReminderPicker, type LineReminder } from './LineReminder'

// The dates a line without one offers in one tap (phone-delight D6), from the date picker's quick dates.
const DATE_CHIPS = new Set(['today', 'tomorrow', 'next-week'])

// The tools that start a token the line understands. A date has no token (dates are
// words, "tomorrow"): its tool opens the date picker instead (phone-quickadd-date-picker).
const TOOLS: FieldKind[] = ['priority', 'label', 'estimate', 'project']
const keepFocus = (e: React.MouseEvent) => e.preventDefault()
// One size for every chip of the row, set or dashed: 30 px, and on a touch screen the 44 px a button
// takes there (index.css), so a set chip is as tall as a dashed one and differs only in fill and border.
const CHIP = 'touch-target inline-flex h-[1.875rem] shrink-0 items-center gap-1.5 rounded-full border text-body'
const SET = `${CHIP} border-default bg-raised ps-2.5 pe-1 text-strong`
const DASHED = `${CHIP} border-dashed border-input px-2.5 text-faint`

/** The × of a set chip; it keeps the focus in the field. */
function ChipRemove({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded-full text-faint hover:bg-sunken hover:text-default" onMouseDown={keepFocus}
      aria-label={label} onClick={onRemove}>
      <Icon name="x" size="xs" />
    </button>
  )
}

export function chipWords(chip: Chip, projects: readonly ProjectRef[], labels: readonly LabelRef[], line?: { due: Due | null; datedByPhrase: boolean }): string {
  const text = chipText(chip, projects, labels, line)
  if (chip.kind === 'project') return text.slice(1)
  if (chip.kind === 'label') return findLabel(String(chip.value), labels) ? text.slice(1) : t('New label “{name}”', { name: String(chip.value) })
  return text
}

export function SheetBar({ chips, implied, projects, labels, line, onDismiss, onStart, canSend, energy = false, notes, date, reminder }: {
  chips: readonly Chip[]
  /** The list's day while the line names none (Today's today, Upcoming's tomorrow): a set date chip whose × drops it for this task. */
  implied?: { due: Due; drop: () => void } | null
  projects: readonly QuickAddProject[]
  labels: readonly LabelRef[]
  line?: { due: Due | null; datedByPhrase: boolean }
  onDismiss: (chip: Chip) => void
  /** Starts a field's token at the end of the line. */
  onStart: (kind: FieldKind) => void
  canSend: boolean
  /** The account offers energy (task-energy D3): a tool starts `~`, so a phone reaches the levels by touch. */
  energy?: boolean
  /** The notes field under the line (quick-add-notes D2): the last tool opens it and moves the caret there. */
  notes?: { open: boolean; start: () => void }
  /** The date tool (phone-quickadd-date-picker): opens the date picker above the chips. */
  date?: LineDate
  /** The reminder tool (quick-add-reminder): opens its presets above the chips. */
  reminder?: LineReminder
}) {
  const tools: FieldKind[] = energy ? [...TOOLS, 'energy'] : TOOLS
  const set = new Set(chips.map((c) => fieldOf(c.kind)))
  const placeholders = (['project', 'label'] as const).filter((k) => !set.has(k))
  const { resolved } = useDateTimeFormat()
  const dates = date && !set.has('when') && !implied ? distinctChoices(quickChoices('due', logicalToday(), resolved).filter((c) => DATE_CHIPS.has(c.id))) : []
  return (
    <div data-quick-add-sheet-bar>
      {/* The picker shows the list's day too; its Clear then removes that day, as the chip's × does. */}
      {date?.open && <LineDatePicker id={date.id} due={date.due ?? implied?.due ?? null} onPick={(next) => (next || date.due || !implied ? date.pick(next) : implied.drop())} onKeyDown={date.escape} />}
      {reminder && <LineReminderPicker reminder={reminder} />}
      {/* The chips wrap: a row that scrolls sideways fails reflow at 320 CSS px (WCAG 1.4.10, the accessibility gate's M18). */}
      <div className="flex flex-wrap gap-1.5 px-3 pb-3 pt-1" role="group" aria-label={t('Understood')}>
        {/* The list's day, worded as the chip of a typed date; its × saves the task without it. */}
        {implied && (
          <span data-sheet-chip="due" data-sheet-implied className={SET}>
            <Icon name={FIELD_ICON.when} size={14} className="text-muted" />
            <span className="sr-only">{FIELD_NAME.when}: </span>
            {chipText({ kind: 'due', key: 'implied', spans: [], value: implied.due }, projects, labels)}
            <ChipRemove label={t('No date')} onRemove={implied.drop} />
          </span>
        )}
        {chips.map((c) => {
          const project = c.kind === 'project' ? projects.find((p) => p.id === c.value) : undefined
          return (
            <span key={c.key} data-sheet-chip={c.kind} className={SET}>
              {project?.color
                ? <ProjectMark project={{ color: project.color, icon: project.icon }} size="xs" />
                : <Icon name={FIELD_ICON[fieldOf(c.kind)]} size={14} className="text-muted" />}
              <span className="sr-only">{FIELD_NAME[fieldOf(c.kind)]}: </span>
              {chipWords(c, projects, labels, line)}
              <ChipRemove label={t('Keep “{source}” as text', { source: c.spans.map((s) => s.text).join(' … ') })} onRemove={() => onDismiss(c)} />
            </span>
          )
        })}
        {/* A date in one tap: the same as the When tool's quick dates, so hidden from assistive technology like the placeholders. */}
        {dates.map((c) => (
          <button key={c.id} type="button" data-sheet-date={c.id} onMouseDown={keepFocus} onClick={() => date?.pick({ date: c.date as string })} aria-hidden="true" tabIndex={-1}
            className={DASHED}>
            <Icon name={FIELD_ICON.when} size={14} />{c.label}
          </button>
        ))}
        {/* A tap target for the same action as the toolbar's Project and Label below, so hidden from
            assistive technology and the tab order: a screen reader met each name twice. */}
        {placeholders.map((k) => (
          <button key={k} type="button" data-sheet-placeholder={k} onMouseDown={keepFocus} onClick={() => onStart(k)} aria-hidden="true" tabIndex={-1}
            className={DASHED}>
            <Icon name={FIELD_ICON[k]} size={14} />{FIELD_NAME[k]}
          </button>
        ))}
      </div>
      {/* Wraps at 320 CSS px, where seven tools and the send button are wider than the sheet (WCAG 1.4.10). */}
      <div className="flex flex-wrap items-center gap-1 border-t border-default px-2.5 py-2" role="toolbar" aria-label={t('Add details')}>
        {date && (
          <button type="button" data-sheet-tool="when" onMouseDown={keepFocus} onClick={() => { reminder?.hide(); date.toggle() }} aria-label={FIELD_NAME.when} aria-expanded={date.open} aria-controls={date.id}
            className={`inline-flex h-[2.375rem] w-[2.375rem] items-center justify-center rounded-control hover:bg-hover hover:text-default ${date.open ? 'bg-selected text-default' : 'text-muted'}`}>
            <Icon name={FIELD_ICON.when} size={18} />
          </button>
        )}
        {reminder && (
          <button type="button" data-sheet-tool="reminder" onMouseDown={keepFocus} onClick={() => { date?.hide(); reminder.toggle() }} aria-label={FIELD_NAME.reminder} aria-expanded={reminder.open} aria-controls={reminder.id}
            className={`inline-flex h-[2.375rem] w-[2.375rem] items-center justify-center rounded-control hover:bg-hover hover:text-default ${reminder.open ? 'bg-selected text-default' : 'text-muted'}`}>
            <Icon name={FIELD_ICON.reminder} size={18} />
          </button>
        )}
        {tools.map((k) => (
          <button key={k} type="button" data-sheet-tool={k} onMouseDown={keepFocus} onClick={() => onStart(k)} aria-label={FIELD_NAME[k]}
            className="inline-flex h-[2.375rem] w-[2.375rem] items-center justify-center rounded-control text-muted hover:bg-hover hover:text-default">
            <Icon name={FIELD_ICON[k]} size={18} />
          </button>
        ))}
        {notes && (
          <button type="button" data-sheet-tool="notes" onMouseDown={keepFocus} onClick={notes.start} aria-label={t('Notes')} aria-pressed={notes.open}
            className={`inline-flex h-[2.375rem] w-[2.375rem] items-center justify-center rounded-control hover:bg-hover hover:text-default ${notes.open ? 'text-default' : 'text-muted'}`}>
            <Icon name="text-quote" size={18} />
          </button>
        )}
        <button type="submit" onMouseDown={keepFocus} disabled={!canSend} aria-label={t('Add task')} data-sheet-send
          className="ms-auto inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent text-on-accent disabled:opacity-40">
          <Icon name="arrow-up" size={18} />
        </button>
      </div>
    </div>
  )
}
