import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../ui'
import { Callout } from '../app/Callout'

// Design proposal for OpenSpec change notes-studio (docs/design-system.md "Proposing a design").
// Chosen in the second clickable prototype ("D · Studio", 2026-12-18), on top of the Foglio sheet:
// the open note shows what it can hold. An Insert bar names the blocks people miss behind "/"
// (Heading, Checklist, Callout, Formula, Diagram, Table, Note, Image, Recording) and More opens
// all of them as a grid. A Details panel beside the note gathers Outline, Links, Versions and Info,
// each with its count. The journal's month sits in the notes column, days with a note marked.
// On a phone the Insert bar is one row that scrolls sideways, More a sheet, Details a sheet.
// Not chosen: E "Casa delle note" (a home page of cards) and F "Binari" (a + on every line and a
// tool rail). Deleted when the change is archived.

type Block = { id: string; icon: IconName; label: string; hint: string }
const BAR: Block[] = [
  { id: 'h', icon: 'heading-2', label: 'Heading', hint: 'A section the outline lists' },
  { id: 'c', icon: 'list-checks', label: 'Checklist', hint: 'Lines that can become tasks' },
  { id: 'i', icon: 'info', label: 'Callout', hint: 'A coloured box: note, tip, warning' },
  { id: 'f', icon: 'sigma', label: 'Formula', hint: 'Maths, drawn as you type' },
  { id: 'd', icon: 'workflow', label: 'Diagram', hint: 'A flowchart or timeline from text' },
  { id: 't', icon: 'table', label: 'Table', hint: 'Rows and columns' },
  { id: 'n', icon: 'notebook-pen', label: 'Note', hint: 'Another note, shown here' },
  { id: 'p', icon: 'image', label: 'Image', hint: 'A picture or screenshot' },
  { id: 'r', icon: 'mic', label: 'Recording', hint: 'Speak; it can be transcribed' },
]
const MORE: Block[] = [
  ...BAR,
  { id: 'q', icon: 'text-quote', label: 'Quote', hint: 'A quoted passage' },
  { id: 'k', icon: 'code', label: 'Code block', hint: 'Code with highlighting' },
  { id: 'l', icon: 'link', label: 'Link to…', hint: 'A note, task or project' },
  { id: 'a', icon: 'calendar-days', label: 'Date', hint: 'Today, or a day note' },
  { id: 's', icon: 'camera', label: 'Scan text', hint: 'Text from a photo' },
  { id: 'm', icon: 'circle-check-big', label: 'Make tasks', hint: 'Selected lines become tasks' },
]
const TABS = [
  { id: 'outline', label: 'Outline', n: 3 },
  { id: 'links', label: 'Links', n: 3 },
  { id: 'versions', label: 'Versions', n: 12 },
  { id: 'info', label: 'Info', n: 0 },
]

function Body() {
  return (
    <div className="space-y-3 text-prose text-default">
      <Callout kind="note"><p>The fitters come on Tuesday at 8:00.</p></Callout>
      <h2 className="text-h3 font-semibold text-strong">Agenda</h2>
      <ul className="space-y-1">
        {['Pick the worktop', 'Measure the window wall'].map((x, i) => (
          <li key={x} className="flex items-center gap-2"><Icon name={i === 0 ? 'circle-check-big' : 'circle'} size="sm" />{x}</li>
        ))}
      </ul>
      <h2 className="text-h3 font-semibold text-strong">Budget</h2>
      <p className="rounded-control bg-sunken px-3 py-2 text-center font-mono text-meta">total = 4 × 1 250 € + 600 €</p>
    </div>
  )
}

function InsertBar({ onMore }: { onMore: () => void }) {
  return (
    <div role="toolbar" aria-label="Insert" className="flex flex-wrap items-center gap-1 border-b border-soft pb-2">
      {BAR.map((b) => (
        <button key={b.id} type="button" className="inline-flex items-center gap-1.5 rounded-control px-2 py-1 text-meta text-muted hover:bg-hover">
          <Icon name={b.icon} size="sm" />{b.label}
        </button>
      ))}
      <button type="button" onClick={onMore} className="inline-flex items-center gap-1.5 rounded-control px-2 py-1 text-meta text-muted hover:bg-hover"><Icon name="blocks" size="sm" />More</button>
      <span className="ms-auto text-meta text-faint">or type /</span>
    </div>
  )
}

