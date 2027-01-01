// The day's schedule at the bottom of the sidebar (OpenSpec change sidebar-schedule,
// issue 536): the time now and what is still ahead today, timed tasks and calendar
// events in start order, pinned under the sidebar's scroller so it stays in sight
// whatever page and task are open. It folds like a sidebar group, closed by default and
// remembered on the device; it never scrolls on its own (interface budget), so it lists
// a few items and links the rest to the Day calendar.
import { useMemo, useState } from 'react'
import { blockFor, calendarTasks, DAY_MINUTES, DEFAULT_BLOCK_MINUTES, eventBlocks, formatTime as toHHMM } from '../../lib/calendar'
import { CALENDAR_COLOR_BY_KEY } from '../../lib/colorBy'
import { addDaysISO, currentDateTime, formatTime as formatWallTime, viewedTask } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useLiveProjects, useVisibleCalendarEvents } from '../../lib/liveData'
import { useUserPrefsRow } from '../../lib/localData'
import { readDayStart } from '../../lib/userPrefs'
import { NO_TASKS } from '../../lib/liveTasks'
import { useCalendarLiveTasks } from '../../lib/allWorkspaces'
import { allBlocks, hasTimeBlocks } from '../../lib/timeBlocks'
import { readString, writeString } from '../../lib/deviceStorage'
import type { CalendarEvent, Task } from '../../lib/types'
import { Icon, SIDEBAR_HEADING, type HueName } from '../../ui'
import { openTaskPanel } from '../panel'
import { navigate } from '../router'
import { useToday, useViewerZone } from '../useViews'
import { AgendaEvent, useTodayCalendar } from './TodayAgenda'
import { useColorBy } from './colorByControls'
import { useNowMinutes } from './useNowMinutes'

const OPEN_KEY = 'ot.sidebar.group.schedule'
/** Items listed before "N more today" (the panel has no scroller of its own). */
export const SCHEDULE_ROWS = 5

export type ScheduleItem =
  | { kind: 'task'; id: string; start: number; end: number; task: Task }
  | { kind: 'event'; id: string; start: number; end: number; event: CalendarEvent }

/** The timed tasks (each block on `today` of a task with several) and events that have not ended by `now`, in start order (tasks first on a tie). */
export function scheduleAhead(tasks: readonly Task[], events: readonly { id: string; start: number; end: number; event: CalendarEvent }[], now: number, today: string, extendPastMidnight = false): ScheduleItem[] {
  const items: ScheduleItem[] = []
  for (const task of tasks) {
    const parts = hasTimeBlocks(task)
      ? allBlocks(task).filter((b) => b.date === today).map((b) => ({ id: task.id, due: b, estimate_minutes: b.minutes }))
      : [task]
    for (const part of parts) {
      const b = blockFor(part)
      if (!b) continue
      const length = part.estimate_minutes && part.estimate_minutes > 0 ? part.estimate_minutes : DEFAULT_BLOCK_MINUTES
      const end = extendPastMidnight ? Math.max(b.end, b.start + length) : b.end
      items.push({ kind: 'task', id: task.id, start: b.start, end, task })
    }
  }
  for (const e of events) items.push({ kind: 'event', id: e.id, start: e.start, end: e.end, event: e.event })
  return items
    .filter((i) => i.end > now)
    .sort((a, b) => a.start - b.start || (a.kind === b.kind ? 0 : a.kind === 'task' ? -1 : 1))
}

const time = (minutes: number) => formatWallTime(toHHMM(minutes % DAY_MINUTES))

export function SidebarSchedule() {
  const [open, setOpenState] = useState(() => readString(OPEN_KEY) === '1')
  const setOpen = (v: boolean) => { setOpenState(v); writeString(OPEN_KEY, v ? '1' : '0') } // device state only
  return (
    <section aria-label={t('Schedule', { context: 'sidebar' })} className="shrink-0 border-t border-soft px-3 pb-1" data-sidebar-schedule>
      <div className={`flex items-center justify-between px-2 pt-2 pb-1 ${SIDEBAR_HEADING}`}>
        <button type="button" className="flex min-h-6 items-center gap-1 rounded-chip uppercase hover:text-muted focus-visible:text-muted" onClick={() => setOpen(!open)} aria-expanded={open}>
          <Icon name="chevron-right" size="xs" className={`transition-transform duration-(--duration-ui) ${open ? 'rotate-90' : ''}`} />{t('Schedule', { context: 'sidebar' })}
        </button>
      </div>
      {open && <ScheduleBody />}
    </section>
  )
}

