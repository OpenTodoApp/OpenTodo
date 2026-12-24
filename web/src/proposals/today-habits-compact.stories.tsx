import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Icon } from '../ui'
import { DayMark } from '../app/habits/DayMark'

// Today's habits, more compact (pixari 2026-12-24: the wide strip's cards take a lot of
// room and the names don't all read). One story per alternative, the strip above three
// of Today's tasks, so the room each one takes shows. The phone keeps its one Habits row.
interface H { title: string; hue: string; kept?: boolean; measure?: string }
const HABITS: H[] = [
  { title: 'Creatine', hue: 'cyan', measure: 'Back on track' },
  { title: 'Supplement - B12', hue: 'blue', kept: true, measure: 'Back on track' },
  { title: 'Training', hue: 'teal' },
  { title: 'Supplement - D & Zinc', hue: 'lime' },
  { title: 'Supplement - Magnesium', hue: 'blue', measure: '1 of last 1' },
]
const TASKS = ['Send the invoice', 'Call the plumber about the kitchen tap', 'Book the dentist']
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

function Tasks() {
  return (
    <div className="mt-1">
      <p className="mb-1 px-2 text-meta font-medium text-muted">Today</p>
      <ul>
        {TASKS.map((t) => (
          <li key={t} className="flex min-h-10 items-center gap-3 border-b border-soft px-2 py-2 text-body text-default">
            <span aria-hidden className="h-[18px] w-[18px] shrink-0 rounded-full border-2 border-input" />{t}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="-m-4 min-h-[22rem] bg-canvas p-4 sm:p-8">
      <div className="mx-auto max-w-[56rem]">
        <h1 className="mb-5 px-2 text-title font-semibold text-strong">Today</h1>
        {children}
        <Tasks />
      </div>
    </div>
  )
}

function Heading({ children }: { children?: React.ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline gap-2 px-2">
      <button type="button" className={`rounded-control text-meta font-medium text-muted hover:text-default ${focus}`}>Habits</button>
      {children}
    </div>
  )
}

/** A small mark (20 px) for one line of text: the day mark's look, at a row's size. */
function SmallMark({ kept }: { kept?: boolean }) {
  return kept
    ? <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-hue-solid bg-hue-solid text-surface"><Icon name="check" size="xs" /></span>
    : <span aria-hidden className="h-5 w-5 shrink-0 rounded-full border-2 border-hue-solid" />
}

/** Now: one card per habit, a 32 px mark, the title and its measure on two lines. */
function Now() {
  return (
    <Page>
      <section className="mb-4 px-2">
        <p className="mb-1.5 text-meta font-medium text-muted">Habits</p>
        <ul className="flex flex-wrap gap-2">
          {HABITS.map((h) => (
            <li key={h.title} data-hue={h.hue} className={`flex max-w-[min(16rem,100%)] items-center gap-2 rounded-card border px-2 py-2 ${h.kept ? 'ui-group-tint border-transparent' : 'border-default bg-surface dark:bg-raised'}`}>
              <span className="touch-target flex items-center justify-center"><DayMark state={h.kept ? 'done' : 'pending'} later={false} size="lg" /></span>
              <span className="flex min-h-9 min-w-0 flex-col">
                <span className="line-clamp-2 text-body text-default">{h.title}</span>
                {h.measure && <span className="whitespace-nowrap text-hint text-muted">{h.measure}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  )
}

/** A · Pills: one line per habit, a 20 px mark and the whole name, no border; they flow onto more lines. The measure moves to the habit's page. */
function Pills() {
  const [kept, setKept] = useState(() => new Set(HABITS.filter((h) => h.kept).map((h) => h.title)))
  const toggle = (t: string) => setKept((k) => { const n = new Set(k); if (n.has(t)) n.delete(t); else n.add(t); return n })
  return (
    <Page>
      <section className="mb-5">
        <Heading />
        <ul className="flex flex-wrap gap-1.5 px-1">
          {HABITS.map((h) => (
            <li key={h.title} data-hue={h.hue}>
              <button type="button" onClick={() => toggle(h.title)}
                className={`flex h-8 items-center gap-2 rounded-full ps-1.5 pe-3 text-body ${kept.has(h.title) ? 'ui-group-tint text-muted' : 'bg-sunken text-default hover:bg-hover'} ${focus}`}>
                <SmallMark kept={kept.has(h.title)} />{h.title}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  )
}

function Row({ h }: { h: H }) {
  return (
    <li data-hue={h.hue} className="flex min-h-9 items-center gap-2.5 rounded-control px-2 py-1 hover:bg-hover">
      <SmallMark kept={h.kept} />
      <span className={`min-w-0 truncate text-body ${h.kept ? 'text-muted' : 'text-default'}`}>{h.title}</span>
      {h.measure && <span className="shrink-0 text-meta text-faint tabular-nums">{h.measure}</span>}
    </li>
  )
}

/** B · Rows: like Today's tasks but quieter, a 20 px mark, the name and its measure at the end; two columns on a wide list. */
function Rows() {
  return (
    <Page>
      <section className="mb-5">
        <Heading />
        <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">{HABITS.map((h) => <Row key={h.title} h={h} />)}</ul>
      </section>
    </Page>
  )
}

/** C · One line: the phone's Habits row on every width, "1 of 5" and the marks; it opens in place into B's rows. */
function OneLine({ open: start = false }: { open?: boolean }) {
  const [open, setOpen] = useState(start)
  const kept = HABITS.filter((h) => h.kept).length
  return (
    <Page>
      <section className="mb-5">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className={`flex h-10 w-full items-center gap-3 rounded-control px-2 text-start hover:bg-hover ${focus}`}>
          <span aria-hidden className="flex shrink-0 -space-x-1">
            {HABITS.map((h) => <span key={h.title} data-hue={h.hue} className="flex shrink-0 rounded-full ring-2 ring-canvas"><SmallMark kept={h.kept} /></span>)}
          </span>
          <span className="text-body font-medium text-default">Habits</span>
          <span className="text-body text-muted tabular-nums">{kept} of {HABITS.length}</span>
          <Icon name="chevron-down" size="sm" className={`text-faint ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && <ul className="mt-1 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">{HABITS.map((h) => <Row key={h.title} h={h} />)}</ul>}
      </section>
    </Page>
  )
}

const meta: Meta = { title: 'Proposals/today-habits-compact', tags: ['no-visual', '!autodocs'] }
export default meta
export const Now_: StoryObj = { name: 'Now', render: () => <Now /> }
export const APills: StoryObj = { name: 'A: Pills', render: () => <Pills /> }
export const BRows: StoryObj = { name: 'B: Rows', render: () => <Rows /> }
export const COneLine: StoryObj = { name: 'C: One line', render: () => <OneLine /> }
export const COneLineOpen: StoryObj = { name: 'C: One line, open', render: () => <OneLine open /> }
