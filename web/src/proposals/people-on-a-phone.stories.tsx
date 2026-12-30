import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { PeopleList } from '../app/people/PeopleList'
import { PersonFace } from '../app/people/PersonFace'
import { everyWords, RING_LABEL } from '../app/people/words'
import { currentLanguage } from '../lib/i18n'
import { around, type Around, type RingId } from '../lib/orbit'
import { hearFrom } from '../lib/touch'
import type { Circle, Person } from '../lib/types'
import { hueFor, Icon, IconButton, SegmentedControl, Select } from '../ui'

// Design proposal for OpenSpec change people-on-a-phone (phase 3 of the People plan): Circles and
// Orbit on a narrow screen; a computer keeps both as they are. Two choices, each its own A and B.
// Circles A: rows like the list's, the colour a mark beside the title, a circle closes. Circles B:
// the coloured cards stay, one line of faces each, the rest behind a tap.
// Orbit A: every ring at once, as many faces as fit and a +N, the names under a tapped ring.
// Orbit B: one circle at a time, with everybody's name, further out the longer it has been.
// Deleted when the change is archived.

/** The maintainer looks at these in Italian. */
const w = (en: string, it: string) => (currentLanguage() === 'it' ? it : en)
const TODAY = '2026-12-29'
const daysAgo = (n: number) => new Date(Date.parse(TODAY) - n * 86_400_000).toISOString().slice(0, 10)
const nothing = () => undefined

const circle = (id: string, en: string, it: string, color: string, every: number) => ({ id, name: w(en, it), color, every, _clock: {} }) as unknown as Circle
const circles = () => [
  circle('family', 'Family', 'Famiglia', '#ef4444', 14),
  circle('close', 'Close friends', 'Amici stretti', '#8b5cf6', 30),
  circle('old', 'Old friends', 'Vecchi amici', '#14b8a6', 90),
  circle('work', 'Work', 'Lavoro', '#3b82f6', 0),
]
const WHO: [string, string, number][] = [
  ['Ada Rossi', 'family', 2], ['Ines Costa', 'family', 56], ['Marco Rossi', 'family', 21], ['Milo Bruno', 'family', 1], ['Quinn Harris', 'family', 9], ['Tom Baker', 'family', 5], ['Ugo Fontana', 'family', 12],
  ['Bruno Conti', 'close', 12], ['Filippo Greco', 'close', 40], ['Marta Ferri', 'close', 47], ['Nora Diaz', 'close', 3], ['Rosa Lombardi', 'close', 24], ['Sofia Orlando', 'close', 8], ['Vera Sala', 'close', 18], ['Yara Nunes', 'close', 27],
  ['Carla Neri', 'old', 130], ['Gita Shah', 'old', 20], ['Kim Novak', 'old', 64], ['Lena Meyer', 'old', 35], ['Will Park', 'old', 75], ['Xenia Lang', 'old', 88],
  ['Dana Weiss', 'work', 6], ['Jonas Berg', 'work', 30], ['Olga Petrov', 'work', 90],
]
const people = WHO.map(([name, c, days]) => ({ id: `p-${name.toLowerCase().replace(' ', '-')}`, name, circle_ids: [c], heard_on: daysAgo(days), _clock: {} }) as unknown as Person)
const inside = (c: Circle) => people.filter((p) => p.circle_ids?.includes(c.id))
const dueNow = () => new Set(hearFrom(people, circles(), TODAY).map((d) => d.person.id))
const first = (p: Person) => p.name.split(' ')[0]
const Rows = ({ who }: { who: readonly Person[] }) => <PeopleList people={who} circles={[]} due={dueNow()} open={new Map()} today={TODAY} />

function Page({ view, children }: { view: 'circles' | 'orbit'; children: ReactNode }) {
  return (
    <div className="relative mx-auto min-h-[46rem] max-w-md">
      <h1 className="pt-3 pb-4 text-display text-strong">{w('People', 'Persone')}</h1>
      <SegmentedControl fill label={w('Show', 'Mostra')} value={view} onChange={nothing} className="mb-5 w-full"
        options={[{ id: 'all', label: w('Everyone', 'Tutti') }, { id: 'circles', label: w('Circles', 'Cerchie') }, { id: 'orbit', label: w('Orbit', 'Orbita') }, { id: 'places', label: w('Places', 'Luoghi') }] as { id: 'circles' | 'orbit'; label: string }[]} />
      {children}
    </div>
  )
}

/** Three of them over each other, for a circle that is closed. */
const Stack = ({ who }: { who: readonly Person[] }) => (
  <span className="flex shrink-0 -space-x-1 rtl:space-x-reverse">{who.slice(0, 3).map((p) => <PersonFace key={p.id} person={p} size="sm" className="ring-2 ring-canvas" />)}</span>
)

