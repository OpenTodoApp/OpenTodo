// Ordinary task rows under group headers, with the list keys, the row menu and bulk
// selection: Anytime's next actions, Waiting and a person's page (OpenSpec changes
// open-loops-method D9 and people D3). A task can be in several groups, so a row's key
// is "<group>:<task>".
import { useEffect, useMemo, type ReactNode } from 'react'
import { blockedMap } from '../../lib/dependencies'
import { resolveLabels } from '../../lib/labels'
import { useAllLabels, useAllProjects } from '../../lib/localData'
import type { MethodGroup } from '../../lib/method/groups'
import { listSlotsOff } from '../../lib/rowSlots'
import { hasTimeColumn } from '../../lib/rowTime'
import type { Task } from '../../lib/types'
import { ListGroupHeader } from '../../ui'
import { act } from '../actionError'
import { useBulkList } from '../bulk/useBulkList'
import { LabelPickerDialog } from '../LabelPicker'
import { openFromRow } from '../sidePanel'
import { openTaskPage } from '../taskTrail'
import { TaskRow } from '../TaskRow'
import { completeWithUndo } from '../undoable'
import { useListKeys, useListState } from '../useListKeys'

export interface TaskGroup extends MethodGroup {
  /** The header's always visible actions. */
  actions?: ReactNode
  /** What follows the group's rows (the line a task is added on). */
  after?: ReactNode
}

export function TaskGroups({ label, groups, tasks, countLabel, lead, after }: {
  /** The list's name for assistive technology. */
  label: string
  groups: readonly TaskGroup[]
  /** Every task of the device, for what blocks a row. */
  tasks: readonly Task[]
  /** What a group header's count is read as. */
  countLabel: (n: number) => string
  /** The line above the list. */
  lead?: ReactNode
  /** A last group after the task groups. */
  after?: ReactNode
}) {
  const labels = useAllLabels()
  const projects = useAllProjects()
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const blocked = useMemo(() => blockedMap(tasks), [tasks])
  const rows = useMemo(() => groups.flatMap((g) => g.tasks.map((task) => ({ key: `${g.key}:${task.id}`, task }))), [groups])
  const listed = useMemo(() => rows.map((r) => r.task), [rows])
  // The time column (rows-v2 D2): one fact of the whole list.
  const timeColumn = useMemo(() => hasTimeColumn(listed), [listed])
  const slotsOff = useMemo(() => listSlotsOff(listed), [listed])
  const list = useListState()
  const { selected, setSelected, pickerFor, setPickerFor } = list
  const bulk = useBulkList(listed)
  useListKeys({ ...list, rows, bulk, onIdleEscape: () => setSelected(null), sidePanel: true })
  // A completed or moved task leaves the list: keep a selection only while its row exists.
  useEffect(() => { if (selected && !rows.some((r) => r.key === selected)) setSelected(null) }, [rows, selected, setSelected])
  return (
    <>
      {bulk.render(rows.find((r) => r.key === selected)?.task.id ?? null)}
      {lead}
      <div role="region" aria-label={label}>
        {groups.map((g) => (
          <section key={g.key} data-group={g.key} className="mb-4" aria-labelledby={`method-group-${g.key}`}>
            <div id={`method-group-${g.key}`}>
              <ListGroupHeader title={g.heading} count={g.tasks.length || !g.actions ? g.tasks.length : undefined} countLabel={countLabel} actions={g.actions} actionsAlwaysVisible={!!g.actions}
                kind={g.key === 'anywhere' || g.key === 'blocked' || g.actions ? 'generated' : 'named'} />
            </div>
            {g.tasks.length > 0 && <ul>
              {g.tasks.map((task) => {
                const key = `${g.key}:${task.id}`
                return (
                  <TaskRow key={key} task={task} project={task.project_id ? projectMap.get(task.project_id) : undefined}
                    labels={resolveLabels(task.labels, labelMap)} showProject selected={key === selected} timeColumn={timeColumn} slotsOff={slotsOff}
                    onMore={(from) => { setSelected(key); bulk.openActions(null, from) }}
                    blockedBy={blocked.get(task.id)} breadcrumb={g.notes?.get(task.id) ?? null}
                    onToggle={() => act(completeWithUndo(task.id, !task.completed_at))}
                    selectOnClick onOpen={(e, intent) => { setSelected(key); openFromRow(task.id, e, intent) }}
                    onOpenPage={() => openTaskPage(task.id)}
                    {...bulk.rowProps(task)} />
                )
              })}
            </ul>}
            {g.after}
          </section>
        ))}
        {after}
      </div>
      <LabelPickerDialog taskId={pickerFor} onClose={() => setPickerFor(null)} />
    </>
  )
}
