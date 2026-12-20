import type { Meta, StoryObj } from '@storybook/react-vite'
import { formatMinutes } from '../lib/duration'
import type { Task } from '../lib/types'
import { Icon } from '../ui'
import { PlanRow } from '../app/calendar/SectorGroups'

// OpenSpec change plan-list-sections (GitHub issue #3169): the Calendar's "Plan from a list",
// with a project chosen, keeps the project's sections and its order instead of one flat list.
// The maintainer chose A before this proposal: section headings as the Time sectors source
// already draws them (name, count, known estimates), rows in the project's order, a subtask
// right under its parent, one step in, still a row of its own to drag. A saved view keeps its
// own grouping the same way. "Now" is today's flat list, for comparison. Deleted when the
// change is archived.
const task = (id: string, title: string, estimate?: number): Task => ({ id, title, estimate_minutes: estimate ?? null } as Task)
const SECTIONS: { name: string; rows: { task: Task; depth?: number }[] }[] = [
  { name: 'Next', rows: [
    { task: task('t1', 'Get three quotes for the kitchen', 60) },
    { task: task('t2', 'Call the first fitter', 15), depth: 1 },
    { task: task('t3', 'Compare the quotes', 30), depth: 1 },
    { task: task('t4', 'Book the electrician', 10) },
  ] },
  { name: 'Backlog', rows: [
    { task: task('t5', 'Paint the fence along the garden path', 120) },
    { task: task('t6', 'Sand the boards', 90) },
    { task: task('t7', 'Buy primer') },
  ] },
]
const noActions = () => null

/** The planning list's frame: its title, the source picker and the hint, as PlanPanel draws them. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <aside aria-label="Plan" className="w-full max-w-[26rem] border-s border-default bg-surface">
      <div className="flex items-center gap-2 border-b border-default px-4 py-3">
        <h2 className="flex-1 text-body font-semibold text-strong">Plan</h2>
        <span className="inline-flex h-8 items-center gap-1 rounded-control border border-default px-2 text-meta text-default">
          <span className="h-2 w-2 rounded-full bg-accent" />Home renovation<Icon name="chevron-down" size="xs" />
        </span>
      </div>
      <div className="px-4 py-3">
        <p className="mb-2 px-2 text-meta text-muted">Drag a task onto a time, or focus one and press s.</p>
        {children}
      </div>
    </aside>
  )
}

function Sections() {
  return (
    <Frame>
      <div className="space-y-3">
        {SECTIONS.map((s) => {
          const minutes = s.rows.reduce((n, r) => n + (r.task.estimate_minutes ?? 0), 0)
          return (
            <section key={s.name} aria-label={s.name}>
              <h3 className="mb-0.5 flex items-baseline gap-2 px-2 text-meta font-semibold text-muted">
                <span>{s.name}</span>
                <span className="font-normal tabular-nums text-faint">{s.rows.length}{minutes ? ` · ${formatMinutes(minutes)}` : ''}</span>
              </h3>
              <ul className="space-y-0.5" aria-label={s.name}>
                {s.rows.map((r) => (
                  <li key={r.task.id} className={`flex min-w-0 ${r.depth ? 'ps-5' : ''}`}><PlanRow task={r.task} actions={noActions} /></li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </Frame>
  )
}

function Flat() {
  return (
    <Frame>
      <ul className="space-y-0.5" aria-label="Home renovation">
        {SECTIONS.flatMap((s) => s.rows).map((r) => <li key={r.task.id} className="flex min-w-0"><PlanRow task={r.task} actions={noActions} /></li>)}
      </ul>
    </Frame>
  )
}

const meta: Meta = { title: 'Proposals/plan-list-sections', tags: ['no-visual', '!autodocs'] }
export default meta
export const ASections: StoryObj = { name: 'A: Sections and order', render: () => <Sections /> }
export const Now: StoryObj = { name: 'Now: one flat list', render: () => <Flat /> }