function CirclesRows({ open: start }: { open: string[] }) {
  const [open, setOpen] = useState(start)
  return (
    <Page view="circles">
      <div className="space-y-2">
        {circles().map((c) => {
          const who = inside(c)
          const on = open.includes(c.id)
          return (
            <section key={c.id} data-hue={hueFor(c.color)}>
              <header className="flex items-center gap-1">
                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? open.filter((x) => x !== c.id) : [...open, c.id])} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-start">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-hue-soft text-meta font-semibold tabular-nums text-hue">{who.length}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-h3 text-strong">{c.name}</span>{!!c.every && <span className="block text-meta text-hue">{everyWords(c.every)}</span>}</span>
                  {!on && <Stack who={who} />}
                  <Icon name={on ? 'chevron-down' : 'chevron-right'} size="sm" className="text-muted" />
                </button>
                <IconButton icon="ellipsis" size="sm" label={w('Actions', 'Azioni')} onClick={nothing} />
              </header>
              {on && <Rows who={who} />}
            </section>
          )
        })}
      </div>
    </Page>
  )
}

function CirclesCards({ open: start }: { open: string }) {
  const [open, setOpen] = useState(start)
  return (
    <Page view="circles">
      <div className="space-y-3">
        {circles().map((c) => {
          const who = inside(c)
          const on = open === c.id
          const shown = who.length <= 5 ? who : who.slice(0, 4)
          return (
            <section key={c.id} data-hue={hueFor(c.color)} className="rounded-card bg-hue-soft p-3">
              <header className="flex items-center gap-2 ps-1">
                <h2 className="min-w-0 truncate text-h3 text-strong">{c.name}</h2>
                {!!c.every && <span className="shrink-0 text-meta text-hue">{everyWords(c.every)}</span>}
                <span className="ms-auto flex">{on && <IconButton icon="chevron-down" size="sm" className="rotate-180" label={w('Close', 'Chiudi')} onClick={() => setOpen('')} />}<IconButton icon="ellipsis" size="sm" label={w('Actions', 'Azioni')} onClick={nothing} /></span>
              </header>
              {on ? <div className="mt-2 rounded-card bg-surface px-3 py-1 dark:bg-raised"><Rows who={who} /></div> : <ul className="mt-1 grid grid-cols-5">
                {shown.map((p) => (
                  <li key={p.id} className="min-w-0"><button type="button" className="flex w-full flex-col items-center py-1.5">
                    <PersonFace person={p} size="lg" className="ring-3 ring-canvas" />
                    <span className="mt-1.5 w-full truncate text-center text-meta text-strong">{first(p)}</span>
                  </button></li>
                ))}
                {shown.length < who.length && <li><button type="button" onClick={() => setOpen(c.id)} className="flex w-full flex-col items-center py-1.5"><span className="flex size-10 items-center justify-center rounded-full bg-canvas text-meta font-semibold text-hue">+{who.length - shown.length}</span></button></li>}
              </ul>}
            </section>
          )
        })}
      </div>
    </Page>
  )
}

const You = () => <span className="absolute start-1/2 top-1/2 flex size-9 -translate-1/2 items-center justify-center rounded-full bg-accent text-meta font-semibold text-on-accent">{w('You', 'Tu')}</span>
const px = (n: number) => `${n / 3.58}%`

const RING: { id: RingId; r: number; every: number; fit: number; gap: number }[] = [
  { id: 'weeks', r: 64, every: 14, fit: 5, gap: 1.05 },
  { id: 'month', r: 110, every: 30, fit: 7, gap: 1 },
  { id: 'months', r: 156, every: 90, fit: 8, gap: 0.6 },
]

function OrbitRings({ ring: start = '' }: { ring?: RingId | '' }) {
  const [ring, setRing] = useState<RingId | ''>(start)
  const all = around(people, circles(), TODAY)
  const on = (every: number) => all.filter((a) => a.every === every)
  const chosen = RING.find((r) => r.id === ring)
  return (
    <Page view="orbit">
      <div className="relative mx-auto aspect-square w-full max-w-[22.375rem]">
        <svg viewBox="0 0 358 358" className="absolute inset-0 h-full w-full" aria-hidden="true">
          {RING.map(({ id, r }) => <circle key={id} cx="179" cy="179" r={r} fill="none" stroke={ring === id ? 'var(--ot-accent)' : 'var(--ot-line-strong)'} strokeWidth={ring === id ? 2 : 1} strokeDasharray={ring === id ? undefined : '2 4'} strokeLinecap="round" />)}
        </svg>
        <You />
        {RING.map(({ id, r, every, fit, gap }, k) => {
          const who = on(every)
          // Whoever it has been longest with is shown; then by name, so a face keeps its side.
          const seen = who.length > fit ? who.slice(0, fit - 1) : who
          const slots: (Around | null)[] = [...[...seen].sort((a, b) => a.person.name.localeCompare(b.person.name)), ...(who.length > fit ? [null] : [])]
          const free = 2 * Math.PI - 2 * gap
          return (
            <div key={id} className={ring && ring !== id ? 'opacity-35' : ''}>
              <button type="button" aria-pressed={ring === id} onClick={() => setRing(ring === id ? '' : id)} className={`absolute start-1/2 z-10 -translate-1/2 rounded-control bg-canvas px-1.5 text-hint whitespace-nowrap ${ring === id ? 'font-semibold text-accent' : 'text-muted'}`} style={{ top: px(179 + r), minHeight: 0 }}>{RING_LABEL[id]()}</button>
              {slots.map((a, i) => {
                const angle = Math.PI / 2 + gap + ((i + (k % 2 ? 0.35 : 0.5)) / slots.length) * free
                const out = r + (a && a.away > 1 ? 4 : 0)
                return (
                  <span key={a?.person.id ?? 'more'} className="absolute flex -translate-1/2" style={{ left: px(179 + out * Math.cos(angle)), top: px(179 + out * Math.sin(angle)) }}>
                    {a ? <PersonFace person={a.person} size="fill" className="size-9.5! text-meta" /> : <span className="flex size-9.5 items-center justify-center rounded-full border border-default bg-surface text-meta font-semibold text-default dark:bg-raised">+{who.length - seen.length}</span>}
                  </span>
                )
              })}
            </div>
          )
        })}
      </div>
      <h2 className="mt-4 flex items-center gap-2 pb-1 text-meta font-semibold text-muted">
        {chosen ? RING_LABEL[chosen.id]() : w('Furthest away', 'Più lontani')}{chosen && <span className="font-normal tabular-nums">{on(chosen.every).length}</span>}
      </h2>
      <Rows who={(chosen ? on(chosen.every) : all).map((a) => a.person)} />
    </Page>
  )
}

