import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Icon } from '../ui'

// Design proposal for OpenSpec change calm-calendar (docs/design-system.md "Proposing a design").
// The calendar chosen in the clickable prototype, "A · Ordinata": the same views, quieter.
// Day, Week and Month in the switch (Quarter and Plan in the page menu), an all-day row only
// when a day uses it, hour lines only, a task block with its completion circle and an event as
// an outline in its calendar's colour, repeats once; on a phone empty days fold into one line
// and the Month marks days with dots. Fixture data; deleted when the change is archived.

const HUE = { home: '#D98A1A', work: '#1C93B4', none: '#8A93A3', family: '#8B5CF6', team: '#3B82F6' }
type Item = { id: string; day: number; title: string; hue: string; start?: number; min?: number; event?: boolean; done?: boolean; repeat?: 'series' | 'projected'; est?: string; extra?: string }
const ITEMS: Item[] = [
  { id: 'su', day: 23, title: 'Team standup', start: 570, min: 30, event: true, hue: HUE.team },
  { id: 'de', day: 24, title: 'Dentist', start: 660, min: 60, event: true, hue: HUE.family },
  { id: 'w1', day: 23, title: 'Water the plants', hue: HUE.none, done: true },
  { id: 'ce', day: 24, title: 'Christmas Eve dinner', start: 1140, min: 120, event: true, hue: HUE.family },
  { id: 'q', day: 25, title: 'Get three quotes for the kitchen', start: 600, min: 60, hue: HUE.home },
  { id: 'lu', day: 25, title: 'Christmas lunch', start: 750, min: 90, event: true, hue: HUE.family },
  { id: 'o', day: 25, title: 'Plan the team offsite', start: 840, min: 90, hue: HUE.work },
  { id: 'ad', day: 25, title: 'Admin', start: 960, min: 45, hue: HUE.none, extra: '0 of 2' },
  { id: 'p', day: 25, title: 'Renew passport', hue: HUE.none, est: '30m' },
  { id: 'k', day: 25, title: 'Book the kitchen fitters', hue: HUE.home },
  { id: 'w2', day: 25, title: 'Water the plants', hue: HUE.none },
  { id: 'dn', day: 25, title: 'Call the dentist', hue: HUE.none },
  { id: 'r', day: 25, title: 'Read ten pages', hue: HUE.none, repeat: 'series' },
  { id: 'r6', day: 26, title: 'Read ten pages', hue: HUE.none, repeat: 'projected' },
  { id: 'r7', day: 27, title: 'Read ten pages', hue: HUE.none, repeat: 'projected' },
  { id: 'wk', day: 27, title: 'Walk by the river', start: 630, min: 90, event: true, hue: HUE.family },
  { id: 're', day: 28, title: 'Pay the rent', hue: HUE.none },
  { id: 'el', day: 9, title: 'Pay the electricity bill', hue: HUE.none, done: true },
  { id: 'cs', day: 15, title: 'Car service', start: 540, min: 60, hue: HUE.none, done: true },
  { id: 'rt', day: 18, title: 'Team retro', start: 900, min: 60, event: true, hue: HUE.team },
  { id: 'ny', day: 31, title: 'New Year party', start: 1260, min: 180, event: true, hue: HUE.family },
]
const TODAY = 25
const WEEK: [string, string, number][] = [['Mon', 'Monday', 21], ['Tue', 'Tuesday', 22], ['Wed', 'Wednesday', 23], ['Thu', 'Thursday', 24], ['Fri', 'Friday', 25], ['Sat', 'Saturday', 26], ['Sun', 'Sunday', 27]]
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const span = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`)
const soft = (hex: string) => `color-mix(in oklab, ${hex} 16%, transparent)`
const of = (day: number) => ITEMS.filter((i) => i.day === day).sort((a, b) => (a.start ?? -1) - (b.start ?? -1))

function useDone() {
  const [done, set] = useState<Record<string, boolean>>({})
  return [(i: Item) => done[i.id] ?? !!i.done, (i: Item) => set({ ...done, [i.id]: !(done[i.id] ?? !!i.done) })] as const
}

function Circle({ hue, done, onToggle, size = 13 }: { hue: string; done: boolean; onToggle: () => void; size?: number }) {
  return (
    <button type="button" aria-label="Complete" aria-pressed={done} onClick={onToggle}
      className="shrink-0 rounded-full border-[1.5px]" style={{ width: size, height: size, borderColor: done ? 'var(--color-faint)' : hue, background: done ? 'var(--color-faint)' : 'transparent' }} />
  )
}

// ---------------------------------------------------------------- computer

function Header({ title, view }: { title: string; view: 'day' | 'week' | 'month' }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-soft pe-3.5 ps-6">
      <h1 className="text-[16px] font-semibold text-strong">{title}</h1>
      <span className="flex-1" />
      <button type="button" aria-label="Previous" className="flex size-8 items-center justify-center rounded-control text-muted"><Icon name="chevron-left" size="sm" /></button>
      <button type="button" className="h-8 rounded-control px-2 text-meta text-strong">Today</button>
      <button type="button" aria-label="Next" className="flex size-8 items-center justify-center rounded-control text-muted"><Icon name="chevron-right" size="sm" /></button>
      <span role="group" aria-label="Calendar range" className="mx-1.5 flex rounded-control bg-sunken p-0.5">
        {(['day', 'week', 'month'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={v === view} className={`h-[26px] rounded-[6px] px-3 text-meta capitalize ${v === view ? 'bg-surface text-strong shadow-sm' : 'text-muted'}`}>{v}</button>
        ))}
      </span>
      <button type="button" aria-label="Calendar menu" className="flex size-8 items-center justify-center rounded-control text-muted"><Icon name="ellipsis" size="sm" /></button>
    </header>
  )
}

function Desk({ children }: { children: ReactNode }) {
  return <div className="flex h-[740px] w-[1040px] flex-col overflow-hidden rounded-[12px] border border-soft bg-surface text-default">{children}</div>
}

const H0 = 8
const HOURS = 13
const HP = 44

function DeskWeek() {
  const [isDone, toggle] = useDone()
  return (
    <Desk>
      <Header title="21 – 27 December" view="week" />
      <div className="flex border-b border-soft">
        <div className="w-14 shrink-0" />
        {WEEK.map(([short, , d]) => (
          <div key={d} className={`flex h-[52px] min-w-0 flex-1 items-center gap-2 border-s border-soft px-2.5 ${d >= 26 ? 'bg-sunken/40' : ''}`}>
            <span className={`text-meta ${d === TODAY ? 'text-accent' : d < TODAY ? 'text-faint' : 'text-muted'}`}>{short}</span>
            <span className={`flex h-[26px] min-w-[26px] items-center justify-center rounded-full text-[14px] font-semibold ${d === TODAY ? 'bg-accent text-on-accent' : d < TODAY ? 'text-faint' : 'text-strong'}`}>{d}</span>
          </div>
        ))}
      </div>
      <div className="flex border-b border-soft">
        <div className="w-14 shrink-0 pe-2 pt-2 text-end text-[11px] text-faint">all day</div>
        {WEEK.map(([, , d]) => {
          const all = of(d).filter((i) => i.start == null)
          return (
            <div key={d} className={`flex min-h-[34px] min-w-0 flex-1 flex-col gap-[3px] border-s border-soft px-1 pb-1.5 pt-1 ${d >= 26 ? 'bg-sunken/40' : ''}`}>
              {all.slice(0, 3).map((i) => {
                const projected = i.repeat === 'projected'
                return (
                  <div key={i.id} className={`flex h-[22px] items-center gap-1.5 rounded-[6px] px-1.5 text-[12px] ${isDone(i) || projected ? 'text-faint' : 'text-strong'}`} style={{ background: projected ? 'transparent' : soft(i.hue) }}>
                    {!projected && <Circle hue={i.hue} done={isDone(i)} onToggle={() => toggle(i)} size={11} />}
                    <span className={`min-w-0 flex-1 truncate ${isDone(i) ? 'line-through' : ''}`}>{i.title}</span>
                    {i.repeat && <Icon name="repeat" size={11} />}
                  </div>
                )
              })}
              {all.length > 3 && <button type="button" className="h-[18px] px-1.5 text-start text-[11.5px] text-muted">+{all.length - 3} more</button>}
            </div>
          )
        })}
      </div>
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="w-14 shrink-0">
          {Array.from({ length: HOURS }, (_, k) => <div key={k} className="h-[44px] -translate-y-[7px] pe-2.5 text-end text-[11px] text-faint">{k ? hhmm((H0 + k) * 60) : ''}</div>)}
        </div>
        {WEEK.map(([, , d]) => (
          <div key={d} className={`relative min-w-0 flex-1 border-s border-soft ${d >= 26 ? 'bg-sunken/40' : ''}`}>
            {Array.from({ length: HOURS }, (_, k) => <div key={k} className="h-[44px] border-t border-soft" />)}
            {of(d).filter((i) => i.start != null).map((i) => {
              const short = (i.min ?? 30) < 60
              // Past and done blocks are quieter by their title's colour, not by opacity, which took their times under AA contrast.
              const quiet = d < TODAY || isDone(i)
              return (
                <div key={i.id} className="absolute end-1 start-[3px] overflow-hidden rounded-[7px] px-[7px] py-1"
                  style={{ top: ((i.start! - H0 * 60) / 60) * HP + 1, height: ((i.min ?? 30) / 60) * HP - 3, background: i.event ? 'var(--color-surface)' : soft(i.hue), border: i.event ? `1px solid ${i.hue}` : '1px solid transparent' }}>
                  <div className={`flex items-center gap-1.5 text-[12.5px] font-medium ${quiet ? 'text-muted' : 'text-strong'}`}>
                    {!i.event && <Circle hue={i.hue} done={isDone(i)} onToggle={() => toggle(i)} />}
                    <span className={`min-w-0 flex-1 truncate ${isDone(i) ? 'line-through' : ''}`}>{i.title}</span>
                    {short && <span className="shrink-0 text-[11.5px] font-normal text-muted">{hhmm(i.start!)}</span>}
                  </div>
                  {!short && <div className="truncate text-[11.5px] text-muted">{hhmm(i.start!)}–{hhmm(i.start! + i.min!)}{i.extra ? ` · ${i.extra}` : ''}</div>}
                </div>
              )
            })}
            {d === TODAY && <div className="absolute -start-1 end-0 h-0.5 bg-accent" style={{ top: ((553 - H0 * 60) / 60) * HP }}><span className="absolute -top-[3px] start-0 size-2 rounded-full bg-accent" /></div>}
          </div>
        ))}
      </div>
    </Desk>
  )
}

function monthCells() {
  return Array.from({ length: 42 }, (_, k) => {
    const out = k === 0 || k > 31
    return { n: k === 0 ? 30 : k <= 31 ? k : k - 31, day: out ? -1 : k, out }
  })
}

function DeskMonth() {
  const [isDone] = useDone()
  const cells = monthCells()
  return (
    <Desk>
      <Header title="December 2026" view="month" />
      <div className="grid grid-cols-7 border-b border-soft">{WEEK.map(([s]) => <div key={s} className="px-2.5 py-2 text-meta text-faint">{s}</div>)}</div>
      <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6">
        {cells.map((c) => {
          const items = of(c.day).filter((i) => i.repeat !== 'projected')
          return (
            <div key={`${c.out}-${c.n}`} className={`flex min-w-0 flex-col gap-0.5 overflow-hidden border-b border-s border-soft px-1.5 pb-1 pt-1.5 ${c.out ? 'bg-sunken/40' : ''}`}>
              <span className={`flex size-6 items-center justify-center self-start rounded-full text-[12.5px] ${c.day === TODAY ? 'bg-accent font-semibold text-on-accent' : c.out || c.day < TODAY ? 'text-faint' : 'text-strong'}`}>{c.n}</span>
              {items.slice(0, 3).map((i) => (
                <span key={i.id} className={`flex h-[19px] min-w-0 items-center gap-1.5 text-[12px] ${isDone(i) || c.day < TODAY ? 'text-faint' : 'text-strong'}`}>
                  <span className={`size-[7px] shrink-0 ${i.event ? 'rounded-[2px]' : 'rounded-full'}`} style={{ background: isDone(i) ? 'var(--color-faint)' : i.hue }} />
                  {i.start != null && <span className="shrink-0 text-faint">{hhmm(i.start)}</span>}
                  <span className={`truncate ${isDone(i) ? 'line-through' : ''}`}>{i.title}</span>
                  {i.repeat && <Icon name="repeat" size={11} />}
                </span>
              ))}
              {items.length > 3 && <span className="ps-[13px] text-[11.5px] text-muted">+{items.length - 3} more</span>}
            </div>
          )
        })}
      </div>
    </Desk>
  )
}

// ---------------------------------------------------------------- phone

function Phone({ title, view, children }: { title: string; view: 'day' | 'week' | 'month'; children: ReactNode }) {
  return (
    <div className="relative flex h-[760px] w-[390px] flex-col overflow-hidden rounded-[44px] border border-soft bg-canvas text-default">
      <div className="mt-2 flex h-[52px] shrink-0 items-center px-1.5">
        <span className="flex size-10 items-center justify-center text-strong"><Icon name="menu" size="md" /></span>
        <span className="flex size-10 items-center justify-center text-strong"><Icon name="search" size="md" /></span>
        <span className="flex-1" />
        <button type="button" className="h-8 rounded-full bg-sunken px-3 text-[13.5px] font-medium text-strong">Today</button>
        <span className="flex size-10 items-center justify-center text-strong"><Icon name="ellipsis" size="md" /></span>
      </div>
      <h1 className="shrink-0 px-5 pb-2.5 pt-0.5 text-[30px] font-bold tracking-[-0.02em] text-strong">{title}</h1>
      <div className="mx-3 mb-3 flex shrink-0 items-center gap-1">
        <button type="button" aria-label="Previous" className="flex size-11 items-center justify-center text-muted"><Icon name="chevron-left" size="md" /></button>
        <span role="group" aria-label="Calendar range" className="flex flex-1 rounded-[12px] bg-sunken p-[3px]">
          {(['day', 'week', 'month'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={v === view} className={`h-[34px] flex-1 rounded-[9px] text-[14px] capitalize ${v === view ? 'bg-surface font-semibold text-strong shadow-sm' : 'text-muted'}`}>{v}</button>
          ))}
        </span>
        <button type="button" aria-label="Next" className="flex size-11 items-center justify-center text-muted"><Icon name="chevron-right" size="md" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      <div className="absolute inset-x-4 bottom-5 flex items-center gap-3">
        <nav aria-label="Tabs" className="flex h-16 flex-1 items-center justify-around rounded-full bg-surface text-muted shadow-md">
          <Icon name="inbox" size="md" /><Icon name="sun" size="md" /><Icon name="calendar-check" size="md" /><Icon name="folder" size="md" />
        </nav>
        <button type="button" aria-label="New task" className="flex size-16 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg"><Icon name="plus" size="lg" /></button>
      </div>
    </div>
  )
}

function PhoneRows({ items }: { items: Item[] }) {
  const [isDone, toggle] = useDone()
  const when = (i: Item) => (i.start != null ? `${hhmm(i.start)} · ${span(i.min!)}` : i.repeat ? 'all day · every day' : `all day${i.est ? ` · ${i.est}` : ''}`)
  return (
    <div className="mx-4 overflow-hidden rounded-[16px] bg-surface">
      {items.map((i) => (
        <div key={i.id} className="flex min-h-14 items-center gap-3 border-b border-soft px-3.5 py-2">
          {i.event ? <span className="flex w-[22px] justify-center"><span className="size-2.5 rounded-[3px]" style={{ background: i.hue }} /></span>
            : i.repeat === 'projected' ? <span className="flex w-[22px] justify-center text-faint"><Icon name="repeat" size={16} /></span>
            : <Circle hue={i.hue} done={isDone(i)} onToggle={() => toggle(i)} size={22} />}
          <div className="min-w-0 flex-1">
            <div className={`truncate text-[16px] ${isDone(i) ? 'text-faint line-through' : i.repeat === 'projected' ? 'text-faint' : 'text-strong'}`}>{i.title}</div>
            <div className="mt-0.5 text-[13px] text-faint">{when(i)}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

function PhoneWeekView() {
  const groups: { label: string; today?: boolean; past?: boolean; items?: Item[] }[] = []
  let empty: [string, string, number][] = []
  const flush = () => {
    if (!empty.length) return
    const a = empty[0], b = empty[empty.length - 1]
    groups.push({ label: empty.length > 1 ? `${a[0]} ${a[2]} – ${b[0]} ${b[2]}` : `${a[1]} ${a[2]}` })
    empty = []
  }
  for (const w of WEEK) {
    const items = of(w[2])
    if (!items.length) { empty.push(w); continue }
    flush()
    groups.push({ label: `${w[1]} ${w[2]}`, today: w[2] === TODAY, past: w[2] < TODAY, items })
  }
  flush()
  return (
    <Phone title="21 – 27 Dec" view="week">
      {groups.map((g) => g.items ? (
        <div key={g.label} className="mb-1.5">
          <div className="flex items-baseline gap-2 px-[22px] pb-2 pt-2.5"><span className={`text-[15px] font-semibold ${g.today ? 'text-accent' : g.past ? 'text-muted' : 'text-strong'}`}>{g.label}</span>{g.today && <span className="text-[13px] text-faint">Today</span>}</div>
          <PhoneRows items={g.items} />
        </div>
      ) : (
        <button key={g.label} type="button" className="flex w-full items-baseline gap-2 px-[22px] py-2.5 text-start">
          <span className="text-[15px] font-semibold text-faint">{g.label}</span><span className="text-[13px] text-faint">Nothing planned</span>
        </button>
      ))}
    </Phone>
  )
}

function PhoneMonthView() {
  const [sel, setSel] = useState(TODAY)
  const cells = monthCells()
  return (
    <Phone title="December" view="month">
      <div className="border-b border-soft px-2.5 pb-2">
        <div className="grid grid-cols-7 pb-1 text-center text-[11.5px] text-faint">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, k) => <span key={k}>{d}</span>)}</div>
        <div className="grid grid-cols-7">
          {cells.map((c) => {
            const items = of(c.day).filter((i) => i.repeat !== 'projected').slice(0, 3)
            const chosen = c.day === sel
            return (
              <button key={`${c.out}-${c.n}`} type="button" onClick={() => c.day > 0 && setSel(c.day)} className="flex h-11 flex-col items-center gap-[3px] pt-1">
                <span className={`flex size-8 items-center justify-center rounded-full text-[15px] ${chosen ? (c.day === TODAY ? 'bg-accent font-semibold text-on-accent' : 'bg-[var(--text-color-strong)] font-semibold text-canvas') : c.day === TODAY ? 'font-semibold text-accent' : c.out || c.day < TODAY ? 'text-faint' : 'text-strong'}`}>{c.n}</span>
                <span className="flex h-[5px] gap-0.5">{items.map((i) => <span key={i.id} className="size-[5px] rounded-full" style={i.event ? { boxShadow: `inset 0 0 0 1.2px ${i.hue}` } : { background: i.done ? 'var(--color-faint)' : i.hue }} />)}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="flex items-baseline gap-2 px-[22px] pb-2 pt-3"><span className={`text-[15px] font-semibold ${sel === TODAY ? 'text-accent' : 'text-strong'}`}>December {sel}</span>{sel === TODAY && <span className="text-[13px] text-faint">Today</span>}</div>
      {of(sel).length ? <PhoneRows items={of(sel)} /> : <div className="px-[22px] text-[14px] text-faint">Nothing planned</div>}
    </Phone>
  )
}

function PhoneDayView() {
  const [open, setOpen] = useState(false)
  const items = of(TODAY)
  const all = items.filter((i) => i.start == null)
  const shown = open ? all : all.slice(0, 2)
  return (
    <Phone title="Friday 25" view="day">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 border-b border-soft px-4 py-2.5 text-start">
        <span className="w-11 shrink-0 text-[12.5px] text-faint">all day</span>
        <span className={`flex min-w-0 flex-1 gap-1.5 ${open ? 'flex-wrap' : ''}`}>
          {shown.map((i) => <span key={i.id} className="max-w-[150px] truncate rounded-[8px] px-2 py-1 text-[13px] text-strong" style={{ background: soft(i.hue) }}>{i.title}</span>)}
        </span>
        {!open && all.length > 2 && <span className="text-[12.5px] text-muted">+{all.length - 2}</span>}
      </button>
      <div className="relative mt-2">
        {Array.from({ length: 11 }, (_, k) => (
          <div key={k} className="flex h-[52px]"><span className="w-[52px] -translate-y-[7px] pe-2.5 text-end text-[11.5px] text-faint">{k ? hhmm((H0 + k) * 60) : ''}</span><span className="flex-1 border-t border-soft" /></div>
        ))}
        {items.filter((i) => i.start != null).map((i) => (
          <div key={i.id} className="absolute end-3 start-14 flex gap-2.5 overflow-hidden rounded-[10px] px-2.5 py-1.5"
            style={{ top: ((i.start! - H0 * 60) / 60) * 52 + 1, height: (i.min! / 60) * 52 - 3, background: i.event ? 'var(--color-surface)' : soft(i.hue), border: i.event ? `1.5px solid ${i.hue}` : undefined }}>
            {!i.event && <span className="pt-0.5"><Circle hue={i.hue} done={false} onToggle={() => {}} size={18} /></span>}
            <div className="min-w-0"><div className="truncate text-[14px] font-medium text-strong">{i.title}</div><div className="truncate text-[12.5px] text-muted">{hhmm(i.start!)}–{hhmm(i.start! + i.min!)}{i.extra ? ` · ${i.extra}` : ''}</div></div>
          </div>
        ))}
        <div className="absolute end-0 start-[52px] h-0.5 bg-accent" style={{ top: ((553 - H0 * 60) / 60) * 52 }} />
      </div>
    </Phone>
  )
}

const meta: Meta = { title: 'Proposals/calm-calendar', tags: ['no-visual', '!autodocs'], parameters: { layout: 'centered' } }
export default meta
export const ComputerWeek: StoryObj = { name: 'Computer: Week', render: () => <DeskWeek /> }
export const ComputerMonth: StoryObj = { name: 'Computer: Month', render: () => <DeskMonth /> }
export const PhoneWeek: StoryObj = { name: 'Phone: Week', render: () => <PhoneWeekView /> }
export const PhoneMonth: StoryObj = { name: 'Phone: Month', render: () => <PhoneMonthView /> }
export const PhoneDay: StoryObj = { name: 'Phone: Day', render: () => <PhoneDayView /> }
