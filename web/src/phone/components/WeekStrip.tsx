// Upcoming's week on a phone (OpenSpec changes phone-modern-look D2, calm-mobile): the
// next seven days as fixed circles, each under its weekday with one dot when it holds
// tasks, kept at the top while the list scrolls. Tapping a day marks it and scrolls the
// list to its group; a day without tasks reads "Nothing planned" under the strip. The
// counts are the groups Upcoming already lists, so the strip and the list never
// disagree. A day's name is its visible weekday and date, then its number of tasks.
// While a task is dragged each day takes it as a drop and moves it to that day
// (OpenSpec change phone-delight, design D5).
import { useState } from 'react'
import { addDaysISO, formatDateParts } from '../../lib/dates'
import { t } from '../../lib/i18n'

export function WeekStrip({ today, counts, onDay }: { today: string; counts: ReadonlyMap<string, number>; onDay: (date: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(today, i + 1))
  const [picked, setPicked] = useState<string | null>(null)
  const empty = picked !== null && !(counts.get(picked) ?? 0)
  return (
    <div data-week-sticky className="sticky top-12 z-1 -mx-4 mb-3 border-b border-soft bg-canvas px-3 pb-2.5 pt-1">
      <ol aria-label={t('Next seven days')} data-week-strip className="flex justify-between">
        {days.map((date) => {
          const n = counts.get(date) ?? 0
          const on = date === picked
          return (
            <li key={date} className="min-w-0">
              {/* Every day takes a dragged task, as its group in the list does (phone-delight D5), an empty day too. */}
              <button type="button" onClick={() => { setPicked(date); if (n) onDay(date) }} aria-pressed={on} data-week-day={date} data-task-drop={`day:${date}`} data-picked={on || undefined}
                className="group flex w-11 flex-col items-center gap-1 rounded-control py-0.5 focus-visible:outline-2 focus-visible:outline-focus data-drop-active:bg-accent-soft data-drop-active:ring-2 data-drop-active:ring-accent">
                <span className={`text-hint font-semibold uppercase ${on ? 'text-accent' : 'text-muted'}`}>{formatDateParts(date, { weekday: 'short' })}</span>
                <span className={`flex size-9 items-center justify-center rounded-full text-title tabular-nums transition-colors duration-(--duration-ui) ${on ? 'bg-accent text-on-accent' : n ? 'text-strong' : 'text-faint'}`}>{formatDateParts(date, { day: 'numeric' })}</span>
                {/* The name is the visible weekday and date (WCAG 2.5.3), then the count the dot stands for. */}
                {n > 0 && <span className="sr-only">{`, ${t('{n, plural, one {# task} other {# tasks}}', { n })}`}</span>}
                <span aria-hidden data-week-dot={n > 0 || undefined} className={`size-1 rounded-full ${n ? 'bg-accent' : ''}`} />
              </button>
            </li>
          )
        })}
      </ol>
      {empty && <p role="status" data-week-empty className="px-1 pt-2 text-prose text-faint">{t('Nothing planned')}</p>}
    </div>
  )
}
