// Date field of task editing (OpenSpec change date-time-preferences, design D4): a
// text field that shows the date in the user's format and accepts it typed, as ISO
// or as a phrase (tomorrow, fri), plus a calendar whose weeks start on the user's
// first day. The calendar is a role=grid month view operated by keyboard: arrows
// move by day and week, Page Up/Down by month, Home/End to the week's edges, Enter
// picks and Escape closes. With `inlineCalendar` (the "Date for N tasks" dialog,
// OpenSpec change date-dialog-calendar) the month shows under the field at once.
import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { addDaysISO, formatDate, logicalToday, weekStartOf, type ResolvedDateTime, formatDateParts, monthName } from '../../lib/dates'
import { addMonths } from '../../lib/nlp/dates'
import { loadQuickAddSettings, resolveLanguages } from '../../lib/nlp/settings'
import { IconButton, Popover, pickerField } from '../../ui'
import { Field, Input } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { parseDateInput } from './parse'
import { t, preferredLanguages } from '../../lib/i18n'
import { useResetOnChange } from '../../lib/useResetOnChange'
import { inlineKey } from '../../lib/direction'
import { composing } from '../../lib/composeKey'

export interface DateFieldProps {
  /** `YYYY-MM-DD`, or null when empty. */
  value: string | null
  onChange: (iso: string | null) => void
  label: string
  hideLabel?: boolean
  disabled?: boolean
  className?: string
  /** Width of the text field (Tailwind classes). */
  inputClassName?: string
  autoFocus?: boolean
  /** A message when a parsed date is not allowed here (it is then not saved), else null. */
  validate?: (iso: string) => string | null
  /**
   * The month calendar under the field, always shown, in place of the button that
   * opens it (date-dialog-calendar D1). A day picked there is always reported, even
   * the current value, so a dialog can close on it.
   */
  inlineCalendar?: boolean
  /** What stands in the empty field, in place of an example of a date. */
  placeholder?: string
  /** The first day the calendar offers: it opens there without a value, and earlier days are dimmed. */
  min?: string
}

/** The browser's languages for relative words, as quick add reads them. */
export function inputLanguages(): string[] {
  const browser = preferredLanguages()
  return resolveLanguages(loadQuickAddSettings(), browser)
}

