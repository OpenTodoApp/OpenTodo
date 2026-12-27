import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Avatar, Button, Card, ComboboxPanel, Icon, IconButton, ListGroupHeader, SegmentedControl, SidebarGroup, SidebarItem } from '../ui'

// Design proposal for OpenSpec change people (docs/design-system.md "Proposing a design"):
// the people a person keeps, as a space of the sidebar beside Tasks, Notes, Habits and Goals.
// Three alternatives for a person's page: A, one column that starts with what is open; B, the
// same column with a Details panel beside it, as an open note has; C, the list of people beside
// the person, as an address book. "In a task" and "In a meeting" are the same in all three.
// Fixture data; deleted when the change is archived.

type Task = { id: string; title: string; meta?: string }
const WAITING: Task[] = [
  { id: 'w1', title: 'Boiler quote', meta: '3d' },
  { id: 'w2', title: 'Get the drill back', meta: '12d' },
]
const TALK: Task[] = [
  { id: 't1', title: 'Which tiles for the bathroom' },
  { id: 't2', title: 'Dates for the summer house' },
]
const MINE: Task[] = [{ id: 'm1', title: 'Send Marco the floor plan', meta: 'Fri' }]

type Fact = { label: string; value: string }
const FACTS: Fact[] = [
  { label: 'Phone', value: '+49 30 5550 142' },
  { label: 'Email', value: 'marco@example.org' },
  { label: 'Birthday', value: '9 November' },
  { label: 'Lives in', value: 'Berlin' },
]
const REMEMBER = ['Allergic to nuts', 'Daughter Anna started school this year']
const MOMENTS = [
  { day: '6 Oct', icon: 'coffee' as const, text: 'Coffee near the station. He is changing jobs in January.' },
  { day: '18 Sep', icon: 'messages-square' as const, text: 'Called about the boiler.' },
]
const PEOPLE = [
  { id: 'marco', name: 'Marco Bianchi', open: 5, note: 'Waiting on 2' },
  { id: 'ines', name: 'Inês Duarte', open: 1, note: 'To talk about 1' },
  { id: 'yusuf', name: 'Yusuf Kaya', open: 0, note: '' },
  { id: 'marta', name: 'Marta Nowak', open: 2, note: 'Waiting on 1' },
  { id: 'luca', name: 'Luca Ferri', open: 0, note: '' },
]

const none = () => undefined

function Sidebar() {
  return (
    <aside aria-label="Sidebar" className="hidden w-60 shrink-0 flex-col px-2 py-3 md:flex">
      <div className="mb-3 flex items-center gap-2 px-2 text-body font-medium text-strong"><Icon name="house" />Home</div>
      <SegmentedControl label="Space" labels="selected" value="people" onChange={none} className="mb-2 w-full"
        options={[{ id: 'tasks', label: 'Tasks', icon: 'list-checks' }, { id: 'notes', label: 'Notes', icon: 'notebook-pen' }, { id: 'habits', label: 'Habits', icon: 'leaf' }, { id: 'goals', label: 'Goals', icon: 'flag' }, { id: 'people', label: 'People', icon: 'users' }]} />
      <SidebarItem icon="users" label="All people" />
      <SidebarGroup title="Pinned">
        {PEOPLE.slice(0, 3).map((p) => <SidebarItem key={p.id} leading={<Avatar id={p.id} name={p.name} size="xs" />} label={p.name} count={p.open} countLabel={`${p.open} open`} active={p.id === 'marco'} />)}
      </SidebarGroup>
    </aside>
  )
}

/** The app around a page: the sidebar from 768 px, the content surface, and on a phone the bar with Back. */
function Frame({ children, back = 'People' }: { children: ReactNode; back?: string }) {
  return (
    <div className="flex min-h-[46rem] bg-canvas text-default">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col md:my-2 md:me-2 md:rounded-surface md:border md:border-soft md:bg-surface">
        <div className="flex h-12 items-center text-body text-muted md:hidden"><Icon name="chevron-left" size="md" />{back}</div>
        {children}
      </div>
    </div>
  )
}

