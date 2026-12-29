import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState } from 'react'
import { Badge, Dialog, Icon, IconButton, SegmentedControl } from '../../ui'
import type { FacetPart } from '../../lib/facets'
import { useAllTaskRows, useLabels, useProjects, useTask } from '../../lib/localData'
import { setDayParts } from '../../lib/dayParts'
import { createTask, updateTask } from '../../lib/ops'
import { seedInbox, seedTracking, seeded, TOMORROW, withSeed } from '../stories/fixtures'
import { Facets } from './Facets'
import { FacetLine } from './FacetLine'
import { TaskDetail } from './TaskDetail'
import { TimeTab } from './TimeTab'

// The task panel's anatomy (OpenSpec change task-panel-facets, web-app "Task panel
// layout"): sticky header, the facet lines with Add, the subtasks checklist, the
// attachments, then the notes in full (task-panel-notes-below, GitHub issue 444) and the timeline (task-panel-timeline). Static fixtures keep the stories independent of
// local data and of today's date; the workbench captures each in light and dark at
// 375 and 1280.
const meta: Meta = { title: 'Task/Panel' }
export default meta

const noop = () => {}
const label = (id: string, name: string, color: string) => ({ id, name, color, position: 0, created_at: 0, deleted_at: null, _clock: {} })

function Header({ title, done = false, readOnly = false, priority = 4 }: { title: string; done?: boolean; readOnly?: boolean; priority?: 1 | 2 | 3 | 4 }) {
  const ring = { 1: 'border-p1 bg-p1/55', 2: 'border-p2 bg-p2/25', 3: 'border-p3', 4: 'border-p4' }[priority]
  return (
    <div data-panel-header className="flex items-start gap-2 border-b border-default px-4 py-3">
      <span className="flex h-(--text-title--line-height) shrink-0 items-center">
        <button type="button" aria-label={done ? 'Reopen task' : 'Complete task'} aria-pressed={done} disabled={readOnly} className="touch-target inline-flex shrink-0 items-center justify-center rounded-full">
          <span className={`flex size-[18px] items-center justify-center rounded-full border-2 ${done ? 'bg-faint border-input text-on-accent' : ring}`}>{done && <Icon name="check" size="xs" />}</span>
        </button>
      </span>
      <input className={`min-w-0 flex-1 bg-transparent text-title font-semibold text-strong focus:outline-none ${done ? 'text-faint line-through' : ''}`} defaultValue={title} readOnly={readOnly} aria-label="Title" />
      <div className="-me-1.5 pointer-coarse:-me-3 flex h-(--text-title--line-height) shrink-0 items-center gap-1 self-start">
        <IconButton icon="clock" label="Start focus" size="sm" iconSize="md" />
        <IconButton icon="ellipsis" label="Task actions" size="sm" iconSize="md" />
        <IconButton icon="x" label="Close" size="sm" iconSize="md" />
      </div>
    </div>
  )
}

function Notes({ text, editing = false }: { text?: string | string[]; editing?: boolean }) {
  return (
    <div className="notes-host" data-notes-editing={editing || undefined}>
      <div className={`notes-editor ${text ? '' : 'is-empty'}`} data-placeholder="Add notes…" role="textbox" aria-label="Notes" aria-multiline="true" contentEditable={false}>
        {(Array.isArray(text) ? text : text ? [text] : []).map((line, i) => <p key={i}>{line}</p>)}
      </div>
    </div>
  )
}

function AddControl() {
  return (
    <div className="ps-7">
      <button type="button" aria-label="Add a property" aria-haspopup="menu" className="inline-flex min-h-8 items-center rounded-control px-1 text-muted">
        <span className="inline-flex items-center gap-1 text-meta"><Icon name="plus" size="xs" />Add</span>
      </button>
    </div>
  )
}

/** The facet lines of a fixture: Where, When, How and, when given, Who. */
function Lines({ where, when, how, who = [], readOnly = false }: { where: FacetPart[]; when: FacetPart[]; how: FacetPart[]; who?: FacetPart[]; readOnly?: boolean }) {
  return (
    <section aria-label="Properties" className="space-y-0.5" data-facets>
      <FacetLine facet="where" icon="folder" name="Where" parts={where} readOnly={readOnly} />
      <FacetLine facet="when" icon="calendar-days" name="When" parts={when} readOnly={readOnly} />
      <FacetLine facet="how" icon="flag" name="How" parts={how} readOnly={readOnly} />
      {who.length > 0 && <FacetLine facet="who" icon="users" name="Who" parts={who} readOnly={readOnly} />}
      {!readOnly && <AddControl />}
    </section>
  )
}

