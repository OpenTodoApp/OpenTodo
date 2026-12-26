import { useMemo } from 'react'
import { useTask, useMembershipMap } from '../lib/localData'
import { assigneeWithUndo, togglePersonWithUndo } from './undoable'
import { taskPeople } from '../lib/people'
import { assigneeOptions, memberName } from '../lib/sharing'
import { PersonAvatar } from './PersonAvatar'
import { Tooltip } from '../ui'
import { Combobox, ComboboxPanel } from '../ui'
import { Icon } from '../ui'
import { t, useLanguageVersion } from '../lib/i18n'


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
 * Assignee picker (OpenSpec `task-assignment`, rebuilt on the design-system
 * Combobox by `ui-primitives`): "Unassigned" and "You" first, then the members
 * assigned most recently on this device, then the rest. Typing matches names and
 * emails. Assigning is one op, so it works offline; the server re-checks
 * membership when the op arrives.
 */
export function AssigneePicker({ taskId, userId, onClose, inline = false }: {
  taskId: string
  userId: string
  onClose?: () => void
  inline?: boolean
}) {
  const task = useTask(taskId)
  const memberships = useMembershipMap()

  const lang = useLanguageVersion()
  const people = useMemo<Person[]>(() => [
    { id: NONE, name: t('Unassigned'), email: '' },
    ...assigneeOptions(task?.project_id, memberships, { id: userId, name: t('You'), email: '' })
      .map((p) => ({
        id: p.userId,
        name: p.userId === userId ? t('You') : p.name || p.email,
        email: p.userId === userId ? '' : p.kind === 'agent' ? t('Agent') : p.email,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang: t() reads the interface language, so a switch re-translates the names
  ], [task?.project_id, memberships, userId, lang])

  if (!task) return null
  const current = task.assignee_id ?? null
  const currentName = current ? (current === userId ? t('You') : memberName(current, memberships) ?? t('Former member')) : t('Unassigned')
  // Several people (multiple-assignees, A · Checks): each person toggles, Unassigned
  // clears everyone. A rotating task keeps one person per turn, and the personal scope
  // has only the user, so both stay a single choice.
  const chosen = taskPeople(task)
  const multiple = !inline && !(task.rotation?.length) && people.length > 2

  const props = {
    label: t('Assignee'),
    source: people,
    getKey: (p: Person) => p.id,
    getLabel: (p: Person) => p.name,
    getSecondary: (p: Person) => p.email || undefined,
    pinned: [NONE, userId],
    selected: multiple ? (chosen.length ? chosen : [NONE]) : [current ?? NONE],
    multiple,
    rankContext: `assignee:${task.project_id ?? 'personal'}`,
    emptyText: t('No member matches.'),
    renderLeading: (p: Person) => (p.id === NONE ? <span className="flex h-6 w-6 items-center justify-center text-faint"><Icon name="circle" /></span> : <PersonAvatar id={p.id} name={p.name} size="sm" />),
    onPick: async (p: Person) => {
      if (multiple) {
        await togglePersonWithUndo(task.id, p.id === NONE ? null : p.id)
        return
      }
      const id = p.id === NONE ? null : p.id
      if (id !== current) await assigneeWithUndo(task.id, id)
    },
    onClose,
  }
  return inline ? <Combobox {...props} placeholder={currentName} /> : <ComboboxPanel {...props} placeholder={t('Assign to…')} />
}

const NONE = '__unassigned'
interface Person { id: string; name: string; email: string }
