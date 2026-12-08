import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, IconButton, LinkButton, type ButtonSize, type ButtonVariant, type LinkButtonProps } from './Button'

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'ghost', 'danger']
const SIZES: ButtonSize[] = ['sm', 'md', 'lg']
const never = () => new Promise(() => {})

function Matrix() {
  return (
    <div className="space-y-4">
      {SIZES.map((size) => (
        <div key={size} className="flex flex-wrap items-center gap-3">
          {VARIANTS.map((v) => <Button key={v} variant={v} size={size}>{v[0].toUpperCase() + v.slice(1)}</Button>)}
          <Button variant="primary" size={size} icon="plus">With icon</Button>
          <IconButton icon="ellipsis" label="More actions" size={size} />
        </div>
      ))}
    </div>
  )
}

function States() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="primary" disabled>Disabled</Button>
      <Button variant="primary" busy>Saving</Button>
      <Button variant="secondary" onClick={never}>Click: stays busy</Button>
      <Button variant="secondary" iconEnd="chevron-down">Menu</Button>
      <IconButton icon="trash-2" label="Delete task" variant="danger" />
      <IconButton icon="x" label="Close" busy />
    </div>
  )
}

const meta: Meta<typeof Button> = { title: 'UI/Button', component: Button }
export default meta
export const Variants: StoryObj = { render: () => <Matrix /> }
export const StatesStory: StoryObj = { name: 'States', render: () => <States /> }

/** One button for the Controls panel: change the variant, size and disabled state. The matrix above is the baseline. */
export const Playground: StoryObj<typeof Button> = {
  tags: ['no-visual'],
  args: { variant: 'primary', size: 'md', children: 'Button', disabled: false },
  argTypes: {
    variant: { control: 'select', options: VARIANTS },
    size: { control: 'select', options: SIZES },
  },
  render: (args) => <Button {...args} />,
}

/** A link drawn as a button: the same variants and sizes, and it navigates. */
export const Links: StoryObj<LinkButtonProps> = {
  args: { variant: 'secondary', size: 'md', external: false, children: 'Back to my tasks', href: '#' },
  argTypes: { variant: { control: 'select', options: VARIANTS }, size: { control: 'select', options: SIZES } },
  render: (args) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3"><LinkButton {...args} /></div>
      <div className="flex flex-wrap items-center gap-3">
        {VARIANTS.map((v) => <LinkButton key={v} variant={v} href="#">{v[0].toUpperCase() + v.slice(1)}</LinkButton>)}
        <LinkButton variant="ghost" size="sm" icon="arrow-left" href="#">Back</LinkButton>
        <LinkButton size="sm" icon="download" href="#">Export</LinkButton>
        <LinkButton size="sm" external href="https://open-todo.app">Website</LinkButton>
        <LinkButton variant="ghost" size="sm" external icon="external-link" href="https://open-todo.app" aria-label="Open the website" />
      </div>
    </div>
  ),
}
