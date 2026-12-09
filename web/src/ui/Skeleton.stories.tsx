import type { Meta, StoryObj } from '@storybook/react-vite'
import { Skeleton } from './Skeleton'

const meta: Meta<typeof Skeleton> = { title: 'UI/Skeleton', component: Skeleton }
export default meta

/** One skeleton for the Controls panel: change its shape and count. The stories below are the baselines. */
export const Playground: StoryObj<typeof Skeleton> = {
  tags: ['no-visual'],
  args: { shape: 'row', count: 3 },
  argTypes: { shape: { control: 'select', options: ['row', 'line', 'card'] } },
  render: (args) => <div className="max-w-xl"><Skeleton {...args} /></div>,
}

/** Task rows while a list waits for local data. */
export const Rows: StoryObj = { render: () => <div className="max-w-xl"><Skeleton shape="row" count={5} label="Loading tasks" /></div> }

/** Lines of text, for a panel's notes or a comment thread. */
export const Lines: StoryObj = { render: () => <div className="max-w-md"><Skeleton shape="line" count={4} /></div> }

/** Cards, for a settings page. */
export const Cards: StoryObj = { render: () => <div className="max-w-md"><Skeleton shape="card" count={2} /></div> }
