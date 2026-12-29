import { useContext, useMemo } from 'react'
import { useTask, useMembershipMap, useOutsideNames } from '../lib/localData'
import { assigneeWithUndo, togglePersonWithUndo, waitingOnPersonWithUndo, waitingOnWithUndo, waitOnNewPersonWithUndo } from './undoable'
import { usePersons } from './people/usePeopleModel'
import { WaitingOnThem } from '../lib/waitingOnThem'
import { personKey } from '../lib/persons'
import { isAway } from '../lib/touch'
import { taskPeople, waitingOn } from '../lib/people'
import { assigneeOptions, memberName } from '../lib/sharing'
import { PersonAvatar } from './PersonAvatar'
import { Tooltip } from '../ui'
import { Combobox, ComboboxPanel } from '../ui'
import { Icon } from '../ui'
import { t, useLanguageVersion } from '../lib/i18n'
import { logicalToday } from '../lib/dates'
import { waitingFor, waitingLabel, waitingWords } from '../lib/waiting'
import type { Person as SavedPerson, Task } from '../lib/types'


/**
 * Compact assignee chip (task rows in shared projects); the avatar colour follows the
 * account id. `turns` marks a rotating chore with a small rotate glyph on the avatar
 * (chore-rotation D5), named "<name>, takes turns". `others` are the names of the
 * task's other people (multiple-assignees, A · Checks): the chip reads "Ben +1" and
 * its tooltip names everyone.
 */
export function AssigneeChip({ id, name, me, turns = false, others = [] }: { id: string; name: string; me?: boolean; turns?: boolean; others?: readonly string[] }) {
  const shown = me ? t('You') : name
  const all = [shown, ...others].join(', ')
  return (
    <Tooltip label={turns ? t('Assigned to {name}, taking turns', { name }) : t('Assigned to {name}', { name: all })}>
      <span className="inline-flex items-center gap-1 text-muted" data-assignee data-turns={turns || undefined} data-people={others.length + 1}>
        <span className="inline-flex shrink-0 items-center gap-0.5">
          <PersonAvatar id={id} name={name} size="xs" />
          {turns && <Icon name="rotate-ccw" size={10} className="text-faint" />}
        </span>
        <span data-assignee-name="" className="max-w-24 truncate">{shown}{others.length > 0 && <span className="sr-only">{`, ${others.join(', ')}`}</span>}{turns && <span className="sr-only">{`, ${t('takes turns')}`}</span>}</span>
        {others.length > 0 && <span data-assignee-more="" aria-hidden="true" className="shrink-0">{`+${others.length}`}</span>}
      </span>
    </Tooltip>
  )
}

/**
 * The person outside the app a task waits on, where the assignee chip stands
 * (people-outside-the-app D3): an outline person, the name and how long ("Marco · 3d").
 */
export function WaitingChip({ task }: { task: Pick<Task, 'waiting_on' | 'waiting_since' | '_e2ee'> }) {
  const today = logicalToday()
  const them = useContext(WaitingOnThem)
  const words = waitingWords(task, today)
  if (!words) return null
  const label = waitingLabel(task, today) ?? words
  return (
    <Tooltip label={label}>
      <span className="inline-flex min-w-0 items-center gap-1 text-muted" data-waiting-on="">
        <Icon name={them ? 'hourglass' : 'user-round'} size="xs" className="shrink-0 text-faint" />
        <span data-waiting-words="" aria-hidden="true" className="max-w-32 truncate">{them ? waitingFor(task, today) : words}</span>
        <span className="sr-only">{label}</span>
      </span>
    </Tooltip>
  )
}

/**
 * Assignee picker (OpenSpec `task-assignment`, rebuilt on the design-system
 * Combobox by `ui-primitives`): "Unassigned" and "You" first, then the members
 * assigned most recently on this device, then the rest. Typing matches names and
 * emails. Assigning is one op, so it works offline; the server re-checks
 * membership when the op arrives. Under "Not in the app" come the names of people
 * outside the app already used, and a typed name can be added (people-outside-the-app
 * D2): picking one makes the task wait on them. `outsideOnly` lists only those (a
 * personal project, where the user is the only member).
 */
