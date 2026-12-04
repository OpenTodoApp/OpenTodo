// Anytime's next actions and Waiting (OpenSpec change open-loops-method, design D9;
// spec method-views; fewer-destinations D1, D2): derived lists of ordinary task rows
// with the list keys. A task can be in several context groups, so a row's key is
// "<group>:<task>", as in a saved view. Groups are the lists' group bars with their counts, and one line
// above the list says what it holds (loop-next-structure D6).
import { useEffect, useMemo, type MouseEvent, type ReactNode } from 'react'
import { blockedMap } from '../../lib/dependencies'
import { t } from '../../lib/i18n'
import { resolveLabels } from '../../lib/labels'
import { hasTimeColumn } from '../../lib/rowTime'
import { listSlotsOff } from '../../lib/rowSlots'
import { useAllLabels } from '../../lib/localData'
import { nextGroups, waitingGroups, type MethodGroup } from '../../lib/method/groups'
import { MethodRules } from '../../lib/method/rules'
import { AnytimeFirstItem } from '../anytimeFirst'
import { completeWithUndo } from '../undoable'
import { EmptyState, type EmptyStateAction, ListGroupHeader, PageBody, PageHeader, Skeleton, type IconName } from '../../ui'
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
  title: string
  icon: IconName
  move: 'do' | 'place'
  help: string
  groups: MethodGroup[] | null
  /** The empty view (task-list-presentation "Empty views"): one sentence, one action. */
  empty: EmptyStateAction & { title: string }
  /** The line above the list: what it holds (loop-next-structure D6). */
  summary: (count: number) => ReactNode
  /** What a group bar's count is read as. */
  countLabel: (n: number) => string
  /** The header's menu items. */
  overflow?: ReactNode
}

/**
 * Anytime with First task per project (`/anytime/first`, fewer-destinations D1; the list
 * once called Next): the next action of every project, by context. How many projects
 * have none is one quiet link to the weekly review's project walk, where each gets one.
 */
export function NextActions() {
  const input = useMethodInput()
  const labels = useAllLabels()
  const groups = useMemo(() => (input ? nextGroups(input, labels) : null), [input, labels])
  // Why the list is short or empty: the working projects and those without a next action (D6).
  const place = useMemo(() => {
    if (!input) return { working: 0, without: 0 }
    const rules = new MethodRules(input)
    return { working: rules.working.length, without: rules.working.filter((p) => rules.needsNextAction(p.id)).length }
  }, [input])
  const without = place.without
  const empty = place.working === 0
    ? { title: t('No projects yet.'), label: t('Open Projects'), onClick: () => navigate({ view: 'projects' }) }
    : { title: t('Nothing to do next.'), label: t('Walk your projects'), onClick: () => navigate({ view: 'review', step: 'projects' }) }
  const toWalk = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    navigate({ view: 'review', step: 'projects' })
  }
  const summary = (count: number) => (
    <>
      <span data-next-count>{t('{n, plural, one {# next action} other {# next actions}}', { n: count })}</span>
      {without > 0 && (
        <>
          <span aria-hidden="true" className="text-faint"> · </span>
          <a href="/review/projects" data-next-without onClick={toWalk}
            className="rounded-chip text-accent underline-offset-2 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus">
            {t('{n, plural, one {# project without one} other {# projects without one}}', { n: without })}
          </a>
        </>
      )}
    </>
  )
  return (
    <MethodList title={t('Anytime')} icon="layers" move="do" help="anytime" groups={groups} empty={empty} summary={summary}
      overflow={<AnytimeFirstItem on />}
      countLabel={(n) => t('{n, plural, one {# next action} other {# next actions}}', { n })} />
  )
}

/** Waiting (`/waiting`): what is assigned to someone else, then what is blocked by another task. */
export function WaitingView() {
  const input = useMethodInput()
  const groups = useMemo(() => (input ? waitingGroups(input) : null), [input])
  return (
    <MethodList title={t('Waiting', { context: 'method' })} icon="hourglass" move="place" help="waiting" groups={groups}
      empty={{ title: t('Nothing is waiting on anyone.'), label: t('Open Anytime'), onClick: () => navigate({ view: 'anytime' }), shortcut: keysOf('go.anytime') }}
      summary={(n) => t('{n, plural, one {# task waiting} other {# tasks waiting}}', { n })}
      countLabel={(n) => t('{n, plural, one {# task} other {# tasks}}', { n })} />
  )
}

function MethodList({ title, icon, move, help, groups, empty, summary, countLabel, overflow }: Props) {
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

  return (
    <PageBody width="list">
      <PageHeader title={title} icon={icon} help={help} meta={meta} subtitle={meta} overflow={overflow} />
      {!groups ? <Skeleton shape="row" count={4} /> : rows.length === 0 ? (
        <div data-empty-state={move === 'do' ? 'anytime-first' : 'waiting'}>
          <EmptyState title={empty.title} action={{ label: empty.label, onClick: empty.onClick, shortcut: empty.shortcut }} />
        </div>
      ) : (
        <>
          {bulk.render(rows.find((r) => r.key === selected)?.task.id ?? null)}
          <p className="mb-3 mt-2 px-2 text-meta tabular-nums text-muted" data-method-summary>{summary(count)}</p>
          <div role="region" aria-label={title}>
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
          </div>
        </>
      )}
      <LabelPickerDialog taskId={pickerFor} onClose={() => setPickerFor(null)} />
    </PageBody>
  )
}
