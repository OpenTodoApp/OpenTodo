import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ButtonSize, ButtonVariant } from './Button'
import { CopyButton } from './CopyButton'

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'ghost']
const SIZES: ButtonSize[] = ['sm', 'md']

function Matrix() {
  return (
    <div className="space-y-4">
      {SIZES.map((size) => (
        <div key={size} className="flex flex-wrap items-center gap-3">
          {VARIANTS.map((v) => <CopyButton key={v} variant={v} size={size} icon="copy" text="https://todo.example.com/invite/oti_abc123">Copy link</CopyButton>)}
          <CopyButton size={size} text="OpenTodo 0.15.0 · signed">Copy diagnostics</CopyButton>
          <CopyButton size={size} icon="copy" text="x" disabled>Copy</CopyButton>
        </div>
      ))}
    </div>
  )
}

const meta: Meta = { title: 'UI/Copy button', component: CopyButton }
export default meta
/** Click one: it says "Copied" until its text changes. */
export const Variants: StoryObj = { render: () => <Matrix /> }
