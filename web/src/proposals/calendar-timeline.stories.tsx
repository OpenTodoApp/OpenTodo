import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Icon, type HueName, type IconName } from '../ui'

// Design proposal for OpenSpec change calendar-timeline (docs/design-system.md "Proposing a design"):
// tasks and calendar events of 1, 3 or 7 days on a line, ticked off where they stand.
// A "Line": the day is a line of capsules as tall as they are long, with the free time between
// them; 3 days and the week put the same capsules side by side on shared hours.
// B "Grid": today's hour grid gains a circle in each task's block and 3 days in the range switch.
// The last two stories are the iPhone widget of the same day (ios-agenda-widget).
// Fixture data; deleted when the change is archived.

type Item = { id: string; title: string; at: number; min: number; hue: HueName; icon: IconName; event?: boolean; done?: boolean }
const h = (hour: number, minute = 0) => hour * 60 + minute
const WEEK: { name: string; num: number; items: Item[] }[] = [
  { name: 'Mon', num: 12, items: [
    { id: 'a1', title: 'Weekly plan', at: h(9), min: 30, hue: 'violet', icon: 'list', done: true },
    { id: 'a2', title: 'Client call', at: h(11), min: 60, hue: 'slate', icon: 'calendar-days', event: true },
    { id: 'a3', title: 'Invoices', at: h(14), min: 90, hue: 'teal', icon: 'folder', done: true }] },
  { name: 'Tue', num: 13, items: [
    { id: 'b1', title: 'Swim', at: h(8), min: 45, hue: 'green', icon: 'leaf', done: true },
    { id: 'b2', title: 'Write the brief', at: h(10), min: 120, hue: 'teal', icon: 'folder', done: true },
    { id: 'b3', title: 'Team retro', at: h(15), min: 60, hue: 'slate', icon: 'calendar-days', event: true }] },
  { name: 'Wed', num: 14, items: [
    { id: 'c1', title: 'Morning run', at: h(8), min: 45, hue: 'green', icon: 'leaf', done: true },
    { id: 'c2', title: 'Standup', at: h(9, 30), min: 15, hue: 'slate', icon: 'calendar-days', event: true },
    { id: 'c3', title: 'Get three quotes for the kitchen', at: h(10), min: 90, hue: 'orange', icon: 'folder' },
    { id: 'c4', title: 'Lunch with Marta', at: h(13), min: 60, hue: 'slate', icon: 'calendar-days', event: true },
    { id: 'c5', title: 'Plan the team offsite', at: h(14), min: 60, hue: 'teal', icon: 'folder' },
    { id: 'c6', title: 'Call the plumber', at: h(16, 30), min: 15, hue: 'orange', icon: 'folder' }] },
  { name: 'Thu', num: 15, items: [
    { id: 'd1', title: 'Dentist', at: h(9), min: 60, hue: 'slate', icon: 'calendar-days', event: true },
    { id: 'd2', title: 'Offsite agenda', at: h(11), min: 60, hue: 'teal', icon: 'folder' },
    { id: 'd3', title: 'Order the hinges', at: h(15), min: 30, hue: 'orange', icon: 'folder' }] },
  { name: 'Fri', num: 16, items: [
    { id: 'e1', title: 'Morning run', at: h(8), min: 45, hue: 'green', icon: 'leaf' },
    { id: 'e2', title: 'Demo', at: h(14), min: 60, hue: 'slate', icon: 'calendar-days', event: true }] },
  { name: 'Sat', num: 17, items: [{ id: 'f1', title: 'Paint the fence', at: h(10), min: 180, hue: 'orange', icon: 'folder' }] },
  { name: 'Sun', num: 18, items: [{ id: 'g1', title: 'Weekly review', at: h(17), min: 45, hue: 'violet', icon: 'list' }] },
]
const TODAY = 2
const NOW = h(12, 10)
const FROM = h(7)
const TO = h(19)
const PX = 0.95
const ANYTIME: Item = { id: 'u1', title: 'Renew passport', at: 0, min: 0, hue: 'pink', icon: 'folder' }

const clock = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
const length = (m: number) => [m >= 60 && `${Math.floor(m / 60)}h`, m % 60 && `${m % 60}m`].filter(Boolean).join(' ')

