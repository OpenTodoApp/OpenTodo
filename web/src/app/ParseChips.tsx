// The preview of a parsed line (OpenSpec changes nlp-quick-add and smart-title-tokens):
// one dismissible chip per recognised attribute in the words the task will read, and a
// grey chip for a #token that names no project or an &name that names no member or several people. Shared by quick add and the title
// editors, so a title typed in either place reads the same.
import { describeDue, formatDate, hhmmOf, logicalToday, todayISO } from '../lib/dates'
import { sectorLabel } from '../lib/sectorNames'
import { type Chip, describeOffset, findLabel, formatMinutes, type LabelRef, type ProjectRef, type ReminderPhrase, resolveReminder } from '../lib/nlp'
import type { Unmatched } from '../lib/nlp/parse'
import type { MemberRef, PersonRef } from '../lib/nlp/attributes'
import type { Due } from '../lib/types'
import { hueFor, Icon, Tooltip, type HueName } from '../ui'
import { msg, t, translatedMap } from '../lib/i18n'
import { ruleWords } from '../lib/recurrenceWords'
import { energyChipLabel, isEnergy } from '../lib/energy'
import { isNoPriority, priorityName, priorityShort } from '../lib/priority'
import { linkHost } from '../lib/nlp/links'

// Chip colours come from palette hues (design-system tokens), so both themes follow.
export const CHIP_HUE: Record<Chip['kind'], HueName> = {
  due: 'violet',
  deadline: 'red',
  start: 'violet',
  someday: 'slate',
  sector: 'violet',
  evening: 'indigo',
  daypart: 'indigo',
  project: 'slate',
  label: 'cyan',
  link: 'slate',
  priority: 'orange',
  estimate: 'green',
  spent: 'lime',
  recurrence: 'teal',
  reminder: 'yellow',
  energy: 'pink',
  assignee: 'blue',
  person: 'blue',
}

function dueInWords(due: Due): string {
  const words = describeDue(due)?.label ?? due.date
  const full = formatDate(due.date, 'long')
  return words.startsWith(t('Today')) || words.startsWith(t('Tomorrow')) ? `${words} · ${full}` : words
}

/** Project name with its parent path for nested projects: "Work › Docs". */
function projectPath(id: string, projects: readonly ProjectRef[]): string {
  const byId = new Map(projects.map((p) => [p.id, p]))
  const names: string[] = []
  const seen = new Set<string>()
  for (let p = byId.get(id); p && !seen.has(p.id) && names.length < 4; p = p.parent_id ? byId.get(p.parent_id) : undefined) {
    seen.add(p.id)
    names.unshift(p.name)
  }
  return names.join(' › ') || '?'
}

export function chipText(chip: Chip, projects: readonly ProjectRef[], labels: readonly LabelRef[], line?: { due: Due | null; datedByPhrase: boolean }): string {
  switch (chip.kind) {
    case 'recurrence':
      // Without a typed date the series starts on the rule's first occurrence (quick-add-recurrence D4).
      return line?.due && !line.datedByPhrase ? `${ruleWords(String(chip.value), true)} · ${formatDate(line.due.date, 'long')}` : ruleWords(String(chip.value), true)
    case 'reminder': {
      const r = chip.value as ReminderPhrase
      // Reminders are instants: the calendar date and clock of now, not the logical day (day-boundary D2).
      const now = new Date()
      const res = resolveReminder(r, line?.due ?? null, todayISO(now), hhmmOf(now))
      if (res.kind === 'absolute') return t('Remind {date}, {time}', { date: formatDate(res.date, 'long'), time: res.time })
      // A typed time on a date-only due reads as that time, not as hours after 09:00 (reminder-at-time D1).
      if (r.kind === 'moment' && line?.due && !line.due.time) return (r.date ?? line.due.date) === line.due.date ? t('Remind at {time}', { time: r.time }) : t('Remind {date}, {time}', { date: formatDate(r.date!, 'long'), time: r.time })
      return line?.due ? describeOffset(res.offsetMinutes) : `${describeOffset(res.offsetMinutes)} · ${t('needs a due date')}`
    }
    case 'due':
      return dueInWords(chip.value as Due)
    case 'someday':
      return t('Someday')
    case 'sector':
      return sectorLabel(String(chip.value), logicalToday())?.text ?? String(chip.value)
    case 'evening':
      return t('This Evening')
    case 'daypart':
      return chip.value === 'morning' ? t('Morning') : t('Afternoon')
    case 'start':
      return t('Starts {date}', { date: dueInWords(chip.value as Due) })
    case 'deadline':
      return t('Deadline {date}', { date: dueInWords({ date: chip.value as string }) })
    case 'project':
      return `#${projectPath(chip.value as string, projects)}`
    case 'label':
      return `@${findLabel(String(chip.value), labels)?.name ?? String(chip.value)}`
    case 'priority':
      // A `p4` chip reads "No priority", not "None" (priority-none).
      return isNoPriority(chip.value as number) ? priorityName(4) : priorityShort(chip.value as number)
    case 'estimate':
      return formatMinutes(chip.value as number)
    case 'energy':
      return isEnergy(chip.value) ? energyChipLabel(chip.value) : String(chip.value)
    case 'link':
      return linkHost(String(chip.value))
    case 'spent':
      return t('Spent {duration}', { duration: (chip.value as number) < 60 ? t('{n} min', { n: chip.value as number }) : formatMinutes(chip.value as number) })
    case 'assignee': {
      const m = chip.value as MemberRef
      return m.name || m.email || m.id
    }
    case 'person':
      return t('With {names}', { names: (chip.value as PersonRef).name })
  }
}

