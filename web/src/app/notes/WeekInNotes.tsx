// The week in notes (OpenSpec change week-in-notes, D3): in the weekly review's Notes
// step, one button that asks the assistant to sum up the notes of the last seven days
// into a new note with their open questions, and to propose tasks; all for review.
import { useMemo } from 'react'
import { formatDateRange, logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useNoteRows } from '../../lib/noteRows'
import { weekNotes, weekPaste, weekRange } from '../../lib/weekInNotes'
import { Button } from '../../ui'
import { sumUpWeek, weekOffered } from './noteAssistant'

export function WeekInNotes() {
  const rows = useNoteRows()
  const today = logicalToday()
  const notes = useMemo(() => weekNotes(rows, today), [rows, today])
  if (!notes.length || !weekOffered()) return null
  const run = () => {
    const { from, to } = weekRange(today)
    const title = t('Week in notes, {range}', { range: formatDateRange(from, to, { day: 'numeric', month: 'short' }) })
    sumUpWeek({ from, to, title, questions: t('Open questions'), pasted: weekPaste(notes, t('Untitled note')) })
  }
  return (
    <div className="mb-3">
      <Button variant="secondary" icon="sparkles" onClick={run}>
        {t('{count, plural, one {Sum up # note of this week} other {Sum up # notes of this week}}', { count: notes.length })}
      </Button>
    </div>
  )
}