function Grid({ cols }: { cols: string }) {
  return (
    <ul className={`grid ${cols} gap-2`}>
      {MORE.map((b) => (
        <li key={b.id}>
          <button type="button" className="flex w-full items-start gap-2 rounded-card border border-soft p-3 text-start hover:bg-hover">
            <Icon name={b.icon} size="sm" className="mt-0.5 text-accent" />
            <span className="min-w-0"><span className="block text-body font-medium text-strong">{b.label}</span><span className="block text-meta text-muted">{b.hint}</span></span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Details({ tab, onTab }: { tab: string; onTab: (t: string) => void }) {
  const rows: Record<string, [string, string][]> = {
    outline: [['Agenda', ''], ['Budget', ''], ['Next steps', '']],
    links: [['Budget 2027', 'This note shows its Kitchen section'], ['Thursday 18 December', 'Links here'], ['Measure the window wall', 'Task made from this note']],
    versions: [['Today 12:40', 'Bob, phone'], ['Yesterday 18:05', 'Ada, computer'], ['15 Dec, 09:12', 'Ada, computer']],
    info: [['312 words', '2 min read'], ['Created 11 Dec', 'by Ada'], ['2 tasks', '1 done']],
  }
  return (
    <aside aria-label="Details" className="w-72 shrink-0 space-y-3 border-s border-soft p-4">
      <div role="tablist" aria-label="Details" className="flex gap-1 rounded-control bg-sunken p-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => onTab(t.id)}
            className={`flex-1 rounded-control px-1.5 py-1 text-meta ${tab === t.id ? 'bg-surface text-strong shadow-sm' : 'text-muted'}`}>
            {t.label}{t.n > 0 && <span className="ms-1 text-faint">{t.n}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab}>
        <ul className="space-y-1">
          {rows[tab].map(([a, b]) => (
            <li key={a} className="rounded-control px-2 py-1.5 hover:bg-hover"><span className="block text-body text-strong">{a}</span>{b && <span className="block text-meta text-muted">{b}</span>}</li>
          ))}
        </ul>
      </div>
    </aside>
  )
}

function Month() {
  const noted = new Set([1, 2, 4, 8, 9, 11, 12, 15, 16, 17, 18])
  return (
    <section aria-label="Journal" className="space-y-1 px-3">
      <div className="flex justify-between text-meta text-faint"><span>Journal</span><span>December</span></div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-meta">
        <span />
        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
          <button key={d} type="button" aria-label={`${d} December`} className={`relative rounded-control py-1 ${d === 18 ? 'bg-accent text-on-accent' : 'text-muted hover:bg-hover'}`}>
            {d}{noted.has(d) && <span aria-hidden="true" className="absolute inset-x-0 bottom-0.5 mx-auto h-1 w-1 rounded-full bg-current" />}
          </button>
        ))}
      </div>
    </section>
  )
}

function Computer({ more = false }: { more?: boolean }) {
  const [tab, setTab] = useState('outline')
  const [open, setOpen] = useState(more)
  return (
    <div className="relative flex h-[760px] bg-canvas text-body">
      <div className="flex w-64 shrink-0 flex-col gap-4 border-e border-soft py-4">
        <ul className="space-y-0.5 px-2">{['All notes', 'Pinned', 'Tasks in notes'].map((x, i) => <li key={x} className={`rounded-control px-2 py-1.5 ${i === 0 ? 'bg-selected text-strong' : 'text-muted'}`}>{x}</li>)}</ul>
        <Month />
      </div>
      <main className="min-w-0 flex-1 space-y-4 overflow-hidden px-10 py-8">
        <h1 className="text-h1 font-semibold text-strong">Kitchen planning call</h1>
        <InsertBar onMore={() => setOpen(true)} />
        <Body />
      </main>
      <Details tab={tab} onTab={setTab} />
      {open && (
        <div role="dialog" aria-label="Insert" className="absolute inset-x-0 top-24 mx-auto w-[36rem] space-y-3 rounded-card border border-soft bg-surface p-4 shadow-lg">
          <div className="flex items-center justify-between"><h2 className="text-h3 font-semibold text-strong">Insert</h2><button type="button" aria-label="Close" onClick={() => setOpen(false)}><Icon name="x" size="sm" /></button></div>
          <Grid cols="grid-cols-2" />
        </div>
      )}
    </div>
  )
}

function Phone({ children, sheet }: { children: ReactNode; sheet?: ReactNode }) {
  return <div className="relative mx-auto h-[760px] w-[390px] overflow-hidden rounded-[2rem] border border-soft bg-canvas">{children}{sheet}</div>
}

function PhoneNote({ sheet }: { sheet?: 'insert' | 'details' }) {
  return (
    <Phone sheet={sheet && (
      <div role="dialog" aria-label={sheet === 'insert' ? 'Insert' : 'Details'} className="absolute inset-x-0 bottom-0 max-h-[70%] space-y-3 overflow-hidden rounded-t-[1.25rem] border-t border-soft bg-surface p-4">
        <h2 className="text-h3 font-semibold text-strong">{sheet === 'insert' ? 'Insert' : 'Details'}</h2>
        {sheet === 'insert' ? <Grid cols="grid-cols-2" /> : <Details tab="links" onTab={() => {}} />}
      </div>
    )}>
      <div className="flex justify-between px-3 pb-2 pt-12 text-muted"><Icon name="chevron-left" /><span className="flex gap-3"><Icon name="panel-right" /><Icon name="ellipsis" /></span></div>
      <div className="space-y-4 px-5">
        <h1 className="text-h2 font-semibold text-strong">Kitchen planning call</h1>
        <div role="toolbar" aria-label="Insert" className="-mx-1 flex gap-0.5 overflow-hidden border-b border-soft pb-1.5">
          {BAR.slice(0, 4).map((b) => <span key={b.id} className="inline-flex shrink-0 items-center gap-1.5 rounded-control px-2 py-1 text-meta text-muted"><Icon name={b.icon} size="sm" />{b.label}</span>)}
        </div>
        <Body />
      </div>
    </Phone>
  )
}

const meta: Meta = { title: 'Proposals/notes-studio', tags: ['no-visual', '!autodocs'] }
export default meta
export const DComputer: StoryObj = { name: 'D: Computer', render: () => <Computer /> }
export const DMore: StoryObj = { name: 'D: Computer, More', render: () => <Computer more /> }
export const DPhone: StoryObj = { name: 'D: Phone, writing', render: () => <PhoneNote /> }
export const DPhoneInsert: StoryObj = { name: 'D: Phone, Insert', render: () => <PhoneNote sheet="insert" /> }
export const DPhoneDetails: StoryObj = { name: 'D: Phone, Details', render: () => <PhoneNote sheet="details" /> }
