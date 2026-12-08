// The phone UI around a screen (OpenSpec change phone-all-screens): while the phone
// screens are on, every page draws its header as the phone's (the bar with the menu
// button or Back, the page's controls and menu, then the title large), its group
// headings without the filled bar, and its task rows as the phone row. A screen written for the phone needs nothing more;
// a screen that is not yet keeps its own content under the phone header.
import { useCallback, type ReactNode } from 'react'
import { CalendarRowDrawContext, ItemRowDrawContext, RowPreviewContext, ScheduleSheetDrawContext, TaskRowDrawContext, type CalendarRowProps, type ItemRowProps, type TaskRowProps } from '../app/task-list/rowDraw'
import type { Task } from '../lib/types'
import { RowPreview } from './components/RowPreview'
import { GroupBarContext, PageHeaderDrawContext, type PageHeaderProps } from '../ui'
import { PhonePageHeader } from './components/PhonePageHeader'
import { PhoneCalendarRow } from './screens/PhoneCalendarRow'
import { PhoneTaskRow } from './screens/PhoneTaskRow'
import { PhoneItemRow } from './screens/PhoneItemRow'
import { TaskDateSheet } from './screens/TaskDateSheet'

const row = (p: TaskRowProps) => <PhoneTaskRow {...p} />
const calendarRow = (p: CalendarRowProps) => <PhoneCalendarRow key={p.task.id} {...p} />
const itemRow = (p: ItemRowProps) => <PhoneItemRow {...p} />
const preview = (task: Task) => <RowPreview task={task} />
// A row menu's Schedule… opens the sheet its swipe opens (phone-one-date-sheet D1).
const scheduleSheet = (task: Task, onClose: () => void) => <TaskDateSheet task={task} schedule onClose={onClose} />

export function PhoneChrome({ onMenu, children }: { onMenu: () => void; children: ReactNode }) {
  const header = useCallback((p: PageHeaderProps) => <PhonePageHeader {...p} onMenu={onMenu} />, [onMenu])
  return <PageHeaderDrawContext value={header}><GroupBarContext value={false}><TaskRowDrawContext value={row}><CalendarRowDrawContext value={calendarRow}><RowPreviewContext value={preview}><ItemRowDrawContext value={itemRow}><ScheduleSheetDrawContext value={scheduleSheet}>{children}</ScheduleSheetDrawContext></ItemRowDrawContext></RowPreviewContext></CalendarRowDrawContext></TaskRowDrawContext></GroupBarContext></PageHeaderDrawContext>
}
