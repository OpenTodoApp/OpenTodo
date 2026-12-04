// The projects without a next action under Anytime's next actions (OpenSpec changes
// loop-next-structure D6 and fewer-destinations D1): each project with its menu and the
// next-step field, which also chooses one of the project's open tasks (choose-next-action).
import { useState, type FormEvent, type ReactNode } from 'react'
import { t } from '../../lib/i18n'
import type { NextChoice } from '../../lib/method/rules'
import { createTask } from '../../lib/ops'
import type { Project } from '../../lib/types'
import { ActionMenu, Button, Input, type ActionItem } from '../../ui'
import { act } from '../actionError'
import { setMaintenance, setNoNextAction } from '../menus/reviewMenu'
import { ProjectMark } from '../ProjectMark'
import { useTickedSuggest } from '../quickadd/TickedSuggest'
import { chooseNextAction, choiceHint } from './chooseNext'
import { navigate, routePath } from '../router'

function ProjectLink({ project }: { project: Project }) {
  return (
    <a href={routePath({ view: 'project', id: project.id })} onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate({ view: 'project', id: project.id }) }}
      className="flex min-w-0 items-center gap-2 rounded-chip text-body font-medium text-strong outline-none hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus pointer-coarse:min-h-11">
      <ProjectMark project={project} /><span className="user-text truncate">{project.name}</span>
    </a>
  )
}

/** The row's menu: what the owner and admins may change, then Open project. */
function RowMenu({ project, canChange }: { project: Project; canChange: boolean }) {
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
 * The next-step field: a quiet "Add next step" button that opens the field, closed
 * again when it is left empty. Typing lists the project's open tasks; ↓ and Enter
 * choose one, Enter alone adds the text.
 */
export function AddNext({ project, choices }: { project: Project; choices: readonly NextChoice[] }) {
  const [title, setTitle] = useState('')
  const [focused, setFocused] = useState(false)
  const [open, setOpen] = useState(false)
  const suggest = useTickedSuggest({
    kind: 'next', items: choices, query: title, enabled: focused, hintOf: choiceHint,
    onPick: (choice) => { setTitle(''); act(chooseNextAction(choice, project.name)) },
  })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const text = title.trim()
    if (!text) return
    setTitle('')
    await act(createTask({ title: text, project_id: project.id }))
  }
  if (!open) {
    return (
      <Button size="sm" variant="ghost" icon="plus" className="text-muted" onClick={() => setOpen(true)} data-add-next-open={project.id}
        aria-label={t('Add next step for {name}', { name: project.name })}>{t('Add next step')}</Button>
    )
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="relative min-w-0 max-w-md flex-1">
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('What is the next step?')} autoFocus
        aria-label={t('Next action for {name}', { name: project.name })} enterKeyHint="done" data-loop-add-next={project.id}
        autoComplete="off" onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); if (!title.trim()) setOpen(false) }}
        onKeyDown={(e) => { suggest.onKeyDown(e) }} {...suggest.aria} />
      {suggest.list}{suggest.live}
    </form>
  )
}

/** One project: its name, its next-step field, its menu; below 640 px the field takes a line of its own. */
export function PlaceRow({ project, canChange, action, ...rest }: { project: Project; canChange: boolean; action: ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <li className="row-inset grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 rounded-card py-2 pe-2 sm:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_auto] sm:items-center sm:gap-x-4" {...rest}>
      <div className="col-start-1 row-start-1 min-w-0"><ProjectLink project={project} /></div>
      <div className="col-span-2 col-start-1 row-start-2 flex min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">{action}</div>
      <div className="col-start-2 row-start-1 sm:col-start-3"><RowMenu project={project} canChange={canChange} /></div>
    </li>
  )
}