function useTicks() {
  const [done, setDone] = useState<Record<string, boolean>>(() => Object.fromEntries(WEEK.flatMap((d) => d.items).map((i) => [i.id, !!i.done])))
  return [done, (id: string) => setDone({ ...done, [id]: !done[id] })] as const
}
type Ticks = ReturnType<typeof useTicks>

function Tick({ item, ticks: [done, toggle], small }: { item: Item; ticks: Ticks; small?: boolean }) {
  const on = !!done[item.id]
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={item.title} onClick={() => toggle(item.id)} data-hue={item.hue}
      className={`touch-target flex shrink-0 items-center justify-center rounded-full border-2 border-[var(--hue-solid)] ${small ? 'size-4' : 'size-6'} ${on ? 'bg-[var(--hue-solid)] text-canvas' : ''}`}>
      {on && <Icon name="check" size={small ? 'xs' : 'sm'} />}
    </button>
  )
}

function Range({ span }: { span: 1 | 3 | 7 }) {
  return (
    <span className="flex rounded-control border border-default text-meta" role="group" aria-label="Calendar range">
      {([[1, 'Day'], [3, '3 days'], [7, 'Week'], [30, 'Month']] as const).map(([n, label]) => (
        <span key={n} aria-current={n === span || undefined} className={`px-2 py-1 ${n === span ? 'bg-sunken font-medium text-strong dark:bg-raised' : 'text-muted'}`}>{label}</span>
      ))}
    </span>
  )
}

function Page({ title, span, children }: { title: string; span: 1 | 3 | 7; children: ReactNode }) {
  return (
    <div className="-m-4 min-h-[48rem] bg-canvas px-4 pb-8 pt-4 text-default">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-body font-semibold text-strong">{title}</h1>
        <span className="ms-auto"><Range span={span} /></span>
      </div>
      {children}
    </div>
  )
}

/** The week above a single day: the days, their load, today chosen. */
function DayStrip() {
  return (
    <div className="mb-5 grid max-w-[40rem] grid-cols-7 gap-1">
      {WEEK.map((d, i) => (
        <span key={d.num} aria-current={i === TODAY ? 'date' : undefined} className={`flex flex-col items-center gap-0.5 rounded-control py-1.5 text-meta ${i === TODAY ? 'bg-accent font-semibold text-on-accent' : 'text-muted'}`}>
          <span>{d.name}</span><span className="tabular-nums">{d.num}</span>
          <span className="flex h-1.5 gap-0.5" aria-hidden="true">{d.items.slice(0, 4).map((it) => <span key={it.id} data-hue={it.hue} className={`size-1.5 rounded-full ${i === TODAY ? 'bg-current' : 'bg-[var(--hue-solid)]'}`} />)}</span>
        </span>
      ))}
    </div>
  )
}

