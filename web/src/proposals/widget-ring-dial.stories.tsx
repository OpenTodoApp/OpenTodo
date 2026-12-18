import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Icon } from '../ui'

// Design proposal for OpenSpec change widget-ring-dial (docs/design-system.md "Proposing a design").
// Chosen in the clickable prototype ("B, with the Dial on the Watch"): on the home screen the
// day is a ring that closes as tasks are completed, with the next task first; on the Lock
// Screen and the Apple Watch the day is a dial, the tasks with a time as dots on the clock face
// and the minutes to the next one. Fixture data; deleted when the change is archived.

type Row = { id: string; title: string; short?: string; time?: string; late?: string }
const ROWS: Row[] = [
  { id: 'run', title: 'Go for a run', time: '07:30' },
  { id: 'ins', title: 'Renew the insurance', late: 'Yesterday' },
  { id: 'plu', title: 'Call the plumber', time: '09:30' },
  { id: 'inv', title: 'Send the invoice to Marco', short: 'Invoice to Marco', time: '11:00' },
  { id: 'sar', title: 'Meeting with Sara', time: '15:00' },
  { id: 'pla', title: 'Water the plants' },
  { id: 'bre', title: 'Buy bread' },
]
const NOW = 10 * 60 + 41
const mins = (r: Row) => (r.time ? Number(r.time.slice(0, 2)) * 60 + Number(r.time.slice(3)) : null)

function useDay() {
  const [done, setDone] = useState<Record<string, boolean>>({ run: true })
  const toggle = (id: string) => setDone({ ...done, [id]: !done[id] })
  const open = ROWS.filter((r) => !done[r.id])
  const next = open.find((r) => (mins(r) ?? -1) >= NOW) ?? open[0]
  const gap = next && mins(next) != null ? mins(next)! - NOW : null
  return { done, toggle, open, total: ROWS.length, doneN: ROWS.length - open.length, next, in: gap == null ? '' : gap < 60 ? `in ${gap} min` : `in ${Math.floor(gap / 60)} h ${gap % 60} min` }
}
type Day = ReturnType<typeof useDay>

function Ring({ day, size, stroke = 11, children }: { day: Day; size: number; stroke?: number; children?: ReactNode }) {
  const r = 50 - stroke / 2 - 2
  const c = 2 * Math.PI * r
  return (
    <span className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-black/10 dark:text-white/15" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * day.doneN) / day.total} ${c}`} className="text-accent" />
      </svg>
      <span className="relative flex flex-col items-center leading-none">{children}</span>
    </span>
  )
}

function Check({ done, late, onToggle, label }: { done: boolean; late?: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={done} aria-label={label}
      className={`-mx-1.5 flex size-8 shrink-0 items-center justify-center`}>
      <span className={`flex size-[18px] items-center justify-center rounded-full border-[1.5px] ${done ? 'border-accent bg-accent text-on-accent' : late ? 'border-danger' : 'border-strong'}`}>{done && <Icon name="check" size={11} />}</span>
    </button>
  )
}

function Rows({ day, rows }: { day: Day; rows: Row[] }) {
  return (
    <>
      {rows.map((r) => (
        <div key={r.id} className="flex min-h-[34px] items-center gap-2.5">
          <Check done={!!day.done[r.id]} late={!!r.late} onToggle={() => day.toggle(r.id)} label={`Complete ${r.title}`} />
          <span className={`min-w-0 flex-1 truncate text-[14px] ${day.done[r.id] ? 'text-faint line-through' : 'text-strong'}`}>{r.title}</span>
          <span className={`text-[12px] tabular-nums ${r.late && !day.done[r.id] ? 'text-danger' : 'text-muted'}`}>{r.time ?? r.late}</span>
        </div>
      ))}
    </>
  )
}

function Card({ w, h, radius = 22, children }: { w: number; h: number; radius?: number; children: ReactNode }) {
  return <div className="flex flex-col overflow-hidden bg-raised p-4 text-default shadow-sm" style={{ width: w, height: h, borderRadius: radius }}>{children}</div>
}

function Small({ day }: { day: Day }) {
  return (
    <Card w={158} h={158}>
      <div className="flex flex-1 items-center justify-center">
        <Ring day={day} size={92}><span className="text-[26px] font-bold text-strong">{day.open.length}</span><span className="mt-0.5 text-[10px] text-muted">to do</span></Ring>
      </div>
      {day.next && <div className="truncate text-center text-[12px]"><span className="font-semibold text-accent">{day.next.time}</span> {day.next.title}</div>}
    </Card>
  )
}

