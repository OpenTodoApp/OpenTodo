// The date tool of the phone's sheet (OpenSpec change phone-quickadd-date-picker), also
// opened on the web from the palette's When row and the line's calendar button
// (quick-add-calendar): under the
// line, the quick dates, the month and a row of times. A pick writes the date into the
// line as words the parser reads (lineDue, D1, D3), replacing the line's date rather
// than adding a second; Clear removes it. Due only (D2). Taps keep the focus in the
// line, so the keyboard stays up (D4); the controls still take focus from the keyboard.
import { type KeyboardEvent, type MouseEvent, type RefObject, useEffect, useId, useRef, useState } from 'react'
import { formatDate, formatTime, logicalToday, quickChoices } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { Chip, ParseContext } from '../../lib/nlp'
import { withDue } from '../../lib/nlp/lineDue'
import type { Due } from '../../lib/types'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { CalendarGrid } from '../datetime/DateField'
import { TimeField } from '../datetime/TimeField'
import { FloatingPanel, Icon } from '../../ui'
import { FIELD_ICON, fieldOf } from './fields'
import { composing } from '../../lib/composeKey'

const TIMES = ['09:00', '12:00', '17:00', '20:00']

/** The date tool's state: open or not, the line's due date and the pick that rewrites the line. */
export type LineDate = ReturnType<typeof useLineDate>

export function useLineDate({ input, value, chips, context, change }: {
  input: RefObject<HTMLTextAreaElement | null>
  value: string
  chips: readonly Chip[]
  /** The line's parse context; null while recognition is off (no date tool then). */
  context: () => Omit<ParseContext, 'dismissed'> | null
  change: (next: string) => void
}) {
  const panel = useLinePanel(value)
  const chip = chips.find((c) => c.kind === 'due')
  const due = chip ? (chip.value as Due) : null
  // Every word of the When field goes when a day is picked: "someday", "this week" and
  // "evening" too, not only a due date's (quick-add-calendar).
  const whenSpans = chips.filter((c) => fieldOf(c.kind) === 'when').flatMap((c) => c.spans)
  const pick = (next: Due | null) => {
    const ctx = context()
    if (!ctx) return
    const line = withDue(value, whenSpans, next, ctx)
    // On a line with nothing but the date, the caret goes before it, so the title is typed in front.
    const rest = withDue(value, whenSpans, null, ctx).trim()
    const at = rest ? line.length : 0
    change(line)
    requestAnimationFrame(() => {
      const el = input.current
      if (!el) return
      el.focus()
      el.setSelectionRange(at, at)
    })
  }
  return { ...panel, due, pick }
}

/**
 * A picker under quick add's line (the date's, the reminder's): open or not, its id, the button
 * a floating one sits next to (floating-surfaces D4), and Escape, which closes it first, before
 * the field or the dialog around it (quick-add-calendar). An emptied line closes it.
 */
export function useLinePanel(value: string) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (!value) setOpen(false) }, [value])
  const hide = () => setOpen(false)
  const escape = (e: KeyboardEvent) => {
    if (composing(e) || e.key !== 'Escape' || !open) return false
    e.stopPropagation()
    e.preventDefault()
    hide()
    return true
  }
  return { id, open, button, hide, escape, show: () => setOpen(true), toggle: () => setOpen((o) => !o) }
}

const ROW_SCROLL = '-mx-1 flex gap-0.5 overflow-x-auto [scrollbar-width:none]'
// On the floating surface the chips sit in a grid, so a longer translation wraps inside its
// cell instead of leaving a ragged second line (floating-surfaces D4).
const DATES_GRID = 'grid grid-cols-2 gap-0.5'
const TIMES_GRID = 'grid grid-cols-4 items-center gap-0.5'
const CELL = 'justify-center text-center'

/** An option of the line's pickers (dates, times, reminders). */
export const lineOption = (on: boolean) =>
  `touch-target inline-flex min-h-8 shrink-0 items-center rounded-control px-2.5 text-meta ${on ? 'bg-selected font-semibold text-strong' : 'text-muted hover:bg-sunken hover:text-default dark:hover:bg-raised'}`

