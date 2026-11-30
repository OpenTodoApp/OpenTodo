// Fixed data for the phone UI's stories (OpenSpec change phone-ui-trial, design D7):
// one day's tasks, events and a task's facts, in the words the app would show, so a
// story draws a component without the database.
import { IconButton } from '../../ui'
import type { FactModel } from '../components/FactRow'
import type { DateChoice } from '../components/PhoneDateSheet'

export const noop = () => {}

/** Project colours as the stored hex values are. */
export const GREEN = '#2f9e6b', BLUE = '#3b82c4'
export const Dot = ({ c }: { c: string }) => <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c }} />

export const more = <IconButton icon="ellipsis" label="More actions" onClick={noop} className="touch-target" />
export const schedule: FactModel[] = [
  { id: 'due', label: 'Do', icon: 'sun', value: 'Tomorrow', tone: 'text-accent' },
  { id: 'deadline', label: 'Deadline', icon: 'hourglass', value: 'Fri 23 Oct' },
  { id: 'reminders', label: 'Reminder', icon: 'alarm-clock', value: '1 reminder' },
]
export const details: FactModel[] = [
  { id: 'project', label: 'Project', icon: 'folder', value: <span className="inline-flex items-center gap-1.5"><Dot c={GREEN} />Home</span> },
  { id: 'priority', label: 'Priority', icon: 'flag', value: 'Priority 2' },
  { id: 'labels', label: 'Labels', icon: 'tag', value: 'errand, papers' },
]
export const unset: Pick<FactModel, 'id' | 'label' | 'icon'>[] = [
  { id: 'repeat', label: 'Repeat', icon: 'repeat' },
  { id: 'estimate', label: 'Estimate', icon: 'clock' },
  { id: 'location', label: 'Location', icon: 'map-pin' },
  { id: 'assignee', label: 'Assignee', icon: 'user-check' },
]

export const choices: DateChoice[] = [
  { id: 'today', label: 'Today', icon: 'sun', hint: 'Wed 14 Oct', date: '2026-10-14' },
  { id: 'tomorrow', label: 'Tomorrow', icon: 'sunrise', hint: 'Thu 15 Oct', date: '2026-10-15' },
  { id: 'weekend', label: 'This weekend', icon: 'coffee', hint: 'Sat 17 Oct', date: '2026-10-17' },
  { id: 'next-week', label: 'Next week', icon: 'calendar-range', hint: 'Mon 19 Oct', date: '2026-10-19' },
]
export const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
