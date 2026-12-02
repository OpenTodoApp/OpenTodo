// The Quarter and Year views (OpenSpec changes quarter-view-and-plan-spans and
// year-view): a span of months as compact grids, each day with a density mark from
// what is planned on it and an over-capacity dot, for seeing the span at a glance and
// going from it to a month or a day. It reads local rows only, writes nothing and works
// offline. One keyboard grid across the months (D5); below 640 px a month is the touch
// target (D6). QuarterView and YearView pick the span.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Kbd, PageBody, useAnchored, useMediaQuery } from '../../ui'
import { useOnline } from '../../lib/online'
import { CalendarsToggle } from './CalendarsToggle'
import { CalendarStatus } from './CalendarStatus'
import { rememberCalendarMode } from '../../lib/calendarMode'
import { addDaysISO, formatDateParts, monthName } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useGridPrefs } from '../../lib/liveData'
import { addMonthsISO, monthEnd, monthGrid } from '../../lib/month'
import type { YearDay } from '../../lib/yearView'
import { MonthCells, tipText } from './MonthDensityCells'
import { QuarterCells } from './QuarterCells'
import { useRangeCounts, useRangeEvents } from './useRangeDensity'
import { CalendarRangeSwitch } from '../CalendarRange'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { CalendarPageHeader } from './useCalendarChrome'
import { useCalendarGo } from './scope'
import { focusHeading, pageHeading } from '../pageFocus'
import { useShortcutScope } from '../shortcuts'
import { useToday } from '../useViews'
import { useResetOnChange } from '../../lib/useResetOnChange'
import { inlineKey } from '../../lib/direction'

/** What differs between the two spans; Tailwind needs the container classes spelled out. */
const SPANS = {
  quarter: {
    step: 3, prev: () => t('Previous quarter'), next: () => t('Next quarter'),
    // The page's height, three Month-shaped blocks side by side (calendar-quarter-and-plan-polish D1).
    container: '@container/quarter flex flex-1 flex-col', grid: 'grid flex-1 grid-cols-1 gap-x-3 gap-y-6 @xl/quarter:grid-cols-3 @3xl/quarter:gap-x-6',
    page: 'min-h-full', menuToggle: false, kbdKeep: false,
  },
  year: {
    step: 12, prev: () => t('Previous year'), next: () => t('Next year'),
    container: '@container/year', page: '', grid: 'grid grid-cols-2 gap-x-4 gap-y-5 @3xl/year:grid-cols-3 @5xl/year:grid-cols-4 @5xl/year:gap-x-6',
    menuToggle: true, kbdKeep: true,
  },
} as const

export interface MonthsSpan {
  mode: keyof typeof SPANS
  /** The day the view opened on. */
  anchor: string
  title: string
  /** The span's months, as YYYY-MM, in order. */
  months: readonly string[]
}

const NO_DAY: YearDay = { count: 0, minutes: 0, titles: [], marks: [] }

