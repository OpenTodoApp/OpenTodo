// A board column's name, apart from boardShared so the lists' first load does not take the
// request statuses with it.
import { requestStatusName } from '../lib/requests'
import { t } from '../lib/i18n'
import type { BoardColumn } from './boardShared'

/** A column's name, as its header shows it: a member, a request status, Completed or a section. */
export function columnName(col: BoardColumn): string {
  if (col.assignee) return col.assignee.name || t('Unassigned')
  if (col.status !== undefined) return col.status ? requestStatusName(col.status) : t('Not a request')
  if (col.completed) return t('Completed')
  return col.section ? col.section.name || t('Untitled section') : t('No section')
}
