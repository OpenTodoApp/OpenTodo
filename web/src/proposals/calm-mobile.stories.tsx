import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../ui'

// Design proposal for OpenSpec change calm-mobile (docs/design-system.md "Proposing a design").
// The phone and tablet chosen in the clickable prototype ("Calma", light finish "Luce",
// dark finish "Notte"): four tabs as icons in a floating pill, one quiet line under each
// task, optional features behind the Projects tab, the rest of a task's details behind
// "Add detail", and on a tablet an icon rail with the task in a floating panel.
// Drawn with the shared primitives and fixture data; deleted when the change is archived.

type Project = { id: string; name: string; color: string; open: number; done: number; next: string }
const PROJECTS: Project[] = [
  { id: 'home', name: 'Home renovation', color: '#D98A1A', open: 5, done: 2, next: 'Get three quotes for the kitchen' },
  { id: 'work', name: 'Work', color: '#1C93B4', open: 3, done: 5, next: 'Plan the team offsite' },
  { id: 'me', name: 'Personal', color: '#8B5CF6', open: 3, done: 1, next: 'Renew passport' },
  { id: 'food', name: 'Groceries', color: '#22A55B', open: 1, done: 3, next: 'Oat milk and coffee' },
]
const P = Object.fromEntries(PROJECTS.map((p) => [p.id, p]))
type Row = { id: string; title: string; project?: string; time?: string; late?: boolean; event?: string }
const TODAY: Row[] = [
  { id: 'std', title: 'Standup', time: '09:30', event: '#1C93B4' },
  { id: 'b', title: 'Get three quotes for the kitchen', project: 'home', time: '10:00' },
  { id: 'den', title: 'Dentist', time: '11:00', event: '#E0497A' },
  { id: 'c', title: 'Plan the team offsite', project: 'work', time: '14:00' },
  { id: 'd', title: 'Call the plumber', project: 'home' },
]
const OVERDUE: Row[] = [{ id: 'a', title: 'Renew passport', project: 'me', time: 'Yesterday', late: true }]
const WEEK: { day: string; num: number; rows: Row[] }[] = [
  { day: 'Thu', num: 17, rows: [{ id: 'l', title: 'Oat milk and coffee', project: 'food' }, { id: 'm', title: 'Team retro', project: 'work', time: '16:30' }] },
  { day: 'Fri', num: 18, rows: [{ id: 'k', title: 'Order the hinges', project: 'home' }] },
  { day: 'Sat', num: 19, rows: [] },
  { day: 'Sun', num: 20, rows: [] },
  { day: 'Mon', num: 21, rows: [{ id: 'n', title: 'Pay the rent', project: 'me' }] },
  { day: 'Tue', num: 22, rows: [{ id: 'o', title: 'Send the offsite agenda', project: 'work', time: '09:00' }] },
  { day: 'Wed', num: 23, rows: [] },
]
const DETAILS: { group: string; items: { k: string; v: string; icon: IconName }[] }[] = [
  { group: 'Schedule', items: [{ k: 'Start', v: 'Tomorrow', icon: 'arrow-right' }, { k: 'Deadline', v: 'Fri 18', icon: 'hourglass' }, { k: 'Repeat', v: 'Every week', icon: 'repeat' }] },
  { group: 'Details', items: [{ k: 'Priority', v: 'High', icon: 'flag' }, { k: 'Labels', v: 'Outdoors', icon: 'tag' }, { k: 'Assignee', v: 'Marco', icon: 'user-round' }, { k: 'Estimate', v: '2 hours', icon: 'clock' }, { k: 'Location', v: 'Home', icon: 'map-pin' }, { k: 'Blocked by', v: 'Buy primer', icon: 'lock' }, { k: 'Parent task', v: 'Garden', icon: 'corner-down-right' }, { k: 'File', v: 'fence.jpg', icon: 'paperclip' }] },
]

function useDone() {
  const [done, setDone] = useState<Record<string, boolean>>({})
  return [done, (id: string) => setDone({ ...done, [id]: !done[id] })] as const
}

function Check({ done, onToggle, size = 22 }: { done: boolean; onToggle: () => void; size?: number }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={done} aria-label="Complete"
      className={`flex shrink-0 items-center justify-center rounded-full border-[1.6px] transition-colors ${done ? 'border-accent bg-accent text-on-accent' : 'border-strong'}`}
      style={{ width: size, height: size }}>
      {done && <Icon name="check" size={13} />}
    </button>
  )
}

