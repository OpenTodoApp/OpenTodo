import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { MonthView } from '../MonthView'
import { seedCalendarClarity, seedCalendarEvents, seedCalendarSpans, seedCalendarWeek, seedCalendarYear, withSeed } from '../stories/fixtures'

// Core screen: Month (`/month`), timed and all-day tasks in a month grid (OpenSpec
// change ux-audit-three-widths task 5.5; weekly in the inventory). Day, Week and Plan
// are Screens/Calendar.
const meta: Meta = { title: 'Screens/Month', ...withSeed(seedCalendarWeek) }
export default meta

function Column({ children }: { children: ReactNode }) {
  return <div className="-m-4 h-[48rem] overflow-y-auto bg-canvas">{children}</div>
}

/** October 2026 from the frozen Wednesday; below 640 px each day's tasks are bars in their Colour by hue (phone-month-glance). */
export const October: StoryObj = {
  render: () => <Column><MonthView /></Column>,
}

/** Deadlines in the Month (calendar-clarity D1): Friday the 16th lists "Submit the grant" with the diamond; the 15th's "Pay the rent" carries it on its own row. */
export const Deadlines: StoryObj = {
  ...withSeed(seedCalendarClarity('project')),
  render: () => <Column><MonthView /></Column>,
}

/** Spans in the Month (multi-day-tasks D3, D8): bars across each week row, continued on the next; a mark per covered day below 640 px. */
export const Spans: StoryObj = {
  ...withSeed(seedCalendarSpans),
  render: () => <Column><MonthView /></Column>,
}

/** A subscribed calendar (calendar-events-all-views): events after the tasks in a cell, inside "+N more"; a ring and the day's list below 640 px. */
export const WithEvents: StoryObj = {
  ...withSeed(seedCalendarEvents()),
  render: () => <Column><MonthView /></Column>,
}

/** Three months on this device (year-view D1): October to December stacked with their names, the range as the title; one month below 640 px. */
export const ThreeMonths: StoryObj = {
  ...withSeed(seedCalendarYear(3)),
  render: () => <Column><MonthView /></Column>,
}
