// A saved list view (OpenSpec changes `custom-views` and `views-and-display`): "Views ›
// name" in the header, the query's conditions as chips in the toolbar with the filter
// panel (builder and formula) under it, the display panel for layout, grouping, order,
// completed tasks and row properties, and live results from the view runner. A
// dashboard is rendered by DashboardView instead.
import { useDropSelect, useRevealSelected } from './task-list/useDropSelect'
import { Button, EmptyState, ErrorText, PageBody, PageHeader } from '../ui'
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { parse } from '../lib/filter'
import { SORT_BY_OPTIONS, storedHiddenProps, type View } from '../lib/types'
import { displayOptions, runView, updateView, viewGroupOptions, viewRowProps, otherPeople, viewOptions, type ViewPatch } from '../lib/views'
import { DashboardView } from './DashboardView'
import { ViewMark, ViewMenu } from './ViewsView'
import { useListKeys, type KeyRow } from './useListKeys'
import type { ViewStep } from '../lib/viewOrder'
import type { OrderHost } from '../lib/viewOrderMove'
import { stepInView } from './viewOrderActions'
import { groupOfKey, useViewOrderDrag, viewRowTarget, type ProjectGroups } from './views/useViewOrderDrag'
import { useMembershipMap } from '../lib/localData'
import { canEditTasks, roleOf, scopeOf } from '../lib/sharing'
import { placeInDay } from './signals'
import { logicalToday } from '../lib/dates'
import { useViewData, type ViewData } from './useViews'
import { t } from '../lib/i18n'
import { keysOf } from '../lib/shortcuts'
import { act } from './actionError'
import { ListReorderContext, type ListReorder } from './bulk/BulkActions'
import { FilterBuilder } from './filter/FilterBuilder'
import { useBuilderOpen } from './filter/builderToggle'
import { ViewsCrumb } from './views/ViewsCrumb'
import { FilterPanel, ViewToolbar } from './views/ViewToolbar'
import { BOARD_COLOR_BY_KEY } from '../lib/colorBy'
import { useColorBy } from './calendar/colorByControls'
import { useFoldedGroups } from './views/ViewResults'
import { QueryInput, QueryResults, useQueryList, useRowFacts } from './views/QueryResults'
import type { ViewDisplay } from './views/DisplayPanel'
import type { Task } from '../lib/types'
import { useDisplayKeys } from './views/useDisplayKeys'
import { rowLayoutOf, useAccountRowLayout } from '../lib/rowLayout'
import { LIST_READY, perfMark } from '../lib/perfMarks'
import { UrgencyContext } from './useUrgency'
import { useCollapsedRows } from './task-list/collapsedRows'
import { nestGroup, type NestedRow } from '../lib/viewNest'
import { composing } from '../lib/composeKey'

function parseError(src: string): string | null {
  if (!src.trim()) return t('The query must not be empty')
  try {
    parse(src)
    return null
  } catch (e) {
    return (e as Error).message
  }
}

/** The view's fields a display change writes: one op per changed field (custom-views "Saved view entity"). */
export function displayPatch(patch: Partial<ViewDisplay>): ViewPatch {
  const out: ViewPatch = {}
  if (patch.layout !== undefined) out.layout = patch.layout
  if (patch.groupBy !== undefined) out.group_by = patch.groupBy
  if (patch.sortBy !== undefined) out.sort_by = patch.sortBy
  if (patch.sortDir !== undefined) out.sort_dir = patch.sortDir
  if (patch.showCompleted !== undefined) out.show_completed = patch.showCompleted
  if (patch.hidden !== undefined) out.hidden_props = storedHiddenProps(patch.hidden)
  if (patch.rowLayout !== undefined) out.row_layout = patch.rowLayout
  if (patch.cardNotes !== undefined) out.card_notes = patch.cardNotes
  if (patch.subtasks !== undefined) out.subtasks = patch.subtasks ? 'nested' : ''
  if (patch.undatedFirst !== undefined) out.undated = patch.undatedFirst ? 'first' : ''
  return out
}

export function SavedViewRoute({ id }: { id: string }) {
  const data = useViewData()
  const view = data.views.find((v) => v.id === id)
  if (!view) {
    return <p className="px-4 py-10 text-center text-body text-faint">{t('This view does not exist (it may have been deleted on another device).')}</p>
  }
  return view.kind === 'dashboard' ? <DashboardView key={id} dashboard={view} data={data} /> : <SavedViewView key={id} view={view} data={data} />
}