function TaskRow({ row, done, onToggle, showProject = true, selected, onOpen }: { row: Row; done: boolean; onToggle: () => void; showProject?: boolean; selected?: boolean; onOpen?: () => void }) {
  const p = row.project ? P[row.project] : null
  return (
    <div className={`flex items-start gap-3.5 rounded-control px-4 ${selected ? 'bg-selected-row' : ''}`}>
      <span className="pt-3.5">
        {row.event ? <span className="mx-[9px] block h-[34px] w-[3px] rounded-full" style={{ background: row.event }} /> : <Check done={done} onToggle={onToggle} />}
      </span>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 justify-between gap-3 border-b border-soft py-3 text-start">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={`text-[17px] leading-[23px] ${done ? 'text-faint' : 'text-strong'}`}>{row.title}</span>
          {(row.event || (showProject && p)) && (
            <span className="flex items-center gap-1.5 text-meta text-muted">
              <span className="size-1.5 rounded-[2px]" style={{ background: row.event ?? p?.color }} />{row.event ? 'Calendar' : p?.name}
            </span>
          )}
        </span>
        {row.time && <span className={`whitespace-nowrap text-[15px] tabular-nums ${row.late ? 'text-danger' : 'text-faint'}`}>{row.time}</span>}
      </button>
    </div>
  )
}

function Phone({ children, tab, sheet }: { children: ReactNode; tab?: string; sheet?: ReactNode }) {
  return (
    <div className="relative h-[760px] w-[390px] overflow-hidden rounded-[44px] border border-soft bg-canvas text-default">
      <div className="absolute inset-0 overflow-y-auto pb-32">{children}</div>
      {tab && <TabBar tab={tab} />}
      {sheet && (
        <>
          <div className="absolute inset-0 bg-scrim" />
          <div className="absolute inset-x-2 bottom-2 rounded-[32px] bg-raised px-5 pb-6 pt-2.5 shadow-lg">
            <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-sunken" />
            {sheet}
          </div>
        </>
      )}
    </div>
  )
}

const TABS: [string, string, IconName][] = [['today', 'Today', 'sun'], ['upcoming', 'Upcoming', 'calendar-check'], ['inbox', 'Inbox', 'inbox'], ['projects', 'Projects', 'folder']]
function TabBar({ tab }: { tab: string }) {
  return (
    <div className="absolute inset-x-4 bottom-5 flex items-center gap-3">
      <nav aria-label="Tabs" className="flex h-16 flex-1 items-center gap-1 rounded-full bg-sunken/90 p-2 shadow-md backdrop-blur">
        {TABS.map(([id, label, icon]) => (
          <span key={id} aria-current={id === tab ? 'page' : undefined}
            className={`relative flex h-12 flex-1 items-center justify-center rounded-full ${id === tab ? 'bg-raised text-accent shadow-sm' : 'text-muted'}`}>
            <Icon name={icon} size="md" /><span className="sr-only">{label}</span>
            {id === 'inbox' && id !== tab && <span className="absolute end-[22%] top-1.5 flex size-4 items-center justify-center rounded-full bg-[var(--text-color-strong)] text-[10px] font-bold text-canvas">3</span>}
          </span>
        ))}
      </nav>
      <button type="button" aria-label="New task" className="flex size-16 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg"><Icon name="plus" size="lg" /></button>
    </div>
  )
}

function Header({ back, bell, eyebrow, title }: { back?: string; bell?: boolean; eyebrow?: string; title?: string }) {
  return (
    <>
      <div className="flex h-12 items-center gap-2 px-2.5 pt-1">
        {back ? <span className="flex items-center gap-0.5 pe-2 text-[16px] text-muted"><Icon name="chevron-left" size="md" />{back}</span>
          : <span className="flex size-10 items-center justify-center rounded-full bg-surface text-muted"><Icon name="search" size={18} /></span>}
        <span className="flex-1" />
        {bell && <span className="relative flex size-10 items-center justify-center rounded-full bg-surface text-muted"><Icon name="bell" size={18} /><span className="absolute end-2.5 top-2 size-2 rounded-full bg-accent" /></span>}
        <span className="flex size-10 items-center justify-center rounded-full bg-surface text-muted"><Icon name="ellipsis" size={18} /></span>
      </div>
      {(eyebrow || title) && (
        <div className="px-6 pb-3 pt-4">
          {eyebrow && <div className="text-[13px] font-semibold uppercase tracking-[0.06em] text-accent">{eyebrow}</div>}
          {title && <h1 className="text-[40px] font-bold leading-[1.1] tracking-[-0.03em] text-strong">{title}</h1>}
        </div>
      )}
    </>
  )
}