function Panel({ children, readOnly = false }: { children: React.ReactNode; readOnly?: boolean }) {
  return (
    <aside className="flex w-full max-w-md flex-col rounded-card border border-default bg-surface" style={{ minHeight: 520 }}>
      {children}
      {readOnly && <p role="note" className="border-b border-default bg-sunken px-4 py-2 text-meta text-muted">Read-only: you are a viewer of this shared project. You can still comment.</p>}
    </aside>
  )
}

/** The timeline's pinned bar and its first entry (task-panel-timeline D1, D3): "Activity", All and Comments with the count. */
function TabsArea({ count = 0 }: { count?: number }) {
  return (
    <section className="mt-auto border-t border-default px-4 pb-4 pt-1" aria-labelledby="story-timeline" data-timeline>
      <div className="sticky top-0 z-5 -mx-4 flex min-h-11 items-center gap-3 bg-surface px-4 py-1.5" data-timeline-bar>
        <h2 id="story-timeline" className="text-body font-semibold text-strong">Activity</h2>
        <SegmentedControl label="Show" value="all" onChange={noop} className="ms-auto"
          options={[{ id: 'all', label: 'All' }, { id: 'comments', label: 'Comments', count: count || undefined, name: count ? `Comments, ${count} comments` : 'Comments' }]} />
      </div>
      <ol className="space-y-4 pt-3" aria-label="Activity">
        <li className="flex items-start gap-3 text-meta" data-run="changes">
          <span className="size-6 shrink-0 rounded-full bg-sunken" aria-hidden="true" />
          <Icon name="plus" size="sm" className="mt-0.5 shrink-0 text-faint" />
          <span className="min-w-0 flex-1 text-default">You created the task</span>
          <span className="shrink-0 text-faint">2 days ago</span>
        </li>
      </ol>
    </section>
  )
}

/** A task with nothing but a title: Where (Inbox), When "Not scheduled", How the faint unset Priority (no priority) and Add. */
export const EmptyTask: StoryObj = {
  render: () => (
    <Panel>
      <Header title="Call the bank" />
      <div className="min-w-0 space-y-4 p-4">
        <Lines where={[{ id: 'project', text: 'Inbox' }]} when={[{ id: 'due', text: 'Not scheduled', empty: true }]} how={[{ id: 'priority', text: 'Priority', empty: true }]} />
        <section aria-label="Subtasks" className="flex items-center gap-2 px-1 text-faint">
          <Icon name="plus" size="xs" /><span className="text-body">Add a subtask</span>
        </section>
        <Notes />
      </div>
      <TabsArea />
    </Panel>
  ),
}

