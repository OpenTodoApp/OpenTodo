import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon, type IconName } from '../ui'

// OpenSpec change notes-atlas: the notes redesign. The maintainer chose H "Atlante" on the third
// clickable prototype (2026-12-19): like a files app, a home first, then pages. The home: Today
// (the day's note and a field that adds a line), From your notes (open tasks made from notes),
// Pinned notes as cards that say what they hold, then All notes. A note opens as a page with one
// toolbar (formatting, then Insert) and a margin: On this page, Connections, Version history, Info.
// Not chosen: G "Tela" (the note in the centre, layers summoned over it, a bottom dock) and
// I "Flusso" (a timeline with the note as a sheet). Deleted when the change is archived.

const pinned = [
  { title: 'Kitchen planning call', project: 'Home renovation', hue: 'orange', words: 'The fitters come on Tuesday at 8:00. Pick the worktop, measure the window wall.', done: 0, boxes: 2, kinds: [['sigma', 'Formula'], ['info', 'Callout']] as [IconName, string][] },
  { title: 'Packing for Lisbon', project: 'Trips', hue: 'teal', words: 'Passport, charger, rain jacket, camera, book.', done: 2, boxes: 5, kinds: [] as [IconName, string][] },
  { title: 'Budget 2027', project: 'Home renovation', hue: 'orange', words: 'Kitchen 5 600 €, painting 900 €.', done: 0, boxes: 0, kinds: [['table', 'Table']] as [IconName, string][] },
]
const all = ['Saturday 19 December', 'Reading list', 'Packing for Lisbon', 'Kitchen planning call', 'Budget 2027']

function Home() {
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6">
      <div className="notes-home__now">
        <section className="notes-home__today">
          <span className="flex items-center gap-2 text-body font-semibold text-accent"><Icon name="calendar-days" size="sm" />Today<span className="font-normal text-muted">Saturday 19 December</span></span>
          <p className="text-prose text-default">Call with the fitters at 10, see Kitchen planning call.</p>
          <input className="notes-home__add" placeholder="Add to today…" aria-label="Add to today…" />
        </section>
        <section className="notes-home__tasks">
          <h2 className="text-meta font-semibold text-faint">From your notes</h2>
          {[['Order the worktop', 'Kitchen planning call'], ['Book the ferry', 'Packing for Lisbon']].map(([task, from]) => (
            <p key={task} className="flex items-center gap-2.5 px-1 py-1.5"><span aria-hidden className="h-4 w-4 rounded-full border-2 border-input" /><span className="flex-1 text-body text-default">{task}</span><span className="text-meta text-faint">{from}</span></p>
          ))}
        </section>
      </div>
      <section className="space-y-3">
        <h2 className="notes-home__title">Pinned</h2>
        <ul className="notes-home__cards">
          {pinned.map((n) => (
            <li key={n.title}>
              <div className="notes-card">
                <span className="flex items-center gap-2 text-meta text-muted"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-hue-solid" data-hue={n.hue} />{n.project}<span className="ms-auto text-faint">just now</span></span>
                <span className="text-h3 font-semibold text-strong">{n.title}</span>
                <span className="line-clamp-3 text-body text-muted">{n.words}</span>
                {n.boxes > 0 && <span className="flex items-center gap-2 text-meta text-muted"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken"><span className="block h-full rounded-full bg-accent" style={{ width: `${(100 * n.done) / n.boxes}%` }} /></span>{n.done} of {n.boxes}</span>}
                {n.kinds.length > 0 && <span className="flex gap-1.5">{n.kinds.map(([icon, label]) => <span key={label} className="notes-card__chip"><Icon name={icon} size="xs" />{label}</span>)}</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-body font-semibold text-strong">All notes <span className="text-meta text-faint">{all.length}</span></h2>
        <ul>{all.map((t) => <li key={t} className="flex items-center gap-2 py-2 text-body text-default"><Icon name="notebook-pen" size="sm" className="text-muted" />{t}</li>)}</ul>
      </section>
    </div>
  )
}

function NotePage() {
  const tools: [IconName, string][] = [['bold', 'Bold'], ['italic', 'Italic'], ['link', 'Link'], ['list', 'Bullet list'], ['list-checks', 'Checklist'], ['ellipsis', 'More formatting']]
  return (
    <div className="mx-auto max-w-6xl p-6">
      <p className="mb-4 flex items-center gap-2 text-body text-muted"><Icon name="arrow-left" size="sm" />Notes</p>
      <div className="note-page">
        <div className="note-page__text space-y-4">
          <h1 className="text-h1 font-semibold text-strong">Kitchen planning call</h1>
          <div className="editor-toolbar">
            {tools.map(([icon, label]) => <span key={label} className="ui-btn ui-btn--icon ui-btn--ghost ui-btn--sm"><Icon name={icon} size="sm" /><span className="sr-only">{label}</span></span>)}
            <span className="notes-insert"><Icon name="plus" size="sm" />Insert</span>
          </div>
          <h2 className="text-h2 font-semibold text-strong">Agenda</h2>
          <p className="text-prose text-default">Pick the worktop, measure the window wall.</p>
          <h2 className="text-h2 font-semibold text-strong">Budget</h2>
          <p className="text-prose text-default">total = 4 × 1250 + 600</p>
        </div>
        <aside className="note-margin" aria-label="Details">
          <section className="space-y-1"><h3 className="note-margin__head">On this page</h3><ol className="note-margin__outline"><li className="py-1">Agenda</li><li className="py-1">Budget</li></ol></section>
          <section className="space-y-1"><h3 className="note-margin__head">Connections</h3><p className="text-body text-default">Budget 2027</p><p className="text-body text-default">Saturday 19 December</p></section>
          <p className="flex items-center gap-2 text-muted"><Icon name="history" size="sm" />Version history</p>
          <section className="space-y-1"><h3 className="note-margin__head">Info</h3><p className="text-meta text-muted">28 words · created 19 Dec</p></section>
        </aside>
      </div>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/notes-atlas', tags: ['no-visual', '!autodocs'], parameters: { layout: 'fullscreen' } }
export default meta
export const HHome: StoryObj = { name: 'H: Notes home', render: () => <Home /> }
export const HNote: StoryObj = { name: 'H: Note page', render: () => <NotePage /> }
