// The status line of a calendar page header (time-blocking, calendar-feeds): placement
// mode in Day and Week, or how fresh the subscribed calendars are. Day, Week and the
// Plan (planner-view D1) import it from here.
import type { MouseEvent } from 'react'
import { formatTime as toHHMM } from '../../lib/calendar'
import { staleDevice, type eventsStatus } from '../../lib/calendarFeeds'
import { todayISO } from '../../lib/dateParts'
import { formatInstant, formatTime as formatWallTime, logicalDay, logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { CalendarSubscription, Task } from '../../lib/types'
import { navigate } from '../router'
import { formatTime, minutesOf, type Placement } from './grid'

/**
 * The first calendar sync account that needs attention among the shown calendars
 * (calsync-health-in-views): its name and last successful sync.
 */
export function syncTrouble(subs: Iterable<CalendarSubscription> | undefined): { name: string; at: number | null } | null {
  for (const sub of subs ?? []) {
    if (sub.managed && sub.syncState) return { name: sub.connectionName || sub.name, at: sub.syncedAt ?? null }
  }
  return null
}

/** "Fastmail hasn't synced since 17:02": the time today, else the date and time. */
export function syncTroubleText(trouble: { name: string; at: number | null }, now = Date.now()): string {
  if (trouble.at == null) return t('{name} hasn’t synced', { name: trouble.name })
  const when = todayISO(new Date(trouble.at)) === todayISO(new Date(now))
    ? formatWallTime(toHHMM(minutesOf(trouble.at)))
    : formatInstant(trouble.at, 'datetime')
  return t('{name} hasn’t synced since {when}', { name: trouble.name, when })
}

/** Opens Settings → Integrations → Calendars on its Sync part. */
function openCalendarSync(e: MouseEvent) {
  e.preventDefault()
  void import('../settingsIndex').then((m) => {
    m.requestSettingsFocus('calendar-sync-heading')
    navigate({ view: 'settings', section: 'integrations', page: 'calendars' })
  })
}

/** The header's status line: placement mode, a calendar account that stopped syncing, a calendar from a device that stopped uploading, or how fresh the subscribed calendars are. */
export function CalendarStatus({ placing = null, placingTask, placingSlot, status, online, fetchedAt, subs }: {
  placing?: Placement | null
  placingTask?: Task
  /** The name of the slot under the placement: Shift+Enter adds the task to it (calendar-slots D7). */
  placingSlot?: string
  status: ReturnType<typeof eventsStatus> | null
  online: boolean
  fetchedAt?: number
  /** The shown calendars: a calendar sync account among them that needs attention is named. */
  subs?: Iterable<CalendarSubscription>
}) {
  if (placing) {
    return (
      <span role="status" className="rounded-control bg-success-soft px-2 py-0.5 text-meta text-on-success-soft">
        {t.rich('Placing <b>{title}</b> at {time} · arrows move · Enter places · Esc cancels', { title: placingTask?.title || t('task'), time: formatTime(placing.start), b: (chunks) => <strong>{chunks}</strong> })}
        {placingSlot && <span data-placing-slot> · {t('Shift+Enter: add to {slot}', { slot: placingSlot })}</span>}
      </span>
    )
  }
  const trouble = syncTrouble(subs)
  if (trouble) {
    return (
      <a href="/settings/integrations/calendars" onClick={openCalendarSync} data-calendars-status="sync"
        className="text-meta text-warning underline-offset-2 hover:underline">{syncTroubleText(trouble)}</a>
    )
  }
  // A device calendar the phone has not uploaded for 12 hours (device-calendars D8).
  const device = status === null ? null : staleDevice(subs ?? [])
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
