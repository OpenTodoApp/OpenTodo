// The month history of a habit (OpenSpec change habits, design D4): a grid of one
// month's days, derived on the device from the series and its occurrence records
// (lib/habits.ts), so it renders offline and needs no request. While Habits is on a
// past scheduled day opens Done, Tiny, Skipped, Clear and Note (habits-home D6,
// habit-notes D2); a day with a check-in note carries a small mark (habit-notes D3).
// Colours come from the design tokens and every state also differs by glyph or
// border, with the date and state in each cell's accessible name.
//
// Keyboard (WAI-ARIA grid): arrows move by a day or a week, Home and End go to
// the first and last day of the month, Page Up and Page Down change the month;
// moving past the month's edge turns the month. One cell holds the tab stop.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Icon, IconButton, type IconName } from '../ui'
import { addDaysISO, daysInMonth, logicalToday, weekday, weekdayLabel, monthName } from '../lib/dates'
import { editableDay, isAvoidHabit, monthGrid, shownState, type DayState, type HabitOptions } from '../lib/habits'
import { noteDatesOf } from '../lib/habitNotes'
import type { DayChoice } from '../lib/habitActions'
import type { Task } from '../lib/types'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { t } from '../lib/i18n'
import { DayMenu } from './habits/DayMenu'
import { dayLabel } from './habits/habitText'
import { inlineKey } from '../lib/direction'
export { dayLabel }

const CELL: Record<DayState, string> = {
  // The check is drawn in the surface colour: white in light, near-black on the brighter dark-mode green.
  done: 'bg-success text-surface',
  // Half filled (habits-home D8): the tiny version counts as done.
  tiny: 'border border-success bg-[linear-gradient(90deg,var(--color-success-soft)_50%,transparent_50%)] text-default',
  // Part of an amount (habit-targets D3): filled from the bottom, a dotted outline so it differs by shape.
  partial: 'border border-dotted border-success bg-[linear-gradient(0deg,var(--color-success-soft)_50%,transparent_50%)] text-default',
  skipped: 'border border-input bg-sunken text-muted',
  // Avoidance habit slip (habit-avoidance D4): calm bordered cell with an x glyph.
  slipped: 'border border-strong bg-sunken text-muted',
  // No danger colour for a missed day (habits-home "Forgiving measure"): a dashed outline.
  missed: 'border border-dashed border-strong bg-surface text-muted',
  // A target habit's day without a check-in (habit-targets D1): never missed, so no outline.
  rest: 'text-muted',
  pending: 'bg-accent-soft text-on-accent-soft',
  upcoming: 'border border-default bg-surface text-muted',
  blank: 'text-faint',
}
// In the habit's own hue (habits-complete D8), from data-hue on an ancestor; the shapes are the same.
const HUED: Partial<Record<DayState, string>> = {
  done: 'bg-hue-solid text-surface',
  tiny: 'border border-hue-solid bg-[linear-gradient(90deg,var(--hue-soft)_50%,transparent_50%)] text-default',
  partial: 'border border-dotted border-hue-solid bg-[linear-gradient(0deg,var(--hue-soft)_50%,transparent_50%)] text-default',
  pending: 'bg-hue-soft text-default',
}
const GLYPH: Partial<Record<DayState, IconName>> = { done: 'check', skipped: 'minus', slipped: 'x', pending: 'circle' }

function monthOf(iso: string): { year: number; month: number } {
  const [y, m] = iso.split('-').map(Number)
  return { year: y, month: m }
}