const GroupTitle = ({ children, late }: { children: ReactNode; late?: boolean }) => <div className={`px-6 pb-1 pt-3 text-meta font-semibold ${late ? 'text-danger' : 'text-muted'}`}>{children}</div>

function PhoneToday() {
  const [done, toggle] = useDone()
  return (
    <Phone tab="today">
      <Header bell eyebrow="Wednesday 16 December" title="Today" />
      <button type="button" className="mx-4 mb-2 flex h-[60px] w-[calc(100%-2rem)] items-center gap-3.5 rounded-[20px] bg-surface px-4 text-start">
        <span className="flex -space-x-1.5">{['#8B5CF6', '#22A55B', '#1C93B4'].map((c) => <span key={c} className="size-7 rounded-full border-[3px] bg-surface" style={{ borderColor: c, opacity: 0.35 }} />)}</span>
        <span className="flex-1 text-[17px] font-semibold text-strong">Habits</span>
        <span className="text-[15px] text-faint">0 of 3</span><Icon name="chevron-right" className="text-faint" />
      </button>
      <GroupTitle late>Overdue</GroupTitle>
      {OVERDUE.map((r) => <TaskRow key={r.id} row={r} done={!!done[r.id]} onToggle={() => toggle(r.id)} />)}
      <div className="h-3" />
      {TODAY.map((r) => <TaskRow key={r.id} row={r} done={!!done[r.id]} onToggle={() => toggle(r.id)} />)}
    </Phone>
  )
}

function PhoneUpcoming() {
  const [done, toggle] = useDone()
  const [day, setDay] = useState(17)
  return (
    <Phone tab="upcoming">
      <Header bell eyebrow="Next seven days" title="Upcoming" />
      <div className="sticky top-0 z-10 flex justify-between border-b border-soft bg-canvas px-3 pb-3">
        {WEEK.map((d) => (
          <button key={d.num} type="button" onClick={() => setDay(d.num)} className="flex w-[50px] flex-col items-center gap-1.5">
            <span className={`text-[11px] font-semibold uppercase ${d.num === day ? 'text-accent' : 'text-muted'}`}>{d.day}</span>
            <span className={`flex size-[38px] items-center justify-center rounded-full text-[18px] font-semibold tabular-nums ${d.num === day ? 'bg-[var(--text-color-strong)] text-canvas' : 'text-strong'}`}>{d.num}</span>
            <span className={`size-1 rounded-full ${d.rows.length ? 'bg-accent' : ''}`} />
          </button>
        ))}
      </div>
      {WEEK.map((d) => (
        <div key={d.num} className={`flex border-b border-soft ${d.num === day ? 'bg-accent-soft' : ''}`}>
          <div className="w-[72px] shrink-0 py-3 text-center">
            <div className="text-[11px] font-semibold uppercase text-muted">{d.day}</div>
            <div className={`text-[26px] font-bold leading-7 ${d.num === day ? 'text-accent' : 'text-strong'}`}>{d.num}</div>
          </div>
          <div className="min-w-0 flex-1">
            {d.rows.length ? d.rows.map((r) => <div key={r.id} className="-ms-4"><TaskRow row={r} done={!!done[r.id]} onToggle={() => toggle(r.id)} /></div>)
              : <div className="py-5 text-[16px] text-faint">Nothing planned</div>}
          </div>
        </div>
      ))}
    </Phone>
  )
}