/**
 * The view's groups, each group's matches as a tree with Nest subtasks (GitHub issue
 * 1108), and each nested row's depth and fold by row key; folded rows are per device.
 */
function useNestedResults(result: ReturnType<typeof runView>, nest: boolean) {
  const { collapsed, toggleCollapsed } = useCollapsedRows()
  const out = useMemo(() => {
    const plain = result.ok ? result.groups : []
    const rows = new Map<string, NestedRow>()
    if (!nest) return { resultGroups: plain, nested: rows }
    const groups = plain.map((g) => {
      const n = nestGroup(g.tasks, (id) => collapsed.has(id))
      for (const [id, r] of n.rows) rows.set(`${g.key}:${id}`, r)
      return { ...g, tasks: n.tasks }
    })
    return { resultGroups: groups, nested: rows }
  }, [result, nest, collapsed])
  return { ...out, toggleCollapsed }
}

export function SavedViewView({ view, data }: { view: View; data: ViewData }) {
  const { projects, labels, tasks, ctx } = data
  const opts = viewOptions(view)
  const shown = displayOptions(view)
  const account = useAccountRowLayout()
  // Colour by on boards (calendar-clarity): the device's one choice for every board.
  const boardColor = useColorBy(BOARD_COLOR_BY_KEY)
  const display: ViewDisplay = { layout: shown.layout, groupBy: opts.groupBy, sortBy: opts.sortBy, sortDir: opts.sortDir, showCompleted: shown.showCompleted, hidden: shown.hidden, rowLayout: rowLayoutOf(view.row_layout, account), cardNotes: shown.cardNotes, undatedFirst: shown.undatedFirst,
    ...(shown.layout === 'list' ? { subtasks: shown.nested } : {}) }
  const result = useMemo(() => runView(view, ctx), [view, ctx])
  // The view's rows are on screen (performance-10k D4): once per view opened.
  useEffect(() => { perfMark(LIST_READY, { view: 'view' }) }, [view.id])
  const facts = useRowFacts(tasks, projects, labels, ctx.today)
  const { projectMap } = facts

  // ---- query editing: the input holds a draft; Enter (or Save) confirms it ----
  const [draft, setDraft] = useState(view.query)
  const [draftError, setDraftError] = useState<string | null>(null)
  const lastSaved = useRef(view.query)
  // A remote edit of the query replaces the draft unless the user is mid-edit.
  useEffect(() => {
    if (draft === lastSaved.current) setDraft(view.query)
    lastSaved.current = view.query
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a remote query change triggers this; the draft is read, not a trigger
  }, [view.query])
  const dirty = draft.trim() !== view.query
  // The filter panel (views-and-display D5): closed by default on a saved view, kept per device.
  const [filterOpen, setFilterOpen] = useBuilderOpen('view')
  // The panel's count follows the draft (filter-builder D6); the list keeps the saved query.
  const draftCount = useMemo(() => {
    if (!filterOpen) return null
    if (!dirty) return result.ok ? result.tasks.length : null
    const r = runView({ ...view, query: draft }, ctx)
    return r.ok ? r.tasks.length : null
  }, [filterOpen, dirty, draft, view, ctx, result])
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const focusQuery = () => {
    if (!filterOpen) setFilterOpen(true)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  async function saveQuery() {
    const err = parseError(draft)
    setDraftError(err)
    if (err) return
    await updateView(view.id, { query: draft })
    listRef.current?.focus()
  }
  function onInputKey(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (composing(e)) return
    if (e.key === 'Enter') {
      e.preventDefault()
      if (dirty) void saveQuery()
      else listRef.current?.focus()
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      setDraft(view.query)
      setDraftError(null)
    }
  }

  // ---- results and keyboard navigation (a task can appear under several labels) ----
  const nest = display.subtasks === true
  const { resultGroups, nested, toggleCollapsed } = useNestedResults(result, nest)
  // Groups collapsed or folded on this device (board-polish D1) keep their tasks off screen and out of the keyboard's rows.
  const { groups, shown: shownGroups } = useFoldedGroups(`view:${view.id}`, resultGroups)
  const list = useQueryList(shownGroups)
  const { rows, selected, setSelected, bulk, tasks: bulkTasks } = list
  // The view's own manual order (view-manual-order): drag within a group and Alt+arrows, with Undo.
  const host = useMemo<OrderHost>(() => ({ entity: 'view', id: view.id }), [view.id])
  // With Nest subtasks, the view's order moves top-level rows; a subtask keeps its place under its parent.
  const topLevel = (key: string, tasks: Task[]) => (nest ? tasks.filter((tk) => !nested.get(`${key}:${tk.id}`)?.depth) : tasks)
  const moveBy = (r: KeyRow, step: ViewStep) => {
    if (nested.get(r.key)?.depth) return Promise.resolve(false)
    const group = groups.find((g) => g.key === groupOfKey(r.key))
    return stepInView(host, bulkTasks, group ? topLevel(group.key, group.tasks) : [], r.task.id, step)
  }
  // The row menu's Reorder items (accessibility-aa D3): the same step as Alt+arrows, from a pointer.
  const latestRows = useRef({ rows, groups, selected, topLevel })
  latestRows.current = { rows, groups, selected, topLevel }
  const listReorder = useMemo<ListReorder>(() => {
    const rowOf = (id: string) => {
      const { rows: rs, selected: sel } = latestRows.current
      return rs.find((r) => r.key === sel && r.task.id === id) ?? rs.find((r) => r.task.id === id)
    }
    const groupOf = (r: KeyRow) => latestRows.current.groups.find((g) => g.key === groupOfKey(r.key))
    return {
      move: (id, step) => {
        const r = rowOf(id)
        const group = r && groupOf(r)
        if (r) act(stepInView(host, latestRows.current.rows.map((x) => x.task), group ? latestRows.current.topLevel(group.key, group.tasks) : [], id, step))
      },
      edges: async (id) => {
        const r = rowOf(id)
        const g = r && groupOf(r)
        const tasks = g ? latestRows.current.topLevel(g.key, g.tasks) : []
        const i = tasks.findIndex((tk) => tk.id === id)
        return i < 0 ? null : { first: i === 0, last: i === tasks.length - 1 }
      },
    }
  }, [host])
  // Grouped by Project in the List layout, a drop may move a task to another project or nest it (view-project-drops); the no-project group's toast names its heading.
  const memberships = useMembershipMap()
  const projectGroups = useMemo<ProjectGroups | null>(() => (opts.groupBy !== 'project' || display.layout !== 'list' ? null : {
    projectOf: (k) => (k === 'inbox' ? { id: null, name: latestRows.current.groups.find((g) => g.key === 'inbox')?.heading || t('No project') } : projectMap.has(k) ? { id: k, name: projectMap.get(k)!.name } : null),
    canEdit: (id) => canEditTasks(roleOf(id, memberships)),
    canNest: (from, to) => scopeOf(from, memberships) === scopeOf(to, memberships),
    nest,
    depthOf: (k) => nested.get(k)?.depth ?? 0,
  }), [opts.groupBy, display.layout, projectMap, memberships, nest, nested])
  const [selectDropped, wasDropped] = useDropSelect(selected, setSelected)
  const drag = useViewOrderDrag(host, rows, { projectGroups, ticked: bulk.ticked, openRowMenu: (tk, x, y, el) => bulk.rowProps(tk).onRowMenu(x, y, el), onDropped: selectDropped })

  useListKeys({
    ...list.keys(display.layout),
    onIdleEscape: () => setSelected(null), moveBy,
    extra: {
      'list.schedule': () => {
        const row = rows.find((r) => r.key === selected)?.task
        if (!row || row.completed_at) return false
        placeInDay(row, logicalToday())
      },
      'view.edit-query': () => focusQuery(),
    },
  })

  // Group by, Order by and the direction from the keyboard (display-keys): the panel's write.
  const groupOptions = viewGroupOptions(ctx.workspaces?.length ?? 0, opts.groupBy, otherPeople(ctx))
  useDisplayKeys({ value: display, groupOptions, sortOptions: SORT_BY_OPTIONS, sortFields: ctx.fields, set: (patch) => updateView(view.id, displayPatch(patch)) })

  useRevealSelected(selected, wasDropped)

  const message = draftError ?? (!dirty && !result.ok ? result.error : null)
  const count = result.ok ? result.tasks.length : null

  // The urgency order's score on each row and "Why here?" in the row menu (urgency-sort D4).
  const urgency = opts.sortBy === 'urgency' ? data.urgency : null
  return (
    <ListReorderContext.Provider value={listReorder}><UrgencyContext.Provider value={urgency}>
    <PageBody width="list">
          <PageHeader title={<ViewsCrumb name={view.name} />} meta={count !== null ? count : undefined} help="saved-filter"
            leading={view.icon ? <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted" aria-hidden="true"><ViewMark view={view} /></span> : undefined}
            // Pin and Unpin are items of the view's menu: no button of their own (header-diet).
            menu={<ViewMenu view={view} print={display.layout !== 'board'} />} />

          <ViewToolbar sortFields={ctx.fields} groupOptions={groupOptions} rowProps={viewRowProps(ctx.workspaces?.length ?? 0, display.hidden)} query={view.query} filterOpen={filterOpen} setFilterOpen={setFilterOpen} display={display}
            onDisplay={(patch) => act(updateView(view.id, displayPatch(patch)))}
            colorBy={display.layout === 'board' ? { mode: boardColor.mode, onChange: boardColor.setMode } : undefined}
            onAdd={() => document.querySelector<HTMLButtonElement>('[data-filter-panel] [data-add-condition]')?.click()} />
          {filterOpen && (
            <FilterPanel count={draftCount} onClose={() => setFilterOpen(false)} inputRef={inputRef}
              builder={<FilterBuilder query={draft} onChange={(q) => { setDraft(q); setDraftError(null) }} labels={labels} projects={projects} sections={ctx.sections ?? []} fields={ctx.fields ?? []} workspaces={ctx.workspaces} members={ctx.members} />}
              formula={(
                <div className="flex items-center gap-2">
                  <QueryInput inputRef={inputRef} label={t('View query')} describedBy="view-message" invalid={!!message}
                    value={draft} onChange={(e) => { setDraft(e.target.value); setDraftError(null) }} onKeyDown={onInputKey} />
                  {dirty && <Button variant="primary" size="sm" className="shrink-0" onClick={() => void saveQuery()}>{t('Save')}</Button>}
                </div>
              )}
              message={(
                <div id="view-message" className="min-h-5 px-1 pt-1 text-meta" aria-live="polite">
                  {message ? (
                    <ErrorText size="inherit">{message}</ErrorText>
                  ) : dirty ? (
                    <p className="text-faint" data-kbd-hint>{t('Enter saves the query for every device · Esc discards the change')}</p>
                  ) : result.ok && result.warnings.length > 0 ? (
                    <p className="text-warning">{result.warnings.join(' · ')}</p>
                  ) : null}
                </div>
              )} />
          )}
          {!filterOpen && message && <ErrorText className="mb-2 px-1">{message}</ErrorText>}

          {result.ok && rows.length === 0 && (
            <div data-empty-state="saved-view">
              <EmptyState title={t('No task matches this view.')} action={{ label: t('Edit the view'), onClick: focusQuery, shortcut: keysOf('view.edit-query') }} />
            </div>
          )}

          <QueryResults list={list} facts={facts} groups={groups} display={display} foldScope={`view:${view.id}`} label={t('View results')} listRef={listRef} urgency={urgency} workspaceOf={ctx.workspaceOf}
            projectOf={opts.groupBy === 'project' ? (key) => projectMap.get(key) : undefined} isNested={(key) => !!nested.get(key)?.depth}
            rowProps={(tk, key, shape) => {
              const n = nested.get(key)
              return {
                edge: shape === 'card' && boardColor.mode !== 'project' ? boardColor.hueOf(tk) : undefined,
                ...(n?.depth ? { breadcrumb: null } : {}),
                depth: n?.depth ?? 0, hasChildren: n?.hasChildren, collapsed: n?.collapsed,
                onToggleCollapse: n?.hasChildren ? () => toggleCollapsed(tk.id) : undefined,
                onPointerDown: (e) => drag.startDrag(e, key, tk),
                dropKey: viewRowTarget(key),
                ...drag.feedback(key),
                dragging: drag.draggingKey === key,
                ...(drag.draggingKey ? { expanded: false } : {}),
              }
            }} />
    </PageBody>
    </UrgencyContext.Provider></ListReorderContext.Provider>
  )
}
