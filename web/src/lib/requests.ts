// Desk requests (OpenSpec change desk-forms, design D2): a task with a requester
// is a request, with one of five fixed statuses in task.request_status. A status
// this client does not know reads as open and is never rewritten. Pure: the
// filter evaluator, the rows and the menus read it.
import { t } from './i18n'
import type { Task } from './types'

export type RequestStatus = 'new' | 'open' | 'waiting' | 'resolved' | 'closed'
/** The statuses in workflow order, the order of the menu and the board's columns. */
export const REQUEST_STATUSES: readonly RequestStatus[] = ['new', 'open', 'waiting', 'resolved', 'closed']

export function isRequestStatus(v: unknown): v is RequestStatus {
  return typeof v === 'string' && (REQUEST_STATUSES as readonly string[]).includes(v)
}

/** Whether the task carries a requester (plain or sealed). */
export function isRequest(task: Pick<Task, 'requester'> | null | undefined): boolean {
  return task?.requester != null && task.requester !== ''
}

/** The request's status, null for a task that is not a request; an unknown or empty value reads as open. */
export function requestStatusOf(task: Pick<Task, 'requester' | 'request_status'> | null | undefined): RequestStatus | null {
  if (!isRequest(task)) return null
  return isRequestStatus(task?.request_status) ? task.request_status : 'open'
}

/** The status in words ("New", "Waiting"). */
export function requestStatusName(s: RequestStatus): string {
  switch (s) {
    case 'new': return t('New', { context: 'request' })
    case 'open': return t('Open', { context: 'request' })
    case 'waiting': return t('Waiting', { context: 'request' })
    case 'resolved': return t('Resolved', { context: 'request' })
    case 'closed': return t('Closed', { context: 'request' })
  }
}

/** The requester's name and email, or null while the value is sealed or missing. */
export function requesterOf(task: Pick<Task, 'requester'> | null | undefined): { name: string; email: string } | null {
  const r = task?.requester
  return r && typeof r === 'object' && typeof r.name === 'string' ? r : null
}
