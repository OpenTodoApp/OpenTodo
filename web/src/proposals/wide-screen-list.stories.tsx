import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { storyUser, seedToday, withSeed } from '../app/stories/fixtures'
import { TaskListView } from '../app/TaskListView'

// Workbench proposal for GitHub issue 3260 (OpenSpec change `wide-screen-list`, to be
// opened with the choice): on a very wide window a task list spans the whole surface,
// so the eye travels from a title on the left to its date and project on the right.
// The frame below is a 2200 px wide window shown at 58 %, as on a 1440p monitor.
// Now: the list fills the surface (interface-guide "One inset surface").
// A · Reading column: past 100 rem of surface, the page keeps to 64 rem from the
// same left edge as every other page; the space on the right stays empty.
// B · Centred column: the same 64 rem column, centred in the surface, as Todoist does.
// Below 100 rem nothing changes in either, so laptops and 1080p screens look as now.
const meta: Meta = { title: 'Proposals/wide-screen-list', tags: ['no-visual', '!autodocs'] }
export default meta

const CAP = 'max-width: 64rem;'

function Wide({ variant, children }: { variant: 'now' | 'a' | 'b'; children: ReactNode }) {
  const rule = variant === 'now' ? '' : `[data-wide="${variant}"] [data-page-body] { ${CAP} ${variant === 'b' ? 'margin-left: auto !important; margin-right: auto !important;' : ''} }`
  return (
    <div className="-m-4 overflow-hidden bg-canvas" style={{ width: 2200 * 0.58, height: 1300 * 0.58 }}>
      {rule && <style>{rule}</style>}
      <div data-wide={variant} className="overflow-y-auto rounded-surface border border-hairline bg-surface" style={{ width: 2200, height: 1300, transform: 'scale(0.58)', transformOrigin: 'top left' }}>
        {children}
      </div>
    </div>
  )
}

const today = <TaskListView route={{ view: 'today' }} userId={storyUser.id} userRole={storyUser.role} />

export const Now: StoryObj = { ...withSeed(seedToday), name: 'Now: the whole surface', render: () => <Wide variant="now">{today}</Wide> }
export const A: StoryObj = { ...withSeed(seedToday), name: 'A · Reading column', render: () => <Wide variant="a">{today}</Wide> }
export const B: StoryObj = { ...withSeed(seedToday), name: 'B · Centred column', render: () => <Wide variant="b">{today}</Wide> }
