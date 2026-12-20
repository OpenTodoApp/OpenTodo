import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { quickChoices } from '../lib/dates'
import { DatePicker } from '../app/datetime/DatePicker'
import { Icon } from '../ui'

// OpenSpec change schedule-slots-desktop (GitHub issue #3171): the desktop Schedule popover
// (the row's Schedule button and the panel's When → Do on) offers the day's slots, as the
// phone's Schedule sheet already does ("Add to Admin 14:00"). At most four: the slots of
// today and of the task's day that do not hold it yet, in time order. A pick adds the task
// to the slot as a drop on it does. Deleted when the change is archived.
const TODAY = '2026-12-21'
const SLOTS = [
  { id: 's1', label: 'Add to Admin 14:00' },
  { id: 's2', label: 'Add to Deep work 16:00' },
  { id: 's3', label: 'Add to Errands 10:00, Tue 22' },
]

/** The popover's frame, as FacetEditor draws it at 28 rem. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="surface-overlay w-full max-w-[28rem] text-body">
      <div className="flex items-center gap-2 border-b border-default px-3 py-2 text-meta font-semibold text-muted">
        <Icon name="calendar-days" size="xs" className="text-faint" />When
      </div>
      <div className="p-3">{children}</div>
    </div>
  )
}

/** A: the slots under the calendar, one line each, as on the phone. */
function UnderCalendar() {
  const [date, setDate] = useState<string | null>(TODAY)
  return (
    <Frame>
      <DatePicker compact label="Due date" value={date} choices={quickChoices('due', TODAY)} onChange={setDate} emptyText="tomorrow 3pm, next fri" />
      <ul className="mt-3 border-t border-default pt-2" aria-label="Slots">
        {SLOTS.map((s) => (
          <li key={s.id}>
            <button type="button" className="flex min-h-9 w-full items-center gap-2 rounded-control px-2 text-start text-body text-default hover:bg-sunken">
              <Icon name="calendar-clock" size="sm" className="text-muted" />
              <span className="min-w-0 truncate">{s.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </Frame>
  )
}

/** B: the slots as quick choices on the line beside Today and Tomorrow, above the calendar. */
function QuickLine() {
  const [date, setDate] = useState<string | null>(TODAY)
  return (
    <Frame>
      <div role="group" className="mb-2 flex flex-wrap gap-1" aria-label="Slots">
        {SLOTS.map((s) => (
          <button key={s.id} type="button" className="inline-flex h-7 items-center gap-1 rounded-chip border border-default px-2 text-meta text-default hover:bg-sunken">
            <Icon name="calendar-clock" size="xs" className="text-muted" />{s.label.replace('Add to ', '')}
          </button>
        ))}
      </div>
      <DatePicker compact label="Due date" value={date} choices={quickChoices('due', TODAY)} onChange={setDate} emptyText="tomorrow 3pm, next fri" />
    </Frame>
  )
}

const meta: Meta = { title: 'Proposals/schedule-slots-desktop', tags: ['no-visual', '!autodocs'] }
export default meta
export const AUnderCalendar: StoryObj = { name: 'A: Under the calendar', render: () => <UnderCalendar /> }
export const BQuickLine: StoryObj = { name: 'B: On the quick line', render: () => <QuickLine /> }
