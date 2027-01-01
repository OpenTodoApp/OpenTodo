import { useState } from 'react'
import { showUndoToast } from '../bulk/toastStore'
import { useSlotChoices, type ScheduleChoice } from './slotChoices'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Dialog } from '../../ui'
import { act } from '../actionError'
import { parkWithUndo, quickScheduleUndoable, scheduleRowUndoable } from '../undoable'
import { DateField } from '../datetime/DateField'

function offerUndo(r: Awaited<ReturnType<typeof scheduleRowUndoable>>): void {
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

export function scheduleChoice(task: Task, choice: 'today' | 'tomorrow' | 'next-week') {
  return quickScheduleUndoable(task, choice).then(offerUndo)
}

/** The Schedule sheet of a left swipe and of the touch row menu: five choices (design D3). */
export default function RowScheduleSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const [picking, setPicking] = useState(false)
  const choices: ScheduleChoice[] = [
    { id: 'today', label: t('Today'), apply: () => scheduleChoice(task, 'today') },
    { id: 'tomorrow', label: t('Tomorrow'), apply: () => scheduleChoice(task, 'tomorrow') },
    { id: 'next-week', label: t('Next week'), apply: () => scheduleChoice(task, 'next-week') },
    { id: 'someday', label: t('Someday'), apply: () => parkWithUndo(task.id) },
  ]
  const slotChoices = useSlotChoices(task)
  const run = (c: ScheduleChoice) => { onClose(); void act(c.apply()) }
  return (
    <Dialog title={t('Schedule')} onClose={onClose} size="sm" placement="sheet" testId="row-schedule-sheet">
      {picking ? (
        <DateField label={t('Date')} autoFocus value={task.due?.date ?? null} onChange={(iso) => { onClose(); if (iso) void act(scheduleRowUndoable(task, iso).then(offerUndo)) }} />
      ) : (
        <div className="grid gap-1" role="group" aria-label={t('Schedule')}>
          {choices.slice(0, 3).map((c) => <SheetChoice key={c.id} id={c.id} label={c.label} onClick={() => run(c)} />)}
          <SheetChoice id="pick" label={t('Pick a day…')} onClick={() => setPicking(true)} />
          <SheetChoice id="someday" label={choices[3].label} onClick={() => run(choices[3])} />
          {slotChoices.map((c) => <SheetChoice key={c.id} id={c.id} label={c.label} onClick={() => run(c)} />)}
        </div>
      )}
    </Dialog>
  )
}

function SheetChoice({ id, label, onClick }: { id: string; label: string; onClick: () => void }) {
  return (
    <button type="button" data-schedule-choice={id} onClick={onClick}
      className="flex min-h-12 items-center rounded-control px-3 text-start text-body hover:bg-sunken dark:hover:bg-raised">
      {label}
    </button>
  )
}
