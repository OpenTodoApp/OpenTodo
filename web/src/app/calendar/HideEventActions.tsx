// Hide an event from Today (OpenSpec change today-hide-event): the actions at the end
// of an event's popover in Today's agenda. One event offers Hide from Today; an event
// whose series has more than one event in the device's cache offers Hide this one and
// Hide all in this series. Each hide offers Undo; Today's menu brings them all back.
import { seriesKey } from '../../lib/hiddenEvents'
import { hideEvent } from '../../lib/hideEvent'
import { useVisibleCalendarEvents } from '../../lib/liveData'
import { t } from '../../lib/i18n'
import type { CalendarEvent } from '../../lib/types'
import { Button } from '../../ui'
import { act } from '../actionError'
import { showBulkToast } from '../bulk/toastStore'

export default function HideEventActions({ ev, today, onDone }: { ev: CalendarEvent; today: string; onDone: () => void }) {
  // A series: another event of the same calendar and UID in the device's cache.
  const { events } = useVisibleCalendarEvents()
  const repeating = events.some((e) => e.id !== ev.id && seriesKey(e) === seriesKey(ev))
  const hide = (series: boolean) => {
    onDone()
    act(hideEvent(ev, today, series).then((undo) => showBulkToast(t('Hidden from Today'), null, { action: { label: t('Undo'), run: () => act(undo()) } })))
  }
  return (
    <div className="flex flex-wrap gap-1 pt-1" data-hide-event>
      {repeating ? <>
        <Button size="sm" variant="ghost" icon="eye-off" data-hide-event-one onClick={() => hide(false)}>{t('Hide this one')}</Button>
        <Button size="sm" variant="ghost" data-hide-event-series onClick={() => hide(true)}>{t('Hide all in this series')}</Button>
      </> : <Button size="sm" variant="ghost" icon="eye-off" data-hide-event-one onClick={() => hide(false)}>{t('Hide from Today')}</Button>}
    </div>
  )
}
