import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Avatar, Button, ComboboxPanel, Icon, IconButton, Tooltip } from '../ui'

// OpenSpec change multiple-assignees (#3563): a task assigned to several people of a shared
// project. Each alternative shows the three places a person sees it: the people picker in the
// Who popover, the task rows of the project and the panel's Who line. The data is the same in
// all three (the first person stays `assignee_id`, the others an additive list), so the choice
// is only how it looks. Deleted when the change is archived.

type Person = { id: string; name: string; email: string }
const NONE = 'unassigned'
const ME = 'u-ada'
const PEOPLE: Person[] = [
  { id: NONE, name: 'Unassigned', email: '' },
  { id: ME, name: 'You', email: '' },
  { id: 'u-ben', name: 'Ben Okafor', email: 'ben@example.com' },
  { id: 'u-cleo', name: 'Cleo Rivera', email: 'cleo@example.com' },
  { id: 'u-dan', name: 'Dan Chen', email: 'dan@example.com' },
]
const first = (id: string) => (id === ME ? 'You' : (PEOPLE.find((p) => p.id === id)?.name ?? '').split(' ')[0])
const names = (ids: string[]) => ids.map(first).join(', ')

const ROWS: { title: string; when: string; who: string[] }[] = [
  { title: 'Buy cream, 6 dl', when: 'Today', who: ['u-ben', ME] },
  { title: 'Book the plumber', when: 'Tomorrow', who: ['u-cleo'] },
  { title: 'Paint the hallway', when: 'Sat', who: ['u-ben', 'u-cleo', 'u-dan'] },
  { title: 'Renew the car insurance', when: 'Jan 4', who: [] },
]

function Leading({ p }: { p: Person }) {
  return p.id === NONE
    ? <span className="flex h-6 w-6 items-center justify-center text-faint"><Icon name="circle" /></span>
    : <Avatar id={p.id} name={p.id === ME ? 'Ada Lovelace' : p.name} size="sm" />
}

function Popover({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="w-full max-w-[22rem] rounded-card border border-default bg-surface p-3 shadow-2">
      <div className="mb-2 flex items-center gap-2 text-meta font-semibold text-muted"><Icon name="user-check" size="sm" />{title}</div>
      {children}
    </div>
  )
}

/** The picker with checks: every person toggles; Unassigned clears them all. */
function MultiPicker({ picked, setPicked }: { picked: string[]; setPicked: (ids: string[]) => void }) {
  return (
    <ComboboxPanel label="Assignees" placeholder="Assign to…" source={PEOPLE} multiple pinned={[NONE, ME]}
      selected={picked.length ? picked : [NONE]} getKey={(p) => p.id} getLabel={(p) => p.name}
      getSecondary={(p) => p.email || undefined} rankContext="proposal:assignees" renderLeading={(p) => <Leading p={p} />}
      emptyText="No member matches."
      onPick={(p) => setPicked(p.id === NONE ? [] : picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id])} />
  )
}

/** Overlapping faces, at most three, then "+n". */
function Faces({ ids, size = 'xs' }: { ids: string[]; size?: 'xs' | 'sm' }) {
  const shown = ids.slice(0, 3)
  return (
    <span className="inline-flex shrink-0 items-center">
      {shown.map((id, i) => (
        <span key={id} className={`${i ? '-ms-1.5' : ''} rounded-full ring-2 ring-(--ot-surface)`}>
          <Avatar id={id} name={id === ME ? 'Ada Lovelace' : first(id)} size={size} />
        </span>
      ))}
      {ids.length > 3 && <span className="ms-1 text-meta text-muted">+{ids.length - 3}</span>}
    </span>
  )
}

type Chip = (who: string[]) => ReactNode

/** A project's rows, as a shared project lists them: the people end the row. */
function Rows({ chip }: { chip: Chip }) {
  return (
    <ul className="max-w-[40rem] divide-y divide-(--ot-border) rounded-card border border-default bg-surface">
      {ROWS.map((r) => (
        <li key={r.title} className="flex min-h-11 items-center gap-3 px-3 py-2 text-body">
          <span className="h-[1.125rem] w-[1.125rem] shrink-0 rounded-full border-2 border-strong" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-default">{r.title}</span>
          <span className="shrink-0 text-meta text-accent">{r.when}</span>
          {r.who.length > 0 && (
            <Tooltip label={`Assigned to ${names(r.who)}`}>
              <span className="inline-flex min-w-0 items-center gap-1 text-meta text-muted">{chip(r.who)}</span>
            </Tooltip>
          )}
        </li>
      ))}
    </ul>
  )
}

/** The panel's Who line: its icon, then the people part as a button. */
function WhoLine({ children }: { children: ReactNode }) {
  return (
    <div className="flex max-w-[40rem] items-center gap-2 text-body">
      <span className="flex h-8 w-5 items-center justify-center text-faint" aria-hidden="true"><Icon name="user-check" size="sm" /></span>
      <button type="button" className="inline-flex min-h-8 items-center gap-1.5 rounded-control px-1 text-default hover:bg-hover">{children}</button>
    </div>
  )
}

