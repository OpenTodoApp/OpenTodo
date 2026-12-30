// What the lists share with the board (BoardView), kept apart so a list can name a
// section's drop target or speak on the board without loading the board itself.
import { resettable } from '../lib/moduleState'
import { requestStatusName, type RequestStatus } from '../lib/requests'
import { t } from '../lib/i18n'
import type { Section, Task } from '../lib/types'

export interface BoardColumn {
  /** Section id, or '' for "No section". */
  key: string
  section: Section | null
  cards: Task[]
  /** Folded to a strip on this device (board-polish D1): the section is collapsed. */
  folded?: boolean
  /** The Completed column (board-completed-column): completed cards, no quick add, no manual order. */
  completed?: boolean
  /** A desk board's request status column (desk-forms D2): a drop sets the status; '' holds the other tasks. */
  status?: RequestStatus | ''
  /** A shared board's column of one member (board-by-assignee): a drop assigns; id '' holds the unassigned tasks and a drop there unassigns. */
  assignee?: { id: string; name: string }
}

/** A column's name, as its header shows it: a member, a request status, Completed or a section. */
export function columnName(col: BoardColumn): string {
  if (col.assignee) return col.assignee.name || t('Unassigned')
  if (col.status !== undefined) return col.status ? requestStatusName(col.status) : t('Not a request')
  if (col.completed) return t('Completed')
  return col.section ? col.section.name || t('Untitled section') : t('No section')
}

/** The drop target key of a section ('' = "No section"); shared with the list headings. */
export const sectionTarget = (key: string) => `section:${key}`

// What the board says politely, such as "Moved to Done" after a keyboard move into a folded column (D3).
let note = ''
const noteListeners = new Set<() => void>()
export function announceOnBoard(text: string): void {
  note = text
  for (const l of noteListeners) l()
}
export const subscribeNote = (l: () => void) => { noteListeners.add(l); return () => { noteListeners.delete(l) } }
resettable('boardNote', () => { note = '' })
export const boardNote = () => note
