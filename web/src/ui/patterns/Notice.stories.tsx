import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../Button'
import { Notice } from './Notice'

const meta: Meta<typeof Notice> = { title: 'UI/Notice', component: Notice }
export default meta

/** One notice for the Controls panel: change its tone and edge. The stories below are the baseline. */
export const Playground: StoryObj<typeof Notice> = {
  tags: ['no-visual'],
  args: { tone: 'info', flush: false, children: 'You are offline. These settings need a connection to your server.' },
  argTypes: { tone: { control: 'select', options: ['info', 'success', 'warning', 'danger'] } },
  render: (args) => <div className="max-w-xl"><Notice {...args} /></div>,
}

/** Each tone, then a banner across the top of the app (flush). */
export const Tones: StoryObj = {
  render: () => (
    <div className="max-w-xl space-y-2">
      <Notice>You are offline. These settings need a connection to your server.</Notice>
      <Notice tone="success">Password changed. Your other sessions were signed out.</Notice>
      <Notice tone="warning">Only 2 recovery codes left. Generate a new set and store it safely.</Notice>
      <Notice tone="danger">Your current password is not correct.</Notice>
      <Notice tone="info" flush>A new version is ready.</Notice>
    </div>
  ),
}

/**
 * A notice with actions (issue 731): beside the text while the text keeps a readable
 * measure, under it in a narrow card such as the start guide's, never squeezing the text.
 */
export const WithActions: StoryObj = {
  render: () => {
    const notice = (
      <Notice action={<span className="flex flex-wrap gap-2"><Button size="sm" variant="primary">Open on the Loop home</Button><Button size="sm" variant="ghost">Keep my start view</Button></span>}>
        Open on the Loop home on this device? It shows what needs your attention today. Your other devices keep their own start view.
      </Notice>
    )
    return (
      <div className="space-y-4">
        <div className="max-w-2xl">{notice}</div>
        <div className="max-w-sm">{notice}</div>
      </div>
    )
  },
}
