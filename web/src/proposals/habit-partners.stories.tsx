import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Avatar, Button, Icon, type HueName } from '../ui'

// Design proposal for OpenSpec change habit-partners (docs/design-system.md "Proposing a design").
// Someone sees one of your habits and cheers, or you both do it, each for yourself. Three looks
// for the same three moments: the Habits screen, a partner's habit, and a habit done together.
// A · Side by side: the rows the app has, with the partner's face and one tap to cheer.
// B · Two rings: a habit done together is two rings that join when both are done.
// C · Postcards: each partner's day is a card in the habit's colour, cheers land on it.
// Fixture data; deleted when the change is archived.

type State = 'done' | 'missed' | 'pending' | 'blank'
type Person = { id: string; name: string }
const MARTA: Person = { id: 'u-marta', name: 'Marta' }
const BEN: Person = { id: 'u-ben', name: 'Ben' }
const LUCA: Person = { id: 'u-luca', name: 'Luca' }
const WEEK = ['T', 'F', 'S', 'S', 'M', 'T', 'W']
const w = (s: string): State[] => [...s].map((c) => (c === 'x' ? 'done' : c === '.' ? 'missed' : c === 'o' ? 'pending' : 'blank'))
const QUICK = ['👏', '🔥', '💪', '❤️', '🎉']

/** A day in the habit's hue: filled when kept, an empty mark otherwise. A missed day is never red. */
function Dot({ state, size = 16 }: { state: State; size?: number }) {
  const look = state === 'done' ? 'bg-hue-solid' : state === 'pending' ? 'border-2 border-hue-solid' : state === 'missed' ? 'border-[1.5px] border-strong' : ''
  return <span aria-hidden className={`block shrink-0 rounded-full ${look}`} style={{ width: size, height: size }} />
}

function Days({ days, size, label }: { days: State[]; size?: number; label: string }) {
  return <span role="img" aria-label={label} className="flex items-center gap-1.5">{days.map((d, i) => <Dot key={i} state={d} size={size} />)}</span>
}

/** Your own check button, as on the phone's Habits screen today. */
function Ring({ done, onToggle, title }: { done: boolean; onToggle: () => void; title: string }) {
  return (
    <button type="button" aria-pressed={done} aria-label={`Check in ${title}`} onClick={onToggle}
      className={`flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-hue-solid transition-colors duration-(--duration-moment) ${done ? 'bg-hue-solid text-surface' : ''}`}>
      {done && <Icon name="check" size="md" />}
    </button>
  )
}

/** Two rings, mine and theirs: they join when both are done. */
function TwoRings({ mine, theirs, size = 44 }: { mine: boolean; theirs: boolean; size?: number }) {
  const both = mine && theirs
  const shift = both ? size * 0.34 : size * 0.16
  const ring = (on: boolean) => `absolute top-0 rounded-full border-2 border-hue-solid transition-all duration-(--duration-moment) ease-calm motion-reduce:transition-none ${on ? 'bg-hue-solid' : 'bg-surface'}`
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width: size * 1.7, height: size }}>
      <span className={`${ring(mine)} ${both ? 'opacity-70' : ''}`} style={{ width: size, height: size, insetInlineStart: shift - size * 0.16 }} />
      <span className={`${ring(theirs)} ${both ? 'opacity-70' : 'mix-blend-multiply dark:mix-blend-screen'}`} style={{ width: size, height: size, insetInlineEnd: shift - size * 0.16 }} />
      {both && <span className="absolute inset-0 flex items-center justify-center text-surface"><Icon name="check" size="md" /></span>}
    </span>
  )
}

function Phone({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section aria-label={name} className="w-full max-w-[358px] overflow-hidden rounded-[32px] border border-default bg-canvas pb-6">{children}</section>
  )
}

function Bar({ title, meta, back }: { title: string; meta?: string; back?: boolean }) {
  return (
    <header className="px-5 pb-2 pt-5">
      {back && <p className="mb-2 flex items-center gap-0.5 text-body text-muted"><Icon name="chevron-left" size="md" />Habits</p>}
      <h2 className="text-display text-strong">{title}</h2>
      {meta && <p className="text-body text-muted">{meta}</p>}
    </header>
  )
}

const Group = ({ children }: { children: ReactNode }) => <h3 className="px-5 pb-1 pt-4 text-meta font-semibold text-muted">{children}</h3>

