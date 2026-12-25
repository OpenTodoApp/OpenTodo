// The Day | Week | Month | Quarter | Plan switch of the Calendar destination (OpenSpec changes
// ux-overhaul, month-and-timeline-views, planner-view, quarter-view-and-plan-spans; Year left in fewer-destinations D6):
// one control in each calendar view's page header. Switching keeps the anchor date, so Week of 18 November → Month
// opens November and Day from there opens the 18th. From 768 px the switch holds Day, Week and Month, and
// Quarter and Plan are checked items of the page's menu (calm-calendar, A calm calendar header). Below 768 px
// it is one button with the view's name that opens the five as a menu (phone-calendar-chrome), so it
// shares its row with Previous, Today and Next.
import { useCalendarGo } from './calendar/scope'
import { t, msg, translatedList } from '../lib/i18n'
import { DESKTOP_HEADER_QUERY, Icon, Menu, MenuItem, MenuSeparator, useMediaQuery } from '../ui'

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

export function CalendarRangeSwitch({ mode, date }: { mode: CalendarRangeMode; date?: string }) {
  // Inside a project's Calendar layout the switch stays in the project page (calendar-clarity D5).
  const go = useCalendarGo()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  if (!desktop) {
    return (
      <Menu kind="menu" label={t('Calendar range')} namedByContent triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ms-auto" triggerProps={{ 'data-calendar-range': mode }}
        trigger={<><span className="sr-only">{t('Calendar range')} </span>{MODES.find((m) => m.mode === mode)?.label}<Icon name="chevron-down" size="sm" /></>}>
        {MODES.map((m) => <MenuItem key={m.mode} label={m.label} checked={mode === m.mode} radio data-calendar-range-item={m.mode} onSelect={() => go(m.mode, date)} />)}
      </Menu>
    )
  }
  const shown = MODES.filter((m) => SWITCHED.includes(m.mode))
  return (
    <span className="flex rounded-control border border-default text-meta" role="group" aria-label={t('Calendar range')}>
      {shown.map((m, i) => (
        <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => go(m.mode, date)}
          className={`px-2 py-1 ${i === 0 ? 'rounded-s-control' : ''} ${i === shown.length - 1 ? 'rounded-e-control' : ''} ${mode === m.mode ? 'bg-sunken font-medium dark:bg-raised' : 'text-muted'}`}>
          {m.label}
        </button>
      ))}
    </span>
  )
}

/** Quarter and Plan in the page's menu from 768 px, checked while shown; a phone's range button already lists them. */
export function CalendarRangeMenuItems({ mode, date }: { mode: CalendarRangeMode; date?: string }) {
  const go = useCalendarGo()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  if (!desktop) return null
  return (
    <>
      {MODES.filter((m) => !SWITCHED.includes(m.mode)).map((m) => (
        <MenuItem key={m.mode} label={m.label} icon={m.mode === 'plan' ? 'calendar-days' : 'calendar-range'} checked={mode === m.mode} data-calendar-range-item={m.mode} onSelect={() => go(m.mode, date)} />
      ))}
      <MenuSeparator />
    </>
  )
}
