import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Icon, IconButton, ListGroupHeader } from '../ui'

// Design proposal for OpenSpec change hide-empty-sections (docs/design-system.md
// "Proposing a design"; Factory OT-1486, idea OT-1395). A grocery list sorted into aisles,
// with Display options → Empty sections → Hide. The three variants differ only in how the
// hidden sections are announced: A one line at the end, B the names at the end, each a way
// to add straight into that aisle, C a thin line in their own place. Fixture data; deleted
// when the change is archived.

type Section = { name: string; tasks: { t: string; meta?: string }[] }
const GROCERIES: Section[] = [
  { name: 'Fruit and veg', tasks: [{ t: 'Apples' }, { t: 'Bananas' }, { t: 'Spinach', meta: '2 bags' }] },
  { name: 'Bakery', tasks: [] },
  { name: 'Dairy', tasks: [{ t: 'Milk', meta: '2 l' }, { t: 'Greek yogurt' }] },
  { name: 'Meat and fish', tasks: [] },
  { name: 'Frozen', tasks: [] },
  { name: 'Pantry', tasks: [{ t: 'Pasta' }, { t: 'Olive oil' }] },
  { name: 'Drinks', tasks: [] },
  { name: 'Household', tasks: [] },
]
const empty = GROCERIES.filter((s) => s.tasks.length === 0)

function Row({ t, meta }: { t: string; meta?: string }) {
  return (
    <div className="flex min-h-10 items-center gap-3 px-2 text-body">
      <span aria-hidden className="size-4.5 shrink-0 rounded-full border-[1.5px] border-strong" />
      <span className="min-w-0 flex-1 truncate text-default">{t}</span>
      {meta && <span className="text-meta text-muted">{meta}</span>}
    </div>
  )
}

function SectionBlock({ s }: { s: Section }) {
  return (
    <section className="mb-3">
      <ListGroupHeader title={s.name} kind="named" count={s.tasks.length}
        actions={<IconButton icon="plus" size="sm" label={`Add a task to ${s.name}`} />} />
      {s.tasks.map((r) => <Row key={r.t} {...r} />)}
    </section>
  )
}

/** The list page: title and the display button; full width on a phone, a centred column on a computer. */
function ListPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[760px] bg-canvas text-default">
      <div className="mx-auto w-full max-w-[44rem] px-4 pb-10 pt-6 sm:px-8 sm:pt-10">
        <div className="mb-5 flex items-center gap-2">
          <Icon name="shopping-cart" size="md" className="text-muted" />
          <h1 className="flex-1 text-h2 font-semibold text-strong">Groceries</h1>
          <IconButton icon="sliders-horizontal" label="Display options" />
          <IconButton icon="ellipsis" label="List menu" />
        </div>
        {children}
      </div>
    </div>
  )
}

// ------------------------------------------------------------ A · one line at the end

function OneLine() {
  const [shown, setShown] = useState(false)
  const list = shown ? GROCERIES : GROCERIES.filter((s) => s.tasks.length > 0)
  return (
    <ListPage>
      {list.map((s) => <SectionBlock key={s.name} s={s} />)}
      <div className="mt-2 flex items-center gap-1 border-t border-soft px-1 pt-3 text-meta text-muted" data-empty-sections>
        <Icon name="eye-off" size="xs" className="text-faint" />
        <span>{shown ? 'Showing empty sections' : `${empty.length} empty sections`}</span>
        <button type="button" className="rounded-chip px-1.5 py-0.5 text-meta text-accent hover:bg-sunken" aria-expanded={shown} onClick={() => setShown((v) => !v)}>
          {shown ? 'Hide' : 'Show'}
        </button>
      </div>
    </ListPage>
  )
}

// ------------------------------------------------------------ B · the names at the end

function Names() {
  return (
    <ListPage>
      {GROCERIES.filter((s) => s.tasks.length > 0).map((s) => <SectionBlock key={s.name} s={s} />)}
      <div className="mt-2 border-t border-soft px-1 pt-3" data-empty-sections>
        <p id="empty-names" className="mb-2 text-meta text-muted">Empty</p>
        <div role="group" aria-labelledby="empty-names" className="flex flex-wrap gap-1.5">
          {empty.map((s) => (
            <button key={s.name} type="button" aria-label={`Add a task to ${s.name}`}
              className="touch-target inline-flex items-center gap-1 rounded-chip border border-soft px-2.5 py-1 text-meta text-muted hover:border-strong hover:text-strong">
              <Icon name="plus" size="xs" />{s.name}
            </button>
          ))}
        </div>
      </div>
    </ListPage>
  )
}

// ------------------------------------------------------------ C · a thin line in their place

function InPlace() {
  const [open, setOpen] = useState<number | null>(null)
  // Neighbouring empty sections fold into one line where they stand, so the aisles keep their order.
  const runs: (Section | Section[])[] = []
  for (const s of GROCERIES) {
    const last = runs[runs.length - 1]
    if (s.tasks.length > 0) runs.push(s)
    else if (Array.isArray(last)) last.push(s)
    else runs.push([s])
  }
  return (
    <ListPage>
      {runs.map((r, i) => Array.isArray(r) ? (
        open === i ? <div key={i}>{r.map((s) => <SectionBlock key={s.name} s={s} />)}</div> : (
          <button key={i} type="button" aria-expanded={false} onClick={() => setOpen(i)}
            className="mb-3 flex w-full items-center gap-2 rounded-control px-1 py-1 text-start text-meta text-faint hover:bg-sunken hover:text-muted" data-empty-run>
            <span aria-hidden className="w-3 border-t border-soft" />
            <span className="truncate">{r.map((s) => s.name).join(' · ')} · empty</span>
            <span aria-hidden className="flex-1 border-t border-soft" />
          </button>
        )
      ) : <SectionBlock key={r.name} s={r} />)}
    </ListPage>
  )
}

// ------------------------------------------------------------ the option, the same for all three

function Options() {
  const [hide, setHide] = useState(true)
  return (
    <ListPage>
      <div className="ms-auto w-full max-w-[22rem] rounded-[12px] border border-soft bg-raised text-meta shadow-lg" data-display-panel>
        <div className="space-y-2 p-3">
          {[
            ['Group by', 'Section'],
            ['Order by', 'Manual order'],
            ['Completed tasks', 'Hide'],
          ].map(([label, value]) => (
            <div key={label} className="grid grid-cols-[1fr_10rem] items-center gap-3">
              <span className="text-muted">{label}</span>
              <select className="ui-input w-full py-1 text-meta" aria-label={label} defaultValue={value}><option>{value}</option></select>
            </div>
          ))}
          <div className="grid grid-cols-[1fr_10rem] items-center gap-3">
            <span className="font-medium text-strong">Empty sections</span>
            <select className="ui-input w-full py-1 text-meta" aria-label="Empty sections" value={hide ? 'hide' : 'show'} onChange={(e) => setHide(e.target.value === 'hide')}>
              <option value="show">Show</option>
              <option value="hide">Hide</option>
            </select>
          </div>
        </div>
      </div>
    </ListPage>
  )
}

const meta: Meta = { title: 'Proposals/hide-empty-sections', tags: ['no-visual', '!autodocs'] }
export default meta
export const AOneLine: StoryObj = { name: 'A: One line at the end', render: () => <OneLine /> }
export const BNames: StoryObj = { name: 'B: Names at the end', render: () => <Names /> }
export const CInPlace: StoryObj = { name: 'C: Thin line in their place', render: () => <InPlace /> }
export const DisplayOption: StoryObj = { name: 'The option in Display options', render: () => <Options /> }
