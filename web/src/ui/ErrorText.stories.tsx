import type { Meta, StoryObj } from '@storybook/react-vite'
import { ErrorText } from './ErrorText'
import { Field, Input } from './Field'

const meta: Meta = { title: 'UI/Error text', component: ErrorText }
export default meta

/** Under a control (meta), as a screen's own message (body), and inside a line of meta text. */
export const Sizes: StoryObj = {
  render: () => (
    <div className="grid max-w-md gap-4">
      <ErrorText>The name is at most 64 characters.</ErrorText>
      <ErrorText size="body">The link has expired. Ask for a new one.</ErrorText>
      <p className="text-meta text-muted">Last run 2 minutes ago · <ErrorText inline size="inherit">the server refused the change</ErrorText></p>
    </div>
  ),
}

/** Field renders its error with it, tied to the control. */
export const InAField: StoryObj = {
  render: () => <div className="max-w-md"><Field label="Email" error="Enter a valid email address."><Input type="email" defaultValue="sam@" /></Field></div>,
}
