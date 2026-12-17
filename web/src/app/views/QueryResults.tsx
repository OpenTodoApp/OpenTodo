// The results shared by the New view page (FilterView) and a saved view (SavedViewView):
// the facts each row shows, the list's cursor, open task, label picker, expanded row and
// bulk selection, and the rows under the query's groups. Each screen keeps its own query
// and header: a draft on the New view page, the stored view on a saved one.
import { useMemo, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from 'react'
import { blockedMap } from '../../lib/dependencies'
import { habitStatsMap } from '../../lib/habits'
import { resolveLabels } from '../../lib/labels'
import { listSlotsOff } from '../../lib/rowSlots'
import { hasTimeColumn } from '../../lib/rowTime'
import { breadcrumbOf, progressMap } from '../../lib/subtasks'
import { useFlowView } from '../../lib/useFlow'
import { useWorkspaceState } from '../../lib/localData'
import type { Label, Project, Task, ViewLayout, Workspace } from '../../lib/types'
import { act } from '../actionError'
import { useBulkList } from '../bulk/useBulkList'
import { LabelPickerDialog } from '../LabelPicker'
import { openFromRow } from '../sidePanel'
import { openTaskPage } from '../taskTrail'
import { TaskRow, type TaskRowProps } from '../TaskRow'
import { completeWithUndo } from '../undoable'
import { UrgencyChip, type UrgencyOf } from '../useUrgency'
import { useRowLinks } from '../useCommentCounts'
import { useListState, type ListKeys } from '../useListKeys'
import type { ViewDisplay } from './DisplayPanel'
import { ViewResults, type ResultGroup } from './ViewResults'

/** What a row shows beside its task: project, labels, parent, subtask progress, blockers, waiting, habit streak. */
export function useRowFacts(tasks: Task[], projects: Project[], labels: Label[], today: string) {
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const taskMap = useMemo(() => new Map(tasks.map((tk) => [tk.id, tk])), [tasks])
  const progress = useMemo(() => progressMap(tasks), [tasks])
  const blocked = useMemo(() => blockedMap(tasks), [tasks])
  const flow = useFlowView(tasks, today)
  const habits = useMemo(() => habitStatsMap(tasks, today), [tasks, today])
  return { projectMap, labelMap, taskMap, progress, blocked, flow, habits }
}
type RowFacts = ReturnType<typeof useRowFacts>

/**
 * The rows the keyboard walks (a task can appear under several groups, so a row's key is
 * `group:task`), the time column of the whole result, and the list's state.
 */
export function useQueryList(shown: ResultGroup[]) {
  const rows = useMemo(() => shown.flatMap((g) => g.tasks.map((task) => ({ key: `${g.key}:${task.id}`, task }))), [shown])
  // The time column (rows-v2 D2): one fact of the whole result.
  const links = useRowLinks()
  const [timeColumn, slotsOff] = useMemo(() => { const ts = rows.map((r) => r.task); return [hasTimeColumn(ts), listSlotsOff(ts, undefined, links)] as const }, [rows, links])
  const state = useListState()
  // The one row (by key) whose details are shown under it (row-expand D4); a board layout has none.
  const [expanded, setExpanded] = useState<string | null>(null)
  const tasks = useMemo(() => rows.map((r) => r.task), [rows])
  const bulk = useBulkList(tasks)
  return {
    ...state, rows, tasks, timeColumn, slotsOff, expanded, setExpanded, bulk,
    /** useListKeys' list state; the list keeps the side panel (task-side-panel). */
    keys: (layout: ViewLayout) => ({
      ...state, rows, bulk, sidePanel: true,
      expanded, setExpanded: layout === 'board' ? undefined : setExpanded,
    }) satisfies Partial<ListKeys>,
  }
}
type QueryList = ReturnType<typeof useQueryList>

/** The query's formula field, under the builder in the filter panel. */
export function QueryInput({ inputRef, label, describedBy, invalid, placeholder, value, onChange, onKeyDown }: {
  inputRef: RefObject<HTMLInputElement | null>; label: string; describedBy: string; invalid: boolean; placeholder?: string
  value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void; onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
}) {
  return (
    <input ref={inputRef} className="ui-input border-transparent bg-transparent font-mono" placeholder={placeholder} aria-label={label} aria-invalid={invalid} aria-describedby={describedBy}
      autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={value} onChange={onChange} onKeyDown={onKeyDown} />
  )
}

/** The bulk bar, the results region (list or board) and the label picker. */
export function QueryResults({ list, facts, groups, display, foldScope, label, listRef, urgency, projectOf, isNested, workspaceOf, rowProps }: {
  list: QueryList; facts: RowFacts; groups: ResultGroup[]; display: ViewDisplay; foldScope: string; label: string
  listRef: RefObject<HTMLDivElement | null>; urgency: UrgencyOf | null
  projectOf?: (key: string) => Project | undefined
  isNested?: (key: string) => boolean
  /** The id of a task's workspace: rows show it while Show on rows turns Workspace on (row-workspace-chip). */
  workspaceOf?: (task: Task) => string
  /** A screen's own props for a row (a saved view's nesting, drag and card colour), applied last. */
  rowProps?: (task: Task, key: string, shape: 'row' | 'card') => Partial<TaskRowProps>
}) {
  const { rows, selected, setSelected, expanded, setExpanded, pickerFor, setPickerFor, bulk, timeColumn, slotsOff } = list
  const { projectMap, labelMap, taskMap, progress, blocked, flow, habits } = facts
  const spaces = useWorkspaceState().list
  const spaceOf = useMemo(() => {
    if (!workspaceOf || display.hidden.includes('workspace')) return null
    const byId = new Map(spaces.map((w) => [w.id, w]))
    return (task: Task): Workspace | undefined => byId.get(workspaceOf(task))
  }, [workspaceOf, display.hidden, spaces])
  return (
    <>
      {bulk.render(rows.find((r) => r.key === selected)?.task.id ?? null)}
      <div ref={listRef} tabIndex={-1} className="outline-none" role="region" aria-label={label}>
        <ViewResults groups={groups} layout={display.layout} foldScope={foldScope} projectOf={projectOf} selectedGroup={selected ? selected.slice(0, selected.lastIndexOf(':')) : null}
          isNested={isNested} renderTask={(tk, key, shape, groupSeparator) => (
            <TaskRow
              key={key} shape={shape} groupSeparator={groupSeparator}
              task={tk}
              project={tk.project_id ? projectMap.get(tk.project_id) : undefined}
              labels={resolveLabels(tk.labels, labelMap)}
              showProject={display.groupBy !== 'project'} timeColumn={timeColumn} slotsOff={slotsOff}
              hidden={display.hidden} workspace={spaceOf?.(tk)}
              layout={display.rowLayout} notes={shape === 'card' && !!display.cardNotes}
              onMore={(from) => { setSelected(key); bulk.openActions(null, from) }}
              selected={key === selected}
              progress={progress.get(tk.id)}
              blockedBy={blocked.get(tk.id)}
              waitsFor={flow.waitsFor(tk.id)}
              habit={habits.get(tk.id)}
              breadcrumb={tk.parent_id ? breadcrumbOf(tk, taskMap) : null}
              onToggle={() => act(completeWithUndo(tk.id, !tk.completed_at))}
              selectOnClick onOpen={(e, intent) => { setSelected(key); openFromRow(tk.id, e, intent) }} onOpenPage={() => openTaskPage(tk.id)}
              expanded={expanded === key}
              onExpand={() => { setSelected(key); setExpanded((cur) => (cur === key ? null : key)) }}
              score={urgency && shape !== 'card' ? <UrgencyChip of={urgency} task={tk} /> : undefined}
              {...bulk.rowProps(tk)}
              {...rowProps?.(tk, key, shape)}
            />
          )} />
      </div>
      <LabelPickerDialog taskId={pickerFor} onClose={() => setPickerFor(null)} />
    </>
  )
}

