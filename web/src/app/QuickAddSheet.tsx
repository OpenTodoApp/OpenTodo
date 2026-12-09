// Quick add as a bottom sheet (OpenSpec change ux-overhaul, app-shell "Phone
// navigation", "Add from anywhere"): opened by the floating add button, its field
// focused with the keyboard up, the view's defaults applied (Today's date in Today,
// tomorrow in Upcoming, the project in a project), the list visible above it. Under the
// line, the understood fields as chips and a tool row with send (palette-quick-add D7).
// It stays open after an add, the field empty and focused for the next task, until
// the user closes it (quick-add-keep-adding D1).
import { Popover } from '../ui'
import type { RefObject } from 'react'
import { useLabels, useProjects } from '../lib/localData'
import { logicalToday } from '../lib/dates'
import { createTaskThenSuggest } from '../lib/assistantSuggest'
import { preferredPlacement } from '../lib/userPrefs'
import { taskDefaults } from './listActions'
import { addTasksUndoable } from '../lib/pasteTasks'
import { showBulkToast } from './bulk/toastStore'
import { QuickAdd, type QuickAddInput } from './QuickAdd'
import type { Route } from './router'
import { t } from '../lib/i18n'
import { takeQuickAddDraft } from '../lib/shellActions'
import { useMemo, useState } from 'react'
import { addManyToList, addToList } from './reuseAdd'
import { isReusable } from '../lib/reusable'

// An empty view's "Add a task" on a touch device opens this sheet (lean-chrome D7,
// task-list-presentation "Empty views"): the Shell registers the opener; without a
// Shell (a list rendered alone) the caller focuses its own quick add instead.
let opener: (() => void) | null = null

/** The Shell's way to open the sheet; returns the unregister function. */
export function onQuickAddSheetRequest(fn: () => void): () => void {
  opener = fn
  return () => { if (opener === fn) opener = null }
}

/** Opens the quick-add sheet; false when no Shell is mounted to open it. */
export function requestQuickAddSheet(): boolean {
  if (!opener) return false
  opener()
  return true
}

/** The list's defaults under what the line set (the view's own quick add line's): typed attributes win, labels add up. */
export function withListDefaults({ labels: typed, ...rest }: QuickAddInput, route: Route, userId?: string) {
  const { labels: viewLabels, ...defaults } = taskDefaults(route, logicalToday(), userId)
  if (rest.due || rest.deadline) delete defaults.start
  return { ...defaults, ...rest, labels: [...new Set([...viewLabels, ...(typed ?? [])])] }
}

/**
 * A section's add (native-lists-polish D4), as SectionQuickAdd places a task: in the section
 * while the task stays in the list's project (the Inbox: none), else in no section.
 */
function inSection<T extends { project_id?: string | null }>(input: T, route: Route, section: string | null | undefined): T & { section_id?: string | null } {
  if (section === undefined) return input
  const home = route.view === 'project' ? route.id : null
  return { ...input, section_id: (input.project_id ?? null) === home ? section : null }
}

/** One line added as the sheet adds it, at the top or bottom of its list (add-position D3); the step's id for its Undo. */
export async function addLine(input: QuickAddInput, route: Route, userId?: string, section?: string | null): Promise<string | null> {
  const kept = { undoId: null as string | null }
  await addToList({ ...inSection(withListDefaults(input, route, userId), route, section), placement: await preferredPlacement() }, (i) => createTaskThenSuggest(i, kept))
  return kept.undoId
}

/** A pasted list (paste-to-tasks D3): one batch with the view's defaults per line, one Undo; null when a reusable list took them all. */
export async function addLines(inputs: QuickAddInput[], route: Route, userId?: string, section?: string | null): Promise<{ label: string; undoId: string | null } | null> {
  const placement = await preferredPlacement()
  let added: { label: string; undoId: string | null } | null = null
  await addManyToList(inputs.map((i) => inSection(withListDefaults(i, route, userId), route, section)), async (fresh) => {
    added = await addTasksUndoable(fresh, { placement })
  })
  return added
}

export function QuickAddSheet({ open, onClose, anchor, route, userId }: {
  open: boolean
  onClose: () => void
  anchor: RefObject<HTMLButtonElement | null>
  route: Route
  userId?: string
}) {
  // Live projects, archived included, as in the views' quick add: the parser and the
  // pickers leave archived ones out themselves (web-layering, one visibility rule).
  // Text from a native shell's quick-add widget, read once (native-shells D6).
  const prefill = useMemo(() => (open ? takeQuickAddDraft() : null), [open])
  const projects = useProjects()
  const labels = useLabels()
  // In a reusable list, its ticked items are suggested while typing, as in the list's own line (reusable-suggest-sheet).
  const listId = route.view === 'project' ? route.id : null
  const reuseProjectId = listId && isReusable(projects.find((p) => p.id === listId)) ? listId : null
  // A count of adds, so the status line announces "Added" again for each one.
  const [added, setAdded] = useState(0)
  const onAdd = async (input: QuickAddInput) => {
    await addLine(input, route, userId)
    setAdded((n) => n + 1)
  }
  const onAddMany = async (inputs: QuickAddInput[]) => {
    const added = await addLines(inputs, route, userId)
    if (added) showBulkToast(added.label, added.undoId)
  }
  return (
    <Popover open={open} onClose={onClose} anchor={anchor} label={t('Add a task')} side="top" align="end" width="sm:w-96" className="pt-3 pb-0">
      <div data-quick-add-sheet>
        <span className="sr-only" role="status" aria-live="polite" data-sheet-added>{added > 0 && <span key={added}>{t('Added')}</span>}</span>
        <QuickAdd layout="sheet" autoFocus hideHint initialValue={prefill?.text} initialDismissed={prefill?.dismissed} placeholder={t('Add a task…')} label={t('Add a task')} reuseProjectId={reuseProjectId} projectId={listId} projects={projects} labels={labels} onAdd={onAdd} onAddMany={onAddMany} />
      </div>
    </Popover>
  )
}
