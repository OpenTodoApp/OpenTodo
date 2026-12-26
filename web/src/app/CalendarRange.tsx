// The Day | Week | Month | Quarter | Plan switch of the Calendar destination (OpenSpec changes
// ux-overhaul, month-and-timeline-views, planner-view, quarter-view-and-plan-spans; Year left in fewer-destinations D6):
// one control in each calendar view's page header. Switching keeps the anchor date, so Week of 18 November → Month
// opens November and Day from there opens the 18th. From 768 px the switch holds Day, Week and Month, and
// Quarter and Plan are checked items of the page's menu (calm-calendar, A calm calendar header). Below 768 px
// the row under the bar is Previous, the same three as a segmented control, and Next; Today is in the bar
// (calm-calendar, Calendar chrome on a phone).
import { useCalendarGo } from './calendar/scope'
import { t, msg, translatedList } from '../lib/i18n'
import type { KeyboardEvent, ReactNode } from 'react'
import { Button, DESKTOP_HEADER_QUERY, MenuItem, MenuSeparator, useMediaQuery } from '../ui'

export type CalendarRangeMode = 'day' | 'week' | 'month' | 'quarter' | 'plan'

const MODES: { mode: CalendarRangeMode; label: string }[] = translatedList([
  { mode: 'day', label: msg('Day') },
  { mode: 'week', label: msg('Week') },
  { mode: 'month', label: msg('Month') },
  { mode: 'quarter', label: msg('Quarter') },
  { mode: 'plan', label: msg('Plan') },
], 'label')

/** The views the switch holds from 768 px; the rest are items of the page's menu. */
const SWITCHED: CalendarRangeMode[] = ['day', 'week', 'month']

/** Arrow keys move along a segmented group's buttons, as Tab does. */
function arrows(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
  const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
  const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
  if (i < 0) return
  e.preventDefault()
  const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
  const step = (e.key === 'ArrowRight') !== rtl ? 1 : -1
  buttons[(i + step + buttons.length) % buttons.length].focus()
}

export function CalendarRangeSwitch({ mode, date }: { mode: CalendarRangeMode; date?: string }) {
  // Inside a project's Calendar layout the switch stays in the project page (calendar-clarity D5).
  const go = useCalendarGo()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const shown = MODES.filter((m) => SWITCHED.includes(m.mode))
  if (!desktop) {
    return (
      <span className="flex min-w-0 rounded-control bg-sunken p-0.5 text-meta dark:bg-raised" role="group" aria-label={t('Calendar range')} onKeyDown={arrows}>
        {shown.map((m) => (
          <button key={m.mode} type="button" aria-pressed={mode === m.mode} data-calendar-range-part={m.mode} onClick={() => go(m.mode, date)}
            className={`min-h-11 min-w-0 truncate rounded-control px-3 ${mode === m.mode ? 'bg-surface font-medium text-strong' : 'text-muted'}`}>
            {m.label}
          </button>
        ))}
      </span>
    )
  }
  return (
    <span className="flex rounded-control border border-default text-meta" role="group" aria-label={t('Calendar range')} onKeyDown={arrows}>
      {shown.map((m, i) => (
        <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => go(m.mode, date)}
          className={`px-2 py-1 ${i === 0 ? 'rounded-s-control' : ''} ${i === shown.length - 1 ? 'rounded-e-control' : ''} ${mode === m.mode ? 'bg-sunken font-medium dark:bg-raised' : 'text-muted'}`}>
          {m.label}
        </button>
      ))}
    </span>
  )
}

/**
 * The calendar's controls in its page header: from 768 px the other calendars, Previous, Today, Next and the
 * switch; below, one row of Previous, the switch and Next, with Today returned for the shell's bar (`today`),
 * unless the calendar sits in a project's page, whose row keeps Today.
 */
export function useCalendarRangeRow({ mode, date, prev, next, onPrev, onNext, onToday, calendars, inProject }: {
  mode: CalendarRangeMode
  date?: string
  /** Accessible names: "Previous week", "Next month". */
  prev: string
  next: string
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  /** The Calendars toggle (it shows itself only where it belongs). */
  calendars?: ReactNode
  inProject?: boolean
}): { actions: ReactNode; today?: ReactNode } {
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const today = <Button variant="ghost" size="sm" onClick={onToday}>{t('Today')}</Button>
  if (desktop || inProject) {
    return {
      actions: <>
        {calendars}
        <span className="flex items-center" role="group" aria-label={t('Range')}>
          <Button variant="ghost" size="sm" icon="chevron-left" aria-label={prev} onClick={onPrev} />
          {today}
          <Button variant="ghost" size="sm" icon="chevron-right" aria-label={next} onClick={onNext} />
        </span>
        <CalendarRangeSwitch mode={mode} date={date} />
      </>,
    }
  }
  return {
    actions: (
      <span className="flex w-full items-center justify-between gap-2" data-calendar-nav>
        <Button variant="ghost" icon="chevron-left" aria-label={prev} onClick={onPrev} />
        <CalendarRangeSwitch mode={mode} date={date} />
        <Button variant="ghost" icon="chevron-right" aria-label={next} onClick={onNext} />
      </span>
    ),
    today,
  }
}

/** Quarter and Plan in the page's menu, checked while shown. */
export function CalendarRangeMenuItems({ mode, date }: { mode: CalendarRangeMode; date?: string }) {
  const go = useCalendarGo()
  return (
    <>
      {MODES.filter((m) => !SWITCHED.includes(m.mode)).map((m) => (
        <MenuItem key={m.mode} label={m.label} icon={m.mode === 'plan' ? 'calendar-days' : 'calendar-range'} checked={mode === m.mode} data-calendar-range-item={m.mode} onSelect={() => go(m.mode, date)} />
      ))}
      <MenuSeparator />
    </>
  )
}
