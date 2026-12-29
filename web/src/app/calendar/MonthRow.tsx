// One task row of a Month cell or of the phone's day list (OpenSpec month-view), split
// out of MonthView: time, title, priority and the deadline diamond; a span shows its
// range (multi-day-tasks D8) and a date-only row its trailing end, which makes it a
// span when dragged (D2).
import { tapTask } from './doubleTap'
import { formatTime } from '../../lib/dates'
import { use } from 'react'
import { beginDrag } from '../../lib/dnd'
import { t } from '../../lib/i18n'
import { customPriorityName, priorityAccessibleName, priorityShort } from '../../lib/priority'
import { formatSpan, spanOf } from '../../lib/span'
import type { Task } from '../../lib/types'
import type { HueName } from '../../ui'
import { DeadlineDiamond, deadlineMark } from './DeadlineMarker'
import { ExtendHandle } from './monthSpans'
import { usePreloadSpanDrag } from './spanModel'
import { CalendarRowDrawContext } from '../task-list/rowDraw'

export function MonthRow({ task, v, compact, list = false, today, selected, hue, canMove, readOnly, extend, onDrop, onSelect, onOpen }: {
  task: Task
  /** The row in the viewer's zone. */
  v: Task | undefined
  compact: boolean
  /** A row of the phone's day list: its title takes two lines before it is cut (phone-titles-everywhere). A cell's row is one line. */
  list?: boolean
  today: string
  selected: boolean
  hue: HueName
  canMove: boolean
  readOnly: boolean
  /** Offer the trailing end (a wide screen). */
  extend: boolean
  onDrop: (id: string, date: string) => void
  onSelect: (id: string, date?: string) => void
  onOpen: (id: string) => void
}) {
  const onDeadline = !!v?.due && task.deadline === v.due.date
  const span = v ? spanOf(v) : null
  usePreloadSpanDrag(canMove && extend)
  // The chosen day's list on a phone with the phone screens: the phone row (phone-calendar).
  const draw = use(CalendarRowDrawContext)
  if (list && draw && v?.due) return draw({ task, date: v.due.date, today, time: v.due.time && !span ? formatTime(v.due.time) : null, note: span ? formatSpan(span) : undefined, readOnly })
  return (
    <button data-drag-id="month-task" type="button" tabIndex={-1} data-month-task={task.id} data-hue={hue} aria-pressed={selected}
      onPointerDown={canMove ? (e) => {
        if (e.button !== 0) return
        beginDrag(e, { label: task.title, onDrop: (key) => { if (key.startsWith('day:')) onDrop(task.id, key.slice(4)) } })
      } : undefined}
      onClick={(e) => { e.stopPropagation(); tapTask(e, task.id, (id) => onSelect(id, v?.due?.date), onOpen) }}
      onDoubleClick={() => onOpen(task.id)}
      className={`${list ? 'ui-block ui-block--row' : 'ui-month-line'} relative flex w-full min-w-0 touch-manipulation items-center gap-1 px-1 text-start ${compact ? 'py-0 text-hint' : list ? 'title-phone-row py-0.5 text-meta pointer-fine:[--title-phone-row:1.375rem]' : 'py-0.5 text-meta'} ${task.completed_at || (v?.due && v.due.date < today) ? (list ? 'ui-block--past' : 'ui-month-line--past') : ''} ${selected ? 'ring-1 ring-accent' : ''} ${canMove ? 'cursor-grab' : ''}`}>
      {/* Named by its content (WCAG 2.5.3 Label in Name): the spoken text is visually hidden, the visible one is not read twice. */}
      <span className="sr-only">{[task.title || t('Untitled'), task.completed_at ? (task.skipped ? t('Skipped') : t('(completed)')) : '', span ? formatSpan(span) : '', v?.due?.time ? formatTime(v.due.time) : '', task.priority < 4 ? (customPriorityName(task.priority) ? priorityAccessibleName(task.priority) : t('priority {n}', { n: task.priority })) : '', onDeadline ? deadlineMark(task, v!.due!.date) : '', readOnly ? t('read-only') : ''].filter(Boolean).join(', ')}</span>
      {!list && <span aria-hidden className="ui-block-dot" />}
      {v?.due?.time && !span && <span aria-hidden className={`shrink-0 tabular-nums ${list ? '' : 'text-faint'}`}>{formatTime(v.due.time)}</span>}
      <span aria-hidden className={`min-w-0 flex-1 ${list ? 'title-phone' : 'truncate'} ${task.completed_at && !task.skipped ? 'line-through' : ''}`}>{task.title || t('Untitled')}</span>
      {/* A span's range chip (multi-day-tasks D8): the phone's day list shows it on each covered day. */}
      {span && <span aria-hidden data-span-range className="shrink-0 tabular-nums text-muted">{formatSpan(span)}</span>}
      {task.priority < 4 && <span aria-hidden className="max-w-20 shrink-0 truncate text-hint font-semibold" data-priority={task.priority}>{priorityShort(task.priority)}</span>}
      {onDeadline && <DeadlineDiamond past={v!.due!.date < today} />}
      {canMove && extend && !span && v?.due && !v.due.time && <ExtendHandle task={task} day={v.due.date} onDone={(id) => onSelect(id)} />}
    </button>
  )
}
