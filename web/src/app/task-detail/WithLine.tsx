// The open task's With line (OpenSpec change task-shows-its-people, design D2): each
// person of People the task is linked to, their face and name opening their page,
// and a button that opens the people picker to link someone else or take a person
// off (people D3), one step of Undo each. With one person, a tap calls or writes to them
// (people-circle-task-extras D2). Nothing while People is off or the task is
// with nobody; the person it waits on stays on the Who line.
import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import { currentPeople, waysOf } from '../../lib/persons'
import { wayHref } from '../../lib/wayHref'
import type { Person, Task } from '../../lib/types'
import { ComboboxPanel, Icon, Tooltip } from '../../ui'
import { act } from '../actionError'
import { PersonFace } from '../people/PersonFace'
import { usePersons } from '../people/usePeopleModel'
import { navigate, routePath } from '../router'
import { personRoleWithUndo } from '../undoable'
import { withPick } from '../signals'
import { FacetEditor } from './FacetEditor'

const ICON = 'inline-flex h-8 w-8 items-center justify-center rounded-control text-faint hover:bg-sunken hover:text-default focus-visible:outline-2 focus-visible:outline-focus pointer-coarse:h-11 pointer-coarse:w-11 dark:hover:bg-raised'

/** A call and an email, when the one person of the task has a number or an address. */
function Reach({ person }: { person: Person }) {
  const ways = (['phone', 'email'] as const).flatMap((kind) => waysOf(person).find((w) => w.kind === kind && wayHref(w)) ?? [])
  return <>{ways.map((w) => {
    const label = w.kind === 'phone' ? t('Call') : t('Email')
    return (
      <Tooltip key={w.kind} label={label}>
        <a href={wayHref(w)!} aria-label={label} data-with-reach={w.kind} className={ICON}><Icon name={w.kind === 'phone' ? 'phone' : 'mail'} size="sm" /></a>
      </Tooltip>
    )
  })}</>
}

const PART = 'inline-flex min-h-8 min-w-0 max-w-full items-center gap-1.5 rounded-control px-1 text-body text-default hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus pointer-coarse:min-h-11 dark:hover:bg-raised'

/** `labelled`: the facts layout's look (TaskFacts), its name in the label column; else a facet line's icon. */
export function WithLine({ task, readOnly, labelled = false, className = '' }: { task: Task; readOnly?: boolean; labelled?: boolean; className?: string }) {
  const persons = usePersons()
  const people = useMemo(() => (persons ? persons.with(task) : []), [persons, task])
  // Add › With opens the picker, also on a task with nobody yet (#4236).
  const [picking, setPicking] = useState(() => !!withPick.take(task.id))
  useEffect(() => withPick.subscribe((id) => { if (id === task.id && withPick.take(id)) setPicking(true) }), [task.id])
  const add = useRef<HTMLButtonElement>(null)
  if (!persons || (people.length === 0 && !(picking && !readOnly))) return null
  const linked = persons.of(task)
  return (
    <div role="group" aria-label={t('With')} data-with-line="" className={`${labelled ? 'grid grid-cols-[6.5rem_minmax(0,1fr)] items-start' : 'flex items-start'} min-w-0 gap-2 ${className}`}>
      {labelled ? <span className="flex min-h-8 items-center truncate text-meta text-muted pointer-coarse:min-h-11" aria-hidden="true">{t('With')}</span> : (
        <Tooltip label={t('With')}>
          <span className="flex h-8 w-5 shrink-0 items-center justify-center text-faint pointer-coarse:h-11" aria-hidden="true"><Icon name="user-round" size="sm" /></span>
        </Tooltip>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 gap-y-0.5">
        {/* Each face starts its name, so the names need no separator, also where they wrap. */}
        {people.map((p) => {
          const to = { view: 'people', id: p.id } as const
          return (
            <a key={p.id} href={routePath(to)} data-with-person={p.id} className={PART} onClick={(e) => { e.preventDefault(); navigate(to) }}>
              <span className="sr-only">{`${t('With')}: `}</span>
              <PersonFace person={p} size="xs" />
              <span className="user-text truncate">{p.name}</span>
            </a>
          )
        })}
        {people.length === 1 && <Reach person={people[0]} />}
        {!readOnly && (
          <Tooltip label={t('Link someone')}>
            <button ref={add} type="button" data-with-pick="" aria-label={t('Link someone')} aria-haspopup="dialog" aria-expanded={picking}
              onClick={() => setPicking((on) => !on)}
              className={ICON}>
              <Icon name="plus" size="sm" />
            </button>
          </Tooltip>
        )}
      </div>
      {picking && (
        <FacetEditor anchor={add} icon="user-round" title={t('Person')} onClose={() => setPicking(false)}>
          <ComboboxPanel
            label={t('Person')}
            placeholder={t('Find people')}
            source={currentPeople(persons.people)}
            selected={[...linked.keys()]}
            multiple
            rankContext="person"
            getKey={(p: Person) => p.id}
            getLabel={(p: Person) => p.name}
            getSecondary={(p: Person) => p.nickname || undefined}
            renderLeading={(p: Person) => <PersonFace person={p} size="sm" />}
            onPick={(p: Person) => { act(personRoleWithUndo(task.id, p, linked.has(p.id) ? null : 'about')) }}
            onClose={() => setPicking(false)}
          />
        </FacetEditor>
      )}
    </div>
  )
}

/** Whether Add offers With on the task (#4236): People is on and nobody is linked to it yet. */
export function useWithOffered(task: Task): boolean {
  const persons = usePersons()
  return !!persons && persons.with(task).length === 0
}