/** One line of quick cheers and a field for your own words. */
function CheerBar({ onSend, sent }: { onSend: (e: string) => void; sent: string | null }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between">
        {QUICK.map((e) => (
          <button key={e} type="button" aria-label={`Send ${e}`} aria-pressed={sent === e} onClick={() => onSend(e)}
            className={`flex size-12 items-center justify-center rounded-full text-[24px] transition-transform active:scale-90 motion-reduce:transition-none ${sent === e ? 'bg-hue-soft' : 'bg-sunken'}`}>{e}</button>
        ))}
      </div>
      <div className="flex h-11 items-center rounded-full border border-input bg-surface pe-1.5 ps-4 text-body text-muted">
        <span className="flex-1">Say something kind</span>
        <span className="flex size-8 items-center justify-center rounded-full bg-hue-solid text-surface"><Icon name="arrow-right" size="sm" /></span>
      </div>
    </div>
  )
}

function Bubble({ from, children, mine }: { from: Person; children: ReactNode; mine?: boolean }) {
  return (
    <div className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
      {!mine && <Avatar id={from.id} name={from.name} size="sm" />}
      <p className={`max-w-[230px] rounded-[18px] px-3.5 py-2 text-body ${mine ? 'bg-hue-soft text-default' : 'bg-sunken text-default'}`}>{children}</p>
    </div>
  )
}

function Sealed({ from, left }: { from: Person; left: number }) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-dashed border-hue-solid bg-hue-soft px-3.5 py-3">
      <Icon name="mail" size="md" className="shrink-0 text-hue" />
      <p className="flex-1 text-body text-default">A note from {from.name}</p>
      <p className="text-meta text-hue">Opens in {left} days</p>
    </div>
  )
}

const Frames = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-start gap-6">{children}</div>
const Hue = ({ hue, children, className }: { hue: HueName; children: ReactNode; className?: string }) => <div data-hue={hue} className={className}>{children}</div>

// ---------------------------------------------------------------- A · Side by side

function RowA({ hue, title, line, days, person, action }: { hue: HueName; title: string; line: string; days: State[]; person?: Person; action: ReactNode }) {
  return (
    <Hue hue={hue} className="flex items-center gap-3 px-5 py-2.5">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex items-center gap-2 text-title text-strong">{title}{person && <Avatar id={person.id} name={person.name} size="xs" decorative={false} />}</p>
        <p className="text-meta text-muted">{line}</p>
        <Days days={days} size={10} label="Last seven days" />
      </div>
      {action}
    </Hue>
  )
}

function CheerButton({ name }: { name: string }) {
  const [sent, set] = useState(false)
  return (
    <button type="button" aria-label={`Cheer ${name}`} aria-pressed={sent} onClick={() => set(!sent)}
      className={`flex size-11 items-center justify-center rounded-full text-[20px] ${sent ? 'bg-hue-soft' : 'bg-sunken'}`}>👏</button>
  )
}

function SideBySide() {
  const [run, setRun] = useState(true)
  const [read, setRead] = useState(false)
  const [sent, setSent] = useState<string | null>('🔥')
  return (
    <Frames>
      <Phone name="Habits">
        <Bar title="Habits" meta="1 of 2 today" />
        <Group>Morning</Group>
        <RowA hue="blue" title="Run" person={MARTA} line="6 of last 7" days={w('xx.xxxx')} action={<Ring done={run} onToggle={() => setRun(!run)} title="Run" />} />
        <Group>This Evening</Group>
        <RowA hue="violet" title="Read" person={BEN} line="5 of last 7" days={w('x.xxx.o')} action={<Ring done={read} onToggle={() => setRead(!read)} title="Read" />} />
        <Group>Partners</Group>
        <RowA hue="violet" title="Ben · Read" line="Done today" days={w('xxx.xxx')} action={<CheerButton name="Ben" />} />
        <RowA hue="green" title="Luca · Guitar" line="Still to do" days={w('.xx.xxo')} action={<CheerButton name="Luca" />} />
      </Phone>
      <Phone name="A partner’s habit">
        <Hue hue="green">
          <Bar back title="Guitar" meta="Luca · every day" />
          <div className="space-y-5 px-5 pt-2">
            <Days days={w('.xx.xxo')} size={28} label="Last seven days" />
            <div className="space-y-2">
              <Bubble from={LUCA} mine>That new song sounds great 🎸</Bubble>
              <Bubble from={LUCA}>Thank you ❤️</Bubble>
            </div>
            <CheerBar sent={sent} onSend={setSent} />
            <Button variant="ghost" size="sm" icon="mail">Leave a sealed note</Button>
          </div>
        </Hue>
      </Phone>
      <Phone name="Your habit, with a partner">
        <Hue hue="blue">
          <Bar back title="Run" meta="Every day · with Marta" />
          <div className="space-y-5 px-5 pt-2">
            <Days days={w('xx.xxxx')} size={28} label="Last seven days" />
            <Bubble from={MARTA}>Six out of seven! Proud of you 💪</Bubble>
            <Sealed from={MARTA} left={3} />
          </div>
        </Hue>
      </Phone>
    </Frames>
  )
}

