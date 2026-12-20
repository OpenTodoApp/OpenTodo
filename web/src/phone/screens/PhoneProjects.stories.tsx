import type { Meta, StoryObj } from '@storybook/react-vite'
import { addDaysISO } from '../../lib/dates'
import { createProject, createTask, setTaskCompleted } from '../../lib/ops'
import { TODAY, withSeed } from '../../app/stories/fixtures'
import { PhoneChrome } from '../PhoneChrome'
import { PhoneFrame, StoryChrome, StoryScroller } from '../stories/frame'
import { noop } from '../stories/sample'
import { PhoneProjects } from './PhoneProjects'

// The Projects tab on a phone (calm-mobile, phone-ui "The Projects tab as cards"): outlined
// cards with their counts, segments in the project's colour and the next task, then the
// feature tiles and New project.
const meta: Meta = { title: 'Phone/Screens/Projects' }
export default meta

const screen = () => <PhoneFrame><StoryScroller chrome><PhoneChrome onMenu={noop}><PhoneProjects /></PhoneChrome></StoryScroller><StoryChrome current="" /></PhoneFrame>

async function project(name: string, color: string, done: string[], open: [string, number][]): Promise<void> {
  const id = await createProject({ name, color })
  for (const title of done) await setTaskCompleted(await createTask({ title, project_id: id }), true)
  for (const [title, days] of open) await createTask({ title, project_id: id, due: { date: addDaysISO(TODAY, days) } })
}

export const Screen: StoryObj = {
  name: 'Projects, three under way',
  ...withSeed(async () => {
    await project('Home renovation', 'orange', ['Get quotes', 'Pick tiles'], [['Book the kitchen fitters', 2], ['Paint the hallway', 9], ['Order the lights', 12]])
    await project('Work', 'blue', ['Draft the plan'], [['Plan the team offsite', 1], ['Review the budget', 4]])
    await project('Groceries', 'green', [], [['Milk and bread', 0]])
  }),
  render: screen,
}
