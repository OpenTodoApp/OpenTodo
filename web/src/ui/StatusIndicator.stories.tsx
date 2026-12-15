import type { Meta, StoryObj } from '@storybook/react-vite'
import { StatusIndicator } from './StatusIndicator'

// Status dot (precision-settings, design-system "Status dot"): state as a dot and a
// word. The word carries the meaning; the dot is decoration.
const meta: Meta<typeof StatusIndicator> = { title: 'UI/Status indicator', component: StatusIndicator }
export default meta

/** One indicator for the Controls panel: change its tone and wording. The Tones story below is the baseline. */
export const Playground: StoryObj<typeof StatusIndicator> = {
  tags: ['no-visual'],
  args: { tone: 'success', children: 'Working' },
  argTypes: { tone: { control: 'select', options: ['success', 'warning', 'danger', 'busy', 'off'] } },
  render: (args) => <StatusIndicator {...args} />,
}

export const Tones: StoryObj = {
  render: () => (
    <div className="flex flex-wrap items-center gap-5">
      <StatusIndicator tone="success">Working</StatusIndicator>
      <StatusIndicator tone="warning">Paused after 3 failures</StatusIndicator>
      <StatusIndicator tone="danger">Failing</StatusIndicator>
      <StatusIndicator tone="busy">Backup in progress</StatusIndicator>
      <StatusIndicator tone="off">Off</StatusIndicator>
    </div>
  ),
}