function Board({ picker, chip, who }: { picker: (picked: string[], set: (ids: string[]) => void) => ReactNode; chip: Chip; who: (ids: string[]) => ReactNode }) {
  const [picked, setPicked] = useState<string[]>(['u-ben', ME])
  return (
    <div className="space-y-6 p-1">
      <section className="space-y-2">
        <h3 className="text-meta font-semibold text-muted">Task panel</h3>
        <WhoLine>{who(picked)}</WhoLine>
        {picker(picked, setPicked)}
      </section>
      <section className="space-y-2">
        <h3 className="text-meta font-semibold text-muted">House, list</h3>
        <Rows chip={chip} />
      </section>
    </div>
  )
}

// A · Checks: the same picker, with a check on each person. The row keeps today's chip,
// with the first name and "+1"; the panel names everyone.
const chipA: Chip = (who) => <><Faces ids={who.slice(0, 1)} /><span className="max-w-28 truncate">{first(who[0])}{who.length > 1 ? ` +${who.length - 1}` : ''}</span></>
function A() {
  return (
    <Board chip={chipA}
      who={(ids) => (ids.length ? <><Faces ids={ids} size="sm" /><span>{names(ids)}</span></> : <span className="text-muted">Unassigned</span>)}
      picker={(picked, set) => <Popover title="Assignees"><MultiPicker picked={picked} setPicked={set} /></Popover>} />
  )
}

// B · One person, and others: the picker stays a single choice for the person in charge; an
// "Also" line under it adds or removes others as chips. Rows and panel say "with".
function AlsoPicker({ picked, setPicked }: { picked: string[]; setPicked: (ids: string[]) => void }) {
  const [adding, setAdding] = useState(false)
  const [main, ...also] = picked
  const others = PEOPLE.filter((p) => p.id !== NONE && p.id !== main && !also.includes(p.id))
  return (
    <div className="space-y-2">
      <ComboboxPanel label="Assignee" placeholder="Assign to…" source={PEOPLE} pinned={[NONE, ME]} selected={[main ?? NONE]}
        getKey={(p) => p.id} getLabel={(p) => p.name} getSecondary={(p) => p.email || undefined}
        rankContext="proposal:assignee-main" renderLeading={(p) => <Leading p={p} />}
        onPick={(p) => setPicked(p.id === NONE ? [] : [p.id, ...also.filter((x) => x !== p.id)])} />
      {main && (
        <div className="border-t border-default pt-2">
          <p className="mb-1.5 text-meta text-muted">Also</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {also.map((id) => (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-sunken py-0.5 ps-0.5 pe-1 text-meta text-default">
                <Avatar id={id} name={first(id)} size="xs" />{first(id)}
                <IconButton icon="x" size="sm" label={`Remove ${first(id)}`} onClick={() => setPicked([main, ...also.filter((x) => x !== id)])} />
              </span>
            ))}
            {!adding && others.length > 0 && <Button variant="ghost" size="sm" icon="plus" onClick={() => setAdding(true)}>Add</Button>}
          </div>
          {adding && (
            <div className="mt-2">
              <ComboboxPanel label="Also assign" placeholder="Add someone…" source={others} selected={[]}
                getKey={(p) => p.id} getLabel={(p) => p.name} rankContext="proposal:assignee-also" renderLeading={(p) => <Leading p={p} />}
                onPick={(p) => { setPicked([main, ...also, p.id]); setAdding(false) }} onClose={() => setAdding(false)} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
const chipB: Chip = (who) => <><Faces ids={who.slice(0, 1)} /><span className="max-w-32 truncate">{first(who[0])}{who.length > 1 ? <span className="text-faint">{` with ${who.length - 1}`}</span> : ''}</span></>
function B() {
  return (
    <Board chip={chipB}
      who={(ids) => (ids.length
        ? <><Faces ids={ids.slice(0, 1)} size="sm" /><span>{first(ids[0])}</span>{ids.length > 1 && <span className="text-muted">· with {names(ids.slice(1))}</span>}</>
        : <span className="text-muted">Unassigned</span>)}
      picker={(picked, set) => <Popover title="Assignee"><AlsoPicker picked={picked} setPicked={set} /></Popover>} />
  )
}

// C · Faces: the picker with checks as in A; rows show only the faces when more than one
// person is assigned (the names are in the tooltip and read by screen readers).
const chipC: Chip = (who) => (who.length > 1
  ? <><Faces ids={who} /><span className="sr-only">{names(who)}</span></>
  : <><Faces ids={who} /><span className="max-w-24 truncate">{first(who[0])}</span></>)
function C() {
  return (
    <Board chip={chipC}
      who={(ids) => (ids.length ? <><Faces ids={ids} size="sm" /><span className="text-muted">{ids.length > 1 ? `${ids.length} people` : first(ids[0])}</span></> : <span className="text-muted">Unassigned</span>)}
      picker={(picked, set) => <Popover title="Assignees"><MultiPicker picked={picked} setPicked={set} /></Popover>} />
  )
}

const meta: Meta = { title: 'Proposals/multiple-assignees', tags: ['no-visual', '!autodocs'] }
export default meta
export const AChecks: StoryObj = { name: 'A: Checks', render: () => <A /> }
export const BAlso: StoryObj = { name: 'B: One person, and others', render: () => <B /> }
export const CFaces: StoryObj = { name: 'C: Faces', render: () => <C /> }