function Medium({ day, w = 338, h = 158, radius }: { day: Day; w?: number; h?: number; radius?: number }) {
  return (
    <Card w={w} h={h} radius={radius}>
      <div className="flex flex-1 items-center gap-[18px]">
        <Ring day={day} size={112} stroke={10}><span className="text-[24px] font-bold text-strong">{day.doneN}/{day.total}</span><span className="mt-0.5 text-[10px] text-muted">done today</span></Ring>
        {day.next && (
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Next</span>
            <span className="line-clamp-2 text-[17px] font-semibold leading-tight text-strong">{day.next.title}</span>
            <span className="text-[13px] text-muted">{day.next.time}{day.in && ` · ${day.in}`}</span>
            <button type="button" onClick={() => day.toggle(day.next!.id)} className="mt-1.5 h-8 self-start rounded-full bg-accent px-3.5 text-[13px] font-semibold text-on-accent">Done</button>
          </div>
        )}
      </div>
    </Card>
  )
}

function Large({ day, w = 338, h = 354, radius }: { day: Day; w?: number; h?: number; radius?: number }) {
  return (
    <Card w={w} h={h} radius={radius}>
      <div className="mb-2.5 flex items-center gap-3.5">
        <Ring day={day} size={76} stroke={12}><span className="text-[17px] font-bold text-strong">{Math.round((100 * day.doneN) / day.total)}%</span></Ring>
        <div>
          <div className="text-[22px] font-semibold text-strong">Today</div>
          <div className="text-[13px] text-muted">{day.doneN} of {day.total} done · {day.open.length} to do</div>
        </div>
      </div>
      <Rows day={day} rows={ROWS.slice(0, 5)} />
      <span className="flex-1" />
      <span className="flex h-9 items-center gap-2 rounded-full bg-sunken px-3.5 text-[13px] text-muted"><Icon name="plus" size={13} />Add task</span>
    </Card>
  )
}

function dialPoint(minutes: number, r: number) {
  const a = ((minutes / 60) % 12) / 12 * 2 * Math.PI
  return [50 + r * Math.sin(a), 50 - r * Math.cos(a)] as const
}

function Dial({ day, size, ticks = true, light }: { day: Day; size: number; ticks?: boolean; light?: boolean }) {
  const ink = light ? 'text-white' : 'text-strong'
  const [hx, hy] = dialPoint(NOW, 20)
  const [mx, my] = [50 + 30 * Math.sin((NOW % 60) / 60 * 2 * Math.PI), 50 - 30 * Math.cos((NOW % 60) / 60 * 2 * Math.PI)]
  const nextM = day.next ? mins(day.next) : null
  const [ax, ay] = dialPoint(NOW, 33)
  const [bx, by] = nextM != null ? dialPoint(nextM, 33) : [ax, ay]
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="shrink-0">
      {ticks && Array.from({ length: 12 }, (_, i) => { const [x1, y1] = dialPoint(i * 60, 44); const [x2, y2] = dialPoint(i * 60, i % 3 ? 40 : 37); return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={i % 3 ? 0.9 : 1.6} strokeLinecap="round" className={light ? 'text-white/60' : 'text-muted'} /> })}
      {nextM != null && <path d={`M ${ax} ${ay} A 33 33 0 ${nextM - NOW > 360 ? 1 : 0} 1 ${bx} ${by}`} fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" className={light ? 'text-white/70' : 'text-accent'} />}
      {ROWS.filter((r) => r.time).map((r) => { const [x, y] = dialPoint(mins(r)!, 33); const isNext = r.id === day.next?.id; return <circle key={r.id} cx={x} cy={y} r={isNext ? 5.5 : 3.8} strokeWidth="1.6" stroke="currentColor" fill={day.done[r.id] || isNext ? 'currentColor' : 'none'} className={day.done[r.id] ? (light ? 'text-white/50' : 'text-muted') : light ? 'text-white' : 'text-accent'} /> })}
      <line x1="50" y1="50" x2={hx} y2={hy} stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" className={ink} />
      <line x1="50" y1="50" x2={mx} y2={my} stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={ink} />
    </svg>
  )
}

function Timeline({ day, light }: { day: Day; light?: boolean }) {
  const pct = (m: number) => `${((m - 7 * 60) / (15 * 60)) * 100}%`
  return (
    <div className="relative mt-1 h-3.5">
      <span className={`absolute inset-x-0 top-1.5 h-0.5 rounded-full ${light ? 'bg-white/30' : 'bg-sunken'}`} />
      {ROWS.filter((r) => r.time).map((r) => <span key={r.id} className={`absolute top-[3px] -ms-1 size-2 rounded-full border-[1.5px] ${light ? 'border-white' : 'border-accent'} ${day.done[r.id] || r.id === day.next?.id ? (light ? 'bg-white' : 'bg-accent') : ''}`} style={{ left: pct(mins(r)!) }} />)}
      <span className={`absolute top-0 -ms-px h-3.5 w-0.5 rounded-full ${light ? 'bg-white' : 'bg-[var(--text-color-strong)]'}`} style={{ left: pct(NOW) }} />
    </div>
  )
}

