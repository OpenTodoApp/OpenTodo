import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Button, Icon, type IconName } from '../ui'
import { Callout } from '../app/Callout'

// Design proposal for OpenSpec change notes-foglio (docs/design-system.md "Proposing a design").
// The notes screen chosen in the clickable prototype ("A · Foglio", 2026-12-18): a list of notes
// with a two-line snippet, and the open note as a writing sheet with its own tabs for the notes
// left open. The title is large, project and labels are chips under it instead of fields at the
// bottom, the text keeps a reading width, and Outline and Versions open beside the sheet. On a
// phone the list gets filter chips and the note a page with the same chips.
// Not chosen: B "Pagina" (a tree of notes in the sidebar, the note as a full page with a margin)
// and C "Quaderno" (the journal as a week strip over tiles). Deleted when the change is archived.

type Note = { id: string; title: string; when: string; project: string; hue: string; snippet: string }
const NOTES: Note[] = [
  { id: 'k', title: 'Kitchen planning call', when: '2 min ago', project: 'Home', hue: 'orange', snippet: 'The fitters come on Tuesday at 8:00. Agenda: pick the worktop, measure the window wall, second quote.' },
  { id: 'b', title: 'Budget 2027', when: 'Yesterday', project: 'Home', hue: 'orange', snippet: 'Kitchen 5 600 €, painting 900 €, spare 500 €. Paid so far: 1 200 €. Next payment after fitting.' },
  { id: 'j', title: 'Thursday 18 December', when: 'Today', project: 'Journal', hue: 'green', snippet: 'Slept well. Call with the fitters went fine. Tomorrow: send the measurements, book the van.' },
  { id: 'r', title: 'Release flow', when: 'Mon', project: 'OpenTodo', hue: 'blue', snippet: 'Prepare the release PR, wait for checks, push the tag, approve the store uploads.' },
  { id: 'l', title: 'Books for the winter', when: '12 Dec', project: 'Reading', hue: 'violet', snippet: 'The Overstory, Piranesi, A Psalm for the Wild-Built. Ask Bob about the second Becky Chambers.' },
]
const BY = Object.fromEntries(NOTES.map((n) => [n.id, n]))
const VERSIONS = [
  { label: 'Now', who: 'Ada' },
  { label: 'Today 12:40', who: 'Bob' },
  { label: 'Yesterday 18:05', who: 'Ada' },
  { label: '15 Dec, 09:12', who: 'Ada' },
]

const Dot = ({ hue }: { hue: string }) => <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full bg-hue-solid" data-hue={hue} />

function IconButton({ icon, label, pressed, onClick }: { icon: IconName; label: string; pressed?: boolean; onClick?: () => void }) {
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick}
      className={`touch-target inline-flex h-8 w-8 items-center justify-center rounded-control ${pressed ? 'bg-selected text-strong' : 'text-muted hover:bg-hover'}`}>
      <Icon name={icon} size="sm" />
    </button>
  )
}

/** The note's text, as the sheet shows it: a callout, a checklist, a formula and an embedded section. */
function Body() {
  return (
    <div className="space-y-3 text-prose text-default">
      <Callout kind="note"><p>The fitters come on Tuesday at 8:00. Someone has to be home.</p></Callout>
      <h2 className="text-h3 font-semibold text-strong">Agenda</h2>
      <ul className="space-y-1">
        {['Pick the worktop', 'Measure the window wall', 'Ask for the second quote'].map((x, i) => (
          <li key={x} className="flex items-center gap-2"><Icon name={i === 0 ? 'circle-check-big' : 'circle'} size="sm" />{x}</li>
        ))}
      </ul>
      <h2 className="text-h3 font-semibold text-strong">Budget</h2>
      <p className="rounded-control bg-sunken px-3 py-2 text-center font-mono text-meta">total = 4 × 1 250 € + 600 € = 5 600 €</p>
      <section className="note-embed">
        <header className="note-embed__head"><span className="note-ref"><Icon name="notebook-pen" size="xs" />Budget 2027</span><span className="flex items-center gap-1 text-faint"><Icon name="chevron-right" size="xs" />Kitchen</span></header>
        <p>Kitchen 5 600 €, painting 900 €, spare 500 €. Paid so far: 1 200 €.</p>
      </section>
    </div>
  )
}

/** Title, then project, labels and who edited it as one quiet line of chips. */
function Head({ note, big = true }: { note: Note; big?: boolean }) {
  return (
    <div className="space-y-2">
      <h1 className={`user-text ${big ? 'text-h1' : 'text-h2'} font-semibold text-strong`}>{note.title}</h1>
      <div className="flex flex-wrap items-center gap-1.5 text-meta">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-soft px-2 py-0.5"><Dot hue={note.hue} />{note.project}</span>
        <span className="inline-flex items-center gap-1 rounded-full border border-soft px-2 py-0.5"><Icon name="tag" size="xs" />renovation</span>
        <button type="button" className="rounded-full px-2 py-0.5 text-muted hover:bg-hover">+ Label</button>
        <span className="text-faint">Edited {note.when} · Ada, Bob</span>
      </div>
    </div>
  )
}

