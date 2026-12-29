import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Button, Icon, type IconName, Kbd, SettingRow, SettingsSection, Switch } from '../ui'

// Design proposal for OpenSpec change fastest-capture (docs/design-system.md "Proposing a
// design"): the first card of Settings → Capture names the fastest ways to add a task on the
// device in hand, with a button that sets each one up. One story per alternative, each on an
// Android phone, an iPhone and a computer. Fixture data; deleted when the change is archived.

type Device = 'android' | 'iphone' | 'computer'
interface Way { id: string; icon: IconName; label: string; hint?: ReactNode; action: 'add' | 'switch' | 'show' | 'get' | 'none'; button?: string }

const WAYS: Record<Device, Way[]> = {
  android: [
    { id: 'shade', icon: 'bell', label: 'Quick add notification', action: 'switch' },
    { id: 'tile', icon: 'zap', label: 'Quick settings tile', action: 'add', button: 'Add' },
    { id: 'widget', icon: 'layout-grid', label: 'Home screen widget', action: 'add', button: 'Add' },
  ],
  iphone: [
    { id: 'siri', icon: 'mic', label: 'Siri', hint: '“Add a task in OpenTodo”', action: 'none' },
    { id: 'control', icon: 'sliders-horizontal', label: 'Control Center', action: 'show', button: 'Show me' },
    { id: 'lock', icon: 'lock', label: 'Lock Screen', action: 'show', button: 'Show me' },
  ],
  computer: [
    { id: 'extension', icon: 'globe', label: 'From the browser', hint: <Kbd k="Alt+Shift+O" />, action: 'get', button: 'Get the extension' },
    { id: 'buddy', icon: 'keyboard', label: 'From any app', hint: <Kbd k="Ctrl+Shift+Space" />, action: 'get', button: 'Get Buddy' },
  ],
}
const TITLE: Record<Device, string> = { android: 'Fastest on this phone', iphone: 'Fastest on this phone', computer: 'Fastest on this computer' }
const NAME: Record<Device, string> = { android: 'Android', iphone: 'iPhone', computer: 'Computer' }

/** What a button does, so the shots can be clicked through: an Add becomes Added, a switch turns. */
function useDone() {
  const [done, setDone] = useState<Record<string, boolean>>({})
  return [done, (id: string, on = true) => setDone((d) => ({ ...d, [id]: on }))] as const
}

function Control({ way, done, set }: { way: Way; done: boolean; set: (on: boolean) => void }) {
  if (way.action === 'none') return null
  if (way.action === 'switch') return <Switch checked={done} onChange={set} label={way.label} hideLabel />
  if (way.action === 'add' && done) return <span role="status" className="flex min-h-8 items-center gap-1.5 text-meta font-medium text-accent"><Icon name="check" size="sm" />Added</span>
  return <Button size="sm" onClick={() => set(true)} aria-label={`${way.button}: ${way.label}`}>{way.button}</Button>
}

// ------------------------------------------------------------ pictures