function Phone({ children, wall }: { children: ReactNode; wall: string }) {
  return <div className={`flex w-[390px] flex-col items-center gap-[22px] rounded-[52px] px-[26px] pb-8 pt-16 ${wall}`}>{children}</div>
}

function IPhoneHome() {
  const day = useDay()
  return (
    <Phone wall="bg-sunken">
      <div className="flex gap-[22px]"><Small day={day} /><Card w={158} h={158}><span className="flex size-12 items-center justify-center rounded-full bg-accent text-on-accent"><Icon name="plus" size="lg" /></span><span className="flex-1" /><span className="text-[15px] font-semibold text-strong">New task</span><span className="text-[12px] text-muted">Inbox · 3</span></Card></div>
      <Medium day={day} />
      <Large day={day} />
    </Phone>
  )
}

function AndroidToday({ day }: { day: Day }) {
  return (
    <Card w={342} h={354} radius={28}>
      <div className="mb-2 flex items-center gap-2.5">
        <Ring day={day} size={44} stroke={13}><span className="text-[14px] font-bold text-strong">{day.open.length}</span></Ring>
        <div className="flex-1">
          <div className="text-[16px] font-bold text-strong">Today</div>
          <div className="text-[12px] text-muted">{day.doneN} of {day.total} done · Updated 10:40</div>
        </div>
        <span className="flex size-10 items-center justify-center text-accent"><Icon name="plus" size="md" /></span>
      </div>
      <Rows day={day} rows={ROWS} />
    </Card>
  )
}

function AndroidHome() {
  const day = useDay()
  return (
    <Phone wall="bg-sunken">
      <AndroidToday day={day} />
    </Phone>
  )
}

function LockScreen() {
  const day = useDay()
  return (
    <div className="flex w-[390px] flex-col items-center rounded-[52px] bg-[#33465c] pb-10 pt-11 text-white">
      <span className="text-[13px] font-semibold">{day.in} · {day.next?.short ?? day.next?.title}</span>
      <span className="text-[92px] font-semibold leading-none tracking-[-0.03em]">10:41</span>
      <div className="mt-5 flex gap-3">
        <span className="flex size-[66px] items-center justify-center rounded-full bg-white/15"><Dial day={day} size={60} ticks={false} light /></span>
        <span className="flex h-[66px] w-[170px] flex-col justify-center rounded-[14px] bg-white/15 px-2.5">
          <span className="truncate text-[13px] font-semibold">{day.in} {day.next?.title}</span>
          <Timeline day={day} light />
        </span>
      </div>
    </div>
  )
}

function Watch() {
  const day = useDay()
  return (
    <div className="flex gap-10">
      <div className="flex h-[248px] w-[204px] flex-col gap-2.5 rounded-[54px] bg-black px-3.5 py-5 text-white ring-[7px] ring-[#2b2d33]">
        <div className="flex items-center justify-between"><span className="text-[12px] font-semibold text-[#ff9f43]">THU 18</span><span className="text-[30px] font-semibold">10:41</span></div>
        <div className="flex h-[62px] flex-col justify-center rounded-[14px] bg-[#1d1f24] px-2.5">
          <span className="truncate text-[13px] font-semibold"><span className="text-[#41d69a]">{day.in}</span> {day.next?.title}</span>
          <Timeline day={day} light />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="flex size-[54px] items-center justify-center rounded-full bg-[#1d1f24]"><Dial day={day} size={50} ticks={false} light /></span>
          <span className="truncate text-[13px] font-semibold">{day.in}</span>
        </div>
      </div>
      <div className="flex h-[248px] w-[204px] flex-col items-center justify-center rounded-[54px] bg-black text-white ring-[7px] ring-[#2b2d33]">
        <Dial day={day} size={150} light />
        <span className="mt-1 text-[13px] font-semibold text-[#41d69a]">{day.in}</span>
      </div>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/widget-ring-dial', tags: ['no-visual', '!autodocs'], parameters: { layout: 'centered' } }
export default meta
export const IPhoneHomeStory: StoryObj = { name: 'iPhone: Home Screen ring', render: () => <IPhoneHome /> }
export const AndroidHomeStory: StoryObj = { name: 'Android: Today ring', render: () => <AndroidHome /> }
export const LockScreenStory: StoryObj = { name: 'iPhone: Lock Screen dial', render: () => <LockScreen /> }
export const WatchStory: StoryObj = { name: 'Apple Watch: dial', render: () => <Watch /> }