function Head({ actions }: { actions?: ReactNode }) {
  return (
    <header className="flex min-h-10 items-center gap-3 pb-3 md:px-6 md:pt-3">
      <Avatar id="marco" name="Marco Bianchi" size="lg" />
      <h1 className="min-w-0 flex-1 truncate text-h3 text-strong">Marco Bianchi</h1>
      {actions}
      <IconButton icon="ellipsis" label="Person actions" size="sm" />
    </header>
  )
}

function Row({ task, done, onToggle }: { task: Task; done: boolean; onToggle: () => void }) {
  return (
    <li className="flex min-h-11 items-center gap-2 rounded-control px-2 hover:bg-hover md:min-h-9">
      <button type="button" aria-label={`Complete ${task.title}`} aria-pressed={done} onClick={onToggle} className="flex size-6 shrink-0 items-center justify-center">
        <span className={`flex size-4 items-center justify-center rounded-full border ${done ? 'border-accent bg-accent text-on-accent' : 'border-strong'}`}>{done && <Icon name="check" size={12} />}</span>
      </button>
      <span className={`min-w-0 flex-1 truncate text-body ${done ? 'text-faint line-through' : 'text-default'}`}>{task.title}</span>
      {task.meta && <span className="text-meta tabular-nums text-muted">{task.meta}</span>}
    </li>
  )
}

function Open() {
  const [done, setDone] = useState<Record<string, boolean>>({})
  const groups: [string, Task[]][] = [['Waiting on', WAITING], ['To talk about', TALK], ['To do', MINE]]
  return (
    <div className="space-y-4">
      {groups.map(([title, tasks]) => (
        <section key={title} aria-label={title}>
          <ListGroupHeader title={title} count={tasks.length} actions={<IconButton icon="plus" label={`Add to ${title}`} size="sm" />} />
          <ul>{tasks.map((x) => <Row key={x.id} task={x} done={!!done[x.id]} onToggle={() => setDone({ ...done, [x.id]: !done[x.id] })} />)}</ul>
        </section>
      ))}
    </div>
  )
}

function Facts() {
  return (
    <dl className="space-y-1">
      {FACTS.map((f) => (
        <div key={f.label} className="flex min-h-8 items-center gap-3 text-body">
          <dt className="w-20 shrink-0 text-meta text-muted">{f.label}</dt>
          <dd className="min-w-0 truncate text-default">{f.value}</dd>
        </div>
      ))}
    </dl>
  )
}

const Heading = ({ children }: { children: ReactNode }) => <h2 className="pb-1 text-meta font-semibold text-muted">{children}</h2>
const Remember = () => <ul className="space-y-1 text-body text-default">{REMEMBER.map((r) => <li key={r}>{r}</li>)}</ul>
const Moments = () => (
  <ol>
    {MOMENTS.map((m) => (
      <li key={m.day} className="flex gap-3 py-2 text-body">
        <span className="w-12 shrink-0 text-meta leading-6 tabular-nums text-muted">{m.day}</span>
        <Icon name={m.icon} className="mt-1 shrink-0 text-muted" /><span className="min-w-0 text-default">{m.text}</span>
      </li>
    ))}
  </ol>
)

function OneColumn() {
  return (
    <Frame>
      <div className="max-w-[45rem]">
        <Head actions={<Button size="sm" variant="secondary" icon="plus">Add</Button>} />
        <div className="space-y-6 md:px-6 md:pb-6">
          <Open />
          <section className="px-2"><Heading>About</Heading><Facts /></section>
          <section className="px-2"><Heading>To remember</Heading><Remember /></section>
          <section className="px-2"><Heading>Together</Heading><Moments /></section>
        </div>
      </div>
    </Frame>
  )
}