// ---------------------------------------------------------------- B · Two rings

function PairWeek({ mine, theirs, person }: { mine: State[]; theirs: State[]; person: Person }) {
  return (
    <div role="img" aria-label={`Last seven days, you and ${person.name}`} className="grid grid-cols-7 justify-items-center gap-y-1">
      {WEEK.map((d, i) => {
        const both = mine[i] === 'done' && theirs[i] === 'done'
        return (
          <div key={i} aria-hidden className="flex flex-col items-center gap-1">
            <span className={`text-hint ${i === 6 ? 'font-semibold text-strong' : 'text-muted'}`}>{d}</span>
            <span className={`flex flex-col rounded-full p-1 ${both ? 'bg-hue-solid' : 'gap-0.5'}`}>
              {both ? <span className="flex h-[42px] w-5 items-center justify-center text-surface"><Icon name="check" size="xs" /></span> : <><Dot state={mine[i]} size={20} /><Dot state={theirs[i]} size={20} /></>}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function TogetherCard({ hue, title, person, mine, theirs, count, done, onToggle }: { hue: HueName; title: string; person: Person; mine: State[]; theirs: State[]; count: number; done: boolean; onToggle: () => void }) {
  const they = theirs[6] === 'done'
  return (
    <Hue hue={hue} className="surface-card mx-4 mb-3 p-4">
      <button type="button" aria-pressed={done} aria-label={`Check in ${title}`} onClick={onToggle} className="flex w-full items-center gap-3 text-start">
        <TwoRings mine={done} theirs={they} />
        <span className="min-w-0 flex-1">
          <span className="block text-title text-strong">{title}</span>
          <span className="block text-meta text-muted">{done && they ? 'Both done' : they ? `${person.name} is done` : done ? 'You are done' : `With ${person.name}`}</span>
        </span>
        <span className="text-end"><span className="block text-heading tabular-nums text-hue">{count + (done && they ? 1 : 0)}</span><span className="block text-hint text-muted">together</span></span>
      </button>
      <div className="mt-4"><PairWeek mine={[...mine.slice(0, 6), done ? 'done' : 'pending']} theirs={theirs} person={person} /></div>
    </Hue>
  )
}

function TwoRingsProposal() {
  const [run, setRun] = useState(true)
  const [read, setRead] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  return (
    <Frames>
      <Phone name="Habits">
        <Bar title="Habits" meta="1 of 2 today" />
        <Group>Together</Group>
        <TogetherCard hue="blue" title="Run" person={MARTA} mine={w('xx.xxxx')} theirs={w('x.xxxxx')} count={23} done={run} onToggle={() => setRun(!run)} />
        <TogetherCard hue="violet" title="Read" person={BEN} mine={w('x.xxx.o')} theirs={w('xxx.xxx')} count={9} done={read} onToggle={() => setRead(!read)} />
        <Group>Cheering for</Group>
        <Hue hue="green" className="surface-card mx-4 flex items-center gap-3 p-4">
          <Avatar id={LUCA.id} name={LUCA.name} size="lg" />
          <div className="min-w-0 flex-1 space-y-1.5"><p className="text-title text-strong">Guitar</p><Days days={w('.xx.xxo')} size={12} label="Luca’s last seven days" /></div>
          <Button variant="secondary" size="sm" icon="send">Wave</Button>
        </Hue>
      </Phone>
      <Phone name="A habit done together">
        <Hue hue="blue">
          <Bar back title="Run" meta="With Marta" />
          <div className="space-y-5 px-5">
            <div className="flex flex-col items-center gap-2 py-4">
              <TwoRings mine theirs size={104} />
              <p className="pt-2 text-display tabular-nums text-strong">24 days together</p>
            </div>
            <Sealed from={MARTA} left={3} />
            <div className="space-y-2">
              <Bubble from={MARTA}>Rain and you still went. Hero 🌧️</Bubble>
              <Bubble from={MARTA} mine>See you out there tomorrow!</Bubble>
            </div>
            <CheerBar sent={sent} onSend={setSent} />
          </div>
        </Hue>
      </Phone>
      <Phone name="Cheering for someone">
        <Hue hue="green">
          <Bar back title="Guitar" meta="Luca · every day" />
          <div className="space-y-5 px-5 pt-2">
            <div className="flex items-center justify-between">
              <Avatar id={LUCA.id} name={LUCA.name} size="lg" />
              <Days days={w('.xx.xxo')} size={24} label="Luca’s last seven days" />
            </div>
            <Bubble from={LUCA} mine>That new song sounds great 🎸</Bubble>
            <Bubble from={LUCA}>Thank you ❤️</Bubble>
            <CheerBar sent="👏" onSend={() => undefined} />
            <Button variant="ghost" size="sm" icon="mail">Leave a sealed note</Button>
          </div>
        </Hue>
      </Phone>
    </Frames>
  )
}

// ---------------------------------------------------------------- C · Postcards

function Postcard({ hue, person, title, line, days, stickers }: { hue: HueName; person: Person; title: string; line: string; days: State[]; stickers: string[] }) {
  const [extra, add] = useState<string[]>([])
  const all = [...stickers, ...extra].slice(-6)
  return (
    <Hue hue={hue} className="relative mx-4 mb-4 overflow-hidden rounded-[24px] bg-hue-soft p-5">
      <div aria-hidden className="absolute end-4 top-4 flex w-24 flex-wrap justify-end gap-1 text-[26px] leading-none">
        {all.map((s, i) => <span key={i} style={{ rotate: `${[-12, 8, -5, 14, -9, 4][i % 6]}deg` }}>{s}</span>)}
      </div>
      <span className="inline-block rounded-full bg-surface p-1"><Avatar id={person.id} name={person.name} size="lg" /></span>
      <p className="mt-6 text-display text-strong">{title}</p>
      <p className="mb-4 text-body text-default">{line}</p>
      <Days days={days} size={26} label={`${person.name}’s last seven days`} />
      <div className="mt-5 flex gap-2">
        {QUICK.slice(0, 4).map((e) => (
          <button key={e} type="button" aria-label={`Send ${e} to ${person.name}`} onClick={() => add([...extra, e])}
            className="flex size-11 items-center justify-center rounded-full bg-surface text-[20px] transition-transform active:scale-90 motion-reduce:transition-none">{e}</button>
        ))}
        <button type="button" aria-label={`Write to ${person.name}`} className="flex size-11 items-center justify-center rounded-full bg-surface text-hue"><Icon name="pencil" size="sm" /></button>
      </div>
    </Hue>
  )
}

function Postcards() {
  return (
    <Frames>
      <Phone name="Partners">
        <Bar title="Partners" />
        <div className="pt-2">
          <Postcard hue="green" person={LUCA} title="Guitar" line="Luca, still to do today" days={w('.xx.xxo')} stickers={['🎸', '👏']} />
          <Postcard hue="violet" person={BEN} title="Read" line="Ben, done today" days={w('xxx.xxx')} stickers={['📚', '🔥', '❤️']} />
        </div>
      </Phone>
      <Phone name="A sealed note">
        <Hue hue="blue">
          <Bar back title="Run" meta="Every day · with Marta" />
          <div className="mx-4 mt-2 flex flex-col items-center gap-3 rounded-[24px] bg-hue-soft px-6 py-10 text-center">
            <span className="flex size-20 items-center justify-center rounded-full bg-hue-solid text-surface"><Icon name="mail" size={36} /></span>
            <p className="text-heading text-strong">Marta left you something</p>
            <p className="text-body text-default">3 more days to open it</p>
            <span aria-hidden className="flex gap-2 pt-1"><Dot state="done" size={14} /><Dot state="done" size={14} /><Dot state="pending" size={14} /><Dot state="pending" size={14} /><Dot state="pending" size={14} /></span>
          </div>
        </Hue>
      </Phone>
      <Phone name="It opened">
        <Hue hue="blue">
          <Bar back title="Run" meta="Every day · with Marta" />
          <div className="mx-4 mt-2 flex flex-col items-center gap-4 rounded-[24px] bg-hue-solid px-6 py-10 text-center text-surface">
            <Avatar id={MARTA.id} name={MARTA.name} size="lg" />
            <p className="text-display">Five days! Dinner is on me 🍝</p>
            <Button variant="secondary" size="md">Thank Marta</Button>
          </div>
        </Hue>
      </Phone>
    </Frames>
  )
}

const meta: Meta = { title: 'Proposals/habit-partners', tags: ['no-visual'] }
export default meta
type Story = StoryObj

export const ASideBySide: Story = { name: 'A · Side by side', render: () => <SideBySide /> }
export const BTwoRings: Story = { name: 'B · Two rings', render: () => <TwoRingsProposal /> }
export const CPostcards: Story = { name: 'C · Postcards', render: () => <Postcards /> }
