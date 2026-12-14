// When a repeating task was done (OpenSpec change completion-history): the days its
// occurrences were completed, newest first, the last five until Show all. Read-only,
// from this device's records, so it works offline.
import { useState } from 'react'
import { useCompletionTimes } from '../../lib/completionHistory'
import { logicalDay } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Button } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'

const FIRST = 5

export function CompletionHistory({ task }: { task: Task }) {
  const times = useCompletionTimes(task)
  const { formatDate, dayStart } = useDateTimeFormat()
  const [all, setAll] = useState(false)
  if (times.length === 0) return null
  const shown = all ? times : times.slice(0, FIRST)
  return (
    <section aria-label={t('Completed')} data-completion-history>
      <div className="flex min-h-8 items-center px-1 text-meta">
        <h3 className="flex items-baseline gap-2 whitespace-nowrap font-medium text-default">
          {t('Completed')}
          <span className="font-normal tabular-nums text-faint" data-completion-count>{times.length}</span>
        </h3>
      </div>
      <ul className="px-1" aria-label={t('Completed')}>
        {shown.map((at, i) => (
          <li key={`${at}-${i}`} className="py-0.5 text-body text-muted" data-completion>{formatDate(logicalDay(at, dayStart), 'long')}</li>
        ))}
      </ul>
      {!all && times.length > FIRST && (
        <Button size="sm" variant="ghost" className="mt-1" onClick={() => setAll(true)} data-completion-all>{t('Show all ({n})', { n: times.length })}</Button>
      )}
    </section>
  )
}
