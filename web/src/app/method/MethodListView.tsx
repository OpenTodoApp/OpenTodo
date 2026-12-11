// Anytime's next actions and Waiting (OpenSpec change open-loops-method, design D9;
// spec method-views; fewer-destinations D1, D2): derived lists of ordinary task rows
// with the list keys. A task can be in several context groups, so a row's key is
// "<group>:<task>", as in a saved view. Groups are the lists' group bars with their counts, and one line
// above the list says what it holds (loop-next-structure D6).
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { blockedMap } from '../../lib/dependencies'
import { t } from '../../lib/i18n'
import { resolveLabels } from '../../lib/labels'
import { hasTimeColumn } from '../../lib/rowTime'
import { listSlotsOff } from '../../lib/rowSlots'
import { useAllLabels, useProjects } from '../../lib/localData'
import { createTask } from '../../lib/ops'
import { canEditProject, roleOf } from '../../lib/sharing'
import type { Membership, Project } from '../../lib/types'
import { AddNext, PlaceRow } from './placeRows'
import { QuickAdd } from '../QuickAdd'
import { QUICK_ADD_DRAFT_KEYS } from '../quickadd/draft'
import { ViewsCrumb } from '../views/ViewsCrumb'
import { nextGroups, waitingGroups, type MethodGroup } from '../../lib/method/groups'
import { MethodRules } from '../../lib/method/rules'
import { AnytimeFirstItem } from '../anytimeFirst'
import { completeWithUndo } from '../undoable'
import { EmptyState, type EmptyStateAction, ListGroupHeader, PageBody, PageHeader, Skeleton } from '../../ui'
import { act } from '../actionError'
import { useBulkList } from '../bulk/useBulkList'
import { useWithMethod } from '../help/MethodLink'
import { LabelPickerDialog } from '../LabelPicker'
import { openFromRow } from '../sidePanel'
import { openTaskPage } from '../taskTrail'
import { keysOf } from '../../lib/shortcuts'
import { navigate } from '../router'
import { TaskRow } from '../TaskRow'
import { useListKeys, useListState } from '../useListKeys'
import { useMethodInput } from './useMethodInput'

interface Props {
  /** The page title: Anytime, or "Views › Waiting" for a built-in view. */
  title: ReactNode
  /** The list's name for assistive technology. */
  label: string
  move: 'do' | 'place'
  help: string
  groups: MethodGroup[] | null
  /** The empty view (task-list-presentation "Empty views"): one sentence, one action. */
  empty: EmptyStateAction & { title: string }
  /** The line above the list (loop-next-structure D6), or nothing. */
  summary: (count: number) => ReactNode
  /** What a group bar's count is read as. */
  countLabel: (n: number) => string
  /** The header's menu items. */
  overflow?: ReactNode
  /** The quick add under the header, where the list has one. */
  quickAdd?: ReactNode
  /** A last group after the task groups (the projects without a next action). */
  after?: ReactNode
}

/**
 * Anytime with First task per project (`/anytime/first`, fewer-destinations D1; the list
 * once called Next): the next action of every project, by context, under Anytime's own
 * header and quick add. How many projects have none is one quiet link; it lists them
 * after the next actions, each with its next-step field.
 */
export function NextActions() {
  const input = useMethodInput()
  const labels = useAllLabels()
  const projects = useProjects()
  const groups = useMemo(() => (input ? nextGroups(input, labels) : null), [input, labels])
  const place = useMemo(() => {
    if (!input) return { working: 0, without: [] as Project[], rules: null }
    const rules = new MethodRules(input)
    return { working: rules.working.length, without: rules.working.filter((p) => rules.needsNextAction(p.id)), rules }
  }, [input])
  const without = place.without.length
  const [showWithout, setShowWithout] = useState(false)
  const empty = place.working === 0
    ? { title: t('No projects yet.'), label: t('Open Projects'), onClick: () => navigate({ view: 'projects' }) }
    : { title: t('Nothing to do next.'), label: t('Walk your projects'), onClick: () => navigate({ view: 'review', step: 'projects' }) }
  const toWithout = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    setShowWithout(true)
    // Once listed, the first project's field opens and takes the focus.
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-next-without-group] [data-add-next-open]')?.click())
  }
  // Underlined, not only on hover: in a wrapped header line it reads as a link in text (axe link-in-text-block, GitHub issue #2326).
  const summary = () => without > 0 && !showWithout ? (
    <button type="button" data-next-without onClick={toWithout}
      className="rounded-chip text-accent underline underline-offset-2 outline-none hover:decoration-2 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus">
      {t('{n, plural, one {# project without a next action} other {# projects without a next action}}', { n: without })}
    </button>
  ) : null
  const rules = place.rules
  const after = rules && without > 0 && showWithout ? (
    <section id="next-without" data-next-without-group className="mb-4" aria-labelledby="next-without-title">
      <div id="next-without-title"><ListGroupHeader title={t('Without a next action')} count={without} countLabel={(n) => t('{n, plural, one {# project} other {# projects}}', { n })} /></div>
      <ul className="flex flex-col">
        {place.without.map((p) => (
          <PlaceRow key={p.id} project={p} canChange={canEditProject(roleOf(p.id, rules.input.memberships as Map<string, Membership>))} data-next-project={p.id}
            action={<AddNext project={p} choices={rules.nextActionChoices(p.id)} />} />
        ))}
      </ul>
    </section>
  ) : null
  const quickAdd = (
    <div className="mb-2">
      <QuickAdd hideHint draftKey={QUICK_ADD_DRAFT_KEYS.list} placeholder={t('Add a task…')} label={t('Add a task')} projects={projects.filter((x) => !x.deleted_at && !x.archived)} labels={labels}
        onAdd={async (task) => { await createTask({ ...task, project_id: task.project_id ?? null, labels: task.labels ?? [] }) }} />
    </div>
  )
  return (
    <MethodList title={t('Anytime')} label={t('Anytime')} move="do" help="anytime" groups={groups} empty={empty} summary={summary} after={after} quickAdd={quickAdd}
      overflow={<AnytimeFirstItem on />}
      countLabel={(n) => t('{n, plural, one {# next action} other {# next actions}}', { n })} />
  )
}