export function AssigneePicker({ taskId, userId, onClose, inline = false, outsideOnly = false }: {
  taskId: string
  userId: string
  onClose?: () => void
  inline?: boolean
  outsideOnly?: boolean
}) {
  const task = useTask(taskId)
  const memberships = useMembershipMap()
  const names = useOutsideNames()

  const lang = useLanguageVersion()
  const people = useMemo<Person[]>(() => outsideOnly ? [] : [
    { id: NONE, name: t('Unassigned'), email: '' },
    ...assigneeOptions(task?.project_id, memberships, { id: userId, name: t('You'), email: '' })
      .map((p) => ({
        id: p.userId,
        name: p.userId === userId ? t('You') : p.name || p.email,
        email: p.userId === userId ? '' : p.kind === 'agent' ? t('Agent') : p.email,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: t() reads the interface language, so a switch re-translates the names
  ], [task?.project_id, memberships, userId, lang, outsideOnly])
  // A rotating task takes turns among members, so it waits on nobody outside (people-outside-the-app D2).
  const offerOutside = !!task && !(task.rotation?.length)
  const waiting = task ? waitingOn(task) : null
  // The people the user keeps come first, with their colour (OpenSpec change people, D4); a used name that is one of theirs is not listed twice.
  const persons = usePersons()
  const saved = task && persons ? persons.waitingFor(task) : null
  const outside = useMemo<Person[]>(() => {
    if (!offerOutside) return []
    const keep = persons?.people ?? []
    const known = new Set(keep.flatMap((p) => [personKey(p.name), personKey(p.nickname)]))
    const list = waiting && !saved && !names.some((n) => personKey(n) === personKey(waiting)) ? [waiting, ...names] : names
    return [
      ...keep.filter((p) => !isAway(p)).map((p) => ({ id: p.id, name: p.name, email: p.nickname ?? '', outside: true, saved: p })),
      // A name several saved people share stays: it is on this task and names none of them.
      ...list.filter((name) => !known.has(personKey(name)) || (!saved && personKey(name) === personKey(waiting))).map((name) => ({ id: `${OUTSIDE}${name}`, name, email: '', outside: true })),
    ]
  }, [names, waiting, offerOutside, persons, saved])

  if (!task) return null
  const source = [...people, ...outside]
  const chosenOutside = saved ? saved.id : waiting ? source.find((p) => p.outside && !p.saved && p.name.toLocaleLowerCase() === waiting.toLocaleLowerCase())?.id : undefined
  const current = task.assignee_id ?? null
  const currentName = waiting ?? (current ? (current === userId ? t('You') : memberName(current, memberships) ?? t('Former member')) : t('Unassigned'))
  // Several people (multiple-assignees, A · Checks): each person toggles, Unassigned
  // clears everyone. A rotating task keeps one person per turn, and the personal scope
  // has only the user, so both stay a single choice.
  const chosen = taskPeople(task)
  const multiple = !inline && !outsideOnly && !(task.rotation?.length) && people.length > 2

  const props = {
    label: t('Assignee'),
    source,
    getKey: (p: Person) => p.id,
    getLabel: (p: Person) => p.name,
    getSecondary: (p: Person) => p.email || undefined,
    getGroup: (p: Person) => (p.outside && !outsideOnly ? t('Not in the app') : undefined),
    pinned: outsideOnly ? [] : [NONE, userId],
    selected: chosenOutside ? [chosenOutside] : multiple ? (chosen.length ? chosen : [NONE]) : [current ?? NONE],
    multiple,
    rankContext: `assignee:${task.project_id ?? 'personal'}`,
    emptyText: offerOutside ? t('Type a name to wait on someone outside the app.') : t('No member matches.'),
    renderLeading: (p: Person) => (p.id === NONE ? <span className="flex h-6 w-6 items-center justify-center text-faint"><Icon name="circle" /></span> : p.outside && !p.saved ? <span className="flex h-6 w-6 items-center justify-center text-muted"><Icon name="user-round" /></span> : <PersonAvatar id={p.id} name={p.name} size="sm" />),
    // With People on, a new name is saved there too (#3911).
    onCreate: offerOutside ? async (name: string) => { await (persons ? waitOnNewPersonWithUndo(task.id, name) : waitingOnWithUndo(task.id, name)); onClose?.() } : undefined,
    onPick: async (p: Person) => {
      if (p.outside) {
        if (p.saved && chosenOutside !== p.id) await waitingOnPersonWithUndo(task.id, p.saved)
        else await waitingOnWithUndo(task.id, chosenOutside === p.id ? null : p.name)
        if (multiple) onClose?.()
        return
      }
      if (multiple) {
        await togglePersonWithUndo(task.id, p.id === NONE ? null : p.id)
        return
      }
      const id = p.id === NONE ? null : p.id
      if (id !== current || waiting) await assigneeWithUndo(task.id, id)
    },
    onClose,
  }
  return inline ? <Combobox {...props} placeholder={currentName} /> : <ComboboxPanel {...props} placeholder={t('Assign to…')} />
}

const NONE = '__unassigned'
const OUTSIDE = '__outside:'
interface Person { id: string; name: string; email: string; outside?: boolean; saved?: SavedPerson }
