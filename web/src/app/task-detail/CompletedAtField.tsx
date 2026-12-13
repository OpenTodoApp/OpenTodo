// When a completed task was completed (OpenSpec change completed-at-edit): its day and
// time, changed after the fact from the When line's "completed …" part. Leaving a field
// or Enter commits one undoable write of `completed_at` (who completed it stays the
// same); Escape discards the draft; a moment still to come is refused with a message.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { hhmmOf, todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { completedAtUndoable } from '../../lib/completedAtUndo'
import { ErrorText, Field, Input } from '../../ui'
import { act } from '../actionError'
import { composing } from '../../lib/composeKey'

/** The day (YYYY-MM-DD) and time (HH:MM) of an instant on this device's clock. */
export function completedParts(ms: number): { day: string; time: string } {
  const d = new Date(ms)
  return { day: todayISO(d), time: hhmmOf(d) }
}

/** The instant of a local day and HH:MM, or null while either is incomplete. */
export function completedInstant(day: string, time: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null
  const [y, m, d] = day.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const ms = new Date(y, m - 1, d, h, min).getTime()
  return Number.isNaN(ms) ? null : ms
}

export function CompletedAtField({ task, onDone }: { task: Task; onDone: () => void }) {
  const at = task.completed_at ?? 0
  const [draft, setDraft] = useState(() => completedParts(at))
  const [error, setError] = useState<string | null>(null)
  /** Escape discards the draft; the blur that follows must not commit it. */
  const cancelled = useRef(false)
  // Another device changed it: show the new value.
  useEffect(() => { setDraft(completedParts(at)); setError(null) }, [at])

  /** Writes the draft when it names another minute; false when it was refused. */
  const commit = (): boolean => {
    if (cancelled.current) return true
    const was = completedParts(at)
    if (draft.day === was.day && draft.time === was.time) { setError(null); return true }
    const ms = completedInstant(draft.day, draft.time)
    if (ms === null) return false
    if (ms > Date.now()) { setError(t('Choose a moment that has passed.')); return false }
    setError(null)
    act(completedAtUndoable(task.id, ms))
    return true
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing(e)) return
    if (e.key === 'Enter') { e.preventDefault(); if (commit()) onDone() }
    if (e.key === 'Escape') cancelled.current = true
  }
  // The latest day is now's calendar day, the same clock as the field (not the logical today).
  const today = completedParts(Date.now()).day
  return (
    <div className="space-y-2" data-completed-at>
      <div className="flex gap-2">
        <Field label={t('Day')} className="flex-1">
          <Input type="date" value={draft.day} max={today} autoFocus onKeyDown={onKeyDown} onBlur={commit}
            onChange={(e) => { const day = e.target.value; setDraft((d) => ({ ...d, day })) }} data-completed-day />
        </Field>
        <Field label={t('Time')} className="flex-1">
          <Input type="time" value={draft.time} onKeyDown={onKeyDown} onBlur={commit}
            onChange={(e) => { const time = e.target.value; setDraft((d) => ({ ...d, time })) }} data-completed-time />
        </Field>
      </div>
      {error && <ErrorText data-completed-error>{error}</ErrorText>}
    </div>
  )
}
