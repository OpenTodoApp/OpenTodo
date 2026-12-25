// What a native row shows beyond the phone row's facts (OpenSpec change native-row-details):
// only for a shell that lists `row-details`, so an older app keeps the rows it can read.
import { useMemo } from 'react'
import { t } from '../../lib/i18n'
import { useAccountRowLayout, type RowLayout } from '../../lib/rowLayout'
import { memberName } from '../../lib/sharing'
import { has } from '../../lib/shell'
import type { Membership, Task } from '../../lib/types'
import type { RowDetails } from './listParts'

/** The list's layout and the assignee's name as the web row says them (ListGroups); undefined for an older shell. */
export function useRowDetails(layout: RowLayout | undefined, memberMap: Map<string, Membership>, userId: string | undefined): RowDetails | undefined {
  const account = useAccountRowLayout()
  const shown = layout ?? account
  return useMemo(() => (!has('row-details') ? undefined : {
    layout: shown,
    assignee: (task: Task) => (task.assignee_id && task.project_id && memberMap.has(task.project_id)
      ? task.assignee_id === userId ? t('You') : memberName(task.assignee_id, memberMap) ?? t('Former member') : null),
  }), [shown, memberMap, userId])
}
