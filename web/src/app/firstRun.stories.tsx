import type { Meta, StoryObj } from '@storybook/react-vite'
import { FirstDaySheet } from './FirstRun'
import { Setup, type SetupStep } from './Setup'
import { createSampleTasks } from '../lib/sampleTasks'
import { storeWorkspaces } from '../lib/workspaces'
import { seedInbox, storyUser, withSeed } from './stories/fixtures'
import { TaskListView } from './TaskListView'

// Core screen: the first-run setup (OpenSpec change full-page-setup; first-run "Full-page
// setup"): a full page on the dark stage, one step at a time, at 375 px and 1280 px. The
// first-day checklist (moments-and-onboarding D5) is a sheet over the Inbox.
const meta: Meta = {
  title: 'Screens/Setup',
  // A new account's workspace: the core only, every switchable feature off (simple-core).
  ...withSeed(async () => {
    await seedInbox()
    await storeWorkspaces([{ id: 'ws-personal', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: storyUser.id,
      features: { notes: false, habits: false, routines: false, focus: false, reviews: false, 'time-tracking': false, locations: false },
      members: [{ userId: storyUser.id, name: storyUser.name, role: 'owner' }], groups: [] }])
  }),
}
export default meta

const noop = () => {}
const at = (step: SetupStep): StoryObj => ({ render: () => <div className="h-[50rem]"><Setup fresh sampleOffer onClose={noop} initialStep={step} /></div> })

/** Welcome: the name, three plain sentences, Let's set it up. */
export const Welcome = at('welcome')
/** How do you work? The method in one sentence, then three large cards; Simple lists preselected. */
export const HowYouWork: StoryObj = { ...at('work'), name: 'How do you work' }
/** What is it for? Four starts, each naming the features it turns on; Personal life preselected. */
export const WhatIsItFor: StoryObj = { ...at('preset'), name: 'What is it for' }
/** Turn on what you need: the workspace's switches, preselected by the start. */
export const TurnOn: StoryObj = { ...at('features'), name: 'Turn on what you need' }
/** It's all set: what was chosen, the support links, Open OpenTodo. */
export const AllSet: StoryObj = { ...at('done'), name: 'It’s all set' }

/** "Your first day" (moments-and-onboarding D5): three steps read from the seeded data, over the Inbox. */
export const YourFirstDay: StoryObj = {
  name: 'Your first day',
  render: () => (
    <>
      <div className="-m-4 h-[44rem] overflow-y-auto bg-canvas"><TaskListView route={{ view: 'inbox' }} userId={storyUser.id} userRole={storyUser.role} /></div>
      <FirstDaySheet onClose={noop} />
    </>
  ),
}

/** The Inbox after "Start with three sample tasks": rows marked Sample, the Inbox menu to remove them (moments-and-onboarding D2-D4). */
export const SampleTasks: StoryObj = {
  name: 'Sample tasks',
  ...withSeed(async () => { await seedInbox(); await createSampleTasks() }),
  render: () => <div className="-m-4 h-[44rem] overflow-y-auto bg-canvas"><TaskListView route={{ view: 'inbox' }} userId={storyUser.id} userRole={storyUser.role} /></div>,
}