export function MonthsSpanView({ mode, anchor, title, months }: MonthsSpan) {
  const span = SPANS[mode]
  const today = useToday()
  const from = `${months[0]}-01`, to = monthEnd(`${months[months.length - 1]}-01`)
  const { resolved } = useDateTimeFormat()
  const prefs = useGridPrefs()
  const narrow = useMediaQuery('(max-width: 39.99rem)')
  useEffect(() => rememberCalendarMode(mode), [mode])
  const { chrome, counts, extra } = useRangeCounts(from, to, today, { colorBy: mode === 'quarter' })
  const { feeds, counts: eventCounts } = useRangeEvents(from, to)
  const online = useOnline()

  const [focused, setFocused] = useState(anchor)
  useResetOnChange([anchor], () => setFocused(anchor))
  const go = useCalendarGo()
  const goTo = useCallback((d: string) => go(mode, d === today ? undefined : d), [go, mode, today])
  /** Moves the focused day; a day outside the span opens the span that holds it, with the day focused. */
  const focusDay = useCallback((d: string) => {
    setFocused(d)
    if (!months.includes(d.slice(0, 7))) goTo(d)
  }, [months, goTo])
  const openDay = useCallback((d: string) => go('day', d), [go])
  const openMonth = useCallback((m: string) => go('month', focused.slice(0, 7) === m ? focused : `${m}-01`), [go, focused])

  const gridRef = useRef<HTMLDivElement>(null)
  // Months stacked (a phone): open on the anchor's month, as the page would otherwise start two months early (calendar-quarter-and-plan-polish D1).
  useEffect(() => {
    const g = gridRef.current
    const first = g?.querySelector<HTMLElement>('[data-year-month]')
    const own = g?.querySelector<HTMLElement>(`[data-year-month="${anchor.slice(0, 7)}"]`)
    if (mode === 'quarter' && first && own && own.offsetTop > first.offsetTop + 8) own.scrollIntoView?.({ block: 'start' })
  }, [mode, anchor])
  const [tip, setTip] = useState<{ date: string; day: HTMLElement } | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(hoverTimer.current), [])
  const showTip = useCallback((el: HTMLElement | null, delay: number) => {
    clearTimeout(hoverTimer.current)
    const d = el?.dataset.yearDay
    if (!el || !d) { setTip(null); return }
    const place = () => setTip({ date: d, day: el })
    if (delay) hoverTimer.current = setTimeout(place, delay)
    else place()
  }, [])

  const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
  useShortcutScope('view', {
    [`${mode}.move`]: (e) => focusDay(addDaysISO(focused, ARROWS[inlineKey(e)])),
    [`${mode}.month`]: (e) => focusDay(addMonthsISO(focused, e.key === 'PageUp' ? -1 : 1)),
    [`${mode}.edge`]: (e) => focusDay(e.key === 'Home' ? `${focused.slice(0, 7)}-01` : monthEnd(focused)),
    [`${mode}.range-prev`]: () => goTo(addMonthsISO(focused, -span.step)),
    [`${mode}.range-next`]: () => goTo(addMonthsISO(focused, span.step)),
    [`${mode}.today`]: () => goTo(today),
    // A focused button (a month's name, the header's controls) keeps its own Enter.
    [`${mode}.open`]: (e) => { if ((e.target as Element | null)?.closest?.('button, a')) return false; openDay(focused) },
    [`${mode}.escape`]: () => { setTip(null); const h = pageHeading(document); if (h) focusHeading(h) },
  }, { view: mode })

  // The focused day takes the browser focus while the grid has it (roving tabindex), and its tip shows.
  useEffect(() => {
    const g = gridRef.current
    if (!g || !g.contains(document.activeElement)) return
    const el = g.querySelector<HTMLElement>(`[data-year-day="${focused}"]`)
    el?.focus()
    showTip(el, 0)
  }, [focused, showTip])

  const weekdays = monthGrid(from, resolved.weekStart)[0].map((d) => formatDateParts(d, { weekday: 'narrow' }))
  const quarterWeekdays = monthGrid(from, resolved.weekStart)[0].map((d) => ({ narrow: formatDateParts(d, { weekday: 'narrow' }), short: formatDateParts(d, { weekday: 'short' }) }))
  // Quarter: each month's own weeks, padded to the longest month's so the blocks line up; on a phone each month keeps its own.
  const weeksOf = (m: string) => monthGrid(`${m}-01`, resolved.weekStart)
  const ownWeeks = (m: string) => weeksOf(m).filter((w) => w.some((d) => d.slice(0, 7) === m)).length
  const rows = Math.max(...months.map(ownWeeks))
  const dayOf = (d: string) => counts.get(d) ?? NO_DAY
  const over = (d: string, day: YearDay) => day.minutes + extra(d) > prefs.dayLength
  const tipDay = tip ? dayOf(tip.date) : null
  const eventsOf = (d: string) => eventCounts.get(d) ?? 0
  const tipEvents = tip ? eventsOf(tip.date) : 0
  // The day's tip, when it has something to say: centred below the day, kept inside the screen.
  const tipShown = tip && tipDay && (tipDay.count > 0 || tipEvents > 0) && !narrow ? tip : null
  const tipPanel = useRef<HTMLDivElement>(null)
  const tipAnchor = useMemo(() => ({ current: tip?.day ?? null }), [tip])
  const tipPos = useAnchored(tipShown, tipAnchor, tipPanel, { placement: 'bottom', gap: 6, padding: 8 })
  // How fresh the calendars are, after the filter chip, as in Day and Week.
  const status = <CalendarStatus status={feeds.status} online={online} fetchedAt={feeds.win?.fetchedAt} />
  const meta = chrome.chip ? <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-2">{chrome.chip}{status}</span> : status

  return (
    <PageBody width="full" className={`flex flex-col ${span.page}`} data-calendar-page={mode}>
      <CalendarPageHeader chrome={chrome} title={title} meta={meta} overflow={span.menuToggle ? <><CalendarsToggle shown={feeds.eventsShown} subs={feeds.subs} menu />{chrome.overflow}</> : chrome.overflow}
        actions={<>
          <CalendarsToggle shown={feeds.eventsShown} subs={feeds.subs} />
          <span className="flex items-center" role="group" aria-label={t('Range')}>
            <Button variant="ghost" size="sm" icon="chevron-left" aria-label={span.prev()} onClick={() => goTo(addMonthsISO(focused, -span.step))} />
            <Button variant="ghost" size="sm" onClick={() => goTo(today)}>{t('Today')}</Button>
            <Button variant="ghost" size="sm" icon="chevron-right" aria-label={span.next()} onClick={() => goTo(addMonthsISO(focused, span.step))} />
          </span>
          <CalendarRangeSwitch mode={mode} date={focused} />
        </>} />
      <div ref={gridRef} {...{ [`data-${mode}-grid`]: title }} className={span.container}
        onClick={(e) => { const d = (e.target as Element).closest<HTMLElement>('[data-year-day]')?.dataset.yearDay; if (d) openDay(d) }}
        onPointerOver={(e) => { if (e.pointerType !== 'touch') showTip((e.target as Element).closest<HTMLElement>('[data-year-day]'), 400) }}
        onPointerLeave={() => { clearTimeout(hoverTimer.current); setTip(null) }}
        onFocus={(e) => { const d = (e.target as HTMLElement).dataset.yearDay; if (d) { setFocused(d); showTip(e.target as HTMLElement, 0) } }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTip(null) }}>
        <div className={span.grid}>
          {months.map((m) => {
            const name = monthName(m, 'long')
            const weeks = mode === 'quarter' ? weeksOf(m).slice(0, narrow ? ownWeeks(m) : rows) : weeksOf(m)
            const total = weeks.flat().reduce((n, d) => n + (d.slice(0, 7) === m ? dayOf(d).count : 0), 0)
            const eventDays = weeks.flat().reduce((n, d) => n + (d.slice(0, 7) === m && eventsOf(d) > 0 ? 1 : 0), 0)
            const cells = mode === 'quarter' ? (
              <QuarterCells weeks={weeks} month={m} today={today} focused={focused} tipped={tip?.date} weekdays={quarterWeekdays} interactive={!narrow}
                day={dayOf} events={eventsOf} over={over} hueOf={chrome.color.hueOf} label={name} tipId={`${mode}-day-tip`} />
            ) : (
              <MonthCells weeks={weeks} month={m} today={today} focused={focused} tipped={tip?.date} weekdays={weekdays} interactive={!narrow}
                day={dayOf} events={eventsOf} over={over} label={name} tipId={`${mode}-day-tip`} />
            )
            // On a phone the whole month opens Month (D6): day cells are too small to tap, so the
            // month's name is a button stretched over the month and the cells are only drawn.
            return narrow ? (
              <div key={m} data-year-month={m} className="relative min-w-0 rounded-card p-1 pointer-fine:hover:bg-hover">
                <button type="button" onClick={() => openMonth(m)} data-year-month-link={m}
                  aria-label={[monthName(m, 'long', true), total ? t('{n, plural, one {# task} other {# tasks}}', { n: total }) : '', eventDays ? t('{n, plural, one {# day with events} other {# days with events}}', { n: eventDays }) : ''].filter(Boolean).join(', ')}
                  className="mb-1 block w-full truncate rounded-card text-start text-h3 text-strong after:absolute after:inset-0 after:rounded-card focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-focus">
                  {name}
                </button>
                <div aria-hidden>{cells}</div>
              </div>
            ) : (
              <section key={m} data-year-month={m} className={mode === 'quarter' ? 'flex min-w-0 flex-col' : 'min-w-0'} aria-label={monthName(m, 'long', true)}>
                <button type="button" onClick={() => openMonth(m)} data-year-month-link={m}
                  className="mb-1 inline-flex min-h-6 max-w-full items-center truncate rounded-chip px-1 text-h3 text-strong hover:bg-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus">
                  {name}
                </button>
                {cells}
              </section>
            )
          })}
        </div>
      </div>
      {tipShown && tipDay && (
        <div ref={tipPanel} role="tooltip" id={`${mode}-day-tip`} data-tooltip {...{ [`data-${mode}-tip`]: tipShown.date }}
          className={`${tipPos ? 'overlay-fade-in ' : ''}pointer-events-none fixed z-tooltip max-w-64 rounded-chip border border-strong bg-pop px-2 py-1 text-meta text-default shadow-2`}
          style={{ /* physical: viewport coordinates */ top: tipPos?.top ?? 0, left: tipPos?.left ?? 0, opacity: tipPos ? 1 : 0 }}>
          {tipText(tipDay, tipEvents).map((line, i) => <span key={i} className={`block truncate ${i === 0 ? 'font-medium' : ''}`}>{line}</span>)}
        </div>
      )}
      <p className="mt-4 hidden text-meta text-faint sm:block" data-kbd-keep={span.kbdKeep ? '' : undefined}>
        {t.rich('Arrows move the focused day, {pgup} / {pgdn} a month, {open} opens it in Day. Marks count open tasks, repeating occurrences while shown and every day of a multi-day task.', {
          pgup: <Kbd k="Page Up" only />, pgdn: <Kbd k="Page Down" only />, open: <Kbd k="Enter" only />,
        })}
        {feeds.visibleEvents.length > 0 ? ` ${t('A small ring marks a day with calendar events.')}` : ''}
      </p>
      {chrome.element}
    </PageBody>
  )
}