function ScheduleBody() {
  const today = useToday()
  const zone = useViewerZone()
  const now = useNowMinutes()
  const axisStart = readDayStart(useUserPrefsRow())
  const projects = useLiveProjects()
  const rawTasks = useCalendarLiveTasks() ?? NO_TASKS
  const cal = useTodayCalendar(true, false, today, zone)
  const { events: visibleCalEvents } = useVisibleCalendarEvents()
  const { hueOf } = useColorBy(CALENDAR_COLOR_BY_KEY)
  const items = useMemo(() => {
    const viewed = rawTasks.map((tk) => viewedTask(tk, zone))
    const todayItems = scheduleAhead(calendarTasks(viewed, projects, today, today), cal.timed, now, today, axisStart > 0)
    if (axisStart === 0) return todayItems
    const tomorrow = addDaysISO(today, 1)
    const nextNow = Math.max(0, now - DAY_MINUTES)
    // An event across midnight is on both days; a task is there twice only with a block on each.
    const seen = new Set(todayItems.filter((i) => i.kind === 'event').map((i) => i.id))
    const next = scheduleAhead(calendarTasks(viewed, projects, tomorrow, tomorrow), eventBlocks(visibleCalEvents, tomorrow, zone), nextNow, tomorrow)
    return [
      ...todayItems.filter((i) => i.end > axisStart),
      ...next.filter((i) => i.start < axisStart && !seen.has(i.id)).map((i) => ({ ...i, start: i.start + DAY_MINUTES, end: i.end + DAY_MINUTES })),
    ]
  }, [rawTasks, zone, projects, today, axisStart, cal.timed, visibleCalEvents, now])
  const shown = items.slice(0, SCHEDULE_ROWS)
  const later = items.length - shown.length
  return (
    <div className="space-y-1 px-1 pb-1" data-schedule-body>
      <p className="px-1 text-meta text-muted tabular-nums" data-schedule-now>{t('Now {time}', { time: time(now) })}</p>
      {shown.length === 0
        ? <p className="px-1 text-meta text-faint" data-schedule-empty>{t('Nothing else scheduled today.')}</p>
        : <ul className="space-y-0.5">{shown.map((i) => <li key={`${i.id}:${i.start}`}><ScheduleRow item={i} now={now} hue={i.kind === 'task' ? hueOf(i.task) : undefined} subName={i.kind === 'event' ? cal.subMap.get(i.event.subscriptionId)?.name : undefined} zone={zone} cal={cal} /></li>)}</ul>}
      <button type="button" onClick={() => navigate({ view: 'day' })} data-schedule-calendar
        className="flex w-full items-center gap-1 rounded-control px-1 py-0.5 text-start text-meta text-muted hover:bg-hover hover:text-default">
        <span className="min-w-0 flex-1 truncate">{later > 0 ? t('{n} more today', { n: later }) : t('Open the calendar')}</span>
        <Icon name="arrow-right" size="xs" />
      </button>
    </div>
  )
}

function ScheduleRow({ item, now, hue, subName, zone, cal }: {
  item: ScheduleItem
  now: number
  hue?: HueName
  subName?: string
  zone?: string
  cal: ReturnType<typeof useTodayCalendar>
}) {
  const current = item.start <= now
  // A 12-hour time ("10:00 PM", "10:00 p. m.") needs a wider column; it never wraps (#3351).
  const nextDay = item.start >= DAY_MINUTES
  const width = currentDateTime().hour12 ? (nextDay ? 'w-[5.5rem]' : 'w-[4.5rem]') : (nextDay ? 'w-14' : 'w-11')
  const when = (
    <span data-schedule-time className={`${width} shrink-0 whitespace-nowrap tabular-nums text-faint`}>
      {time(item.start)}{nextDay ? <span className="ms-0.5 text-hint text-faint">+1</span> : null}
    </span>
  )
  const mark = current ? t('Now') : undefined
  if (item.kind === 'event') {
    const ev = item.event
    return (
      <AgendaEvent ev={ev} sub={cal.subMap.get(ev.subscriptionId)} zone={zone} data={{ 'data-schedule-event': ev.id, 'data-current': current || undefined }}
        className={`flex w-full items-center gap-2 rounded-control px-1 py-0.5 text-meta hover:bg-hover ${current ? 'bg-selected text-strong' : ev.free ? 'text-muted' : 'text-default'}`}
        extra={[subName, ev.free && t('Shown as free'), mark]}>
        {when}
        <span aria-hidden className={ev.free ? 'ui-block-dot invisible' : 'ui-block-dot'} />
        <span className="min-w-0 flex-1 truncate">{ev.summary || t('Busy')}</span>
      </AgendaEvent>
    )
  }
  return (
    <button type="button" onClick={() => openTaskPanel(item.id)} data-schedule-task={item.id} data-current={current || undefined} data-hue={hue}
      className={`flex w-full items-center gap-2 rounded-control px-1 py-0.5 text-start text-meta hover:bg-hover ${current ? 'bg-selected text-strong' : 'text-default'}`}>
      {when}
      <span aria-hidden className="ui-block-dot" />
      <span className="min-w-0 flex-1 truncate">{item.task.title || t('Untitled')}</span>
      {mark && <span className="sr-only">{`, ${mark}`}</span>}
    </button>
  )
}
