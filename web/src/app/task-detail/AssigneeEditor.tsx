// The Assignee editor of the task panel: the people picker, and for a recurring
// task of a project with two or more members "Take turns…" (OpenSpec change
// chore-rotation, design D5), which turns the same anchored popover into the
// rotation editor. The rotation editor loads on first use.
import { Suspense, useState, type RefObject } from 'react'
import { lazy } from '../../lib/lazy'
import { useMembershipMap } from '../../lib/localData'
import { useSharing } from '../../lib/sharingFeature'
import { assigneeWithUndo, peopleWithUndo } from '../undoable'
import { taskPeople, waitingOn } from '../../lib/people'
import { canRotate, memberSet } from '../../lib/rotation'
import type { Task } from '../../lib/types'
import { Button, Skeleton, Switch } from '../../ui'
import { AssigneePicker } from '../AssigneePicker'
import { act } from '../actionError'
import { FacetEditor } from './FacetEditor'
import { t } from '../../lib/i18n'

const RotationEditor = lazy(() => import('./RotationEditor'))

export function AssigneeEditor({ task, userId, solo, readOnly, anchor, onClose, startWithTurns = false }: {
  task: Task
  userId?: string
  /** Only the user can be assigned (a personal project): a switch instead of the picker. */
  solo: boolean
  readOnly: boolean
  anchor: RefObject<HTMLElement | null>
  onClose: () => void
  startWithTurns?: boolean
}) {
  const memberships = useMembershipMap()
  const sharing = useSharing().inProject(task.project_id)
  const members = memberSet(task.project_id ? memberships.get(task.project_id) : undefined)
  const offer = !readOnly && !solo && canRotate(task, members)
  const [turns, setTurns] = useState(startWithTurns && offer)
  if (turns && offer) {
    return (
      <FacetEditor anchor={anchor} icon="rotate-ccw" title={t('Take turns')} onClose={onClose} width="sm:w-[22rem]">
        <Suspense fallback={<Skeleton count={2} />}>
          <RotationEditor task={task} userId={userId} onBack={() => setTurns(false)} />
        </Suspense>
      </FacetEditor>
    )
  }
  // Sharing off on a personal task: only who it waits on, unless it is assigned already (sharing-switch D3).
  const assigns = sharing || !solo || taskPeople(task).length > 0
  const clear = taskPeople(task).length || waitingOn(task) ? () => act(peopleWithUndo(task.id, [])) : undefined
  return (
    <FacetEditor anchor={anchor} icon="user-check" title={assigns ? t('Assignee') : t('Waiting on')} onClose={onClose} onClear={clear}>
      {solo && userId
        ? (
          <>
            {assigns && <Switch label={t('Show in Assigned to me')} checked={task.assignee_id === userId} disabled={readOnly} onChange={(on) => act(assigneeWithUndo(task.id, on ? userId : null))} />}
            {/* Waiting on someone outside the app (people-outside-the-app D2): the only other person a personal task has. */}
            {!readOnly && (
              <div className={assigns ? 'mt-2 border-t border-default pt-2' : ''} data-waiting-on>
                {assigns && <p className="px-1 pb-1 text-meta text-muted">{t('Waiting on')}</p>}
                <AssigneePicker taskId={task.id} userId={userId} onClose={onClose} outsideOnly />
              </div>
            )}
          </>
        )
        : <AssigneePicker taskId={task.id} userId={userId ?? ''} onClose={onClose} />}
      {offer && (
        <div className="mt-2 border-t border-default pt-2">
          <Button variant="ghost" size="sm" icon="rotate-ccw" onClick={() => setTurns(true)} data-take-turns>
            {(task.rotation?.length ?? 0) > 0 ? t('Change who takes turns…') : t('Take turns…')}
          </Button>
        </div>
      )}
    </FacetEditor>
  )
}
