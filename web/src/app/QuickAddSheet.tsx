// Quick add as a bottom sheet (OpenSpec change ux-overhaul, app-shell "Phone
// navigation", "Add from anywhere"): opened by the floating add button, its field
// focused with the keyboard up, the view's defaults applied (Today's date in Today,
// tomorrow in Upcoming, the project in a project; the day shown as a date chip that can be
// removed), the list visible above it. Under the
// line, the understood fields as chips and a tool row with send (palette-quick-add D7).
// It stays open after an add, the field empty and focused for the next task, until
// the user closes it (quick-add-keep-adding D1).
import { Popover, useMediaQuery } from '../ui'
import type { RefObject } from 'react'
import { useLabels, useProjects } from '../lib/localData'
import { logicalToday } from '../lib/dates'
import { createTaskThenSuggest } from '../lib/assistantSuggest'
import { preferredPlacement } from '../lib/userPrefs'
import { taskDefaults } from './listActions'
import { addTasksUndoable } from '../lib/pasteTasks'
import { showBulkToast } from './bulk/toastStore'
import { QuickAdd, type QuickAddInput } from './QuickAdd'
import { QUICK_ADD_DRAFT_KEYS } from './quickadd/draft'
import type { Route } from './router'
import { t } from '../lib/i18n'
import { useEncryption } from '../lib/e2ee'
import { act } from './actionError'
import { handleShellUrl, takeQuickAddDraft, type AddList } from '../lib/shellActions'
import { useCallback, useEffect, useRef, useState } from 'react'
import { addManyToList, addToList } from './reuseAdd'
import { openedByLaunch } from './startView'
import { isReusable } from '../lib/reusable'

// An empty view's "Add a task" on a touch device opens this sheet (lean-chrome D7,
// task-list-presentation "Empty views"): the Shell registers the opener; without a
// Shell (a list rendered alone) the caller focuses its own quick add instead.
export interface QuickAddSheetRequest {
  projectId: string
  sectionId: string | null
  sectionName: string
  trigger?: HTMLElement
}

let opener: ((request?: QuickAddSheetRequest, outside?: boolean | Route) => void) | null = null

/** The Shell's way to open the sheet; returns the unregister function. */
export function onQuickAddSheetRequest(fn: (request?: QuickAddSheetRequest, outside?: boolean | Route) => void): () => void {
  opener = fn
  return () => { if (opener === fn) opener = null }
}

/**
 * Opens the quick-add sheet; false when no Shell is mounted to open it. `outside`:
 * opened from outside the app (a widget, the app icon's Add task), so a task lands
 * in the Inbox with no date rather than in the page the app opened on (#2636); a route:
 * opened from a widget's +, so a task takes that widget's list's defaults (widget-list-choice D4).
 */
export function requestQuickAddSheet(request?: QuickAddSheetRequest, outside: boolean | Route = false): boolean {
  if (!opener) { takeQuickAddDraft(); return false }
  opener(request, outside)
  return true
}

const INBOX: Route = { view: 'inbox' }

/** The route whose defaults a widget's + gives a new task (widget-list-choice D4). */
export function addListRoute(list: AddList): Route {
  if (list === 'today' || list === 'upcoming' || list === 'inbox') return { view: list }
  return { view: 'project', id: list.slice('project:'.length) }
}

/** One capture session in the shell; context belongs to an opening, never to a later page. */
export function useQuickAddSheet(route: Route) {
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const [editor, setEditor] = useState<{
    id: number
    open: boolean
    outside?: Route
    context?: QuickAddSheetRequest
    prefill: ReturnType<typeof takeQuickAddDraft>
  }>({ id: 0, open: false, prefill: null })
  const openedAt = useRef('')
  const fromOutside = useRef(false)
  const close = useCallback(() => setEditor((current) => current.open ? { id: current.id, open: false, prefill: null } : current), [])
  // Navigation and an opening may share a render (holding Inbox opens capture there).
  useEffect(() => {
    if (openedAt.current === location.href) return
    // An opening from outside the app comes at the root, before the launch opens the start view
    // over it: that move is not the user's and keeps the sheet (#2808).
    if (fromOutside.current && openedByLaunch()) { fromOutside.current = false; openedAt.current = location.href; return }
    fromOutside.current = false
    close()
  }, [route, close])
  useEffect(() => {
    const off = onQuickAddSheetRequest((context, outside) => {
      fromOutside.current = !!outside
      openedAt.current = location.href
      // An incoming native draft starts its own editor, including when a keep-adding sheet is already open.
      const prefill = takeQuickAddDraft()
      setEditor((previous) => ({ id: prefill ? previous.id + 1 : previous.id, open: true, context, prefill, outside: outside === true ? INBOX : outside || undefined }))
    })
    if (!locked || !new URLSearchParams(location.search).has('add')) act(handleShellUrl((list) => requestQuickAddSheet(undefined, list ? addListRoute(list) : true)))
    return off
  }, [locked])
  return { ...editor, close, defaultsRoute: editor.outside ?? route }
}

/**
 * The list's defaults under what the line set (the view's own quick add line's): typed attributes win, labels add up.
 * An opening from a section or a board column (unify-phone-task-add) brings its project and section; a different
 * project typed in the line drops the section. `undated`: the sheet's chip of the list's day was removed, so the
 * task takes no date from the list.
 */
