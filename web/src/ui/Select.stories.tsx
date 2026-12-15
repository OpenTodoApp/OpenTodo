import type { Meta, StoryObj } from '@storybook/react-vite'
import { Field, Select } from './Field'

const meta: Meta<typeof Select> = { title: 'UI/Select', component: Select, tags: ['no-visual'] }
export default meta

/** One select for the Controls panel, inside a Field. The baseline is Form controls. */
export const Playground: StoryObj<typeof Select> = {
  args: { disabled: false, defaultValue: 'due' },
  render: (args) => (
    <div className="max-w-sm">
      <Field label="Sort by">
        <Select {...args}>
          <option value="due">Due date</option>
          <option value="priority">Priority</option>
          <option value="title">Title</option>
        </Select>
      </Field>
    </div>
  ),
}