function shiftMonth(iso: string, n: number): string {
  const { year, month } = monthOf(iso)
  const idx = year * 12 + (month - 1) + n
  const y = Math.floor(idx / 12)
  const m = idx - y * 12 + 1
  const last = daysInMonth(y, m)
  const d = Math.min(Number(iso.slice(8, 10)), last)
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const monthNameOf = (year: number, month: number, withYear: boolean) =>
  monthName(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`, 'long', withYear)

export function HabitHistory({ series, records, today = logicalToday(), onPick, onNote, opts, hued = false }: {
  series: Task
  records: readonly Task[]
  today?: string
  /** Set a past day (habits-home D6); omitted while Habits is not on, which keeps the grid read-only. */
  onPick?: (date: string, choice: DayChoice) => void
  /** Open a past day's note (habit-notes D2). */
  onNote?: (date: string) => void
  /** The tallies and week start (habit-targets). */
  opts?: HabitOptions
  /** Drawn in the habit's hue at the page's size (habits-complete D8): 32 px days, the width below 640 px. */
  hued?: boolean
}) {
  // A day's box: 24 px in a block; on the habit's page 32 px, and below 640 px the width in seven square columns.
  const box = hued ? 'aspect-square w-full sm:h-8 sm:w-8 sm:aspect-auto' : 'h-6 w-6'
  const row = hued ? 'grid grid-cols-7 gap-1 sm:flex' : 'flex gap-1'
  const cellOf = (state: DayState) => (hued ? HUED[state] : undefined) ?? CELL[state]
  const dt = useDateTimeFormat()
  const [focus, setFocus] = useState(today)
  const moved = useRef(false)
  const grid = useRef<HTMLDivElement>(null)
  const { year, month } = monthOf(focus)
  const days = useMemo(() => monthGrid(series, records, year, month, today, opts), [series, records, year, month, today, opts])
  // Days with a check-in note get a small mark and "with a note" in their name (habit-notes D3).
  const notes = useMemo(() => noteDatesOf(series, records), [series, records])

  // Leading blanks so the first day falls under its weekday (week start follows the preference).
  const first = days[0].date
  const header = dt.weekDays(first)
  const lead = header.indexOf(first)
  const cells: ({ date: string; state: DayState; today: boolean } | null)[] = [...Array(lead).fill(null), ...days]
  while (cells.length % 7) cells.push(null)
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))

  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    grid.current?.querySelector<HTMLElement>(`[data-date="${focus}"]`)?.focus()
  }, [focus])

  const go = (date: string) => {
    moved.current = true
    setFocus(date)
  }
  const onKey = (e: KeyboardEvent) => {
    const last = days[days.length - 1].date
    const keys: Record<string, () => string> = {
      ArrowLeft: () => addDaysISO(focus, -1),
      ArrowRight: () => addDaysISO(focus, 1),
      ArrowUp: () => addDaysISO(focus, -7),
      ArrowDown: () => addDaysISO(focus, 7),
      Home: () => first,
      End: () => last,
      PageUp: () => shiftMonth(focus, -1),
      PageDown: () => shiftMonth(focus, 1),
    }
    const next = keys[inlineKey(e)]
    if (!next) return
    e.preventDefault()
    go(next())
  }

  const heading = monthNameOf(year, month, true)
  const headingId = `habit-month-${series.id}`
  return (
    <div className={`${hued ? 'w-full sm:w-fit' : 'w-fit'} space-y-1`} data-habit-history>
      <div className="flex items-center gap-1">
        <IconButton icon="chevron-left" size="sm" label={t('Previous month')} onClick={() => setFocus(shiftMonth(focus, -1))} />
        <p id={headingId} className="min-w-0 flex-1 text-center text-meta font-semibold text-default" aria-live="polite">{heading}</p>
        <IconButton icon="chevron-right" size="sm" label={t('Next month')} onClick={() => setFocus(shiftMonth(focus, 1))} />
      </div>
      <div ref={grid} role="grid" aria-labelledby={headingId} className={`flex ${hued ? 'w-full sm:w-fit' : 'w-fit'} flex-col gap-1`} onKeyDown={onKey}>
        <div role="row" className={row}>
          {header.map((d) => (
            <span key={d} role="columnheader" aria-label={weekday(d)} className={`flex ${hued ? 'h-6 w-full sm:w-8' : 'h-6 w-6'} items-center justify-center text-hint text-muted`}>
              {weekdayLabel(d)}
            </span>
          ))}
        </div>
        {weeks.map((week, w) => (
          <div key={w} role="row" className={row}>
            {week.map((c, i) => c ? (
              <span
                key={c.date}
                role="gridcell"
                data-date={c.date}
                data-state={c.state}
                aria-label={dayLabel(c.date, shownState(c, today), notes.has(c.date))}
                data-note={notes.has(c.date) || undefined}
                aria-current={c.today ? 'date' : undefined}
                aria-selected={c.date === focus}
                tabIndex={c.date === focus ? 0 : -1}
                onClick={() => setFocus(c.date)}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && e.currentTarget.querySelector('button')) { e.preventDefault(); e.currentTarget.querySelector('button')!.click() }
                }}
                className={`relative flex ${box} items-center justify-center rounded-chip focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus
                  ${cellOf(shownState(c, today))} ${c.today ? 'ring-1 ring-focus' : ''}`}
              >
                {onPick && editableDay(c, today)
                  ? <DayMenu cell={c} avoid={isAvoidHabit(series)} label={dayLabel(c.date, shownState(c, today), notes.has(c.date))} onPick={(choice) => onPick(c.date, choice)}
                    onNote={onNote ? () => onNote(c.date) : undefined}
                    trigger={<Glyph state={shownState(c, today)} date={c.date} />} triggerClassName={`flex ${hued ? 'h-full w-full' : 'h-6 w-6'} items-center justify-center rounded-chip`} />
                  : <Glyph state={shownState(c, today)} date={c.date} />}
                {notes.has(c.date) && <span aria-hidden="true" className="pointer-events-none absolute -bottom-0.5 inset-e-0 h-1.5 w-1.5 rounded-full border border-surface bg-accent" />}
              </span>
            ) : <span key={`blank-${w}-${i}`} role="gridcell" aria-hidden="true" className={box} />)}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A glyph for done, skipped and pending; the day number elsewhere, for orientation. */
function Glyph({ state, date }: { state: DayState; date: string }) {
  return GLYPH[state] ? <Icon name={GLYPH[state]!} size="xs" /> : <span aria-hidden="true" className="text-hint tabular-nums">{Number(date.slice(8))}</span>
}
