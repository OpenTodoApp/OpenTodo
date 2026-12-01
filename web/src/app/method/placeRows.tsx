// The rows that list a project needing attention (OpenSpec change loop-next-structure,
// design D5; open-loops "Place facts and actions"): the project, one line of facts
// saying why it is listed, its action (the next-step field, or a stalled project's
// next action with Do today) and its menu. The Loop home's Place move and Next both
// render them.
import { useState, type FormEvent, type ReactNode } from 'react'
import { formatInstant } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { NextChoice, PlaceFacts } from '../../lib/method/rules'
import { createTask } from '../../lib/ops'
import type { Project, Task } from '../../lib/types'
import { ActionMenu, Button, Input, type ActionItem } from '../../ui'
import { act } from '../actionError'
import { setMaintenance, setNoNextAction } from '../menus/reviewMenu'
import { ProjectMark } from '../ProjectMark'
import { useTickedSuggest } from '../quickadd/TickedSuggest'
import { setDueWithUndo } from '../undoable'
import { chooseNextAction, choiceHint } from './chooseNext'
import { navigate, routePath } from '../router'

export function ProjectLink({ project }: { project: Project }) {
  const route = { view: 'project', id: project.id } as const
  return (
    <a href={routePath(route)} onClick={(e) => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(route) }}
      className="flex min-w-0 items-center gap-2 rounded-chip text-body font-medium text-strong outline-none hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus pointer-coarse:min-h-11">
      <ProjectMark project={project} /><span className="user-text truncate">{project.name}</span>
    </a>
  )
}

/**
 * The row's one line of facts (open-loops "Place facts and actions"). A project
 * without a next action: what it holds, the last completion, what is open and from
 * earlier. A stalled project leads with why it is stalled: how long nothing moved,
 * since its last completion or, with none, since its oldest open task.
 */
export function factLine(f: PlaceFacts, o: { stalled: boolean; now: number }): string[] {
  const out: string[] = []
  if (o.stalled) {
    const since = f.lastDone ?? f.oldestOpen ?? o.now
    out.push(t('{n, plural, one {No progress in # week} other {No progress in # weeks}}', { n: Math.max(1, Math.floor((o.now - since) / WEEK_MS)) }))
  } else {
    if (f.someday) out.push(t('{n} in Someday', { n: f.someday }))
    else if (f.waiting) out.push(t('{n} waiting', { n: f.waiting }))
    else if (!f.open) out.push(t('Empty'))
    // An empty project that never held a done task needs no second fact.
    if (f.lastDone !== null) out.push(t('Nothing done since {date}', { date: formatInstant(f.lastDone, 'date') }))
    else if (f.open) out.push(t('Nothing done yet'))
  }
  if (f.open) out.push(t('{n} open', { n: f.open }))
  if (f.earlier) out.push(t('{n} from earlier', { n: f.earlier }))
  return out
}

const WEEK_MS = 7 * 86_400_000

export function Facts({ items }: { items: string[] }) {
  return (
    <p className="mt-0.5 flex min-w-0 flex-wrap gap-x-1.5 text-meta text-muted" data-loop-facts>
      {/* The dot ends a fact, so a wrapped line never starts with one. */}
      {items.map((x, i) => <span key={x} className="inline-flex gap-x-1.5">{x}{i < items.length - 1 && <span aria-hidden="true" className="text-faint">·</span>}</span>)}
    </p>
  )
}

/** The row's menu: what the owner and admins may change, then Open project. */
export function RowMenu({ project, canChange }: { project: Project; canChange: boolean }) {
  const items: ActionItem[] = [
    ...(canChange ? [
      { kind: 'action' as const, id: 'no-next-action', label: t('Doesn’t need a next action'), icon: 'arrow-right' as const, onSelect: () => setNoNextAction(project, true) },
      { kind: 'action' as const, id: 'maintenance-start', label: t('Put in maintenance'), icon: 'wrench' as const, onSelect: () => setMaintenance(project, true) },
    ] : []),
    { kind: 'action', id: 'open-project', label: t('Open project'), icon: 'folder', onSelect: () => navigate({ view: 'project', id: project.id }) },
  ]
  return (
    <ActionMenu label={t('Menu for project {name}', { name: project.name })} title={project.name} groups={[{ items }]}
      triggerClassName="touch-target shrink-0 rounded-control p-1.5 text-muted hover:bg-hover hover:text-default" triggerProps={{ 'data-loop-row-menu': project.id }} />
  )
}

