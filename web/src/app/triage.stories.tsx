import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { createTask } from '../lib/ops'
import { TriageView } from './TriageView'
import { seedBase, seedInbox, withSeed } from './stories/fixtures'

// Core screen: Process the Inbox (inbox-triage), one unplaced task at a time with its
// placement choices in groups and its open subtasks (triage-decision-groups; OpenSpec
// change ux-audit-three-widths task 5.1; the inventory marks it weekly).
const meta: Meta = { title: 'Screens/Process the Inbox' }
export default meta

function Column({ children }: { children: ReactNode }) {
  return <div className="-m-4 h-[48rem] overflow-y-auto bg-canvas">{children}</div>
}

/** A task with notes and subtasks first; the rest of the Inbox waits behind it. */
export const TaskWithNotes: StoryObj = {
  ...withSeed(async () => {
    await seedBase()
    await createTask({ title: 'Plan the autumn trip', description: 'Three days, by train if possible. Ask Mara about the dates first.', priority: 3 })
    await createTask({ title: 'Return the library books' })
  }),
  render: () => <Column><TriageView /></Column>,
}

/** The last unplaced task. */
export const LastTask: StoryObj = {
  ...withSeed(async () => { await seedBase(); await createTask({ title: 'Reply to Mara about the workshop' }) }),
  render: () => <Column><TriageView /></Column>,
}

/** Inbox zero: nothing left to place. */
export const InboxZero: StoryObj = {
  ...withSeed(seedBase),
  render: () => <Column><TriageView /></Column>,
}

/** A full Inbox, as the audit's seed has it. */
export const FullInbox: StoryObj = {
  ...withSeed(seedInbox),
  render: () => <Column><TriageView /></Column>,
}

/** A task with open subtasks: the card lists the first five, then "and 2 more" (triage-decision-groups D3). */
export const WithSubtasks: StoryObj = {
  ...withSeed(async () => {
    await seedBase()
    const parent = await createTask({ title: 'Move to the new flat', description: 'Keys on the 1st. Mara helps on Saturday.' })
    for (const title of ['Book the van', 'Pack the kitchen', 'Change the address at the bank', 'Cancel the internet contract', 'Measure the bedroom', 'Order curtains', 'Give back the old keys']) {
      await createTask({ title, parent_id: parent })
    }
  }),
  render: () => <Column><TriageView /></Column>,
}