export function DateField({ value, onChange, label, hideLabel, disabled, className, inputClassName = 'min-w-0 flex-1', autoFocus, validate, inlineCalendar = false, min, placeholder }: DateFieldProps) {
  const { resolved } = useDateTimeFormat()
  const shown = value ? formatDate(value, 'numeric', resolved) : ''
  const [draft, setDraft] = useState(shown)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const calendar = useRef<HTMLDivElement>(null)

  // A new value from outside (another device, the calendar) replaces the text.
  useResetOnChange([shown], () => { setDraft(shown); setError(null) })

  const commit = () => {
    const text = draft.trim()
    if (text === shown.trim()) return setError(null)
    if (!text) {
      setError(null)
      if (value !== null) onChange(null)
      return
    }
    const iso = parseDateInput(text, { today: logicalToday(), prefs: resolved, languages: inputLanguages() })
    if (!iso) {
      setError(t('Not a valid date. Try {example}, {iso} or “tomorrow”.', { example: formatDate(logicalToday(), 'numeric', resolved), iso: logicalToday() }))
      return
    }
    const refused = validate?.(iso)
    if (refused) return setError(refused)
    setError(null)
    setDraft(formatDate(iso, 'numeric', resolved))
    if (iso !== value) onChange(iso)
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e)) return
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    } else if (e.key === 'ArrowDown' && e.altKey) {
      e.preventDefault()
      // An inline calendar takes focus on its current day; else the popover opens.
      if (inlineCalendar) calendar.current?.querySelector<HTMLButtonElement>('[data-date][tabindex="0"]')?.focus()
      else setOpen(true)
    } else if (e.key === 'Escape' && draft !== shown) {
      // First Escape restores the shown value; the next one reaches the panel.
      e.stopPropagation()
      setDraft(shown)
      setError(null)
    }
  }

  const pick = (iso: string) => {
    const refused = validate?.(iso)
    setError(refused ?? null)
    if (!refused && (inlineCalendar || iso !== value)) onChange(iso)
  }
  // Inline, the field asks for focus only where there is a keyboard: on a touch-only
  // device its keyboard would cover the calendar (touch-sheet-focus).
  const focusProps = inlineCalendar && autoFocus ? pickerField() : { autoFocus }
  // Inline, typed text is committed by Enter or when focus leaves the field and the
  // calendar together: Tab into the month keeps it, and a pointer on the month never
  // takes focus from the field, so a clicked day is the one picked (date-dialog-calendar D3).
  const leaves = (e: FocusEvent<HTMLDivElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commit() }

  return (
    <div className={className} onBlur={inlineCalendar ? leaves : undefined}>
      <Field label={label} hideLabel={hideLabel} error={error}>
        <div className="flex items-center gap-1">
          <Input className={inputClassName} value={draft} disabled={disabled} autoComplete="off" spellCheck={false} {...focusProps}
            placeholder={placeholder ?? formatDate(min ?? logicalToday(), 'numeric', resolved)} aria-keyshortcuts="Alt+ArrowDown"
            onChange={(e) => setDraft(e.target.value)} onBlur={inlineCalendar ? undefined : commit} onKeyDown={onKey} />
          {!inlineCalendar && <IconButton ref={button} icon="calendar-days" label={t('Open calendar')} disabled={disabled}
            aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} />}
        </div>
      </Field>
      {inlineCalendar
        ? <div ref={calendar} className="mt-3" data-inline-calendar onMouseDown={(e) => e.preventDefault()}><CalendarGrid value={value} prefs={resolved} onPick={pick} min={min} compact /></div>
        : <Popover open={open} onClose={() => setOpen(false)} anchor={button} label={t('Choose a date')} width="sm:w-72" className="p-3">
          <CalendarGrid value={value} prefs={resolved} onPick={(iso) => { setOpen(false); pick(iso) }} min={min} />
        </Popover>}
    </div>
  )
}

const firstOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`
const fullDate = (iso: string) => formatDateParts(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** The month grid: six weeks starting on the preferred first day, one focusable day at a time. */
export function CalendarGrid({ value, prefs, onPick, today = logicalToday(), compact = false, marked, noted, min = '' }: {
  value: string | null
  prefs: ResolvedDateTime
  onPick: (iso: string) => void
  today?: string
  /** Inline in the When popover: smaller days and no hint line. */
  compact?: boolean
  /** One day to mark with a dot and name in its label, such as the deadline (inbox-means-unplaced D8). */
  marked?: { date: string; label: string }
  /** Days that hold something, each with a dot and named in its label, such as the days with a daily note (note-journal D2). */
  noted?: { days: ReadonlySet<string>; label: string }
  /** The first day offered. */
  min?: string
}) {
  const [cursor, setCursor] = useState(value ?? (min || today))
  const grid = useRef<HTMLTableElement>(null)
  const headingId = useId()
  const month = firstOfMonth(cursor)
  const days = useMemo(() => {
    const start = weekStartOf(month, prefs)
    return Array.from({ length: 42 }, (_, i) => addDaysISO(start, i))
  }, [month, prefs])
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7))

  // The focused day follows the cursor (roving tabindex).
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) return
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${cursor}"]`)?.focus()
  }, [cursor])

  const move = (next: string) => { moved.current = true; setCursor(next) }
  const shiftMonth = (n: number) => {
    const target = addMonths(cursor, n)
    move(target)
  }

  const onKey = (e: KeyboardEvent) => {
    const step: Record<string, () => void> = {
      ArrowLeft: () => move(addDaysISO(cursor, -1)),
      ArrowRight: () => move(addDaysISO(cursor, 1)),
      ArrowUp: () => move(addDaysISO(cursor, -7)),
      ArrowDown: () => move(addDaysISO(cursor, 7)),
      PageUp: () => shiftMonth(e.shiftKey ? -12 : -1),
      PageDown: () => shiftMonth(e.shiftKey ? 12 : 1),
      Home: () => move(weekStartOf(cursor, prefs)),
      End: () => move(addDaysISO(weekStartOf(cursor, prefs), 6)),
      Enter: () => onPick(cursor),
      ' ': () => onPick(cursor),
    }
    const fn = step[inlineKey(e)]
    if (!fn) return
    e.preventDefault()
    fn()
  }

  return (
    <div>
      <div className="mb-2 flex items-center gap-1">
        <IconButton icon="chevron-left" label={t('Previous month')} size="sm" onClick={() => shiftMonth(-1)} />
        <h3 id={headingId} className="flex-1 text-center text-body font-semibold text-default" aria-live="polite">{monthName(month, 'long', true)}</h3>
        <IconButton icon="chevron-right" label={t('Next month')} size="sm" onClick={() => shiftMonth(1)} />
      </div>
      {/* On touch no gap around the 44 px days, so seven fit a phone with a large text size (precision-polish-2). */}
      <table ref={grid} role="grid" aria-labelledby={headingId} className="w-full table-fixed border-collapse text-center text-body" onKeyDown={onKey}>
        <thead>
          <tr>
            {days.slice(0, 7).map((d) => (
              <th key={d} scope="col" className="pb-1 text-meta font-medium text-muted" abbr={formatDateParts(d, { weekday: 'long' })}>
                {formatDateParts(d, { weekday: 'short' })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const outside = d.slice(0, 7) !== month.slice(0, 7)
                const selected = d === value
                const isToday = d === today
                const isMarked = marked?.date === d
                const isNoted = !!noted?.days.has(d)
                return (
                  <td key={d} role="gridcell" aria-selected={selected} className="p-0.5 pointer-coarse:p-0">
                    <button type="button" data-date={d} tabIndex={d === cursor ? 0 : -1} data-autofocus={d === cursor ? '' : undefined}
                      aria-label={isMarked ? `${fullDate(d)}, ${marked.label}` : isNoted ? `${fullDate(d)}, ${noted?.label}` : fullDate(d)} aria-current={isToday ? 'date' : undefined}
                      data-marked={isMarked || undefined} aria-disabled={d < min || undefined}
                      onClick={() => onPick(d)}
                      className={[
                        `touch-target relative flex ${compact ? 'h-7 text-meta' : 'h-9'} w-full items-center justify-center rounded-control tabular-nums transition duration-(--duration-ui)`,
                        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus',
                        selected ? 'bg-accent font-semibold text-on-accent' : d < min ? 'cursor-not-allowed text-faint' : outside && !min ? 'text-faint hover:bg-sunken' : 'text-default hover:bg-sunken',
                        isToday && !selected ? d < min ? 'ring-1 ring-inset ring-default' : 'font-semibold text-accent ring-1 ring-inset ring-accent' : '',
                      ].join(' ')}>
                      {Number(d.slice(8))}
                      {isMarked && <span aria-hidden="true" className={`absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full ${selected ? 'bg-on-accent' : 'bg-warning'}`} />}
                      {isNoted && !isMarked && <span aria-hidden="true" data-noted className={`absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full ${selected ? 'bg-on-accent' : 'bg-accent'}`} />}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {compact
        ? <p className="sr-only">{t('Arrows move by day and week, Page Up and Page Down by month.')}</p>
        : <p className="mt-2 text-meta text-muted" data-kbd-hint>{t('Arrows move by day and week, Page Up and Page Down by month.')}</p>}
    </div>
  )
}