/** Every property set: four lines in the row's words, subtasks and an attachment. */
export const FullTask: StoryObj = {
  render: () => (
    <Panel>
      <Header title="Prepare the quarterly report" priority={2} />
      <div className="min-w-0 space-y-4 p-4">
        <Lines
          where={[{ id: 'project', text: 'Acme' }, { id: 'section', text: 'Doing', sep: 'chevron' }]}
          when={[{ id: 'due', text: 'Tomorrow 09:00', tone: 'soon' }, { id: 'repeat', text: 'every 3 months' }, { id: 'deadline', text: 'deadline Sat, Oct 24, 9 days' }, { id: 'when', text: 'since Wed, Oct 14' }, { id: 'reminders', text: '2 reminders' }]}
          how={[{ id: 'priority', text: 'P2' }, { id: 'estimate', text: '2h' }, { id: 'labels', text: 'finance, deck', labels: [label('l1', 'finance', 'var(--ot-hue-green-solid)'), label('l2', 'deck', 'var(--ot-hue-violet-solid)')] }]}
          who={[{ id: 'assignee', text: 'Ana' }, { id: 'blocked-by', text: 'waits for Collect the numbers' }]} />
        <section aria-label="Subtasks">
          {/* The quiet checklist (sidebar-brand-and-row-grid D7): the heading carries the weight, the rows are borderless 32 px lines. */}
          <div className="flex min-h-8 items-center gap-2 px-1 text-meta">
            <h3 className="flex items-baseline gap-2 font-medium text-default">Subtasks<span className="font-normal tabular-nums text-faint">1 of 3</span></h3>
            <span className="ms-auto h-1 w-16 overflow-hidden rounded-full bg-sunken" aria-hidden="true"><span className="block h-full w-1/3 rounded-full bg-accent" /></span>
          </div>
          <ul aria-label="Subtasks">
            {[['Collect the numbers', true], ['Draw the charts', false], ['Write the summary', false]].map(([t, done]) => (
              <li key={String(t)} className="flex min-h-8 items-center gap-2 rounded-control px-1">
                <span aria-hidden="true" className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${done ? 'border-input bg-faint text-on-accent' : 'border-input'}`}>{done && <Icon name="check" size={10} />}</span>
                <span className={`min-w-0 flex-1 truncate text-body ${done ? 'text-faint line-through' : 'text-default'}`}>{t}</span>
              </li>
            ))}
          </ul>
          <div className="flex min-h-8 items-center gap-2 px-1 text-faint"><span className="flex size-5 items-center justify-center"><Icon name="plus" size="xs" /></span><span className="text-body">Add a subtask</span></div>
        </section>
        <section aria-label="Attachments">
          <h3 className="mb-1 flex items-center gap-2 text-meta font-semibold text-muted"><Icon name="paperclip" className="text-faint" />Attachments<span className="font-normal text-faint">1</span></h3>
          <p className="flex items-center gap-2 text-body"><Badge hue="slate">PDF</Badge>Q2 numbers.pdf<span className="text-meta text-faint">212 KB</span></p>
        </section>
        <Notes text="Numbers from finance land on Monday; the deck needs the three charts and a one-page summary." />
      </div>
      <TabsArea count={4} />
    </Panel>
  ),
}

/** A viewer of a shared project: the lines read as text, nothing to edit, no Add. */
export const Viewer: StoryObj = {
  render: () => (
    <Panel readOnly>
      <Header title="Book the venue" readOnly priority={3} />
      <div className="min-w-0 space-y-4 p-4">
        <Lines readOnly where={[{ id: 'project', text: 'Team offsite' }]} when={[{ id: 'due', text: 'Tue, Oct 21', tone: 'later' }]} how={[{ id: 'priority', text: 'P3' }]} who={[{ id: 'assignee', text: 'Jo' }]} />
        <Notes text="Ask for the Thursday slot; the Friday one is already taken." />
      </div>
      <TabsArea count={2} />
    </Panel>
  ),
}

/** The notes while focused: the quiet line grows into a bordered editor. */
export const NotesEditing: StoryObj = {
  render: () => (
    <Panel>
      <Header title="Call the bank" />
      <div className="min-w-0 space-y-4 p-4">
        <Lines where={[{ id: 'project', text: 'Inbox' }]} when={[{ id: 'due', text: 'Not scheduled', empty: true }]} how={[{ id: 'priority', text: 'Priority', empty: true }]} />
        <Notes editing />
      </div>
    </Panel>
  ),
}

/** A forty-line note (GitHub issue 444): the facet lines stay at the top, the note follows in full, no Show all. */
export const LongNote: StoryObj = {
  render: () => (
    <Panel>
      <Header title="Plan the garden" />
      <div className="min-w-0 space-y-4 p-4">
        <Lines where={[{ id: 'project', text: 'Home' }]} when={[{ id: 'due', text: 'Sat, Oct 24', tone: 'later' }]} how={[{ id: 'priority', text: 'P3' }]} />
        <section aria-label="Subtasks">
          <h3 className="mb-1 flex items-center gap-2 text-meta font-semibold text-muted"><Icon name="list" className="text-faint" />Subtasks<span className="font-normal text-faint">0/2</span></h3>
          <ul className="space-y-0.5" aria-label="Subtasks">
            {['Buy the seeds', 'Turn the beds'].map((t) => (
              <li key={t} className="flex items-center gap-2 rounded-control px-1 py-1">
                <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-input" />
                <span className="min-w-0 flex-1 truncate text-body text-default">{t}</span>
              </li>
            ))}
          </ul>
        </section>
        <Notes text={Array.from({ length: 40 }, (_, i) => `Step ${i + 1}: water the beds along the north fence before noon.`)} />
      </div>
      <TabsArea />
    </Panel>
  ),
}

/** Origins in the panel (task-origin): the source is a part of the Where line, opened on click. */
export const WithOrigins: StoryObj = {
  render: () => (
    <Panel>
      <Header title="Fix the login timeout" priority={2} />
      <div className="min-w-0 space-y-4 p-4">
        <Lines where={[{ id: 'project', text: 'Web app' }, { id: 'origin', text: 'o/r#7' }]} when={[{ id: 'due', text: 'Not scheduled', empty: true }]} how={[{ id: 'priority', text: 'P2' }]} />
      </div>
      <TabsArea />
    </Panel>
  ),
}

/** The When popover, opened from the Do on part of a seeded task: one segment at a time, Clear and Done. */
function SeededWhen() {
  const task = useTask(seeded.inboxTask)
  const projects = useProjects()
  const labels = useLabels()
  // The When editor loads lazily (when-picker): the story stays pending until its control is on
  // screen, so the visual check never captures the moment before the chunk arrives.
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!task) return
    const id = requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[data-facet="when"] [data-part="due"]')?.click())
    const seen = new MutationObserver(() => { if (document.querySelector('[data-when-control]')) { setOpen(true); seen.disconnect() } })
    seen.observe(document.body, { childList: true, subtree: true })
    return () => { cancelAnimationFrame(id); seen.disconnect() }
  }, [task?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- open once the task is there
  if (!task) return null
  return (
    <Panel>
      <div className="p-4">
        <Facets task={task} readOnly={false} projects={projects} labelMap={new Map(labels.map((l) => [l.id, l]))} childCount={0} />
      </div>
      {!open && <span data-story-pending />}
    </Panel>
  )
}

export const WhenPopover: StoryObj = {
  ...withSeed(seedInbox),
  render: () => <SeededWhen />,
}

/**
 * The Do on segment of a task due tomorrow at 15:00 with day parts on (when-picker):
 * the five-way time of day row on Time, and the time line with "Floating" at its end.
 */
export const WhenPopoverWithTime: StoryObj = {
  ...withSeed(async () => {
    await seedInbox()
    await setDayParts(true)
    await updateTask(seeded.inboxTask, { due: { date: TOMORROW, time: '15:00' } })
  }),
  render: () => <SeededWhen />,
}

/** Time entries (time-tracking D5, a dialog since task-panel-timeline D4) of a task with two past entries, from the local data a seed writes. */
function SeededTimeTab() {
  const task = useTask(seeded.inboxTask)
  return task ? <Dialog title="Time entries" onClose={noop} placement="sheet" size="lg" data-task-dialog="time"><TimeTab task={task} readOnly={false} /></Dialog> : null
}

export const Time: StoryObj = {
  ...withSeed(seedTracking),
  render: () => <SeededTimeTab />,
}

/**
 * The real panel (`TaskDetail`) on seeded tasks, so the visual check sees its header as it ships:
 * the checkbox, the title's first line and the actions on one line in the middle of the header,
 * Close's icon box on the padding's edge, for a short title, a title over two lines and a subtask
 * under its path.
 */
function SeededPanel({ pick }: { pick: 'task' | 'long' | 'subtask' }) {
  const projects = useProjects()
  const labels = useLabels()
  const child = useAllTaskRows().find((row) => row.parent_id)
  const id = pick === 'subtask' ? child?.id : pick === 'long' ? seeded.longTitle : seeded.inboxTask
  if (!id) return null
  return (
    <div className="-m-4 flex h-[30rem] w-full max-w-[26rem] flex-col border-e border-default">
      <TaskDetail variant="dialog" taskId={id} projects={projects} labelMap={new Map(labels.map((l) => [l.id, l]))} onClose={noop} />
    </div>
  )
}

export const RealHeader: StoryObj = {
  ...withSeed(seedInbox),
  render: () => <SeededPanel pick="task" />,
}

export const RealHeaderLongTitle: StoryObj = {
  ...withSeed(async () => {
    await seedInbox()
    seeded.longTitle = await createTask({ title: 'Email the cutting board company about the warped board and the replacement' })
  }),
  render: () => <SeededPanel pick="long" />,
}

export const RealHeaderSubtask: StoryObj = {
  ...withSeed(seedInbox),
  render: () => <SeededPanel pick="subtask" />,
}
