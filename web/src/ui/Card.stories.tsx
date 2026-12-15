import type { Meta, StoryObj } from '@storybook/react-vite'
import { Card } from './Card'

const meta: Meta<typeof Card> = { title: 'UI/Card', component: Card }
export default meta

export const Default: StoryObj<typeof Card> = {
  args: { padding: 'md' },
  argTypes: { padding: { control: 'select', options: ['md', 'none'] } },
  render: (args) => (
    <Card {...args} className="max-w-md">
      <h3 className="text-h3 font-semibold">Kitchen renovation</h3>
      <p className="text-body text-muted">12 open tasks · due in June</p>
    </Card>
  ),
}
