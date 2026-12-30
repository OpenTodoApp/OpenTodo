// Anytime's next actions and Waiting (OpenSpec change open-loops-method, design D9;
// spec method-views; fewer-destinations D1, D2): derived lists of ordinary task rows
// with the list keys. A task can be in several context groups, so a row's key is
// "<group>:<task>", as in a saved view. Groups are the lists' group bars with their counts, and one line
// above the list says what it holds (loop-next-structure D6).
import { useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { outOfAnytime } from '../../lib/anytimeProjects'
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
import { EmptyState, type EmptyStateAction, ListGroupHeader, PageBody, PageHeader, Skeleton } from '../../ui'
import { useWithMethod } from '../help/MethodLink'
import { keysOf } from '../../lib/shortcuts'
import { navigate } from '../router'
import { TaskGroups } from './TaskGroups'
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
  // A project kept out of Anytime has no row here, neither its next action nor itself (keep-project-out-of-anytime D3).
  const kept = useMemo(() => outOfAnytime(input?.projects ?? []), [input])
  const groups = useMemo(() => (input ? nextGroups(input, labels, kept) : null), [input, labels, kept])
  const place = useMemo(() => {
    if (!input) return { working: 0, without: [] as Project[], rules: null }
    const rules = new MethodRules(input)
    return { working: rules.working.length, without: rules.working.filter((p) => !kept.has(p.id) && rules.needsNextAction(p.id)), rules }
  }, [input, kept])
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
  const input = useMethodInput()
  const count = new Set((groups ?? []).flatMap((g) => g.tasks.map((task) => task.id))).size
  // The count is said in the line above the list, never as a bare number beside the title (D6).
  const meta = useWithMethod(move)
  const lead = summary(count)

  return (
    <PageBody width="list">
      <PageHeader title={title} help={help} meta={meta} subtitle={meta} overflow={overflow} />
      {quickAdd}
      {!groups ? <Skeleton shape="row" count={4} /> : count === 0 && !after ? (
        <div data-empty-state={move === 'do' ? 'anytime-first' : 'waiting'}>
          <EmptyState title={empty.title} action={{ label: empty.label, onClick: empty.onClick, shortcut: empty.shortcut }} />
        </div>
      ) : (
        <TaskGroups label={label} groups={groups} tasks={input?.tasks ?? []} countLabel={countLabel} after={after}
          lead={lead && <p className="mb-3 mt-2 px-2 text-meta tabular-nums text-muted" data-method-summary>{lead}</p>} />
      )}
    </PageBody>
  )
}
