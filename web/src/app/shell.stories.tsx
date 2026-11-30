import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { useEffect } from 'react'
import { createSubtask } from '../lib/ops'
import { Shell } from './Shell'
import { openTask } from './signals'
import { forceMinimisedForStory } from './useScrollDirection'
import { seedInbox, seedTracking, seeded, storyUser, withSeed } from './stories/fixtures'
import { PendingUntil } from './stories/pendingUntil'

// Core screen: the shell (OpenSpec change ux-overhaul, task 8.7; app-shell "Three
// columns, three scrollers", "The panel slot has an address"). The real shell over
// a seeded Inbox: the sidebar, the content column and, when a task is open, the
// panel. Below 768 px the sidebar is a drawer, the page bar carries the title and
// the tab bar the destinations. The clock is frozen and nothing reaches the network.
const meta: Meta = { title: 'Screens/Shell' }
export default meta

const noop = () => {}

/**
 * The viewport the shell fills: the theme frame's padding is undone so the columns reach the edges.
 * Pending until the tab bar's counts show (a second after the seed, once its writes settle) or
 * the page has no tab bar, so a capture never lands before the Today count appears.
 */
function Viewport({ children }: { children: React.ReactNode }) {
  return <div className="-m-4 h-[49rem] overflow-hidden bg-canvas">{children}<PendingUntil selector="[data-tab-count], :root:not(:has([data-tab-bar]))" /></div>
}

/** The Inbox with eight tasks, one with subtasks and one deferred to Later; no task open. */
export const ListOnly: StoryObj = {
  ...withSeed(seedInbox),
  render: () => <Viewport><Shell user={storyUser} onLogout={noop} /></Viewport>,
}

/** A task of the same Inbox opened as its page (task-full-page): breadcrumb, 1 / n, content and facts. */
export const TaskPage: StoryObj = {
  ...withSeed(async () => {
    await seedInbox()
    // A pending "open this task" request: the list takes it when it mounts, selects the
    // row and opens the task as its page, remembering the list for 1 / n and Esc.
    openTask.set(seeded.inboxTask)
  }),
  render: () => <Viewport><Shell user={storyUser} onLogout={noop} /></Viewport>,
}

/** A subtask with a 250-character title as its page (GitHub issue 2134): the header stays one row, the title cut in the path. */
export const LongSubtaskPage: StoryObj = {
  ...withSeed(async () => {
    await seedInbox()
    const words = 'Collect the old passport, two photos, the signed form, the fee receipt, proof of address and the appointment letter, then check every page'
    openTask.set(await createSubtask(seeded.inboxTask, `${words}, ${words}`.slice(0, 250)))
  }),
  render: () => <Viewport><Shell user={storyUser} onLogout={noop} /></Viewport>,
}

/** An entry running for 1 h 5 min (time-tracking D6): the sidebar footer's indicator, the phone bar's pill below 768 px. */
export const Tracking: StoryObj = {
  ...withSeed(seedTracking),
  render: () => <Viewport><Shell user={storyUser} onLogout={noop} /></Viewport>,
}

/** The Inbox at the largest text size (text-size, #1414): the root at 150 %, as Settings → Appearance → Text size → Largest sets it. */
const largestSeed = withSeed(seedInbox)
export const LargestText: StoryObj = {
  ...largestSeed,
  decorators: [...(largestSeed.decorators as Decorator[]), (Story) => {
    useEffect(() => {
      document.documentElement.style.setProperty('--ot-text-scale', '1.5')
      return () => { document.documentElement.style.removeProperty('--ot-text-scale') }
    }, [])
    return <Story />
  }],
  render: () => <Viewport><Shell user={storyUser} onLogout={noop} /></Viewport>,
}

/** Below 768 px while the list scrolls down (phone-v2 D6): the tab bar as 40 px of icons, the add button slid out. */
const minimisedSeed = withSeed(async () => { await seedInbox(); forceMinimisedForStory(true) })
export const PhoneScrolling: StoryObj = {
  ...minimisedSeed,
  // The override ends with the story, so the next story shows the full bar.
  decorators: [...(minimisedSeed.decorators as Decorator[]), (Story) => { useEffect(() => () => forceMinimisedForStory(false), []); return <Story /> }],
  render: () => <Viewport><Shell user={storyUser} onLogout={noop} /></Viewport>,
}
