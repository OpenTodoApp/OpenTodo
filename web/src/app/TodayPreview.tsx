// The sample Today beside Settings → Today (OpenSpec change settings-see-and-try, design
// D3): the theme preview's tasks, never the user's own, drawn with the real task row.
import { useMemo } from 'react'
import { readFocusStyle } from '../lib/bento'
import { readTodayLimit } from '../lib/closedList'
import { doneTodayShown } from '../lib/closedListPrefs'
import { logicalToday } from '../lib/dates'
import { dayPartsOn } from '../lib/dayParts'
import { t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { briefingHidden } from '../lib/userPrefs'
import { Icon } from '../ui'
import { previewData } from './themes/previewData'
import { TaskRow } from './TaskRow'

const noop = () => {}

/**
 * A sample Today that follows the page's synced choices as they change: the briefing,
 * the daily focus, day parts (the timed task under Afternoon), the Today limit (the rest
 * under Waiting for a slot) and Done today. A picture: nothing in it takes focus.
 */
export function TodayPreview() {
  const prefs = useUserPrefsRow()
  const d = useMemo(() => {
    const data = previewData()
    const today = logicalToday()
    const [paint, quote, plan] = data.sections[0].tasks
    const [tiles, skip] = data.sections[1].tasks
    return {
      labels: data.labels,
      open: [{ ...paint, due: { date: today } }, { ...quote, due: { date: today, time: '14:00' } }, { ...plan, due: { date: today } }, { ...tiles, due: { date: today } }],
      done: skip,
    }
  }, [])
  const limit = readTodayLimit(prefs?.today_limit)
  const shown = limit > 0 ? d.open.slice(0, limit) : d.open
  const waiting = d.open.length - shown.length
  const parts = dayPartsOn(prefs)
  const untimed = shown.filter((task) => !task.due?.time)
  const timed = shown.filter((task) => task.due?.time)
  const row = (task: (typeof d.open)[number]) => (
    <TaskRow key={task.id} task={task} selected={false} showProject={false} onToggle={noop} onOpen={noop} actions={false}
      labels={d.labels.filter((l) => task.labels.includes(l.id))} />
  )
  const line = (key: string, label: string, count: number) => (
    <p className="flex items-center justify-between px-2 pt-2 text-meta text-muted" data-preview-line={key}>
      <span className="flex items-center gap-1.5"><Icon name="chevron-right" size="xs" />{label}</span>
      <span>{count}</span>
    </p>
  )
  return (
    <div aria-hidden="true" inert className="space-y-2 rounded-card border border-soft bg-canvas p-3 shadow-1 @max-[52rem]/preview:border-0 @max-[52rem]/preview:p-0 @max-[52rem]/preview:shadow-none" data-settings-preview="today">
      <p className="px-1 text-h3 font-semibold text-strong @max-[52rem]/preview:hidden">{t('Today')}</p>
      {!briefingHidden(prefs) && (
        <div className="space-y-1.5 px-1 py-1 @max-[52rem]/preview:hidden" data-preview-briefing>
          <div className="h-2 w-11/12 rounded-full bg-sunken" />
          <div className="h-2 w-2/3 rounded-full bg-sunken" />
        </div>
      )}
      <div className="rounded-card border border-default bg-surface p-1.5">
        <p className="flex items-center gap-1.5 px-2 pt-1 pb-1.5 text-meta text-muted" data-preview-focus={readFocusStyle(prefs)}>
          <Icon name="star" size="xs" />{t('Today’s focus')} · {readFocusStyle(prefs) === 'bento' ? t('Bento') : t('Three tasks')}
        </p>
        <ul className="space-y-0.5 @max-[52rem]/preview:[&>li:nth-child(n+3)]:hidden">
          {(parts ? untimed : shown).map(row)}
          {parts && timed.length > 0 && <li className="px-2 pt-2 text-meta font-medium text-muted" data-preview-part>{t('Afternoon')}</li>}
          {parts && timed.map(row)}
        </ul>
        {waiting > 0 && line('waiting', t('Waiting for a slot'), waiting)}
        {doneTodayShown(prefs) && line('done', t('Done today'), 1)}
      </div>
    </div>
  )
}
