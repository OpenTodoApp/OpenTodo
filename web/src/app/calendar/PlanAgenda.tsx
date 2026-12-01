// The Plan below 640 px (OpenSpec change planner-view, design D8): the span's days
// listed vertically, each with its date, capacity bar, event rows, task rows and
// projected rows; no columns and no drag. Tapping a selected row opens the detail
// panel as a sheet, where the date is changed, as in the Week's agenda.
import { formatDateParts } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { Button } from '../../ui'
import type { PlanRowProps } from '../PlanView'
import { CapacityBar, CapacityFigure, PlanDayRows, type PlanDayData } from './PlanRow'

export function PlanAgenda({ days, today, dayLength, eventHue, onAdd, rowProps }: {
  days: PlanDayData[]
  today: string
  dayLength: number
  eventHue?: string
  onAdd: (date: string) => void
  rowProps: PlanRowProps
}) {
  return (
    <div className="space-y-5 py-2" data-plan-agenda>
      {days.map((day) => {
        const name = formatDateParts(day.date, { weekday: 'long', day: 'numeric', month: 'short' })
        const empty = day.entries.length === 0 && day.events.length === 0 && day.allDay.length === 0 && !day.deadlines?.length
        return (
          <section key={day.date} data-agenda-day={day.date} aria-labelledby={`plan-${day.date}`}>
            <div className="space-y-1.5 border-b border-default px-1 pb-2">
              <div className="@container flex min-w-0 items-baseline justify-between gap-2">
                <h2 id={`plan-${day.date}`} className={`min-w-0 truncate text-body font-semibold ${day.date === today ? 'text-accent' : 'text-strong'}`}>{name}</h2>
                <CapacityFigure load={day.load} dayLength={dayLength} eventHue={eventHue} hidden={day.hidden} />
              </div>
              <CapacityBar load={day.load} dayLength={dayLength} eventHue={eventHue} hidden={day.hidden} />
            </div>
            {empty
              // One quiet line per empty day (not an empty-view landmark: fourteen of them would repeat one name).
              ? (
                <div className="mt-1 flex items-center justify-between gap-2 px-1">
                  <span className="text-meta text-faint">{t('Nothing planned.')}</span>
                  <Button variant="ghost" size="sm" icon="plus" onClick={() => onAdd(day.date)}>{t('Add a task')}</Button>
                </div>
              )
              : <div className="mt-1.5"><PlanDayRows day={day} large {...rowProps} /></div>}
          </section>
        )
      })}
    </div>
  )
}
