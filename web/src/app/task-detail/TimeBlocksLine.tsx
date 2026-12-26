// A task's time blocks in its panel (OpenSpec change task-time-blocks, design D6):
// with more than one block, the list in time order with the planned total, each
// block's day, start and length editable from the keyboard, a remove button, and
// Add a block. A task with one block shows nothing here: Add offers "Time block".
import { useState, type FormEvent } from 'react'
import { formatDateParts } from '../../lib/dates'
import { composing } from '../../lib/composeKey'
import { formatMinutes, parseDuration } from '../../lib/duration'
import { t } from '../../lib/i18n'
import { allBlocks, hasTimeBlocks, plannedMinutes } from '../../lib/timeBlocks'
import { addBlockPatch, canAddBlock, editBlockPatch, nextBlock, removeBlockPatch } from '../../lib/timeBlockEdits'
import type { Task, TimeBlock } from '../../lib/types'
import { Button, ErrorText, Field, Icon, Input } from '../../ui'
import { act } from '../actionError'
import { calendarEditWithUndo } from '../undoable'

const endOf = (b: TimeBlock) => {
  const [h, m] = b.time.split(':').map(Number)
  const end = Math.min(24 * 60 - 1, h * 60 + m + b.minutes)
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`
}

/** Add a block: the next day at the last block's time and length (design D6). */
export function addNextBlock(task: Task): void {
  const next = nextBlock(task)
  const patch = next && addBlockPatch(task, next)
  if (patch) act(calendarEditWithUndo(task.id, patch))
}

export function TimeBlocksLine({ task, readOnly = false, className = '' }: { task: Task; readOnly?: boolean; className?: string }) {
  const [editing, setEditing] = useState<number | null>(null)
  if (!hasTimeBlocks(task)) return null
  const blocks = allBlocks(task)
  const editable = !readOnly && canAddBlock(task)
  return (
    <div className={`flex min-w-0 items-start gap-2 text-meta ${className}`} data-time-blocks>
      <span className="flex h-6 w-5 shrink-0 items-center justify-center text-faint" aria-hidden="true"><Icon name="calendar-clock" size="xs" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex h-6 items-center gap-2 text-muted">
          <span className="flex-1">{t('Time blocks')}</span>
          <span className="tabular-nums" data-time-blocks-total>{formatMinutes(plannedMinutes(task) ?? 0)}</span>
        </div>
        <ul aria-label={t('Time blocks')} className="divide-y divide-default">
          {blocks.map((b) => (
            <li key={`${b.index}:${b.date}:${b.time}`} data-time-block={b.index}>
              {editing === b.index ? (
                <BlockEditor task={task} block={b} onDone={() => setEditing(null)} />
              ) : (
                <div className="flex min-h-8 items-center gap-2 pointer-coarse:min-h-11">
                  <button type="button" disabled={!editable} onClick={() => setEditing(b.index)}
                    aria-label={t('Change the block of {day}, {from} to {to}', { day: formatDateParts(b.date, { weekday: 'long', day: 'numeric', month: 'long' }), from: b.time, to: endOf(b) })}
                    className="flex min-w-0 flex-1 flex-wrap content-center items-baseline gap-x-2 self-stretch rounded-control px-1 py-0.5 text-start hover:bg-sunken disabled:hover:bg-transparent dark:hover:bg-raised">
                    <span className="truncate">{formatDateParts(b.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                    <span className="whitespace-nowrap tabular-nums text-muted">{b.time}–{endOf(b)}</span>
                  </button>
                  {editable && (
                    <Button variant="ghost" size="sm" icon="x" aria-label={t('Remove this block')} data-time-block-remove
                      onClick={() => { const p = removeBlockPatch(task, b.index); if (p) act(calendarEditWithUndo(task.id, p)) }} />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
        {editable && (
          <Button variant="ghost" size="sm" icon="plus" className="mt-0.5 -ms-1" data-time-block-add onClick={() => addNextBlock(task)}>{t('Add a block')}</Button>
        )}
      </div>
    </div>
  )
}

/** One block's day, start and length, saved as one change with Undo. */
function BlockEditor({ task, block, onDone }: { task: Task; block: TimeBlock & { index: number }; onDone: () => void }) {
  const [date, setDate] = useState(block.date)
  const [time, setTime] = useState(block.time)
  const [length, setLength] = useState(formatMinutes(block.minutes))
  const [error, setError] = useState<string | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const minutes = parseDuration(length)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return setError(t('Enter a day and a start time'))
    if (!minutes) return setError(t('Use a duration such as 45m, 1h30 or 90'))
    const patch = editBlockPatch(task, block.index, { date, time, minutes })
    if (patch) act(calendarEditWithUndo(task.id, patch))
    onDone()
  }
  return (
    <form onSubmit={submit} className="my-1 space-y-2 rounded-control border border-default p-2" data-time-block-editor
      onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Escape') { e.stopPropagation(); onDone() } }}>
      <div className="flex flex-wrap gap-2">
        <Field label={t('Day')} className="min-w-32 flex-1"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} autoFocus data-time-block-day /></Field>
        <Field label={t('Start')} className="w-24"><Input type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} data-time-block-start /></Field>
        <Field label={t('Length')} className="w-20"><Input value={length} onChange={(e) => setLength(e.target.value)} inputMode="text" data-time-block-length /></Field>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm">{t('Save')}</Button>
        <Button size="sm" variant="ghost" onClick={onDone}>{t('Cancel')}</Button>
      </div>
    </form>
  )
}