/** Waiting (`/waiting`), a built-in view (fewer-destinations D2): what is assigned to someone else, then what is blocked by another task. */
export function WaitingView() {
  const input = useMethodInput()
  const groups = useMemo(() => (input ? waitingGroups(input) : null), [input])
  const name = t('Waiting', { context: 'method' })
  return (
    <MethodList title={<ViewsCrumb name={name} />} label={name} move="place" help="waiting" groups={groups}
      empty={{ title: t('Nothing is waiting on anyone.'), label: t('Open Anytime'), onClick: () => navigate({ view: 'anytime' }), shortcut: keysOf('go.anytime') }}
      summary={(n) => t('{n, plural, one {# task waiting} other {# tasks waiting}}', { n })}
      countLabel={(n) => t('{n, plural, one {# task} other {# tasks}}', { n })} />
  )
}

function MethodList({ title, label, move, help, groups, empty, summary, countLabel, overflow, quickAdd, after }: Props) {
  const labels = useAllLabels()
  const input = useMethodInput()
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const projectMap = useMemo(() => new Map((input?.projects ?? []).map((p) => [p.id, p])), [input])
  const blocked = useMemo(() => blockedMap(input?.tasks ?? []), [input])
  const rows = useMemo(() => (groups ?? []).flatMap((g) => g.tasks.map((task) => ({ key: `${g.key}:${task.id}`, task }))), [groups])
  // The time column (rows-v2 D2): one fact of the whole list.
  const timeColumn = useMemo(() => hasTimeColumn(rows.map((r) => r.task)), [rows])
  const slotsOff = useMemo(() => listSlotsOff(rows.map((r) => r.task)), [rows])
  const list = useListState()
  const { selected, setSelected, pickerFor, setPickerFor } = list
  const bulk = useBulkList(useMemo(() => rows.map((r) => r.task), [rows]))
  useListKeys({ ...list, rows, bulk, onIdleEscape: () => setSelected(null), sidePanel: true })
  // A completed or moved task leaves the list: keep a selection only while its row exists.
  useEffect(() => { if (selected && !rows.some((r) => r.key === selected)) setSelected(null) }, [rows, selected, setSelected])
  const count = new Set(rows.map((r) => r.task.id)).size
  // The count is said in the line above the list, never as a bare number beside the title (D6).
  const meta = useWithMethod(move)
  const lead = summary(count)

  return (
    <PageBody width="list">
      <PageHeader title={title} help={help} meta={meta} subtitle={meta} overflow={overflow} />
      {quickAdd}
      {!groups ? <Skeleton shape="row" count={4} /> : rows.length === 0 && !after ? (
        <div data-empty-state={move === 'do' ? 'anytime-first' : 'waiting'}>
          <EmptyState title={empty.title} action={{ label: empty.label, onClick: empty.onClick, shortcut: empty.shortcut }} />
        </div>
      ) : (
        <>
          {bulk.render(rows.find((r) => r.key === selected)?.task.id ?? null)}
          {lead && <p className="mb-3 mt-2 px-2 text-meta tabular-nums text-muted" data-method-summary>{lead}</p>}
          <div role="region" aria-label={label}>
            {groups.map((g) => (
              <section key={g.key} data-group={g.key} className="mb-4" aria-labelledby={`method-group-${g.key}`}>
                <div id={`method-group-${g.key}`}>
                  <ListGroupHeader title={g.heading} count={g.tasks.length} countLabel={countLabel} kind={g.key === 'anywhere' || g.key === 'blocked' ? 'generated' : 'named'} />
                </div>
                <ul>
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
                </ul>
              </section>
            ))}
            {after}
          </div>
        </>
      )}
      <LabelPickerDialog taskId={pickerFor} onClose={() => setPickerFor(null)} />
    </PageBody>
  )
}
