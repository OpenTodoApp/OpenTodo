// Settings → Appearance → Layout → Task details → Fields (OpenSpec change task-fields,
// design D5): every field of a task in the person's order, each Always, If set or
// Hidden, with a drag handle (Alt+↑ and Alt+↓ on it), Move up and Move down in its
// menu, and Reset once the layout differs from the default. The layout is synced.
import { type DragEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'
import { rowCopy } from '../lib/settingsCopy'
import { type FieldLayout, type FieldMode, movedField, resetTaskFields, serialize, storeTaskFields, type TaskField, useTaskFields, withMode } from '../lib/taskFields'
import { ActionMenu, Button, IconButton, SegmentedControl, useMediaQuery } from '../ui'
import { act } from './actionError'

/** A field's name, in the words of the task's facts. */
export function fieldName(f: TaskField): string {
  switch (f) {
    case 'do': return t('Do')
    case 'sector': return t('Time sector')
    case 'start': return t('Start')
    case 'deadline': return t('Deadline')
    case 'reminder': return t('Reminder')
    case 'repeat': return t('Repeat')
    case 'priority': return t('Priority')
    case 'estimate': return t('Estimate')
    case 'energy': return t('Energy')
    case 'assignee': return t('Assignee')
    case 'blocked-by': return t('Blocked by')
    case 'location': return t('Location')
    case 'labels': return t('Labels')
    case 'project': return t('Project')
    case 'section': return t('Section')
    case 'parent': return t('Parent task')
  }
}

const MODES: readonly FieldMode[] = ['always', 'set', 'hidden']

export interface TaskFieldsViewProps {
  layout: FieldLayout
  onChange: (layout: FieldLayout) => void
  onReset: () => void
}

/** The block without data, for tests and stories. */
export function TaskFieldsView({ layout, onChange, onReset }: TaskFieldsViewProps) {
  const [announce, setAnnounce] = useState('')
  const [dragId, setDragId] = useState<TaskField | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const modeLabel: Record<FieldMode, string> = { always: t('Always'), set: t('If set'), hidden: t('Hidden') }
  const options = MODES.map((id) => ({ id, label: modeLabel[id] }))
  // On its own line below 640 px the choice fills the row, each option as wide as its
  // own word, so a long one ("Ausgeblendet") is never cut.
  const ownLine = !useMediaQuery('(min-width: 40rem)')
  const move = (f: TaskField, delta: number, focus = true) => {
    const next = movedField(layout, f, delta)
    if (!next) return
    onChange(next)
    setAnnounce(t('{name} moved to position {n} of {count}', { name: fieldName(f), n: next.order.indexOf(f) + 1, count: next.order.length }))
    if (focus) window.setTimeout(() => listRef.current?.querySelector<HTMLElement>(`[data-task-field="${f}"] [data-field-handle]`)?.focus(), 30)
  }
  const onHandleKey = (e: KeyboardEvent, f: TaskField) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    move(f, e.key === 'ArrowUp' ? -1 : 1)
  }
  const onDrop = (e: DragEvent, target: TaskField) => {
    e.preventDefault()
    const f = dragId
    setDragId(null)
    if (!f || f === target) return
    move(f, layout.order.indexOf(target) - layout.order.indexOf(f), false)
  }
  const copy = rowCopy('task-details', 'fields')
  return (
    <div className="py-3" id="task-fields" tabIndex={-1} data-setting-row="task-fields">
      <div className="flex items-center gap-2">
        <p id="task-fields-label" className="min-w-0 flex-1 text-body font-medium text-default">{copy.label}</p>
        {layout.chosen && <Button variant="ghost" size="sm" onClick={onReset} data-task-fields-reset>{t('Reset')}</Button>}
      </div>
      {copy.description && <p className="mt-0.5 mb-2 text-meta text-muted">{copy.description}</p>}
      <ul ref={listRef} aria-labelledby="task-fields-label" className="divide-y divide-soft" data-task-fields>
        {layout.order.map((f, i) => {
          const name = fieldName(f)
          const ghost = dragId === f ? 'opacity-50' : '' // tone-lint-allow: the dragged field's ghost
          return (
            <li data-drag-id="task-field" key={f} data-task-field={f} draggable onDragStart={() => setDragId(f)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, f)}
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 ${ghost}`}>
              <IconButton icon="grip-vertical" label={t('Move {name} (Alt+Up or Alt+Down)', { name })} size="sm" className="shrink-0 cursor-grab" data-field-handle onKeyDown={(e) => onHandleKey(e, f)} />
              <span className={`min-w-0 flex-1 truncate text-body ${layout.mode[f] === 'hidden' ? 'text-muted' : 'text-default'}`}>{name}</span>
              {/* Below 640 px the choice takes its own line under the name, so the name is never cut. */}
              <div className="order-last w-full sm:order-none sm:w-auto">
                <SegmentedControl fill={ownLine} label={name} options={options} value={layout.mode[f]} onChange={(m) => onChange(withMode(layout, f, m))} />
              </div>
              <ActionMenu label={t('Menu for {name}', { name })} title={name} groups={[{ items: [
                { kind: 'action', id: 'up', label: t('Move up'), icon: 'arrow-up', disabled: i === 0, reason: t('Already first'), onSelect: () => move(f, -1, false) },
                { kind: 'action', id: 'down', label: t('Move down'), icon: 'arrow-down', disabled: i === layout.order.length - 1, reason: t('Already last'), onSelect: () => move(f, 1, false) },
              ] }]} triggerClassName="touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised" />
            </li>
          )
        })}
      </ul>
      <span role="status" aria-live="polite" className="sr-only">{announce}</span>
    </div>
  )
}

/** The block with its data: the synced layout, written through ops. */
export function TaskFieldsBlock() {
  const stored = useTaskFields()
  // The last change, shown until the row reads it back, so quick moves build on each other.
  const [pending, setPending] = useState<FieldLayout | null>(null)
  useEffect(() => setPending(null), [stored])
  const change = (l: FieldLayout) => {
    setPending({ ...l, chosen: serialize(l) !== '' })
    act(storeTaskFields(l))
  }
  return <TaskFieldsView layout={pending ?? stored} onChange={change} onReset={() => { setPending(null); act(resetTaskFields()) }} />
}
