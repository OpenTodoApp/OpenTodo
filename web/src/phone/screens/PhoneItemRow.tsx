// A list item that is not a task, as the phone's row (OpenSpec change rows-one-system,
// design D6): the Trash's deleted tasks, projects and notes. Its mark stands in the
// check's place, a tap or a hold opens its menu, and its menu button ends the row.
import { holdForRow } from '../../app/task-list/rowHold'
import type { ItemRowProps } from '../../app/task-list/rowDraw'
import { PhoneRow } from '../components/PhoneRow'

const noop = () => {}

export function PhoneItemRow({ id, title, line, mark, end, selected, onHold, attrs }: ItemRowProps) {
  return (
    <PhoneRow row={{ id, title, priority: 4, facts: [{ id: 'line', text: line }] }} readOnly mark={mark} end={end}
      onToggle={noop} onOpen={() => onHold?.()}
      attrs={{ ...attrs, 'data-task-id': undefined, 'aria-current': selected || undefined, onPointerDown: onHold ? (e) => holdForRow(e, undefined, () => onHold()) : undefined }} />
  )
}
