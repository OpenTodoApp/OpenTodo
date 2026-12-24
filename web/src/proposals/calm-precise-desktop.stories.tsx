import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Icon, Kbd, type IconName } from '../ui'

// Design proposal for OpenSpec change calm-precise-desktop (docs/design-system.md "Proposing a
// design"). The web and desktop layout the maintainer chose in the clickable prototype on
// 2026-12-24: "B · Precisa", made calm. One header on every page, one line per task with only
// the columns a list uses, quiet group headers, search in sight, reminders in the list's footer
// line, and tasks opened beside the list with their facts in a column. Drawn with the shared
// primitives and fixture data; deleted when the change is archived.

type Row = { id: string; title: string; extra?: string; label?: string; project?: [string, string]; est?: string; when?: string; late?: boolean; sub?: boolean }
type Group = { name: string; act?: string; rows: Row[] }
const HOME: [string, string] = ['Home renovation', '#D98A1A']
const WORK: [string, string] = ['Work', '#1C93B4']
const FOOD: [string, string] = ['Groceries', '#7A8194']

const TODAY: Group[] = [
  { name: 'Earlier', act: 'Move to today', rows: [
    { id: 'w', title: 'Water the plants', when: '22 Dec', late: true },
    { id: 'inv', title: 'Send the November invoice', project: WORK, est: '15m', when: 'Yesterday', late: true },
  ] },
  { name: 'Today', rows: [
    { id: 'q', title: 'Get three quotes for the kitchen', extra: '1 comment', project: HOME, est: '1h', when: '10:00' },
    { id: 'o', title: 'Plan the team offsite', extra: 'Client Acme', project: WORK, est: '1h 30m', when: '14:00' },
    { id: 'l', title: 'Reply to the landlord', est: '5m', when: '16:00' },
    { id: 'e', title: 'Pay the electricity bill', est: '10m', when: '16:00' },
    { id: 'i', title: 'Inbox task with a deliberately long title that has to wrap or truncate on a narrow screen', label: 'errand' },
    { id: 'p', title: 'Renew passport', label: 'errand', est: '30m' },
    { id: 'd', title: 'Call the dentist about the appointment' },
    { id: 'm', title: 'Oat milk, bread and coffee', label: 'errand', project: FOOD },
    { id: 'r', title: 'Read the offsite venue contract', label: 'deep-work', project: WORK, est: '45m' },
  ] },
]
const PROJECT: Group[] = [
  { name: 'Kitchen', rows: [
    { id: 'c1', title: 'Kitchen cabinets and the counter top', extra: '0/3' },
    { id: 'c2', title: 'Order the hinges from the shop', sub: true, when: 'Fri' },
    { id: 'c3', title: 'Measure every door twice', sub: true },
    { id: 'q', title: 'Get three quotes for the kitchen', extra: '1 comment', est: '1h', when: 'Today' },
    { id: 'k', title: 'Book the kitchen fitters', extra: 'waits for 1', when: 'Today' },
  ] },
  { name: 'Planning', rows: [
    { id: 'c', title: 'Pick paint colours', label: 'deep-work', est: '1h' },
    { id: 'b', title: 'Set the budget for the bathroom', est: '2h' },
    { id: 'f', title: 'Choose the floor for the hallway' },
  ] },
  { name: 'In progress', rows: [
    { id: 'pl', title: 'Call the plumber', extra: 'Bob', when: 'Mon' },
    { id: 'el', title: 'Electrician: move two sockets', when: '2 Jan' },
    { id: 'sk', title: 'Skip hire for the rubble', label: 'errand', when: '3 Jan' },
  ] },
]

function Check({ done, onToggle }: { done: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={done} aria-label="Complete"
      className={`flex size-4 shrink-0 items-center justify-center rounded-full border-[1.5px] ${done ? 'border-accent bg-accent text-on-accent' : 'border-strong'}`}>
      {done && <Icon name="check" size={10} />}
    </button>
  )
}