function WithDetails() {
  const [phone, setPhone] = useState<'open' | 'details'>('open')
  return (
    <Frame>
      <div className="flex flex-1">
        <div className="min-w-0 flex-1">
          <Head actions={<Button size="sm" variant="secondary" icon="plus">Add</Button>} />
          <SegmentedControl label="Show" value={phone} onChange={setPhone} className="mb-3 w-full md:hidden" options={[{ id: 'open', label: 'Open' }, { id: 'details', label: 'Details' }]} />
          <div className={`space-y-6 md:block md:px-6 md:pb-6 ${phone === 'open' ? '' : 'hidden'}`}>
            <Open />
            <section className="px-2"><Heading>Together</Heading><Moments /></section>
          </div>
        </div>
        <aside aria-label="Details" className={`w-full space-y-6 md:block md:w-72 md:shrink-0 md:border-s md:border-soft md:p-5 ${phone === 'details' ? '' : 'hidden'}`}>
          <section><Heading>About</Heading><Facts /></section>
          <section><Heading>To remember</Heading><Remember /></section>
        </aside>
      </div>
    </Frame>
  )
}

function PeopleList({ current }: { current?: string }) {
  return (
    <ul>
      {PEOPLE.map((p) => (
        <li key={p.id}>
          <button type="button" aria-current={p.id === current || undefined} className={`flex min-h-12 w-full items-center gap-3 rounded-control px-2 text-start ${p.id === current ? 'bg-selected-row' : 'hover:bg-hover'}`}>
            <Avatar id={p.id} name={p.name} size="md" />
            <span className="min-w-0 flex-1 truncate text-body text-strong">{p.name}</span>
            {p.note && <span className="shrink-0 text-meta text-muted">{p.note}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

function Beside() {
  return (
    <Frame back="Menu">
      <div className="flex flex-1">
        <div className="w-full md:w-80 md:shrink-0 md:border-e md:border-soft md:p-3">
          <div className="flex min-h-10 items-center justify-between px-2 pb-2"><h1 className="text-h3 text-strong">People</h1><IconButton icon="plus" label="New person" size="sm" /></div>
          <PeopleList current="marco" />
        </div>
        <div className="hidden min-w-0 flex-1 md:block">
          <Head />
          <div className="space-y-6 px-6 pb-6"><Open /><section className="px-2"><Heading>About</Heading><Facts /></section></div>
        </div>
      </div>
    </Frame>
  )
}

type Pick = { id: string; name: string; group: string }
const PICKS: Pick[] = [
  { id: 'ada', name: 'Ada (you)', group: 'Members' },
  { id: 'ben', name: 'Ben', group: 'Members' },
  ...PEOPLE.slice(0, 4).map((p) => ({ id: p.id, name: p.name, group: 'Not in the app' })),
]

function InTask() {
  return (
    <div className="max-w-[22rem]">
      <Card>
        <ComboboxPanel<Pick> label="Assignee" source={PICKS} getKey={(p) => p.id} getLabel={(p) => p.name} getGroup={(p) => p.group}
          selected={['marco']} onPick={none} onCreate={none} renderLeading={(p) => <Avatar id={p.id} name={p.name} size="xs" />} />
      </Card>
    </div>
  )
}

function InMeeting() {
  return (
    <div className="max-w-[24rem]">
      <Card>
        <h1 className="text-h3 text-strong">Site visit</h1>
        <p className="pb-4 text-meta text-muted">Thu 15 Oct, 10:00 to 11:00</p>
        <div className="flex items-center gap-2 pb-2 text-body font-medium text-strong"><Avatar id="marco" name="Marco Bianchi" size="sm" />Marco Bianchi</div>
        <Open />
      </Card>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/people', tags: ['no-visual', '!autodocs'] }
export default meta
export const AOneColumn: StoryObj = { name: 'A: One column', render: () => <OneColumn /> }
export const BDetailsBeside: StoryObj = { name: 'B: Details beside', render: () => <WithDetails /> }
export const CListBeside: StoryObj = { name: 'C: List beside', render: () => <Beside /> }
export const InATask: StoryObj = { name: 'In a task', render: () => <InTask /> }
export const InAMeeting: StoryObj = { name: 'In a meeting', render: () => <InMeeting /> }
