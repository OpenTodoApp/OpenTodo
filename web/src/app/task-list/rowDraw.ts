// What draws a task row in place of the app's own (OpenSpec change phone-all-screens,
// design D3): the phone UI gives its row, fed by the same props, so every screen that
// lists tasks with TaskRow shows the phone row while the phone screens are on. A board's
// card and the compact shape are not rows and are never handed over.
import { createContext, type ReactNode } from 'react'
import type { Project, Task } from '../../lib/types'
import type { TaskRowProps } from '../TaskRow'

export const TaskRowDrawContext = createContext<((props: TaskRowProps) => ReactNode) | null>(null)

export type { TaskRowProps }

/**
 * What heads the actions sheet of one task (OpenSpec change phone-delight, design D4): the phone
 * UI draws the task's facts as its row shows them; without it the sheet is headed by its count.
 */
export const RowPreviewContext = createContext<((task: Task) => ReactNode) | null>(null)

/**
 * The sheet that schedules one row from its menu (OpenSpec change phone-one-date-sheet, design
 * D1): the phone UI gives its date sheet, the one its swipe opens; without it the list sheet.
 */
export const ScheduleSheetDrawContext = createContext<((task: Task, onClose: () => void) => ReactNode) | null>(null)

/**
 * A task in one of the calendar's lists (Week's days, Month's chosen day, Plan's agenda;
 * OpenSpec change phone-calendar, design D1): what the list says of the task on that day.
 * The lists keep their own rows; the phone UI gives one drawing for the three.
 */
export interface CalendarRowProps {
  task: Task
  /** The day the row is listed under. */
  date: string
  today: string
  /** The row's time as the list writes it, or nothing for a task without one. */
  time?: string | null
  /** A span's place or range on this day ("Day 2 of 3"). */
  note?: string
  readOnly?: boolean
  project?: Project
}

/**
 * A list item that is not a task (the Trash's deleted tasks, projects and notes; OpenSpec
 * change rows-one-system, design D6): its mark in the check's place, its title, one line,
 * and a control at its end. The phone UI draws it as its row; without it the screen keeps its own.
 */
export interface ItemRowProps {
  id: string
  title: string
  line: string
  mark: ReactNode
  end: ReactNode
  /** The keyboard's cursor row. */
  selected: boolean
  /** A touch hold or a tap on the row: opens the row's menu. */
  onHold?: () => void
  attrs?: Record<`data-${string}`, string>
}

export const ItemRowDrawContext = createContext<((props: ItemRowProps) => ReactNode) | null>(null)

export const CalendarRowDrawContext = createContext<((props: CalendarRowProps) => ReactNode) | null>(null)
