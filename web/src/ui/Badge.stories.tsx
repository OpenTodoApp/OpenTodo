import type { Meta, StoryObj } from '@storybook/react-vite'
import { Badge } from './Card'
import { HUES } from './tokens/palette'

const meta: Meta<typeof Badge> = { title: 'UI/Badge', component: Badge }
export default meta

/** One badge for the Controls panel: change its hue, look and tooltip. The stories below are the baseline. */
export const Playground: StoryObj<typeof Badge> = {
  tags: ['no-visual'],
  args: { children: 'errands', hue: 'blue', look: 'soft' },
  argTypes: { hue: { control: 'select', options: HUES.map((h) => h.name) }, look: { control: 'select', options: ['soft', 'solid'] } },
  render: (args) => <Badge {...args} />,
}

export const Hues: StoryObj = {
  render: () => (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">{HUES.map((h) => <Badge key={h.name} hue={h.name}>{h.name}</Badge>)}</div>
      <div className="flex flex-wrap gap-2">
        {HUES.slice(0, 6).map((h) => <Badge key={h.name} hue={h.name} look="solid">{h.name}</Badge>)}
        <Badge color="#a0522d">stored #a0522d</Badge>
      </div>
    </div>
  ),
}
