// One month of the Quarter view (OpenSpec change calendar-quarter-and-plan-polish, D1
// and D2): Month's bordered grid with its weekday names and day numbers, the weeks
// stretched to the page's height, and on each day its first three things as marks in
// their Colour by hue (solid for a task, dashed for a repeating occurrence), with their
// titles where the cell is wide enough, then "+N". Plain cells, no hooks or state per
// cell; the keyboard grid, the tip and the drill-down live in MonthsSpanView.
import { formatDateParts } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { YearDay, YearMark } from '../../lib/yearView'
import type { HueName } from '../../ui'

export function QuarterCells({ weeks, month, today, focused, tipped, weekdays, interactive, day, events, over, hueOf, label, tipId }: {
  /** The month's weeks, padded with blank weeks so the three months of a row line up. */
  weeks: string[][]
  month: string
  today: string
  focused: string
  /** The day whose tip is open. */
  tipped?: string
  /** The weekday names, narrow and short: the narrow ones while three months share a small window. */
  weekdays: { narrow: string; short: string }[]
  interactive: boolean
  day: (d: string) => YearDay
  events: (d: string) => number
  over: (d: string, day: YearDay) => boolean
  hueOf: (task: YearMark['task']) => HueName
  label: string
  tipId: string
}) {
  const g = interactive
  return (
    <div role={g ? 'grid' : undefined} aria-label={g ? t('{title} calendar', { title: label }) : undefined} aria-readonly={g ? true : undefined}
      className="flex w-full min-w-0 flex-1 select-none flex-col" data-year-cells={month} data-quarter-cells={month}>
      <div role={g ? 'row' : undefined} className="grid grid-cols-7 border-b border-default">
        {weekdays.map((w, i) => (
          <div key={i} role={g ? 'columnheader' : undefined} aria-label={w.short} className="truncate px-0.5 py-1 text-center text-hint font-medium text-muted">
            <span aria-hidden className="@3xl/quarter:hidden">{w.narrow}</span><span aria-hidden className="hidden @3xl/quarter:inline">{w.short}</span>
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0]} role={g ? 'row' : undefined} className={`grid flex-1 grid-cols-7 ${g ? 'min-h-14' : 'min-h-11'}`}>
          {week.map((d) => {
            if (d.slice(0, 7) !== month) return <div key={d} role={g ? 'gridcell' : undefined} data-quarter-empty className="ui-quarter-outside min-w-0 border-b border-s border-default first:border-s-0" />
            const x = day(d)
            const isOver = over(d, x)
            const isFocused = g && d === focused
            const evs = events(d)
            const past = d < today
            const rest = x.count - x.marks.length
            const name = [formatDateParts(d, { day: 'numeric', month: 'long' }), x.count ? t('{n, plural, one {# task} other {# tasks}}', { n: x.count }) : '', evs ? t('{n, plural, one {# event} other {# events}}', { n: evs }) : '', isOver ? t('over capacity') : ''].filter(Boolean).join(', ')
            return (
              <div key={d} role={g ? 'gridcell' : undefined} tabIndex={g ? (isFocused ? 0 : -1) : undefined} data-year-day={g ? d : undefined} data-count={x.count}
                aria-selected={g ? isFocused : undefined} aria-current={d === today ? 'date' : undefined} aria-describedby={g && d === tipped && (x.count > 0 || evs > 0) ? tipId : undefined}
                {...(isOver ? { 'data-over': '' } : {})} {...(evs ? { 'data-events': evs } : {})}
                className={`relative flex min-w-0 flex-col gap-0.5 border-b border-s border-default p-0.5 outline-none @3xl/quarter:p-1 first:border-s-0 ${g ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-focus' : ''} ${isFocused ? 'bg-accent-soft/40' : g ? 'pointer-fine:hover:bg-hover' : ''}`}>
                <span className="sr-only">{name}</span>
                <div aria-hidden className="flex min-w-0 items-center justify-between gap-0.5">
                  <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-hint tabular-nums @3xl/quarter:h-6 @3xl/quarter:min-w-6 @3xl/quarter:text-meta ${d === today ? 'bg-accent font-semibold text-on-accent' : past ? 'text-faint' : 'text-default'}`}>{Number(d.slice(8))}</span>
                  <span className="flex shrink-0 items-center gap-0.5">
                    {evs > 0 && <span data-event-mark className="ui-event-mark" />}
                    {isOver && <span data-over-mark className="size-1.5 rounded-full bg-danger" />}
                  </span>
                </div>
                {x.marks.length > 0 && (
                  <div aria-hidden className="@container/quarter-marks flex min-w-0 flex-col gap-0.5">
                    {x.marks.map((m, i) => (
                      <span key={i} data-quarter-mark={m.projected ? 'projected' : 'task'} data-hue={hueOf(m.task)}
                        className={`ui-block ui-block--row ui-quarter-mark ${m.projected ? 'ui-block--projected' : ''} ${past && !m.projected ? 'ui-block--past' : ''}`}>
                        <span>{x.titles[i] || t('Untitled')}</span>
                      </span>
                    ))}
                    {rest > 0 && <span data-quarter-more className="text-hint leading-none text-muted tabular-nums">{t('+{n}', { n: rest })}</span>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
