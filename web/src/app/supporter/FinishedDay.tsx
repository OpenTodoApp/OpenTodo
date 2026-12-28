// Today's empty view for a supporter (OpenSpec change supporting-member, "The postmark on a
// finished day"): the postmark once something was completed today, else the usual drawing.
import { completedOn } from '../../lib/dayLists'
import { logicalToday } from '../../lib/dates'
import { useLiveTasks } from '../../lib/liveTasks'
import { readLook } from '../../lib/supporter'
import type { UserPrefs } from '../../lib/types'
import { Illustration } from '../../ui'
import { PostmarkArt, postmarkDay } from './stamps'

export default function FinishedDay({ prefs }: { prefs: Partial<UserPrefs> }) {
  const today = logicalToday()
  const tasks = useLiveTasks()
  if (!readLook(prefs).days || !tasks || !completedOn(tasks, today).length) return <Illustration name="today-clear" />
  return (
    <svg viewBox="0 0 80 80" width="120" height="120" aria-hidden="true" className="-rotate-12 text-accent" data-finished-day>
      <g className="sm-press-now"><PostmarkArt around="OPENTODO · OPENTODO · " day={postmarkDay(today)} /></g>
    </svg>
  )
}
