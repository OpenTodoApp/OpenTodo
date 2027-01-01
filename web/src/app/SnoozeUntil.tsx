// Snooze until… on a reminder card (issue #3123): the reminder's own date and time
// fields, as "At a time" in the task panel uses them, for a firing time no preset
// gives. Loaded with its first use, so the shell's first load stays small.
import { useState } from 'react'
import { Button, ErrorText } from '../ui'
import { fromLocalParts, snoozeUntilStart } from '../lib/reminderTime'
import { t } from '../lib/i18n'
import { composing } from '../lib/composeKey'
import { DateField } from './datetime/DateField'
import { TimeField } from './datetime/TimeField'

/** The date and time to snooze to, from the next full hour; a moment already past is refused. */
export default function SnoozeUntil({ onSnooze, onCancel, firing, now = Date.now }: {
  onSnooze: (at: number) => void
  onCancel: () => void
  firing?: number
  now?: () => number
}) {
  const [moment, setMoment] = useState(() => snoozeUntilStart(now()))
  const [error, setError] = useState<string | null>(null)

  const save = () => {
    const at = fromLocalParts(moment.date, moment.time)
    if (at === null) return setError(t('Pick a date and time.'))
    if (at <= now() || (firing != null && Math.abs(at - firing) < 60_000)) return setError(t('Pick a time after now.'))
    onSnooze(at)
  }

  return (
    <form
      className="mt-2 flex flex-wrap items-center gap-2"
      data-snooze-until
      onSubmit={(e) => { e.preventDefault(); save() }}
      onKeyDown={(e) => {
        if (composing(e)) return
        // Escape closes the fields only; on the card it would dismiss the reminder.
        if (e.key === 'Escape') { e.stopPropagation(); onCancel() }
      }}
    >
      <DateField label={t('Reminder date')} hideLabel autoFocus className="min-w-40 flex-1" value={moment.date} onChange={(date) => date && setMoment((m) => ({ ...m, date }))} />
      <TimeField label={t('Reminder time')} hideLabel inputClassName="w-24" value={moment.time} onChange={(time) => time && setMoment((m) => ({ ...m, time }))} />
      <div className="flex w-full justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>{t('Cancel')}</Button>
        <Button variant="primary" size="sm" type="submit">{t('Snooze')}</Button>
      </div>
      {error && <ErrorText className="w-full">{error}</ErrorText>}
    </form>
  )
}