function Bar({ w, className = 'bg-selected' }: { w: string; className?: string }) {
  return <span className={`block h-2 rounded-full ${className}`} style={{ width: w }} />
}
function Screen({ children }: { children: ReactNode }) {
  return <div aria-hidden="true" className="mx-auto h-48 w-full max-w-72 overflow-hidden rounded-t-[28px] border border-b-0 border-default bg-canvas px-4 pt-4">{children}</div>
}
function Tiles({ round }: { round?: boolean }) {
  return (
    <Screen>
      <div className={`grid gap-2.5 ${round ? 'grid-cols-4' : 'grid-cols-2'}`}>
        {(round ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3, 4, 5]).map((i) => {
          const mine = i === (round ? 5 : 3)
          return round
            ? <span key={i} className={`flex aspect-square items-center justify-center rounded-full ${mine ? 'bg-accent text-on-accent' : 'bg-selected'}`}>{mine && <Icon name="plus" />}</span>
            : <span key={i} className={`flex h-11 items-center gap-2 rounded-full px-3.5 text-meta font-medium ${mine ? 'bg-accent text-on-accent' : 'bg-selected'}`}>{mine ? <><Icon name="plus" size="sm" />Add task</> : <Bar w="60%" className="bg-hover" />}</span>
        })}
      </div>
    </Screen>
  )
}
function Shade() {
  return (
    <Screen>
      <div className="rounded-card border border-soft bg-surface p-3 shadow-1">
        <p className="flex items-center gap-2 text-meta font-medium text-strong"><Icon name="circle-check-big" size="sm" className="text-accent" />OpenTodo</p>
        <div className="mt-2.5 flex h-9 items-center justify-between rounded-full bg-selected px-3.5 text-meta text-default">Call the dentist Friday<Icon name="arrow-up" size="sm" className="text-accent" /></div>
      </div>
      <div className="mt-2.5 space-y-2 rounded-card border border-soft bg-surface p-3"><Bar w="45%" /><Bar w="80%" /></div>
    </Screen>
  )
}
function HomeWidget() {
  return (
    <Screen>
      <div className="flex h-14 items-center gap-3 rounded-full border border-soft bg-surface px-4 text-meta text-muted shadow-1"><span className="flex size-7 items-center justify-center rounded-full bg-accent text-on-accent"><Icon name="plus" size="sm" /></span>Add task</div>
      <div className="mt-4 grid grid-cols-4 gap-4">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <span key={i} className="aspect-square rounded-[12px] bg-selected" />)}</div>
    </Screen>
  )
}
function LockScreen({ siri }: { siri?: boolean }) {
  return (
    <Screen>
      <p className="mt-2 text-center text-[44px] font-semibold leading-none text-strong">9:41</p>
      {siri
        ? <div className="mt-5 flex flex-col gap-2 text-meta"><span className="self-end rounded-[16px] bg-accent px-3 py-1.5 text-on-accent">Call the dentist Friday at ten</span><span className="self-start rounded-[16px] border border-soft bg-surface px-3 py-1.5 text-default">Added to OpenTodo.</span></div>
        : <div className="mt-5 flex justify-center gap-3"><span className="flex size-14 items-center justify-center rounded-full bg-accent text-on-accent"><Icon name="plus" /></span><span className="size-14 rounded-full bg-selected" /><span className="size-14 rounded-full bg-selected" /></div>}
    </Screen>
  )
}
function Desktop({ anyApp }: { anyApp?: boolean }) {
  return (
    <div aria-hidden="true" className="relative mx-auto h-48 w-full max-w-md overflow-hidden rounded-t-card border border-b-0 border-default bg-canvas">
      <div className="flex h-8 items-center gap-1.5 border-b border-soft px-3">{[0, 1, 2].map((i) => <span key={i} className="size-2 rounded-full bg-selected" />)}{!anyApp && <span className="ms-3 h-4 flex-1 rounded-full bg-selected" />}{!anyApp && <Icon name="circle-check-big" size="sm" className="text-accent" />}</div>
      <div className="space-y-3 p-5"><Bar w="55%" /><Bar w="85%" /><Bar w="75%" /><Bar w="40%" /></div>
      <div className={`absolute flex items-center gap-2.5 rounded-card border border-default bg-surface px-3.5 text-meta text-strong shadow-3 ${anyApp ? 'inset-x-10 top-16 h-12' : 'end-3 top-10 h-11 w-60'}`}><Icon name="plus" size="sm" className="text-accent" />Reply to Mia tomorrow</div>
    </div>
  )
}
function Picture({ id }: { id: string }) {
  switch (id) {
    case 'shade': return <Shade />
    case 'tile': return <Tiles />
    case 'widget': return <HomeWidget />
    case 'siri': return <LockScreen siri />
    case 'control': return <Tiles round />
    case 'lock': return <LockScreen />
    case 'buddy': return <Desktop anyApp />
    default: return <Desktop />
  }
}
function Stage({ id }: { id: string }) {
  return <div className="overflow-hidden rounded-card border border-soft bg-accent-soft px-6 pt-6"><Picture id={id} /></div>
}

// ------------------------------------------------------------ the page around it

/** Settings → Capture as it is today, under the new card, so each alternative is seen in place. */
function CapturePage({ device, children }: { device: Device; children: ReactNode }) {
  return (
    <div className={`w-full ${device === 'computer' ? 'max-w-[45rem]' : 'max-w-[24.375rem]'}`}>
      <p className="mb-2 text-meta text-muted">{NAME[device]}</p>
      <div className="space-y-7 overflow-hidden rounded-card border border-soft bg-canvas p-5 text-default">
        <h1 className="text-h2 font-semibold text-strong">Capture</h1>
        {children}
        <SettingsSection title="Quick add">
          <SettingRow label="Parse natural language" control={<Switch checked onChange={() => {}} label={`Parse natural language (${device})`} hideLabel />} />
          <SettingRow label="Keep dates in titles" control={<Switch checked={false} onChange={() => {}} label={`Keep dates in titles (${device})`} hideLabel />} />
        </SettingsSection>
      </div>
    </div>
  )
}
function Devices({ card }: { card: (d: Device) => ReactNode }) {
  return <div className="flex flex-wrap items-start gap-8">{(['android', 'iphone', 'computer'] as const).map((d) => <CapturePage key={d} device={d}>{card(d)}</CapturePage>)}</div>
}