export function withListDefaults({ labels: typed, ...rest }: QuickAddInput, route: Route, userId?: string, context?: QuickAddSheetRequest, undated = false) {
  const { labels: viewLabels, ...defaults } = taskDefaults(route, logicalToday(), userId)
  if (undated) defaults.due = null
  if (rest.due || rest.deadline) delete defaults.start
  // A typed start without a due starts the task then, not on the view's day (quick-add-start D3).
  if (rest.start && rest.start !== 'someday' && !rest.due) defaults.due = null
  const project_id = rest.project_id ?? context?.projectId ?? defaults.project_id
  return { ...defaults, ...rest, project_id,
    ...(context && !rest.section_id ? { section_id: project_id === context.projectId ? context.sectionId : null } : {}),
    labels: [...new Set([...viewLabels, ...(typed ?? [])])] }
}

/** One line added as the sheet adds it, at the top or bottom of its list (add-position D3); the step's id for its Undo. */
export async function addLine(input: QuickAddInput, route: Route, userId?: string, context?: QuickAddSheetRequest, undated = false): Promise<string | null> {
  const kept = { undoId: null as string | null }
  await addToList({ ...withListDefaults(input, route, userId, context, undated), placement: await preferredPlacement() }, (i) => createTaskThenSuggest(i, kept))
  return kept.undoId
}

/** A pasted list (paste-to-tasks D3): one batch with the view's defaults per line, one Undo; null when a reusable list took them all. */
export async function addLines(inputs: QuickAddInput[], route: Route, userId?: string, context?: QuickAddSheetRequest, undated = false): Promise<{ label: string; undoId: string | null } | null> {
  const placement = await preferredPlacement()
  let added: { label: string; undoId: string | null } | null = null
  await addManyToList(inputs.map((i) => withListDefaults(i, route, userId, context, undated)), async (fresh) => {
    added = await addTasksUndoable(fresh, { placement })
  })
  return added
}

export function QuickAddSheet({ open, onClose, anchor, route, userId, context, prefill }: {
  open: boolean
  onClose: () => void
  anchor: RefObject<HTMLElement | null>
  route: Route
  userId?: string
  context?: QuickAddSheetRequest
  prefill?: ReturnType<typeof takeQuickAddDraft>
}) {
  // Live projects, archived included, as in the views' quick add: the parser and the
  // pickers leave archived ones out themselves (web-layering, one visibility rule).
  const projects = useProjects()
  const labels = useLabels()
  // In a reusable list, its ticked items are suggested while typing, as in the list's own line (reusable-suggest-sheet).
  const listId = context?.projectId ?? (route.view === 'project' ? route.id : null)
  const reuseProjectId = listId && isReusable(projects.find((p) => p.id === listId)) ? listId : null
  // A count of adds, so the status line announces "Added" again for each one.
  const [added, setAdded] = useState(0)
  // The list's day (Today's today, Upcoming's tomorrow) is a set date chip; its × leaves the next task
  // undated, until that task is added or the sheet closes.
  const [undated, setUndated] = useState(false)
  useEffect(() => { if (!open) setUndated(false) }, [open])
  const listDue = taskDefaults(route, logicalToday(), userId).due
  const due = undated ? null : listDue
  const onAdd = async (input: QuickAddInput) => {
    await addLine(input, route, userId, context, undated)
    setUndated(false)
    setAdded((n) => n + 1)
  }
  const onAddMany = async (inputs: QuickAddInput[]) => {
    const added = await addLines(inputs, route, userId, context, undated)
    setUndated(false)
    if (added) showBulkToast(added.label, added.undoId)
  }
  // Where the task goes, as the list's own quick add says it on a wide screen (placeholderFor).
  // Below 768 px the floating add button sits at the bottom edge: a panel above it would be
  // under the keyboard (iPad mini, GitHub issue 3537), so the sheet stays a bottom sheet there.
  const tablet = useMediaQuery('(min-width: 48rem)')
  const placeholder = due && route.view === 'today' ? t('Add a task for today…') : due && route.view === 'upcoming' ? t('Add a task for tomorrow…') : t('Add a task…')
  return (
    <Popover open={open} onClose={onClose} anchor={anchor} sheet={!tablet} label={t('Add a task')} side="top" align="end" width="sm:w-96" className="pt-3 pb-0">
      <div data-quick-add-sheet>
        {context && <p className="user-text px-3 pb-2 text-meta text-muted" data-quick-add-section>{t('Add a task to {sectionName}', { sectionName: context.sectionName })}</p>}
        <span className="sr-only" role="status" aria-live="polite" data-sheet-added>{added > 0 && <span key={added}>{t('Added')}</span>}</span>
        <QuickAdd layout="sheet" autoFocus hideHint initialValue={prefill?.text} initialDismissed={prefill?.dismissed} draftKey={QUICK_ADD_DRAFT_KEYS.sheet} placeholder={placeholder} label={t('Add a task')} impliedDue={due && { due, drop: () => setUndated(true) }} reuseProjectId={reuseProjectId} projectId={listId} projects={projects} labels={labels} onAdd={onAdd} onAddMany={onAddMany} />
      </div>
    </Popover>
  )
}
