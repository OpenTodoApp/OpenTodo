// The status line of a calendar page header (time-blocking, calendar-feeds): placement
// mode in Day and Week, or how fresh the subscribed calendars are. Day, Week and the
// Plan (planner-view D1) import it from here.
import { formatTime as toHHMM } from '../../lib/calendar'
import { staleDevice, type eventsStatus } from '../../lib/calendarFeeds'
import { formatInstant, formatTime as formatWallTime, logicalDay, logicalToday } from '../../lib/dates'
import { useCalendarSubscriptions } from '../../lib/liveData'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { formatTime, minutesOf, type Placement } from './grid'

/** The header's status line: placement mode, or how fresh the subscribed calendars are. */
export function CalendarStatus({ placing = null, placingTask, placingSlot, status, online, fetchedAt }: {
  placing?: Placement | null
  placingTask?: Task
  /** The name of the slot under the placement: Shift+Enter adds the task to it (calendar-slots D7). */
  placingSlot?: string
  status: ReturnType<typeof eventsStatus> | null
  online: boolean
  fetchedAt?: number
}) {
  const subs = useCalendarSubscriptions()
  if (placing) {
    return (
      <span role="status" className="rounded-control bg-success-soft px-2 py-0.5 text-meta text-on-success-soft">
        {t.rich('Placing <b>{title}</b> at {time} · arrows move · Enter places · Esc cancels', { title: placingTask?.title || t('task'), time: formatTime(placing.start), b: (chunks) => <strong>{chunks}</strong> })}
        {placingSlot && <span data-placing-slot> · {t('Shift+Enter: add to {slot}', { slot: placingSlot })}</span>}
      </span>
    )
  }
  // A device calendar the phone has not uploaded for 12 hours (device-calendars D8).
  const device = status === null ? null : staleDevice(subs)
  if (device) {
    const at = formatInstant(device.at, logicalDay(device.at) === logicalToday() ? 'time' : 'datetime')
    return <span data-calendars-status="device" className="text-meta text-muted">{device.device ? t('Calendars as of {wallTime} · {device}', { wallTime: at, device: device.device }) : t('Calendars as of {wallTime}', { wallTime: at })}</span>
  }
  if (status === 'missing' && !online) return <span data-calendars-status="missing" className="text-meta text-muted">{t('Calendars unavailable offline for these days')}</span>
  if (fetchedAt !== undefined && (status === 'stale' || (status === 'fresh' && !online))) {
    return <span data-calendars-status="stale" className="text-meta text-muted">{t('Calendars as of {wallTime}', { wallTime: formatWallTime(toHHMM(minutesOf(fetchedAt))) })}</span>
  }
  return null
}
