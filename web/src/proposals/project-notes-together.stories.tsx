import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import type { NoteEntry } from '../lib/noteList'
import { NoteRow } from '../app/notes/NoteRow'
import { ProjectMark } from '../app/ProjectMark'
import { HEX, project } from '../app/stories/fixtures'
import { Button, Icon, IconButton, ListGroupHeader, PageHeader } from '../ui'

// OpenSpec change project-notes-together (a user's ask: "open the project and see tasks and
// notes on the same page"): the standalone notes of a project on its page, and the way back
// from Notes to the project's open tasks. One story per alternative; deleted when the change
// is archived.
const dinner = project({ id: 'p-dinner', name: 'Birthday dinner', color: HEX.orange })
const note: NoteEntry = {
  key: 'note:n1', id: 'n1', source: 'note', title: 'Topics for the evening', projectId: dinner.id, labels: [], updated: 0,
  text: '- the trip in May\n- who hosts next year\n- a toast for Anna',
}
const TASKS = ['Buy the present', 'Load the car']

function Frame({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[45rem] bg-canvas px-4 py-4">{children}</div>
}

function TaskRows() {
  return (
    <ul className="space-y-px">
      {TASKS.map((title) => (
        <li key={title} className="flex min-h-(--size-row) items-center gap-3 rounded-control px-2 py-2 hover:bg-sunken dark:hover:bg-raised">
          <span aria-hidden className="h-4.5 w-4.5 shrink-0 rounded-full border-[1.5px] border-strong" />
          <span className="user-text text-body text-default">{title}</span>
        </li>
      ))}
    </ul>
  )
}

function QuickAdd() {
  return <div className="mb-3 flex min-h-10 items-center gap-2 rounded-control border border-default px-3 text-body text-faint"><Icon name="plus" size="sm" />Add a task to Birthday dinner</div>
}

function ProjectPage({ meta, above, below }: { meta?: ReactNode; above?: ReactNode; below?: ReactNode }) {
  return (
    <Frame>
      <PageHeader title="Birthday dinner" leading={<ProjectMark project={dinner} />} meta={meta} />
      <QuickAdd />
      {above}
      <TaskRows />
      {below}
    </Frame>
  )
}

/** The note's row as Notes draws it, with Make task beside it. */
function NoteRowWithTask() {
  return (
    <ul className="space-y-px">
      <NoteRow entry={note} labels={[]} updated="2 h ago" onOpen={() => {}}
        menu={<IconButton icon="circle-check-big" label="Make task" size="sm" onClick={() => {}} />} />
    </ul>
  )
}

/** Notes narrowed to the project: one line back to its open tasks. */
function NotesSide() {
  return (
    <Frame>
      <PageHeader title="Notes" />
      <div className="mb-2 flex min-h-10 items-center gap-2 rounded-control border border-default px-3">
        <span className="inline-flex items-center gap-1 rounded-chip bg-selected px-2 py-0.5 text-meta text-default"><ProjectMark project={dinner} size="xs" />Birthday dinner</span>
      </div>
      <a href="#" className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-control px-2 text-meta text-muted hover:text-strong" onClick={(e) => e.preventDefault()}>
        <Icon name="circle-check-big" size="sm" />2 open tasks<Icon name="arrow-right" size="xs" />
      </a>
      <NoteRowWithTask />
    </Frame>
  )
}

/** A: a Notes group under the tasks, like a section; shown only when the project has notes. */
function Group() {
  return <ProjectPage below={<section className="mt-4" aria-label="Notes"><ListGroupHeader title="Notes" count={1} countLabel={(n) => `${n} notes`} actions={<Button variant="ghost" size="sm" icon="plus">New note</Button>} /><NoteRowWithTask /></section>} />
}

/** B: one folded line above the tasks, as Linked references; open, the same rows. */
function Folded() {
  const [open, setOpen] = useState(false)
  return (
    <ProjectPage above={(
      <div className="mb-2">
        <button type="button" className="flex min-h-9 items-center gap-1.5 px-1 text-meta text-muted hover:text-strong" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size="xs" />1 note
        </button>
        {open && <NoteRowWithTask />}
      </div>
    )} />
  )
}

/** C: only counts in the header's lead line; "1 note" opens Notes on the project. */
function Counts() {
  return <ProjectPage meta={<span>2 open tasks · <a href="#" className="text-accent underline-offset-2 hover:underline" onClick={(e) => e.preventDefault()}>1 note</a></span>} />
}

const meta: Meta = { title: 'Proposals/project-notes-together', tags: ['no-visual', '!autodocs'] }
export default meta
export const AGroup: StoryObj = { name: 'A: Notes group under the tasks', render: () => <Group /> }
export const BFolded: StoryObj = { name: 'B: One folded line above the tasks', render: () => <Folded /> }
export const CCounts: StoryObj = { name: 'C: Counts in the header', render: () => <Counts /> }
export const NotesBack: StoryObj = { name: 'All: Notes on a project, back to its tasks', render: () => <NotesSide /> }