// ------------------------------------------------------------ A, B, C

/** A: rows only, as every other settings card. */
function Rows({ device }: { device: Device }) {
  const [done, set] = useDone()
  return (
    <SettingsSection title={TITLE[device]}>
      {WAYS[device].map((w) => (
        <SettingRow key={w.id} icon={w.icon} label={w.label} description={w.hint} inline control={<Control way={w} done={!!done[w.id]} set={(on) => set(w.id, on)} />} />
      ))}
    </SettingsSection>
  )
}

/** B: the same rows under a picture of the way you point at (settings-see-and-try, "see while you choose"). */
function SeeIt({ device }: { device: Device }) {
  const [done, set] = useDone()
  const [shown, setShown] = useState(WAYS[device][0].id)
  return (
    <section className="space-y-3">
      <h2 className="text-body font-semibold text-strong">{TITLE[device]}</h2>
      <div className="overflow-hidden rounded-card border border-soft bg-surface">
        <div className="bg-accent-soft px-6 pt-6"><Picture id={shown} /></div>
        <ul className="divide-y divide-soft border-t border-soft">
          {WAYS[device].map((w) => (
            <li key={w.id} className={`flex min-h-14 items-center gap-3 pe-4 ${shown === w.id ? 'bg-hover' : ''}`}>
              <button type="button" aria-pressed={shown === w.id} onClick={() => setShown(w.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 ps-4 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                <Icon name={w.icon} className={shown === w.id ? 'text-accent' : 'text-muted'} />
                <span className="min-w-0"><span className="block text-body font-medium text-strong">{w.label}</span>{w.hint && <span className="block text-meta text-muted">{w.hint}</span>}</span>
              </button>
              <Control way={w} done={!!done[w.id]} set={(on) => { set(w.id, on); setShown(w.id) }} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** C: one way only, large, and the others behind a row. */
function One({ device }: { device: Device }) {
  const [done, set] = useDone()
  const [open, setOpen] = useState(false)
  const [first, ...rest] = WAYS[device]
  return (
    <section className="space-y-3">
      <h2 className="text-body font-semibold text-strong">{TITLE[device]}</h2>
      <Stage id={first.id} />
      <div className="flex items-center justify-between gap-3">
        <span><span className="block text-h3 font-semibold text-strong">{first.label}</span>{first.hint && <span className="block text-meta text-muted">{first.hint}</span>}</span>
        {first.action === 'switch' && !done[first.id]
          ? <Button variant="primary" onClick={() => set(first.id)}>Turn on</Button>
          : first.action === 'switch' ? <span role="status" className="flex min-h-8 items-center gap-1.5 text-meta font-medium text-accent"><Icon name="check" size="sm" />On</span>
          : first.button && <Button variant="primary" onClick={() => set(first.id)}>{first.button}</Button>}
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-8 items-center gap-1.5 text-meta text-accent">
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" />{rest.length === 1 ? '1 other way' : `${rest.length} other ways`}
      </button>
      {open && <div className="divide-y divide-soft rounded-card border border-soft bg-surface px-4">{rest.map((w) => <SettingRow key={w.id} icon={w.icon} label={w.label} description={w.hint} inline control={<Control way={w} done={!!done[w.id]} set={(on) => set(w.id, on)} />} />)}</div>}
    </section>
  )
}

const meta: Meta = { title: 'Proposals/fastest-capture', tags: ['no-visual', '!autodocs'] }
export default meta
export const ARows: StoryObj = { name: 'A: Rows', render: () => <Devices card={(d) => <Rows device={d} />} /> }
export const BSeeIt: StoryObj = { name: 'B: See it', render: () => <Devices card={(d) => <SeeIt device={d} />} /> }
export const COne: StoryObj = { name: 'C: One way', render: () => <Devices card={(d) => <One device={d} />} /> }