function LineDay() {
  const ticks = useTicks()
  const items = WEEK[TODAY].items
  return (
    <Page title="Wednesday, 14 October" span={1}>
      <DayStrip />
      <div className="max-w-[40rem]">
        <div className="mb-3 flex items-center gap-3 rounded-control bg-surface px-3 py-2.5">
          <span className="text-meta text-muted">Any time</span><span className="min-w-0 flex-1 truncate text-body text-strong">{ANYTIME.title}</span><Tick item={ANYTIME} ticks={ticks} />
        </div>
        <ol>
          {items.map((it, i) => {
            const next = items[i + 1]
            const end = it.at + it.min
            const free = next ? next.at - end : 0
            const now = next && NOW >= end && NOW < next.at
            const done = ticks[0][it.id] || (it.event && end < NOW)
            return (
              <li key={it.id}>
                <div className="flex gap-3">
                  <span className="w-11 shrink-0 pt-2.5 text-end text-meta tabular-nums text-muted">{clock(it.at)}</span>
                  <span data-hue={it.hue} style={{ height: Math.max(44, Math.min(120, it.min * 1.05)) }}
                    className={`flex w-11 shrink-0 items-center justify-center rounded-full ${done ? 'bg-[var(--hue-soft)] text-[var(--hue-text)]' : 'bg-[var(--hue-solid)] text-canvas'}`}>
                    <Icon name={it.icon} size="md" />
                  </span>
                  <span className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                    <span className={`text-body font-medium ${done ? 'text-muted' : 'text-strong'} ${ticks[0][it.id] ? 'line-through' : ''}`}>{it.title}</span>
                    <span className="text-meta tabular-nums text-muted">{clock(it.at)}–{clock(end)} · {length(it.min)}</span>
                  </span>
                  {!it.event && <span className="flex items-center"><Tick item={it} ticks={ticks} /></span>}
                </div>
                {next && (
                  <div className="flex items-center gap-3" style={{ height: free >= 30 ? 44 : 14 }}>
                    <span className="w-11 shrink-0 text-end text-meta font-semibold tabular-nums text-accent">{now ? clock(NOW) : ''}</span>
                    <span className="flex h-full w-11 shrink-0 justify-center"><span className={`h-full border-s-2 ${free >= 30 ? 'border-dashed' : ''} ${now ? 'border-accent' : 'border-default'}`} /></span>
                    {free >= 30 && <span className="text-meta text-muted">{length(now ? next.at - NOW : free)} free</span>}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </Page>
  )
}

const top = (m: number) => (m - FROM) * PX
function Hours() {
  return (
    <div className="relative w-9 shrink-0" style={{ height: top(TO) }}>
      {Array.from({ length: 7 }, (_, i) => FROM + i * 120).filter((m) => m < TO).map((m) => <span key={m} className="absolute end-1 -translate-y-1/2 text-hint tabular-nums text-muted" style={{ top: top(m) }}>{clock(m)}</span>)}
    </div>
  )
}

/** The shared frame of the 3-day and week views: the hours, a head per day, a column each. */
function Columns({ days, column }: { days: typeof WEEK; column: (d: (typeof WEEK)[number]) => ReactNode }) {
  return (
    <div>
      <div className="flex ps-9">
        {days.map((d) => <h2 key={d.num} className={`min-w-0 flex-1 pb-4 text-center text-meta ${d.num === 14 ? 'font-semibold text-accent' : 'text-muted'}`}>{d.name} <span className="tabular-nums">{d.num}</span></h2>)}
      </div>
      <div className="flex">
        <Hours />
        {days.map((d) => (
          <div key={d.num} className="relative min-w-0 flex-1 border-s border-soft" style={{ height: top(TO) }}>
            {column(d)}
            {d.num === 14 && <span aria-hidden="true" className="absolute inset-x-0 border-t-2 border-accent" style={{ top: top(NOW) }} />}
          </div>
        ))}
      </div>
    </div>
  )
}

function LineColumns({ days, week }: { days: typeof WEEK; week?: boolean }) {
  const ticks = useTicks()
  return (
    <Columns days={days} column={(d) => (
      <>
        <span aria-hidden="true" className={`absolute inset-y-0 border-s-2 border-dashed border-default ${week ? 'start-1/2 md:start-[1.4rem]' : 'start-[1.15rem] md:start-[1.4rem]'}`} />
        {d.items.map((it) => {
          const done = ticks[0][it.id] || (it.event && d.num < 14)
          return (
            <div key={it.id} className={`absolute inset-x-1 flex gap-1.5 md:gap-2 ${week ? 'justify-center md:justify-start' : ''}`} style={{ top: top(it.at), height: Math.max(26, it.min * PX) }}>
              <span data-hue={it.hue} className={`flex h-full w-7 shrink-0 items-center justify-center rounded-full md:w-9 ${done ? 'bg-[var(--hue-soft)] text-[var(--hue-text)]' : 'bg-[var(--hue-solid)] text-canvas'}`}>
                <Icon name={ticks[0][it.id] ? 'check' : it.icon} size="sm" />
              </span>
              <span className={`min-w-0 flex-1 ${week ? 'hidden md:block' : ''}`}>
                <span className={`line-clamp-2 text-meta font-medium leading-tight ${done ? 'text-muted' : 'text-strong'} ${ticks[0][it.id] ? 'line-through' : ''}`}>{it.title}</span>
                {it.min >= 45 && <span className="text-hint tabular-nums text-muted">{clock(it.at)}</span>}
              </span>
              {!it.event && <span className={week ? 'hidden pt-0.5 md:block' : 'pt-0.5'}><Tick item={it} ticks={ticks} small /></span>}
            </div>
          )
        })}
      </>
    )} />
  )
}

function GridColumns({ days, week }: { days: typeof WEEK; week?: boolean }) {
  const ticks = useTicks()
  return (
    <Columns days={days} column={(d) => (
      <>
        {Array.from({ length: 12 }, (_, i) => <span key={i} aria-hidden="true" className="absolute inset-x-0 border-t border-soft" style={{ top: i * 60 * PX }} />)}
        {d.items.map((it) => (
          <div key={it.id} data-hue={it.hue} style={{ top: top(it.at), height: Math.max(22, it.min * PX) }}
            className={`ui-block absolute inset-x-0.5 flex items-start gap-1 overflow-hidden px-1 py-0.5 text-meta ${it.event ? 'ui-block--event' : ''} ${ticks[0][it.id] ? 'ui-block--past' : ''}`}>
            {!it.event && <span className={week ? 'hidden md:block' : ''}><Tick item={it} ticks={ticks} small /></span>}
            <span className={`min-w-0 flex-1 leading-tight ${it.min >= 45 ? 'line-clamp-2' : 'truncate'} ${ticks[0][it.id] ? 'line-through' : ''}`}>{it.title}</span>
          </div>
        ))}
      </>
    )} />
  )
}

/** The iPhone widget of the same day: medium (338 × 158 pt) and large (338 × 354 pt). */
function Widget({ large, line }: { large?: boolean; line?: boolean }) {
  const ticks = useTicks()
  const left = WEEK[TODAY].items.filter((it) => it.at + it.min > NOW)
  const rows = large ? WEEK[TODAY].items.slice(1).concat(WEEK[3].items.slice(0, 1)) : left
  return (
    <div className={`flex w-[338px] flex-col rounded-[24px] bg-surface p-4 shadow-2 ${large ? 'h-[354px]' : 'h-[158px]'}`}>
      <div className="mb-2 flex items-baseline gap-2"><span className="text-body font-semibold text-accent">Wed 14</span><span className="text-meta text-muted">{left.length} left</span></div>
      <ol className="flex min-h-0 flex-1 flex-col justify-between">
        {rows.map((it, i) => {
          const tomorrow = it.id === 'd1'
          return (
            <li key={it.id} className="flex items-center gap-2.5">
              {!line && <span className="w-10 shrink-0 text-end text-meta tabular-nums text-muted">{clock(it.at)}</span>}
              {line ? (
                <span className="relative flex w-6 shrink-0 justify-center">
                  {i < rows.length - 1 && <span aria-hidden="true" className="absolute top-full h-4 border-s-2 border-default" />}
                  <span data-hue={it.hue} className="flex size-6 items-center justify-center rounded-full bg-[var(--hue-solid)] text-canvas"><Icon name={it.icon} size="xs" /></span>
                </span>
              ) : <span data-hue={it.hue} className="h-7 w-1 shrink-0 rounded-full bg-[var(--hue-solid)]" />}
              <span className={`min-w-0 flex-1 truncate text-body ${ticks[0][it.id] ? 'text-muted line-through' : 'text-strong'}`}>{it.title}</span>
              {line && <span className="text-meta tabular-nums text-muted">{tomorrow ? 'Thu ' : ''}{clock(it.at)}</span>}
              {!line && tomorrow && <span className="text-meta text-muted">Thu</span>}
              {it.event ? <span className="w-5" /> : <Tick item={it} ticks={ticks} small />}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
const Widgets = ({ line }: { line?: boolean }) => <div className="-m-4 flex flex-wrap gap-6 bg-sunken p-6"><Widget line={line} /><Widget large line={line} /></div>

const meta: Meta = { title: 'Proposals/calendar-timeline', tags: ['no-visual', '!autodocs'] }
export default meta
const near = WEEK.slice(TODAY, TODAY + 3)
export const ALineDay: StoryObj = { name: 'A: Line, day', render: () => <LineDay /> }
export const ALine3Days: StoryObj = { name: 'A: Line, 3 days', render: () => <Page title="14–16 October" span={3}><LineColumns days={near} /></Page> }
export const ALineWeek: StoryObj = { name: 'A: Line, week', render: () => <Page title="12–18 October" span={7}><LineColumns days={WEEK} week /></Page> }
export const BGrid3Days: StoryObj = { name: 'B: Grid, 3 days', render: () => <Page title="14–16 October" span={3}><GridColumns days={near} /></Page> }
export const BGridWeek: StoryObj = { name: 'B: Grid, week', render: () => <Page title="12–18 October" span={7}><GridColumns days={WEEK} week /></Page> }
export const WidgetALine: StoryObj = { name: 'Widget A: Line', render: () => <Widgets line /> }
export const WidgetBList: StoryObj = { name: 'Widget B: List', render: () => <Widgets /> }
