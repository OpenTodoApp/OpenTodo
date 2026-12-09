// The built-in views (OpenSpec change fewer-destinations, design D2): Waiting, Someday
// and Assigned to me are lists of their own that are no longer sidebar destinations;
// the Views page lists them and they are pinned to the Favourites group like a view.
import { useMemo } from 'react'
import type { BuiltinViewId } from '../lib/favourites'
import { tasksForView } from '../lib/listGroups'
import { waitingTasks } from '../lib/method/rules'
import { useMethodInput } from './method/useMethodInput'
import { t } from '../lib/i18n'
import type { IconName } from '../ui'

export const BUILTIN_VIEW_ICON: Readonly<Record<BuiltinViewId, IconName>> = { waiting: 'hourglass', someday: 'archive', assigned: 'user-check' }

/** A built-in view's name, in the current language. */
export function builtinViewName(id: BuiltinViewId): string {
  return id === 'waiting' ? t('Waiting', { context: 'method' }) : id === 'someday' ? t('Someday') : t('Assigned to me')
}

/** Each built-in view's count, as its own page counts (null until the tasks are read). */
export function useBuiltinCounts(): Readonly<Record<BuiltinViewId, number>> | null {
  const input = useMethodInput()
  return useMemo(() => {
    if (!input) return null
    const me = input.me ?? undefined
    return {
      waiting: waitingTasks(input).length,
      someday: tasksForView({ view: 'someday' }, input.tasks, input.projects, input.today, me).length,
      assigned: tasksForView({ view: 'assigned' }, input.tasks, input.projects, input.today, me).length,
    }
  }, [input])
}