function Segments({ p }: { p: Project }) {
  return <span className="flex w-full gap-1">{Array.from({ length: p.open + p.done }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < p.done ? '' : 'bg-sunken'}`} style={i < p.done ? { background: p.color } : undefined} />)}</span>
}

function ProjectCard({ p }: { p: Project }) {
  return (
    <button type="button" className="flex w-full flex-col gap-3.5 rounded-[20px] border border-default px-5 py-[18px] text-start">
      <span className="flex w-full items-center gap-2.5"><span className="size-2.5 rounded-full" style={{ background: p.color }} /><span className="flex-1 text-[17px] font-semibold text-strong">{p.name}</span><span className="text-[15px] tabular-nums text-faint">{p.done} of {p.open + p.done}</span></span>
      <Segments p={p} />
      <span className="truncate text-[14px] text-muted">Next: {p.next}</span>
    </button>
  )
}

const SPACES: [string, IconName][] = [['Notes', 'notebook-pen'], ['Habits', 'leaf'], ['Calendar', 'calendar-days']]
function PhoneProjects() {
  return (
    <Phone tab="projects">
      <Header bell title="Projects" />
      <div className="flex flex-col gap-3 px-4">
        {PROJECTS.map((p) => <ProjectCard key={p.id} p={p} />)}
        <div className="grid grid-cols-3 gap-3">
          {SPACES.map(([label, icon]) => <button key={label} type="button" className="flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-[20px] border border-default text-[14px] text-strong"><Icon name={icon} size="md" className="text-muted" />{label}</button>)}
        </div>
        <button type="button" className="h-[52px] rounded-[20px] border border-dashed border-default text-[16px] text-muted">New project</button>
      </div>
    </Phone>
  )
}

function PhoneProject() {
  const [done, toggle] = useDone()
  const p = P.home
  const secs: [string, Row[]][] = [['Planning', [{ id: 'i', title: 'Pick paint colours' }, { id: 'j', title: 'Measure every door twice' }]], ['In progress', [{ id: 'b', title: 'Get three quotes for the kitchen', time: 'Today' }, { id: 'd', title: 'Call the plumber', time: 'Today' }, { id: 'k', title: 'Order the hinges', time: 'Fri' }]]]
  return (
    <Phone tab="projects">
      <Header back="Projects" />
      <div className="px-6 pb-2 pt-3">
        <span className="flex size-14 items-center justify-center rounded-[16px]" style={{ background: `${p.color}26`, color: p.color }}><Icon name="house" size={26} /></span>
        <h1 className="mt-5 text-[34px] font-bold leading-[1.1] tracking-[-0.03em] text-strong">{p.name}</h1>
        <div className="mt-4 flex items-center gap-3">
          <span className="h-[5px] flex-1 overflow-hidden rounded-full bg-sunken"><span className="block h-full rounded-full" style={{ width: '29%', background: p.color }} /></span>
        </div>
        <div className="mt-2 text-meta text-muted">5 open · 2 done</div>
      </div>
      {secs.map(([name, rows]) => (
        <div key={name}>
          <div className="flex items-baseline gap-2 px-6 pb-1 pt-5 text-[20px] font-bold tracking-[-0.02em] text-strong">{name}<span className="text-meta font-medium text-faint">{rows.length}</span></div>
          {rows.map((r) => <TaskRow key={r.id} row={r} showProject={false} done={!!done[r.id]} onToggle={() => toggle(r.id)} />)}
        </div>
      ))}
    </Phone>
  )
}

type Fact = { k: string; v: string; icon: IconName; removable?: boolean }
function useFacts() {
  const [added, setAdded] = useState<string[]>([])
  const all = DETAILS.flatMap((g) => g.items)
  const facts: Fact[] = [{ k: 'Date', v: 'None', icon: 'calendar-days' }, { k: 'Reminder', v: 'None', icon: 'bell' }, { k: 'Project', v: 'Inbox', icon: 'folder' },
    ...all.filter((d) => added.includes(d.k)).map((d) => ({ ...d, removable: true }))]
  return { facts, offers: DETAILS.map((g) => ({ ...g, items: g.items.filter((d) => !added.includes(d.k)) })).filter((g) => g.items.length), add: (k: string) => setAdded([...added, k]), remove: (k: string) => setAdded(added.filter((x) => x !== k)) }
}

function FactsCard({ facts, onAdd, onRemove, onOpen, children }: { facts: Fact[]; onAdd: () => void; onRemove?: (k: string) => void; onOpen?: (k: string) => void; children?: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[20px] bg-surface">
      {facts.map((f) => (
        <div key={f.k} className="flex h-[54px] items-center gap-3.5 ps-4">
          <Icon name={f.icon} size="md" className="text-muted" />
          <span className="flex h-full flex-1 items-center justify-between border-b border-soft pe-4 text-[16px]">{onOpen ? <button type="button" onClick={() => onOpen(f.k)} className="flex-1 self-stretch text-start">{f.k}</button> : f.k}
            <span className={`flex items-center gap-1.5 ${f.v === 'None' ? 'text-faint' : 'text-strong'}`}>{f.v}
              {f.removable && onRemove && <button type="button" aria-label={`Remove ${f.k}`} onClick={() => onRemove(f.k)} className="flex size-7 items-center justify-center rounded-full text-faint"><Icon name="x" size="xs" /></button>}
            </span>
          </span>
        </div>
      ))}
      <button type="button" onClick={onAdd} className="flex h-[54px] w-full items-center gap-3.5 ps-4 text-[16px] font-medium text-accent"><Icon name="plus" size="md" />Add detail</button>
      {children}
    </div>
  )
}

function TaskBody({ facts, onAdd, onRemove, onOpen, children }: { facts: Fact[]; onAdd: () => void; onRemove?: (k: string) => void; onOpen?: (k: string) => void; children?: ReactNode }) {
  const [done, setDone] = useState(false)
  const [subs, setSubs] = useState<Record<string, boolean>>({ s1: true })
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3.5">
        <span className="pt-1"><Check done={done} onToggle={() => setDone(!done)} size={28} /></span>
        <div className="flex flex-col gap-2">
          <div className={`text-[26px] font-bold leading-8 tracking-[-0.025em] ${done ? 'text-faint' : 'text-strong'}`}>Paint the fence along the garden path</div>
          <div className="text-[16px] text-muted">Two coats. Ask the neighbours first.</div>
        </div>
      </div>
      <button type="button" className="flex h-12 items-center justify-center gap-2 rounded-full bg-accent-soft text-[16px] font-semibold text-accent"><Icon name="timer" />Focus for 25 minutes</button>
      <FactsCard facts={facts} onAdd={onAdd} onRemove={onRemove} onOpen={onOpen}>{children}</FactsCard>
      <div>
        <div className="flex justify-between px-1 pb-2 text-meta font-semibold text-muted">Subtasks<span className="font-medium text-faint">{Object.values(subs).filter(Boolean).length} of 2</span></div>
        {[['s1', 'Buy primer'], ['s2', 'Sand the boards']].map(([id, title]) => (
          <div key={id} className="flex h-12 items-center gap-3 border-b border-soft"><Check done={!!subs[id]} onToggle={() => setSubs({ ...subs, [id]: !subs[id] })} size={20} /><span className={subs[id] ? 'text-faint' : 'text-strong'}>{title}</span></div>
        ))}
      </div>
    </div>
  )
}

function PhoneTask({ open = false }: { open?: boolean }) {
  const { facts, offers, add, remove } = useFacts()
  const [sheet, setSheet] = useState<'add' | string | null>(open ? 'add' : null)
  const fact = facts.find((f) => f.k === sheet)
  const body = sheet === 'add' ? (
    <div>
      {offers.map((g) => (
        <div key={g.group}>
          <div className="px-1 pb-2 pt-1.5 text-meta font-semibold text-muted">{g.group}</div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            {g.items.map((d) => <button key={d.k} type="button" onClick={() => { add(d.k); setSheet(null) }} className="flex h-[52px] items-center gap-3 rounded-[16px] bg-surface px-3.5 text-[16px] text-strong"><Icon name={d.icon} size="md" className="text-muted" />{d.k}</button>)}
          </div>
        </div>
      ))}
    </div>
  ) : fact ? (
    <div>
      <div className="flex items-center justify-between px-1 pb-2"><span className="text-[20px] font-bold text-strong">{fact.k}</span><span className="text-muted">{fact.v}</span></div>
      <button type="button" onClick={() => setSheet(null)} className="flex h-14 w-full items-center gap-4 border-b border-soft px-1 text-[17px]"><Icon name="pencil" size="md" />Change</button>
      <button type="button" onClick={() => { remove(fact.k); setSheet(null) }} className="flex h-14 w-full items-center gap-4 px-1 text-[17px] text-danger"><Icon name="trash-2" size="md" />{fact.removable ? `Remove ${fact.k.toLowerCase()}` : `Clear ${fact.k.toLowerCase()}`}</button>
    </div>
  ) : null
  return (
    <Phone sheet={body}>
      <Header back="Inbox" />
      <div className="px-4 pt-2"><TaskBody facts={facts} onAdd={() => setSheet('add')} onOpen={setSheet} /></div>
    </Phone>
  )
}

function Tablet() {
  const [done, toggle] = useDone()
  const [sel, setSel] = useState<string | null>('b')
  const { facts, offers, add, remove } = useFacts()
  const [more, setMore] = useState(false)
  return (
    <div className="relative flex h-[760px] w-[1180px] overflow-hidden rounded-[28px] border border-soft bg-canvas text-default">
      <nav aria-label="Tabs" className="flex w-24 shrink-0 flex-col items-center py-[22px]">
        <span className="flex size-11 items-center justify-center rounded-full bg-surface text-muted"><Icon name="search" size={18} /></span>
        <span className="flex-1" />
        <div className="flex w-16 flex-col items-center gap-1.5 rounded-full bg-sunken/90 py-2 shadow-md">
          {TABS.map(([id, label, icon]) => <span key={id} aria-current={id === 'today' ? 'page' : undefined} className={`flex size-12 items-center justify-center rounded-full ${id === 'today' ? 'bg-raised text-accent shadow-sm' : 'text-muted'}`}><Icon name={icon} size="md" /><span className="sr-only">{label}</span></span>)}
        </div>
        <span className="flex-1" />
        <span className="flex size-11 items-center justify-center text-muted"><Icon name="settings" size="md" /></span>
      </nav>
      <section className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[680px] pb-32 pt-[34px]">
          <div className="px-8 pb-3.5">
            <div className="text-[13px] font-semibold uppercase tracking-[0.06em] text-accent">Wednesday 16 December</div>
            <h1 className="text-[40px] font-bold leading-[1.1] tracking-[-0.03em] text-strong">Today</h1>
          </div>
          <div className="px-4">
            <GroupTitle late>Overdue</GroupTitle>
            {OVERDUE.map((r) => <TaskRow key={r.id} row={r} done={!!done[r.id]} onToggle={() => toggle(r.id)} selected={sel === r.id} onOpen={() => setSel(r.id)} />)}
            <div className="h-3" />
            {TODAY.map((r) => <TaskRow key={r.id} row={r} done={!!done[r.id]} onToggle={() => toggle(r.id)} selected={sel === r.id} onOpen={() => !r.event && setSel(r.id)} />)}
          </div>
        </div>
      </section>
      {sel ? (
        <>
          <button type="button" aria-label="Close" onClick={() => setSel(null)} className="absolute inset-0 bg-scrim" />
          <aside className="absolute inset-y-4 end-4 w-[460px] overflow-y-auto rounded-[28px] bg-raised px-[34px] pb-10 pt-6 shadow-2xl">
            <div className="mb-2 flex justify-end gap-2">
              <span className="flex size-9 items-center justify-center rounded-full bg-surface text-muted"><Icon name="ellipsis" /></span>
              <button type="button" onClick={() => setSel(null)} aria-label="Close" className="flex size-9 items-center justify-center rounded-full bg-surface text-muted"><Icon name="x" /></button>
            </div>
            <TaskBody facts={facts} onAdd={() => setMore(!more)} onRemove={remove}>
              {more && (
                <div className="flex flex-wrap gap-2 px-3 pb-3.5 pt-1">
                  {offers.flatMap((g) => g.items).map((d) => <button key={d.k} type="button" onClick={() => add(d.k)} className="flex h-9 items-center gap-1.5 rounded-full bg-raised pe-3 ps-2.5 text-[14px]"><Icon name={d.icon} size={15} className="text-muted" />{d.k}</button>)}
                </div>
              )}
            </TaskBody>
          </aside>
        </>
      ) : (
        <button type="button" aria-label="New task" className="absolute bottom-7 end-8 flex size-[60px] items-center justify-center rounded-full bg-accent text-on-accent shadow-lg"><Icon name="plus" size="lg" /></button>
      )}
    </div>
  )
}

const meta: Meta = { title: 'Proposals/calm-mobile', tags: ['no-visual', '!autodocs'], parameters: { layout: 'centered' } }
export default meta
export const PhoneTodayStory: StoryObj = { name: 'Phone: Today', render: () => <PhoneToday /> }
export const PhoneUpcomingStory: StoryObj = { name: 'Phone: Upcoming', render: () => <PhoneUpcoming /> }
export const PhoneProjectsStory: StoryObj = { name: 'Phone: Projects', render: () => <PhoneProjects /> }
export const PhoneProjectStory: StoryObj = { name: 'Phone: Project', render: () => <PhoneProject /> }
export const PhoneTaskStory: StoryObj = { name: 'Phone: Task', render: () => <PhoneTask /> }
export const PhoneAddDetailStory: StoryObj = { name: 'Phone: Add detail', render: () => <PhoneTask open /> }
export const TabletStory: StoryObj = { name: 'Tablet: Bar and panel', render: () => <Tablet /> }
