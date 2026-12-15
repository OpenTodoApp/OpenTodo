import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Switch, type SwitchProps } from './Switch'

const meta: Meta<typeof Switch> = { title: 'UI/Switch', component: Switch, tags: ['no-visual'] }
export default meta

function Live(args: SwitchProps) {
  const [on, setOn] = useState(args.checked)
  return <Switch {...args} checked={on} onChange={setOn} />
}

/** One switch for the Controls panel. The baseline is Form controls. */
export const Playground: StoryObj<typeof Switch> = {
  args: { label: 'Show completed tasks', description: 'Keeps ticked tasks in the list until tomorrow.', checked: true, disabled: false, hideLabel: false },
  render: (args) => <Live {...args} />,
}
