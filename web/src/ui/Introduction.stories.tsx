import type { Meta, StoryObj } from '@storybook/react-vite'

function Introduction() {
  return (
    <div className="max-w-2xl space-y-3 text-body text-default">
      <h1 className="text-h1 font-semibold">OpenTodo design system</h1>
      <p className="text-muted">
        Tokens, foundations and the shared building blocks in <code>web/src/ui</code>: icons, buttons, form controls, menus,
        the smart picker, surfaces and patterns. Every story is checked for accessibility and visual changes in light and dark.
      </p>
      <p>
        <strong>Guide</strong> says how to use them: the design system, the interface guide, the patterns and the design
        decisions. <strong>Proposals</strong> holds designs waiting for a choice: a new screen is drawn there before it is built.
      </p>
    </div>
  )
}

const meta: Meta = { title: 'Introduction' }
export default meta
export const Overview: StoryObj = { render: () => <Introduction /> }
