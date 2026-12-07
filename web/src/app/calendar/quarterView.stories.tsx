import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import QuarterView from '../QuarterView'
import { seedCalendarEvents, seedCalendarYear, withSeed } from '../stories/fixtures'

// Core screen: Quarter (`/quarter`, OpenSpec changes quarter-view-and-plan-spans and
// calendar-quarter-and-plan-polish), the three calendar months of the quarter in
// Month's shape with a mark per planned thing, three in a row filling the height on
// a wide screen and one per touch target below 640 px (the 375 px capture).
// The year's seeded tasks fall in Q4 2026 from the frozen Wednesday 14 October.
const meta: Meta = { title: 'Screens/Quarter', ...withSeed(seedCalendarYear()) }
export default meta

function Column({ children }: { children: ReactNode }) {
  return <div className="-m-4 h-[60rem] overflow-y-auto bg-canvas">{children}</div>
}

/** Q4 2026: the launch week in October, the weekly report, and the marks on every month. */
export const Quarter2026: StoryObj = {
  render: () => <Column><QuarterView /></Column>,
}

/** A subscribed calendar (calendar-events-all-views): a hollow ring on each day with events, apart from the task marks. */
export const WithEvents: StoryObj = {
  ...withSeed(seedCalendarEvents(seedCalendarYear())),
  render: () => <Column><QuarterView /></Column>,
}

/**
 * Titles where the cells are wide enough (calendar-quarter-and-plan-polish D2): the page as a
 * 1830 px window shows it, drawn at 70 % so it fits the capture; each mark is Month's chip
 * with its title.
 */
export const QuarterWithTitles: StoryObj = {
  render: () => <Column><div className="h-[calc(100%/0.7)] [zoom:0.7]"><QuarterView /></div></Column>,
}