// The columns a list shows: a slot only when some row of the list has a value for it.
function columnsOf(groups: Group[], narrow: boolean) {
  const rows = groups.flatMap((g) => g.rows)
  return { label: !narrow && rows.some((r) => r.label), project: rows.some((r) => r.project), est: !narrow && rows.some((r) => r.est), when: rows.some((r) => r.when) }
}

function List({ groups, selected, onOpen, narrow = false }: { groups: Group[]; selected?: string; onOpen?: (id: string) => void; narrow?: boolean }) {
  const [done, setDone] = useState<Record<string, boolean>>({})
  const cols = columnsOf(groups, narrow)
  return (
    <div>
      <div className="flex h-10 items-center gap-3 border-b border-soft px-6 text-faint">
        <span className="flex w-4 justify-center text-accent"><Icon name="plus" size={14} /></span>
        <span className="flex-1">New task</span><Kbd k="N" />
      </div>
      {groups.map((g) => (
        <div key={g.name}>
          <div className="flex h-[38px] items-end gap-2 border-b border-soft px-6 pb-2 text-meta font-semibold text-muted">
            <span>{g.name}</span><span className="font-normal text-faint tabular-nums">{g.rows.filter((r) => !r.sub).length}</span>
            <span className="flex-1" />{g.act && <button type="button" className="font-medium text-accent">{g.act}</button>}
          </div>
          {g.rows.map((r) => (
            <div key={r.id} className={`flex h-10 items-center gap-3 border-b border-soft pe-6 ${r.sub ? 'ps-[52px]' : 'ps-6'} ${selected === r.id ? 'bg-selected-row' : ''}`}>
              <Check done={!!done[r.id]} onToggle={() => setDone({ ...done, [r.id]: !done[r.id] })} />
              <button type="button" onClick={() => onOpen?.(r.id)} title={r.title} className="flex min-w-0 flex-1 items-center gap-2 self-stretch text-start">
                <span className={`truncate ${done[r.id] ? 'text-faint line-through' : 'text-strong'}`}>{r.title}</span>
                {r.extra && <span className="shrink-0 text-meta text-faint">{r.extra}</span>}
              </button>
              {cols.label && <span className="w-24 shrink-0 text-end">{r.label && <span className="whitespace-nowrap rounded-full bg-raised px-2 py-0.5 text-meta text-muted">{r.label}</span>}</span>}
              {cols.project && <span className="flex w-36 shrink-0 items-center gap-1.5 truncate text-meta text-faint">{r.project && <><span className="size-[7px] shrink-0 rounded-[2px]" style={{ background: r.project[1] }} />{r.project[0]}</>}</span>}
              {cols.est && <span className="w-12 shrink-0 text-end text-meta text-faint tabular-nums">{r.est}</span>}
              {cols.when && <span className={`w-16 shrink-0 text-end text-meta tabular-nums ${r.late ? 'text-danger' : 'text-faint'}`}>{r.when}</span>}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

const NAV: { name: string; icon: IconName; count?: string }[] = [
  { name: 'Inbox', icon: 'inbox', count: '5' }, { name: 'Today', icon: 'sun', count: '11' }, { name: 'Upcoming', icon: 'calendar-days' },
  { name: 'Anytime', icon: 'layers' }, { name: 'Calendar', icon: 'calendar-range' },
]

function Sidebar({ current }: { current: string }) {
  return (
    <nav aria-label="Sidebar" className="flex w-[228px] shrink-0 flex-col gap-px px-3 py-3.5 text-[13.5px]">
      <div className="flex items-center gap-1 pb-2.5">
        <span className="flex h-[30px] flex-1 items-center gap-2.5 px-2 font-semibold text-strong"><span className="flex size-5 items-center justify-center rounded-md bg-accent-soft text-[10.5px] font-bold text-accent">P</span>Personal</span>
        <button type="button" aria-label="New task" className="flex size-[30px] items-center justify-center rounded-md text-muted"><Icon name="plus" size={16} /></button>
      </div>
      <button type="button" className="mb-3 flex h-8 items-center gap-2 rounded-lg border border-soft bg-surface px-2.5 text-faint"><Icon name="search" size={14} /><span className="flex-1 text-start">Search</span><Kbd k="⌘K" /></button>
      {NAV.map((n) => (
        <span key={n.name} className={`flex h-[30px] items-center gap-2.5 rounded-md px-2 ${current === n.name ? 'bg-selected-row font-semibold text-strong' : 'text-strong'}`}>
          <Icon name={n.icon} size={15} className="text-muted" /><span className="flex-1">{n.name}</span><span className="text-meta text-faint">{n.count}</span>
        </span>
      ))}
      <div className="px-2 pb-1 pt-4 text-meta text-faint">Projects</div>
      {[HOME, WORK, FOOD].map(([name, color]) => (
        <span key={name} className={`flex h-[30px] items-center gap-2.5 rounded-md px-2 ${current === name ? 'bg-selected-row font-semibold' : ''} text-strong`}>
          <span className="flex w-[15px] justify-center"><span className="size-2 rounded-[3px]" style={{ background: color }} /></span>{name}
        </span>
      ))}
      <span className="mt-3 flex h-[30px] items-center gap-2.5 px-2 text-muted"><Icon name="ellipsis" size={15} />More</span>
      <span className="mt-auto flex h-[30px] items-center gap-2.5 px-2 text-strong"><span className="flex size-[22px] items-center justify-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent">AL</span>Ada Lovelace</span>
    </nav>
  )
}

function Header({ title, lead, dot, children }: { title: string; lead: string; dot?: string; children?: ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-soft pe-3.5 ps-6">
      {dot && <span className="me-1 size-2.5 rounded-[3px]" style={{ background: dot }} />}
      <h1 className="text-[16px] font-semibold tracking-[-0.01em] text-strong">{title}</h1>
      <span className="ms-1.5 truncate text-meta text-faint">{lead}</span>
      <span className="flex-1" />
      {children}
      <button type="button" className="flex h-[30px] items-center gap-1.5 rounded-md px-2 text-meta text-muted"><Icon name="filter" size={14} />Filter</button>
      <button type="button" className="flex h-[30px] items-center gap-1.5 rounded-md px-2 text-meta text-muted"><Icon name="sliders-horizontal" size={14} />Display</button>
      <button type="button" aria-label="Page menu" className="flex size-[30px] items-center justify-center rounded-md text-muted"><Icon name="ellipsis" size={16} /></button>
    </header>
  )
}

function Footer({ reminder }: { reminder?: boolean }) {
  return reminder ? (
    <div className="flex h-10 shrink-0 items-center gap-2.5 border-t border-soft bg-accent-soft pe-3.5 ps-6 text-meta">
      <span className="size-[7px] rounded-full bg-accent" />
      <span className="flex-1 text-strong"><b className="font-semibold">Renew passport</b> <span className="text-muted">· reminder 13:00</span></span>
      <button type="button" className="flex items-center gap-1.5 px-2 text-strong">Done <Kbd k="D" /></button>
      <button type="button" className="flex items-center gap-1.5 px-2 text-muted">In 1 hour <Kbd k="H" /></button>
    </div>
  ) : (
    <div className="flex h-10 shrink-0 items-center border-t border-soft px-6 text-meta text-faint">Synced</div>
  )
}

function Frame({ current, children }: { current: string; children: ReactNode }) {
  return (
    <div className="flex h-[740px] w-[1240px] bg-canvas text-body">
      <Sidebar current={current} />
      <main className="my-2 me-2 flex min-w-0 flex-1 overflow-hidden rounded-xl border border-soft bg-surface">{children}</main>
    </div>
  )
}

function DesktopToday({ reminder = false }: { reminder?: boolean }) {
  return (
    <Frame current="Today">
      <section className="flex min-w-0 flex-1 flex-col">
        <Header title="Today" lead="Thu 24 Dec · 11 tasks · 5h 20m planned" />
        <div className="min-h-0 flex-1 overflow-y-auto"><List groups={TODAY} /></div>
        <Footer reminder={reminder} />
      </section>
    </Frame>
  )
}

function DesktopProject() {
  return (
    <Frame current="Home renovation">
      <section className="flex min-w-0 flex-1 flex-col">
        <Header title="Home renovation" lead="2 of 16 done · Ada and Bob" dot={HOME[1]}>
          <span className="me-1.5 flex rounded-lg bg-raised p-0.5 text-meta">
            <span className="rounded-md bg-surface px-2.5 py-1 text-strong">List</span><span className="px-2.5 py-1 text-muted">Board</span>
          </span>
        </Header>
        <div className="min-h-0 flex-1 overflow-y-auto"><List groups={PROJECT} /></div>
        <Footer />
      </section>
    </Frame>
  )
}

const FACTS: [string, string][] = [['Do', 'Today 10:00'], ['Reminder', '09:45'], ['Project', 'Home renovation'], ['Estimate', '1h']]

function DesktopTask() {
  const [open, setOpen] = useState<string | null>('q')
  return (
    <Frame current="Today">
      <section className="flex min-w-0 flex-1 flex-col">
        <Header title="Today" lead="Thu 24 Dec · 11 tasks · 5h 20m planned" />
        <div className="min-h-0 flex-1 overflow-y-auto"><List groups={TODAY} selected={open ?? undefined} onOpen={setOpen} narrow={!!open} /></div>
        <Footer />
      </section>
      {open && (
        <aside aria-label="Task" className="flex w-[500px] shrink-0 border-s border-soft">
          <div className="flex min-w-0 flex-1 flex-col px-5 py-4">
            <div className="mb-2.5 flex items-center gap-1.5 text-meta text-muted">
              <span className="size-[7px] rounded-[2px]" style={{ background: HOME[1] }} /><span className="flex-1">Home renovation</span>
              <button type="button" aria-label="Close" onClick={() => setOpen(null)} className="flex size-[30px] items-center justify-center rounded-md"><Icon name="x" size={14} /></button>
            </div>
            <div className="flex items-start gap-2.5"><span className="mt-1 size-[18px] shrink-0 rounded-full border-[1.5px] border-strong" /><h2 className="text-[19px] font-semibold leading-[26px] text-strong">Get three quotes for the kitchen</h2></div>
            <p className="ps-7 pt-2.5 text-prose text-faint">Ask for a breakdown of materials and labour. Three quotes before Friday.</p>
            <div className="pb-1 pt-5 text-meta font-semibold text-muted">Subtasks <span className="font-normal text-faint">0 of 2</span></div>
            {['Call Rossi & Figli', 'Email the kitchen shop'].map((s) => (
              <div key={s} className="flex h-[34px] items-center gap-2.5 border-b border-soft text-strong"><span className="size-3.5 rounded-full border-[1.5px] border-strong" />{s}</div>
            ))}
            <div className="py-2 text-faint">+ Add a subtask</div>
            <div className="mt-auto flex items-center border-t border-soft pt-2.5 text-meta text-muted"><span className="flex-1">Activity · 1 comment, 1 file</span><span className="font-medium text-accent">Comment</span></div>
          </div>
          <div className="flex w-44 shrink-0 flex-col gap-4 border-s border-soft bg-canvas px-3.5 pb-4 pt-[52px]">
            {FACTS.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1"><span className="text-hint text-faint">{k}</span><span className="text-strong">{v}</span></div>
            ))}
            <span className="font-medium text-accent">+ Add details</span>
          </div>
        </aside>
      )}
    </Frame>
  )
}

const meta: Meta = { title: 'Proposals/calm-precise-desktop', tags: ['no-visual', '!autodocs'], parameters: { layout: 'centered' } }
export default meta
export const TodayStory: StoryObj = { name: 'Desktop: Today', render: () => <DesktopToday /> }
export const ProjectStory: StoryObj = { name: 'Desktop: Project', render: () => <DesktopProject /> }
export const TaskStory: StoryObj = { name: 'Desktop: Task beside the list', render: () => <DesktopTask /> }
export const ReminderStory: StoryObj = { name: 'Desktop: Reminder line', render: () => <DesktopToday reminder /> }