/**
 * The next-step field. `compact` (Next, loop-next-structure D6) starts as a quiet
 * "Add next step" button that opens the field, and closes it again when it is left empty.
 */
export function AddNext({ project, choices, onAdded, compact = false }: { project: Project; choices: readonly NextChoice[]; onAdded: () => void; compact?: boolean }) {
  const [title, setTitle] = useState('')
  const [focused, setFocused] = useState(false)
  const [open, setOpen] = useState(!compact)
  // Typing lists the project's open tasks; ↓ and Enter choose one, Enter alone adds the text.
  const suggest = useTickedSuggest({
    kind: 'next', items: choices, query: title, enabled: focused, hintOf: choiceHint,
    onPick: (choice) => { setTitle(''); act(chooseNextAction(choice, project.name).then(onAdded)) },
  })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const text = title.trim()
    if (!text) return
    setTitle('')
    await act(createTask({ title: text, project_id: project.id }))
    onAdded()
  }
  if (!open) {
    return (
      <Button size="sm" variant="ghost" icon="plus" className="text-muted" onClick={() => setOpen(true)} data-add-next-open={project.id}
        aria-label={t('Add next step for {name}', { name: project.name })}>{t('Add next step')}</Button>
    )
  }
  return (
    <form onSubmit={(e) => void submit(e)} className={`relative min-w-0 flex-1 ${compact ? 'max-w-md' : ''}`}>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('What is the next step?')} autoFocus={compact}
        aria-label={t('Next action for {name}', { name: project.name })} enterKeyHint="done" data-loop-add-next={project.id}
        autoComplete="off" onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); if (compact && !title.trim()) setOpen(false) }}
        onKeyDown={(e) => { suggest.onKeyDown(e) }} {...suggest.aria} />
      {suggest.list}{suggest.live}
    </form>
  )
}

/** A stalled project's next action with "Do today", or "Today" once it is planned for today. */
export function DoToday({ task, today }: { task: Task; today: string }) {
  const planned = task.due?.date === today
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 rounded-control bg-sunken px-3 py-1.5" data-loop-stalled-next={task.id}>
      <span className="user-text min-w-0 flex-1 truncate text-body text-default">{task.title || t('Untitled')}</span>
      {planned ? <span className="shrink-0 text-meta text-accent">{t('Today')}</span>
        : <Button size="sm" variant="secondary" icon="sun" className="shrink-0" data-loop-do-today
          onClick={() => act(setDueWithUndo(task.id, { ...(task.due ?? {}), date: today } as NonNullable<Task['due']>))}>{t('Do today')}</Button>}
    </div>
  )
}

/** One row: the project and its facts, its action, its menu; below 640 px the action takes a line of its own. */
export function PlaceRow({ project, facts, canChange, action, inset = false, ...rest }: { project: Project; facts: string[]; canChange: boolean; action: ReactNode; inset?: boolean } & Record<`data-${string}`, string | undefined>) {
  // `inset`: in a task list, the project mark starts on the rows' checkbox edge: the rows' inset and lead (`.row-inset`).
  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 rounded-card py-2 pe-2 ${inset ? 'row-inset' : 'ps-2'} sm:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_auto] sm:items-center sm:gap-x-4`} {...rest}>
      <div className="col-start-1 row-start-1 min-w-0">
        <ProjectLink project={project} />
        <Facts items={facts} />
      </div>
      {action && <div className="col-span-2 col-start-1 row-start-2 flex min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">{action}</div>}
      <div className="col-start-2 row-start-1 sm:col-start-3"><RowMenu project={project} canChange={canChange} /></div>
    </li>
  )
}
