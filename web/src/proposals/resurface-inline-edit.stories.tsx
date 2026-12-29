import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, Card, IconButton } from '../ui'

function ScrollNote() {
  return (
    <div className="flex h-[calc(100dvh-2rem)] max-w-[42rem] flex-col">
      <h1 className="mb-5 shrink-0 text-h2 font-semibold text-strong">Weekly review</h1>
      <Card padding="none" className="flex min-h-0 flex-col">
        <div className="flex min-h-0 flex-col p-4 sm:p-6">
          <p className="mb-3 shrink-0 text-body text-muted">2 older notes to look at again.</p>
          <p className="shrink-0 text-meta text-muted">2 days ago</p>
          <div className="mt-2 flex shrink-0 items-center justify-between">
            <h2 className="text-h3 font-semibold text-strong">Weekend plans</h2>
            <IconButton icon="external-link" label="Open note" size="sm" />
          </div>
          <div tabIndex={0} role="region" aria-label="Notes" className="ui-scroller min-h-0 space-y-3 overflow-y-auto overscroll-contain text-prose">
            {Array.from({ length: 16 }, (_, i) => <p key={i}>Pick a walking route and make a reservation for dinner. Bring a bag for the market and check what is open.</p>)}
          </div>
          <div className="mt-6 flex shrink-0 gap-2">
            {['Keep', 'Make task', 'Shelve'].map((label) => <Button key={label} variant="secondary">{label}</Button>)}
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-between border-t border-default px-4 py-3 sm:px-6">
          <Button variant="ghost" icon="chevron-left">Back</Button>
          <Button variant="primary" iconEnd="chevron-right">Next: Look back</Button>
        </div>
      </Card>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/Resurface inline edit', tags: ['no-visual', '!autodocs'] }
export default meta
export const AScrollNote: StoryObj = { name: 'A: Scroll note, keep actions', render: () => <ScrollNote /> }
