import { useEffect, useRef } from 'react'
import { Button, Dialog } from '../../ui'
import { t } from '../../lib/i18n'
import { priorityName } from '../../lib/priority'
import { priorityUndoable } from '../../lib/undoActions'
import { act } from '../actionError'
import { swipeName, type SwipeChoice } from '../swipeSettings'
import { BulkActionsMenu } from '../bulk/BulkActions'

export function SwipeTray({ choices, done, onChoose, close }: {
  choices: SwipeChoice[]; done: boolean; onChoose: (choice: SwipeChoice) => void; close: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close() }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape)
    }
  }, [close])
  return (
    <div ref={ref} className="absolute inset-0 z-10 flex items-center justify-evenly gap-1 rounded-control bg-raised"
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      {choices.map((choice) => <Button key={choice} size="sm" onClick={() => onChoose(choice)}>{swipeName(choice, done)}</Button>)}
    </div>
  )
}

export type SwipePicker = 'priority' | 'labels' | 'move'
export function SwipePickerDialog({ id, picker, close }: { id: string; picker: SwipePicker; close: () => void }) {
  if (picker !== 'priority') return (
    <BulkActionsMenu ids={[id]} open startPicker={picker} trigger={<span className="sr-only" />} triggerClassName="sr-only"
      onOpenChange={(open) => { if (!open) close() }} />
  )
  return (
    <Dialog title={t('Priority')} onClose={close}>
      <div className="flex flex-col gap-1">
        {([1, 2, 3, 4] as const).map((value) => (
          <Button key={value} onClick={() => { close(); act(priorityUndoable(id, value)) }}>{priorityName(value)}</Button>
        ))}
      </div>
    </Dialog>
  )
}
