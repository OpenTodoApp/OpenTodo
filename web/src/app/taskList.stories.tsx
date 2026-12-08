import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { createProject, createSubtask, createTask } from '../lib/ops'
import { setTodayLimit } from '../lib/closedListPrefs'
import { setListDisplay } from '../lib/listDisplay'
import { HEX, seedBase, seeded, seedProjectWithSections, seedToday, storyUser, TODAY, TOMORROW, withSeed } from './stories/fixtures'
import { db } from '../lib/db'
import { setTaskOpen } from '../lib/userPrefs'
import { PANEL_WIDTH_KEY, SIDE_PANEL_CLOSED_KEY } from './panel'
import { PanelHost } from './PanelHost'
import { selectTask } from './signals'
import { TaskListView } from './TaskListView'

// Core screen: the grouped list (OpenSpec change ux-overhaul, task 8.7;
// task-list-presentation "Grouped lists", "Nothing between the header and the
// list", "Empty views"). The real list view over
// a seeded database with a frozen clock: Today with its Earlier and Today groups,
// Upcoming grouped by day, a project grouped by section, and an empty Today. Earlier
// (page-rhythm D5) open with three tasks and folded with eight, with its two actions.
const meta: Meta = { title: 'Screens/Task list' }
export default meta

/** The shell's content column: the header stays while the list scrolls. */
function Column({ children }: { children: ReactNode }) {
  return <div className="-m-4 h-[44rem] overflow-y-auto bg-canvas">{children}</div>
}

