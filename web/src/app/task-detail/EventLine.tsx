// "Meeting with Marco · Thu 10 Dec, 14:00 to 15:00" under the When facet (OpenSpec
// change event-linked-tasks, design D4): the calendar event the task follows, a
// Same day / Day before choice that sets the do-on date from the event, and Unlink.
// The event comes from the device's cache; one it does not have reads "Event not
// found", and the task keeps its dates.
import { formatShort } from '../../lib/dates'
import { alignToEvent, daysFromEvent, unlinkEvent, useLinkedEvent } from '../../lib/eventLink'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Button, Icon, SegmentedControl } from '../../ui'
import { act } from '../actionError'
import { eventTimeText } from '../CalendarEvents'

type Offset = 'same' | 'before' | 'other'

export function EventLine({ task, readOnly, as: Tag = 'div', className = '' }: { task: Task; readOnly?: boolean; as?: 'div' | 'li'; className?: string }) {
  const ev = useLinkedEvent(task.event_link)
  if (!task.event_link || ev === undefined) return null
  const days = daysFromEvent(task)
  const value: Offset = days === 0 ? 'same' : days === -1 ? 'before' : 'other'
  return (
    <Tag className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted ${className}`} data-event-line>
      <span className="flex h-5 w-5 shrink-0 items-center justify-center text-faint" aria-hidden="true"><Icon name="calendar-clock" size="xs" /></span>
      <span className="min-w-0 flex-1 truncate" data-event-line-name>
        {ev ? `${ev.summary || t('Busy')} · ${formatShort(ev.start.date)}, ${eventTimeText(ev)}` : t('Event not found')}
      </span>
      {!readOnly && (
        <span className="flex shrink-0 items-center gap-1">
          {task.due && (
            <SegmentedControl<Offset> label={t('Event')} value={value} data-event-offset
              options={[{ id: 'same', label: t('Same day') }, { id: 'before', label: t('Day before') }]}
              onChange={(id) => act(alignToEvent(task, ev, id === 'same' ? 0 : -1))} />
          )}
          <Button size="sm" variant="ghost" data-event-unlink onClick={() => act(unlinkEvent(task))}>{t('Unlink')}</Button>
        </span>
      )}
    </Tag>
  )
}
