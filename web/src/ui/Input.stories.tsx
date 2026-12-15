import type { Meta, StoryObj } from '@storybook/react-vite'
import { Field, Input } from './Field'

const meta: Meta<typeof Input> = { title: 'UI/Input', component: Input, tags: ['no-visual'] }
export default meta

/** One input for the Controls panel, inside a Field. The baseline is Form controls. */
export const Playground: StoryObj<typeof Input> = {
  args: { placeholder: 'Task title', disabled: false, type: 'text' },
  argTypes: { type: { control: 'select', options: ['text', 'email', 'password', 'search', 'url'] } },
  render: (args) => <div className="max-w-sm"><Field label="Title"><Input {...args} /></Field></div>,
}
