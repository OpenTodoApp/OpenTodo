import type { Meta, StoryObj } from '@storybook/react-vite'
import { Checkbox } from './Switch'

const meta: Meta<typeof Checkbox> = { title: 'UI/Checkbox', component: Checkbox, tags: ['no-visual'] }
export default meta

/** One checkbox for the Controls panel. The baseline is Form controls. */
export const Playground: StoryObj<typeof Checkbox> = {
  args: { label: 'Include notes', description: 'Notes are added after the title.', indeterminate: false, disabled: false, defaultChecked: true },
  render: (args) => <Checkbox {...args} />,
}