function OrbitOne({ of }: { of: string }) {
  const [id, setId] = useState(of)
  const c = circles().find((x) => x.id === id)!
  const all = around(inside(c), circles(), TODAY)
  const here = [...all].sort((a, b) => a.person.name.localeCompare(b.person.name)).slice(0, 8)
  const [cx, cy, ring] = [179, 172, 116]
  return (
    <Page view="orbit">
      <Select aria-label={w('Circle', 'Cerchia')} value={id} onChange={(e) => setId(e.target.value)} className="w-auto">
        {circles().filter((x) => x.every).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </Select>
      <div className="relative mx-auto mt-2 w-full max-w-[22.375rem]" style={{ aspectRatio: '358 / 350' }}>
        <svg viewBox="0 0 358 350" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx={cx} cy={cy} r={ring} fill="var(--ot-accent)" fillOpacity="0.06" stroke="var(--ot-line-strong)" strokeDasharray="2 4" strokeLinecap="round" />
        </svg>
        <span className="absolute flex size-10 -translate-1/2 items-center justify-center rounded-full bg-accent text-meta font-semibold text-on-accent" style={{ left: '50%', top: `${cy / 3.5}%` }}>{w('You', 'Tu')}</span>
        <span className="absolute -translate-1/2 bg-canvas px-1.5 text-hint whitespace-nowrap text-muted" style={{ left: '50%', top: `${(cy + ring) / 3.5}%` }}>{everyWords(c.every!)}</span>
        {here.map((a, i) => {
          const angle = Math.PI / 2 + 0.5 + ((i + 0.5) / here.length) * (2 * Math.PI - 1)
          const out = 90 + Math.min(2, a.away) * 26
          return (
            <button key={a.person.id} type="button" className="absolute flex w-18 -translate-x-1/2 flex-col items-center" style={{ left: px(cx + out * Math.cos(angle)), top: `${(cy + out * Math.sin(angle) - 26) / 3.5}%` }}>
              <PersonFace person={a.person} size="lg" className="ring-3 ring-canvas" />
              <span className="mt-1 max-w-full truncate rounded-control bg-canvas/80 px-1 text-meta leading-tight text-strong">{first(a.person)}</span>
            </button>
          )
        })}
      </div>
      <h2 className="mt-2 pb-1 text-meta font-semibold text-muted">{w('Furthest away', 'Più lontani')}</h2>
      <Rows who={all.map((a) => a.person)} />
    </Page>
  )
}

const meta: Meta = { title: 'Proposals/people-on-a-phone', tags: ['no-visual', '!autodocs'] }
export default meta
export const CirclesA: StoryObj = { name: 'Circles A: Rows', render: () => <CirclesRows open={['family']} /> }
export const CirclesAClosed: StoryObj = { name: 'Circles A: All closed', render: () => <CirclesRows open={[]} /> }
export const CirclesB: StoryObj = { name: 'Circles B: Cards with a line of faces', render: () => <CirclesCards open="" /> }
export const CirclesBOpen: StoryObj = { name: 'Circles B: One opened', render: () => <CirclesCards open="family" /> }
export const OrbitA: StoryObj = { name: 'Orbit A: Every ring', render: () => <OrbitRings /> }
export const OrbitARing: StoryObj = { name: 'Orbit A: A ring tapped', render: () => <OrbitRings ring="month" /> }
export const OrbitB: StoryObj = { name: 'Orbit B: One circle', render: () => <OrbitOne of="family" /> }
export const OrbitBOther: StoryObj = { name: 'Orbit B: Another circle', render: () => <OrbitOne of="close" /> }