/** Today: two tasks from earlier days under Earlier, the day's tasks under Today, the evening task last. */
export const TodayGrouped: StoryObj = {
  ...withSeed(seedToday),
  render: () => <Column><TaskListView route={{ view: 'today' }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

async function seedTodayContext(rowLayout: 'line' | 'detailed' = 'line') {
  await seedBase()
  const parent = await createTask({ title: 'Prepare the release', project_id: seeded.work, due: { date: TODAY } })
  await createTask({ title: 'Check the build', project_id: seeded.work, parent_id: parent, due: { date: TODAY } })
  await createTask({ title: 'Write the release notes', project_id: seeded.work, parent_id: parent })
  await createTask({ title: 'Send the announcement', project_id: seeded.work, parent_id: parent, due: { date: TOMORROW } })
  await createTask({ title: 'Plan the weekend', project_id: seeded.home, due: { date: TODAY } })
  await setListDisplay({ kind: 'today' }, { subtasks: true, groupBy: 'project', rowLayout })
}

export const TodayContextualSubtasks: StoryObj = {
  ...withSeed(() => seedTodayContext()),
  render: () => <Column><TaskListView route={{ view: 'today' }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

export const TodayContextualSubtasksDetailed: StoryObj = {
  ...withSeed(() => seedTodayContext('detailed')),
  render: TodayContextualSubtasks.render,
}

/** Earlier tasks planned for the last days of the week before today. */
async function seedEarlier(n: number): Promise<void> {
  await seedBase()
  const titles = ['Send the invoice to Northwind', 'Book the dentist', 'Reply to the landlord', 'Return the library books', 'Fix the bike light', 'Order printer ink', 'Call the plumber', 'Update the budget sheet']
  for (let i = 0; i < n; i++) await createTask({ title: titles[i % titles.length], due: { date: `2026-10-${String(13 - (i % 5)).padStart(2, '0')}` }, project_id: i % 2 ? seeded.home : seeded.work })
  await createTask({ title: 'Write the release notes', due: { date: TODAY, time: '09:30' }, project_id: seeded.website })
  await createTask({ title: 'Water the plants', due: { date: TODAY }, project_id: seeded.home })
}

/** Earlier open (page-rhythm D5): three tasks, their dates in red, the label quiet, both actions visible. */
export const TodayEarlierOpen: StoryObj = {
  ...withSeed(() => seedEarlier(3)),
  render: () => <Column><TaskListView route={{ view: 'today' }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/** Earlier folded by default above five tasks: its label, "8" and both actions, no rows. */
export const TodayEarlierCollapsed: StoryObj = {
  ...withSeed(() => seedEarlier(8)),
  render: () => <Column><TaskListView route={{ view: 'today' }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/**
 * Today with a limit of three and a full day (today-waiting-time-sensitive): the folded
 * Waiting for a slot heading names the next task with a time today, and the waiting
 * tasks due today with a time or a deadline today are listed under it, soonest first,
 * each with Take a slot.
 */
export const TodayWaitingWithTimes: StoryObj = {
  ...withSeed(async () => {
    await seedToday()
    await createTask({ title: 'Send the form to the school', due: { date: TODAY, time: '16:00' } })
    await createTask({ title: 'File the expense report', deadline: TODAY })
    await setTodayLimit(3)
  }),
  render: () => <Column><TaskListView route={{ view: 'today' }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/** Upcoming: the coming days as groups, each with its date heading. */
export const UpcomingByDay: StoryObj = {
  ...withSeed(seedToday),
  render: () => <Column><TaskListView route={{ view: 'upcoming' }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/** A project in list layout: its sections as collapsible groups, a subtask tree inside one. */
export const ProjectBySection: StoryObj = {
  ...withSeed(() => seedProjectWithSections(false)),
  render: () => <Column><TaskListView route={{ view: 'project', id: seeded.website }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/**
 * A project whose parent was deferred to Later (subtasks-follow-later, GitHub issue #755):
 * its subtasks go with it, nested under it in the Later group, one keeping its own date.
 */
export const ProjectLaterWithSubtasks: StoryObj = {
  ...withSeed(async () => {
    await seedBase()
    const p = seeded.home
    await createTask({ title: 'Water the plants', project_id: p, due: { date: TODAY } })
    await createTask({ title: 'Fix the bike light', project_id: p })
    const fence = await createTask({ title: 'Paint the fence', project_id: p, start: '2026-10-24' })
    await createSubtask(fence, 'Buy paint')
    await createTask({ title: 'Book the sprayer', project_id: p, parent_id: fence, due: { date: TOMORROW } })
    await createSubtask(fence, 'Sand the boards')
  }),
  render: () => <Column><TaskListView route={{ view: 'project', id: seeded.home }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/**
 * A project with sub-projects (subprojects-above-tasks, GitHub issue 1981): the Sub-projects
 * group on top, its rows in a task row's columns, then the project's own tasks under a Tasks bar,
 * at the top level, a subtask indented under its parent.
 */
export const ProjectWithSubProjects: StoryObj = {
  ...withSeed(async () => {
    await seedBase()
    const p = seeded.work
    const hiring = await createProject({ name: 'Hiring', color: HEX.orange, parent_id: p })
    await createTask({ title: 'Post the job ad', project_id: hiring })
    await createTask({ title: 'Write the release notes', project_id: seeded.website })
    await createTask({ title: 'Send the invoice to Northwind', project_id: p, due: { date: TODAY }, priority: 1 })
    const offsite = await createTask({ title: 'Plan the team offsite', project_id: p })
    await createSubtask(offsite, 'Book the venue')
    await createTask({ title: 'Update the budget sheet', project_id: p })
  }),
  render: () => <Column><TaskListView route={{ view: 'project', id: seeded.work }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/**
 * A sub-project open in place (subproject-inline, GitHub issue 1665): Hiring's tasks under its
 * row, its own sub-project Interviews one step in and open too, then Work's own tasks.
 */
export const ProjectWithSubProjectsOpen: StoryObj = {
  ...withSeed(async () => {
    await seedBase()
    const p = seeded.work
    const hiring = await createProject({ name: 'Hiring', color: HEX.orange, parent_id: p })
    const interviews = await createProject({ name: 'Interviews', color: HEX.violet, parent_id: hiring })
    await createProject({ name: 'Offsite', color: HEX.teal, parent_id: p })
    await createTask({ title: 'Post the job ad', project_id: hiring, priority: 2 })
    const shortlist = await createTask({ title: 'Shortlist the candidates', project_id: hiring })
    await createSubtask(shortlist, 'Read the cover letters')
    await createTask({ title: 'Book the interview room', project_id: interviews, due: { date: TOMORROW } })
    await createTask({ title: 'Send the invoice to Northwind', project_id: p, due: { date: TODAY }, priority: 1 })
    await createTask({ title: 'Update the budget sheet', project_id: p })
    try { localStorage.setItem('opentodo.collapsed', JSON.stringify([`project:${hiring}:inline:open`, `project:${interviews}:inline:open`])) } catch { /* story only */ }
  }),
  render: () => <Column><TaskListView route={{ view: 'project', id: seeded.work }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/** A third-level project (project-ancestors-path, GitHub issue 2348): "Work › Hiring" before its name, each a step back up. */
export const ProjectThirdLevel: StoryObj = {
  ...withSeed(async () => {
    await seedBase()
    const hiring = await createProject({ name: 'Hiring', color: HEX.orange, parent_id: seeded.work })
    seeded.interviews = await createProject({ name: 'Interviews', color: HEX.violet, parent_id: hiring })
    await createTask({ title: 'Book the interview room', project_id: seeded.interviews, due: { date: TOMORROW } })
    await createTask({ title: 'Send the questions to the panel', project_id: seeded.interviews })
  }),
  render: () => <Column><TaskListView route={{ view: 'project', id: seeded.interviews }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/** Nothing due today: one sentence, Add a task and the Open Upcoming link. */
export const Empty: StoryObj = {
  ...withSeed(async () => {}),
  render: () => <Column><TaskListView route={{ view: 'today' }} userId={storyUser.id} userRole={storyUser.role} /></Column>,
}

/** The shell's content column with the panel slot beside it, for the Inbox's split (inbox-split). */
function Split({ children }: { children: ReactNode }) {
  return (
    <div className="-m-4 flex h-[44rem] bg-canvas">
      <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
      <PanelHost user={storyUser} />
    </div>
  )
}

const HOUR = 3_600_000

/** Four Inbox tasks from four sources (inbox-split D4): a page, this app, a calendar app and an email sent in through the API. */
async function seedInboxSources(select: boolean): Promise<void> {
  await seedBase()
  const now = Date.now()
  const desk = await createTask({ title: 'Look into a standing desk for the study', origin: { kind: 'url', url: 'https://www.example.org/desks', title: 'Standing desks' } })
  const dentist = await createTask({ title: 'Book the dentist for a check-up' })
  const birthday = await createTask({ title: "Ideas for Mia's birthday" })
  const attic = await createTask({ title: 'Re: offer for the attic insulation', origin: { kind: 'email', id: '<offer@example.org>' } })
  // Stories only: the creation times and creating devices other writers would have left.
  const stamp = async (id: string, ago: number, device?: string) => {
    const row = (await db.tasks.get(id))!
    await db.tasks.update(id, { created_at: now - ago, _clock: device ? { ...row._clock, created_at: { ts: now - ago, device } } : row._clock })
  }
  await stamp(desk, 2 * HOUR)
  await stamp(dentist, 5 * HOUR)
  await stamp(birthday, 26 * HOUR, 'caldav:ada-phone')
  await stamp(attic, 30 * HOUR, 'server')
  if (select) selectTask.set(dentist)
}

/**
 * The Inbox with nothing selected: the source lines and Process as the primary action (inbox-split D1 to D4). At the
 * workbench's 1280 px it stays one full-width list; "No task selected" stands beside it only from 1440 px (task-list-width D4).
 */
export const InboxSplitEmpty: StoryObj = {
  ...withSeed(() => seedInboxSources(false)),
  render: () => <Split><TaskListView route={{ view: 'inbox' }} userId={storyUser.id} userRole={storyUser.role} /></Split>,
}

/** The Inbox with a task selected: it shows beside the list, as the docked task (inbox-split D1). */
export const InboxSplitSelected: StoryObj = {
  ...withSeed(() => seedInboxSources(true)),
  render: () => <Split><TaskListView route={{ view: 'inbox' }} userId={storyUser.id} userRole={storyUser.role} /></Split>,
  // The selected task in the split differs after an in-place theme change.
  tags: ['reload-per-theme'],
}

/** "Open tasks: In a side panel" (task-side-panel D1, D4): the account's choice, and the panel open on this device. */
async function seedSidePanel(seed: () => Promise<void>, select: string | null): Promise<void> {
  await seed()
  try { localStorage.removeItem(SIDE_PANEL_CLOSED_KEY); localStorage.removeItem(PANEL_WIDTH_KEY) } catch { /* stories only */ }
  await setTaskOpen('panel')
  if (select) {
    const task = (await db.tasks.toArray()).find((tk) => tk.title === select)
    if (task) selectTask.set(task.id)
  }
}

/** Today with the side panel and nothing selected: "No task selected" with its Close (task-side-panel D8). */
export const TodaySidePanelEmpty: StoryObj = {
  ...withSeed(() => seedSidePanel(seedToday, null)),
  render: () => <Split><TaskListView route={{ view: 'today' }} userId={storyUser.id} userRole={storyUser.role} /></Split>,
}

/** A project with the side panel: the selected task beside the list, the rows dropping cells as the list narrows (task-side-panel D2). */
export const ProjectSidePanelSelected: StoryObj = {
  ...withSeed(() => seedSidePanel(() => seedProjectWithSections(false), 'Review the homepage copy')),
  render: () => <Split><TaskListView route={{ view: 'project', id: seeded.website }} userId={storyUser.id} userRole={storyUser.role} /></Split>,
  // The selected task in the side panel differs after an in-place theme change.
  tags: ['reload-per-theme'],
}
