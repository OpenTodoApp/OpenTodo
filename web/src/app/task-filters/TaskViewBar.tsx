// The Unfinished and In Progress views' filter controls (OpenSpec change
// unfinished-inprogress-filters): a header search button and a filter button whose
// panel holds the query conditions, in the Completed view's control style. The
// panel's content loads with the first open of the button; everything applies at once.
import { Suspense, useEffect, useRef, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { isTaskViewFilterActive, type TaskViewFilterState, type TaskViewKind } from '../../lib/taskViewFilters'
import { t } from '../../lib/i18n'
import { IconButton, Input, Popover } from '../../ui'
import { composing } from '../../lib/composeKey'

const loadBody = () => import('./TaskViewFilterPanel')
const TaskViewFilterPanel = lazy(loadBody)

/** Keyword search inside the view's tasks: title and description, every word. */
export function TaskViewSearch({ value, onChange }: { value: string; onChange: (query: string) => void }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <>
      <IconButton ref={anchor} icon="search" size="sm" label={t('Search tasks')} aria-haspopup="dialog" aria-expanded={open}
        data-task-view-search data-narrowed={value.trim() ? '' : undefined}
        className={open || value.trim() ? 'bg-selected text-default' : ''} onClick={() => setOpen(!open)} />
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Search tasks')} width="sm:w-80" className="p-2">
        <Input type="search" autoFocus value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('Search tasks')} data-task-view-search-input
          placeholder={t('Search titles and descriptions')} onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Escape' && value) { e.stopPropagation(); onChange('') } }} />
      </Popover>
    </>
  )
}

/** The header's filter button: every condition of the view in one panel. */
export function TaskViewOptions({ view, value, onChange, onClear }: {
  view: TaskViewKind
  value: TaskViewFilterState
  onChange: (patch: Partial<TaskViewFilterState>) => void
  onClear: () => void
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  useEffect(() => { void loadBody() }, [])
  const narrowed = isTaskViewFilterActive(value, view)
  return (
    <>
      <IconButton ref={anchor} icon="sliders-horizontal" size="sm" label={t('Filter tasks')} aria-haspopup="dialog" aria-expanded={open}
        data-task-view-filter-trigger data-narrowed={narrowed ? '' : undefined}
        className={open || narrowed ? 'bg-selected text-default' : ''} onClick={() => setOpen(!open)} />
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Filter tasks')} width="sm:w-[24rem]" className="p-0">
        <Suspense fallback={null}><TaskViewFilterPanel view={view} value={value} onChange={onChange} onClear={onClear} /></Suspense>
      </Popover>
    </>
  )
}

/** Search beside the filter button, as the Completed view pairs its controls. */
export function TaskViewFilters({ view, value, onChange, onClear }: {
  view: TaskViewKind
  value: TaskViewFilterState
  onChange: (patch: Partial<TaskViewFilterState>) => void
  onClear: () => void
}) {
  return (
    <>
      <TaskViewSearch value={value.query} onChange={(query) => onChange({ query })} />
      <TaskViewOptions view={view} value={value} onChange={onChange} onClear={onClear} />
    </>
  )
}