function ListColumn({ cur, onOpen }: { cur: string; onOpen: (id: string) => void }) {
  return (
    <div className="flex w-80 shrink-0 flex-col border-e border-soft">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <h2 className="text-title font-semibold text-strong">All notes</h2>
        <IconButton icon="plus" label="New note" />
      </div>
      <div className="px-4 pb-2"><div className="flex items-center gap-2 rounded-control border border-input px-2 py-1.5 text-muted"><Icon name="search" size="sm" />Search notes</div></div>
      <ul className="space-y-0.5 overflow-hidden px-2">
        {NOTES.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => onOpen(n.id)} aria-current={n.id === cur}
              className={`w-full space-y-1 rounded-control px-3 py-2.5 text-start ${n.id === cur ? 'bg-selected' : 'hover:bg-hover'}`}>
              <span className="flex items-baseline justify-between gap-2"><span className="truncate font-semibold text-strong">{n.title}</span><span className="shrink-0 text-meta text-faint">{n.when}</span></span>
              <span className="line-clamp-2 text-meta text-muted">{n.snippet}</span>
              <span className="flex items-center gap-1.5 text-meta text-faint"><Dot hue={n.hue} />{n.project}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Tabs({ tabs, cur, onOpen, onClose }: { tabs: string[]; cur: string; onOpen: (id: string) => void; onClose: (id: string) => void }) {
  return (
    <div role="tablist" aria-label="Open notes" className="flex items-end gap-1 border-b border-soft px-3 pt-2">
      {tabs.map((id) => (
        <div key={id} role="presentation"
          className={`flex max-w-48 items-center gap-0.5 rounded-t-control ${id === cur ? 'bg-surface text-strong shadow-[inset_0_-2px_0_var(--ot-accent)]' : 'text-muted hover:bg-hover'}`}>
          <button type="button" role="tab" aria-selected={id === cur} tabIndex={id === cur ? 0 : -1} onClick={() => onOpen(id)} className="min-w-0 truncate py-1.5 ps-3 text-meta">{BY[id].title}</button>
          <button type="button" aria-hidden="true" tabIndex={-1} title={`Close ${BY[id].title}`} onClick={() => onClose(id)} className="me-1 flex size-6 items-center justify-center rounded-control text-faint hover:text-strong"><Icon name="x" size="xs" /></button>
        </div>
      ))}
    </div>
  )
}

function Versions() {
  const [at, setAt] = useState(1)
  return (
    <aside aria-label="Versions" className="w-72 shrink-0 space-y-3 border-s border-soft p-4">
      <div className="flex items-center justify-between"><h2 className="font-semibold text-strong">Versions</h2><Button variant="secondary" size="sm">Save version</Button></div>
      <ul className="space-y-0.5">
        {VERSIONS.map((v, i) => (
          <li key={v.label}><button type="button" onClick={() => setAt(i)} aria-current={i === at}
            className={`flex w-full justify-between rounded-control px-2 py-1.5 text-meta ${i === at ? 'bg-selected text-strong' : 'text-muted hover:bg-hover'}`}><span>{v.label}</span><span className="text-faint">{v.who}</span></button></li>
        ))}
      </ul>
      <div className="space-y-1 rounded-control bg-sunken p-3 text-meta">
        <p className="font-semibold text-strong">Changes in this version</p>
        <p><del className="bg-danger-soft text-on-danger-soft">4 × 1 100 €</del> <ins className="bg-success-soft text-on-success-soft no-underline">4 × 1 250 €</ins></p>
        <p><ins className="bg-success-soft text-on-success-soft no-underline">+ Ask for the second quote</ins></p>
      </div>
      <Button variant="primary" size="sm" className="w-full">Restore this version</Button>
    </aside>
  )
}

function Outline() {
  return (
    <nav aria-label="Outline" className="w-44 shrink-0 space-y-1 pt-24 text-meta">
      <p className="text-faint">Outline</p>
      {['Agenda', 'Budget', 'Order of work', 'Linked references'].map((h) => <a key={h} href="#outline" className="block text-muted hover:text-strong">{h}</a>)}
    </nav>
  )
}

function Computer({ versions: v0 = false, outline: o0 = false }: { versions?: boolean; outline?: boolean }) {
  const [cur, setCur] = useState('k')
  const [tabs, setTabs] = useState(['k', 'b', 'j'])
  const [versions, setVersions] = useState(v0)
  const [outline, setOutline] = useState(o0)
  const open = (id: string) => { setCur(id); if (!tabs.includes(id)) setTabs([...tabs.slice(0, 3), id]) }
  const close = (id: string) => { const next = tabs.filter((x) => x !== id); setTabs(next); if (id === cur && next[0]) setCur(next[0]) }
  return (
    <div className="flex h-[50rem] w-full max-w-[80rem] overflow-hidden bg-canvas text-body">
      <ListColumn cur={cur} onOpen={open} />
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        <Tabs tabs={tabs} cur={cur} onOpen={setCur} onClose={close} />
        <div className="flex min-h-0 flex-1">
          {outline && <div className="ps-6"><Outline /></div>}
          <article className="min-w-0 flex-1 overflow-hidden px-10 pt-6">
            <div className="mx-auto max-w-[38.75rem] space-y-6">
              <div className="flex justify-end gap-1">
                <IconButton icon="table-of-contents" label="Outline" pressed={outline} onClick={() => setOutline(!outline)} />
                <IconButton icon="history" label="Versions" pressed={versions} onClick={() => setVersions(!versions)} />
                <IconButton icon="users" label="Share" />
                <IconButton icon="ellipsis" label="Note actions" />
              </div>
              <Head note={BY[cur]} />
              {cur === 'k' ? <Body /> : <p className="text-prose">{BY[cur].snippet}</p>}
            </div>
          </article>
          {versions && <Versions />}
        </div>
      </div>
    </div>
  )
}

function Phone({ children, bar }: { children: ReactNode; bar?: ReactNode }) {
  return <div className="relative flex h-[52.75rem] w-[24.375rem] flex-col overflow-hidden bg-canvas text-body">{children}{bar}</div>
}

function PhoneList() {
  const [chip, setChip] = useState('All')
  return (
    <Phone bar={<button type="button" aria-label="New note" className="absolute bottom-6 end-5 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg"><Icon name="plus" size="md" /></button>}>
      <div className="flex items-center justify-between px-4 pb-2 pt-12"><h1 className="text-h1 font-semibold text-strong">Notes</h1><IconButton icon="search" label="Search notes" /></div>
      <div className="flex gap-1.5 overflow-hidden px-4 pb-3">
        {['All', 'Pinned', 'Journal', 'Home', 'OpenTodo'].map((c) => (
          <button key={c} type="button" aria-pressed={chip === c} onClick={() => setChip(c)} className={`shrink-0 rounded-full px-3 py-1 text-meta ${chip === c ? 'bg-accent-soft text-on-accent-soft' : 'border border-soft text-muted'}`}>{c}</button>
        ))}
      </div>
      <ul className="divide-y divide-soft px-4">
        {NOTES.map((n) => (
          <li key={n.id} className="space-y-1 py-3">
            <span className="flex items-baseline justify-between gap-2"><span className="truncate font-semibold text-strong">{n.title}</span><span className="shrink-0 text-meta text-faint">{n.when}</span></span>
            <span className="line-clamp-2 text-meta text-muted">{n.snippet}</span>
            <span className="flex items-center gap-1.5 text-meta text-faint"><Dot hue={n.hue} />{n.project}</span>
          </li>
        ))}
      </ul>
    </Phone>
  )
}

function PhoneNote() {
  return (
    <Phone bar={
      <div role="toolbar" aria-label="Formatting" className="absolute inset-x-0 bottom-0 flex justify-around border-t border-soft bg-surface px-2 pb-6 pt-2">
        {(['bold', 'list', 'list-checks', 'heading-2', 'info', 'sigma', 'link'] as IconName[]).map((i) => <IconButton key={i} icon={i} label={i} />)}
      </div>
    }>
      <div className="flex items-center justify-between px-2 pb-2 pt-12">
        <IconButton icon="chevron-left" label="Back" />
        <div className="flex gap-1"><IconButton icon="history" label="Versions" /><IconButton icon="ellipsis" label="Note actions" /></div>
      </div>
      <div className="space-y-5 overflow-hidden px-5">
        <Head note={BY.k} big={false} />
        <Body />
      </div>
    </Phone>
  )
}

const meta: Meta = { title: 'Proposals/notes-foglio', tags: ['no-visual', '!autodocs'] }
export default meta
export const AComputer: StoryObj = { name: 'A: Computer', render: () => <Computer /> }
export const AVersions: StoryObj = { name: 'A: Computer, versions and outline', render: () => <Computer versions outline /> }
export const APhoneList: StoryObj = { name: 'A: Phone, list', render: () => <PhoneList /> }
export const APhoneNote: StoryObj = { name: 'A: Phone, note', render: () => <PhoneNote /> }
