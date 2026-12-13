// The row's Schedule popover (OpenSpec change rows-v2, task-list-presentation
// "Revealed row actions"): the panel's When popover anchored to the row's Schedule
// button, as the inline edit bar's Date opens it, on Do on; its tabs reach Repeat and
// the rest without opening the task (row-schedule-when). Loaded on first use, so the
// When editor stays out of the list's first paint.
import { useState, type RefObject } from 'react'
import type { WhenSegmentId } from '../../lib/facets'
import type { Task } from '../../lib/types'
import WhenEditor from '../task-detail/WhenEditor'

export default function RowSchedule({ task, anchor, onClose }: { task: Task; anchor: RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const [segment, setSegment] = useState<WhenSegmentId>('due')
  return <WhenEditor task={task} readOnly={false} anchor={anchor} segment={segment} onSegment={setSegment} onClose={onClose} />
}