const KIND_NAME = translatedMap<Chip['kind']>({ due: msg('Due'), deadline: msg('Deadline'), start: msg('Start'), someday: msg('Someday'), sector: msg('Time sector'), evening: msg('Evening'), daypart: msg('Part of the day'), project: msg('Project'), label: msg('Label'), priority: msg('Priority'), estimate: msg('Estimate'), spent: msg('Time spent'), recurrence: msg('Repeats'), reminder: msg('Reminder'), energy: msg('Energy'), link: msg('Link'), assignee: msg('Assignee'), person: msg('Person') })


/** Why a token stays in the title; it never names anyone (quick-add-assignee D4). */
export function missText(m: Unmatched): string {
  const name = m.span.text.slice(1).replace(/[,;]+$/, '')
  if (m.of === 'person') return t('{count} people match “{name}”', { count: m.reason === 'ambiguous' ? m.count : 0, name })
  if (m.of === 'member') return m.reason === 'ambiguous' ? t('{count} members match “{name}”', { count: m.count, name }) : t('No member “{name}” · stays in the title', { name })
  return m.reason === 'ambiguous' ? t('{count} projects match “{name}”', { count: m.count, name: m.span.text.slice(1) }) : t('No project “{name}” · stays in the title', { name: m.span.text.slice(1) })
}

export interface ParseChipsProps {
  chips: readonly Chip[]
  misses?: readonly Unmatched[]
  projects: readonly ProjectRef[]
  labels: readonly LabelRef[]
  /** The chip Backspace highlighted, about to be dismissed. */
  highlight?: number | null
  line?: { due: Due | null; datedByPhrase: boolean }
  onDismiss: (chip: Chip) => void
  /** An unmatched chip was activated (reopen the list for its token). */
  onMiss?: (miss: Unmatched) => void
  /** The chip's words open its field to change it (add-row-c). */
  onEdit?: (chip: Chip, index: number, from: HTMLElement) => void
}

export function ParseChips({ chips, misses = [], projects, labels, highlight = null, line, onDismiss, onMiss, onEdit }: ParseChipsProps) {
  return (
    <>
      {chips.map((c, i) => {
        const text = chipText(c, projects, labels, line)
        const source = c.spans.map((s) => s.text).join(' … ')
        const label = c.kind === 'label' ? findLabel(String(c.value), labels) : undefined
        return (
          <Tooltip key={c.key} side="bottom" /* under the chip, never over the line being typed (reminder-at-time D3) */ label={t('{kind} from “{source}”', { kind: KIND_NAME[c.kind], source })}>
          <span
            data-chip={c.kind}
            data-hue={CHIP_HUE[c.kind]}
            className={`inline-flex items-center gap-1 rounded-full border border-hue-solid/40 bg-hue-soft py-0.5 ps-2 pe-1 text-hue ${highlight === i ? 'ring-2 ring-focus' : ''}`}
          >
            <span className="sr-only">{KIND_NAME[c.kind]}: </span>
            {label?.color && <span className="inline-block h-2 w-2 rounded-full bg-hue-solid" data-hue={hueFor(label.color)} aria-hidden="true" />}
            {c.kind === 'deadline' && <Icon name="hourglass" size="xs" />}
            {c.kind === 'start' && <Icon name="calendar-range" size="xs" />}
            {c.kind === 'someday' && <Icon name="archive" size="xs" />}
            {c.kind === 'evening' && <Icon name="moon" size="xs" />}
            {(c.kind === 'assignee' || c.kind === 'person') && <Icon name="user-round" size="xs" />}
            {onEdit
              ? <button type="button" data-chip-edit className="-my-1 inline-flex h-6 min-w-6 items-center justify-center rounded-chip hover:underline focus-visible:outline-2 focus-visible:outline-focus" onMouseDown={(e) => e.preventDefault()} onClick={(e) => onEdit(c, i, e.currentTarget)}>
                  {c.kind === 'label' && !label ? <span data-new-label>{t('New label “{name}”', { name: String(c.value) })}</span> : text}
                </button>
              : c.kind === 'label' && !label ? <span data-new-label>{t('New label “{name}”', { name: String(c.value) })}</span> : text}
            {/* The touch rule's 44 px minimum would blow the chip up to a box (subtask-line-tokens):
                the button stays 24 px and a transparent 44 px area around it (::after) takes the tap, as LabelChip's. */}
            <button
              type="button"
              data-chip-dismiss
              data-touch-exempt="hit-area"
              style={{ minWidth: 0, minHeight: 0 }}
              className="relative -my-1 inline-flex h-6 w-6 items-center justify-center rounded-full leading-none text-muted after:absolute after:-inset-2.5 hover:bg-sunken hover:text-default"
              aria-label={t('Keep “{source}” as text', { source })}
              // A press keeps focus in the field, as the sheet's and the palette's × do: a
              // title editor that lost focus would save the line as parsed (issue 1463).
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onDismiss(c)}
            >
              <Icon name="x" size="xs" />
            </button>
          </span>
          </Tooltip>
        )
      })}
      {misses.map((m) => (
        // A #token that names no project, or an &name no member of a shared project answers to, stays in
        // the title; the chip says why and reopens the list (smart-title-tokens D4, quick-add-assignee D4).
        <button key={`miss-${m.span.start}`} type="button" data-unmatched={m.reason} data-unmatched-of={m.of}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-input px-2 py-0.5 text-muted hover:bg-sunken dark:hover:bg-raised"
          onClick={() => onMiss?.(m)}>
          <Icon name={m.of === 'member' || m.of === 'person' ? 'user-round' : 'folder'} size="xs" className="text-faint" />
          {missText(m)}
        </button>
      ))}
    </>
  )
}