export function LineDatePicker({ id, due, onPick, onKeyDown, today = logicalToday(), floating = false }: {
  id: string; due: Due | null; onPick: (due: Due | null) => void; onKeyDown?: (e: KeyboardEvent) => void; today?: string
  /** Drawn on a floating surface (LineDatePopover): no top hairline, and the chips in a grid instead of rows that scroll sideways. */
  floating?: boolean
}) {
  const { resolved } = useDateTimeFormat()
  const date = due?.date ?? null
  const time = due?.time
  const setDate = (iso: string) => onPick(time ? { date: iso, time } : { date: iso })
  const setTime = (next?: string) => onPick(next ? { date: date ?? today, time: next } : { date: date ?? today })
  // A tap on a button leaves the focus in the line; the time field takes it, to type a time.
  const keep = (e: MouseEvent) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault() }
  const cell = floating ? CELL : ''
  const noTime = (
    <button type="button" role="radio" aria-checked={!!date && !time} disabled={!date} className={`${lineOption(!!date && !time)} ${floating ? `${CELL} col-span-2` : ''} disabled:opacity-40`}
      onClick={() => setTime()}>{t('No time of day')}</button>
  )
  return (
    <div id={id} role="group" aria-label={t('When')} onMouseDown={keep} onKeyDown={onKeyDown} className={`space-y-2 ${floating ? 'p-2' : 'border-t border-default px-3 py-2'}`} data-line-date-picker>
      <div role="radiogroup" aria-label={t('Quick dates')} className={floating ? DATES_GRID : ROW_SCROLL} data-scroll-x={floating ? undefined : ''}>
        {quickChoices('due', today, resolved).map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={c.date === date} data-choice={c.id}
            aria-label={`${c.label}, ${formatDate(c.date as string, 'long', resolved)}`} className={`${lineOption(c.date === date)} ${cell}`}
            onClick={() => setDate(c.date as string)}>{c.label}</button>
        ))}
        {date && <button type="button" className={`${lineOption(false)} ${cell}`} onClick={() => onPick(null)} data-line-date-clear>{t('Clear', { context: 'value' })}</button>}
      </div>
      <CalendarGrid value={date} prefs={resolved} onPick={setDate} today={today} compact />
      <div role="radiogroup" aria-label={t('Time')} className={floating ? TIMES_GRID : `items-center ${ROW_SCROLL}`} data-scroll-x={floating ? undefined : ''}>
        {/* Floating: the four times on the first line, then No time of day and the time field, two cells each. */}
        {!floating && noTime}
        {TIMES.map((tm) => (
          <button key={tm} type="button" role="radio" aria-checked={time === tm} data-time={tm} className={`${lineOption(time === tm)} ${cell}`}
            onClick={() => setTime(tm)}>{formatTime(tm, resolved)}</button>
        ))}
        {floating && noTime}
        <TimeField label={t('Time')} hideLabel value={time ?? null} onChange={(next) => setTime(next ?? undefined)}
          className={floating ? 'col-span-2' : 'shrink-0'} inputClassName={floating ? 'w-full text-meta' : 'w-24 text-meta'} />
      </div>
    </div>
  )
}

/**
 * Quick add in a list: the calendar on a floating surface under its button (floating-surfaces
 * D4). The quick add line counts as inside, so pressing in its field keeps it open; a press or
 * the focus leaving the line and the panel closes it, as do Escape and the button. A pick keeps
 * it open, showing the picked day. Focus stays in the line; Escape inside it returns there.
 */
export function LineDatePopover({ date, field }: { date: LineDate; field: RefObject<HTMLTextAreaElement | null> }) {
  if (!date.open) return null
  return (
    <FloatingPanel anchor={date.button} scope="form[data-quick-add-layout]" returnFocus={field} onClose={date.hide} className="w-[23rem]">
      <LineDatePicker id={date.id} due={date.due} onPick={date.pick} floating />
    </FloatingPanel>
  )
}

/** Quick add in a list: the calendar button beside the field (quick-add-calendar). It keeps the focus in the line; a set date shows in the default tone, like the other field buttons (add-task-button D2). */
export function LineDateButton({ date, onOpen }: { date: LineDate; onOpen?: () => void }) {
  return (
    <button ref={date.button} type="button" data-quick-add-calendar onMouseDown={(e) => e.preventDefault()} onClick={() => { onOpen?.(); date.toggle() }}
      aria-label={t('Pick a date')} aria-expanded={date.open} aria-controls={date.id}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-control hover:bg-hover hover:text-default ${date.open ? 'bg-selected text-default' : date.due ? 'text-default' : 'text-faint'}`} data-set={date.due ? '' : undefined}>
      <Icon name={FIELD_ICON.when} size={16} />
    </button>
  )
}
