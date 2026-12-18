import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { HUES, Icon, type IconName } from '../ui'

// Design proposal for OpenSpec change quick-add-reminder (docs/design-system.md "Proposing a
// design"; issue #3059): a reminder set by touch in quick add, on the phone's sheet and in a
// list's quick add line. Every alternative writes reminder words into the line ("remind me
// 1 hour before"), so the parser, the reminder chip and the saved task stay the one model,
// exactly as the Date tool does. A: a bell tool with one-tap presets. B: a bell tool that
// opens a small picker (before the due, or a day and a time). C: no new tool, the Date
// tool's picker gains a Remind me row. Fixture data; deleted when the change is archived.

const hue = (name: string) => HUES.find((h) => h.name === name)?.hex ?? 'currentColor'
const TINT = { due: hue('blue'), reminder: hue('yellow') }
type Part = { text: string; tint?: keyof typeof TINT }

const TITLE: Part = { text: 'Call the plumber' }
const DUE: Part = { text: 'tomorrow 17:00', tint: 'due' }
const REMIND: Part = { text: 'remind me 1 hour before', tint: 'reminder' }
const OFFSETS = ['At due time', '15 min before', '1 hour before', '1 day before']
const TIMES = ['09:00', '12:00', '17:00', '20:00']

function Line({ parts, size = 'phone' }: { parts: Part[]; size?: 'phone' | 'desk' }) {
  return (
    <p className={size === 'phone' ? 'px-4 pb-2 pt-3 text-[17px] leading-[24px] text-strong' : 'min-w-0 flex-1 truncate text-body text-strong'}>
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && ' '}
          {p.tint ? <span className="rounded-[3px]" style={{ background: `color-mix(in srgb, ${TINT[p.tint]} 22%, transparent)` }}>{p.text}</span> : p.text}
        </span>
      ))}
      {size === 'phone' && <span className="ms-px inline-block h-5 w-px translate-y-1 bg-accent" />}
    </p>
  )
}

function Chip({ icon, text }: { icon: IconName; text: string }) {
  return (
    <span className="inline-flex h-[1.875rem] shrink-0 items-center gap-1.5 rounded-full border border-default bg-raised pe-1 ps-2.5 text-body text-strong">
      <Icon name={icon} size={14} className="text-muted" />{text}
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-faint"><Icon name="x" size="xs" /></span>
    </span>
  )
}

function Dashed({ icon, text }: { icon: IconName; text: string }) {
  return (
    <span className="inline-flex h-[1.875rem] shrink-0 items-center gap-1.5 rounded-full border border-dashed border-input px-2.5 text-body text-faint">
      <Icon name={icon} size={14} />{text}
    </span>
  )
}

/** The option buttons of the Date tool's picker (LineDatePicker's `option`). */
function Option({ on, children }: { on?: boolean; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={!!on}
      className={`inline-flex min-h-8 shrink-0 items-center rounded-control px-2.5 text-meta ${on ? 'bg-selected font-semibold text-strong' : 'text-muted hover:bg-sunken hover:text-default'}`}>
      {children}
    </button>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-0.5">{children}</div>
}

/** A: the bell's presets, one tap each; Custom… starts "remind me " at the end of the line. */
function Presets() {
  return (
    <Row label="Reminder">
      {OFFSETS.map((o) => <Option key={o} on={o === '1 hour before'}>{o}</Option>)}
      <Option>Tomorrow 09:00</Option>
      <Option>Custom…</Option>
    </Row>
  )
}

/** B: the bell's picker: before the due, or a day and a time. */
function Picker() {
  return (
    <div className="space-y-2">
      <Row label="Before the due">{OFFSETS.map((o) => <Option key={o} on={o === '1 hour before'}>{o}</Option>)}</Row>
      <div className="border-t border-soft" />
      <Row label="Day">{['Today', 'Tomorrow', 'Fri 25', 'Mon 28'].map((d) => <Option key={d}>{d}</Option>)}</Row>
      <Row label="Time">
        {TIMES.map((tm) => <Option key={tm}>{tm}</Option>)}
        <input type="time" aria-label="Time" className="ui-input h-8 w-28 shrink-0 text-meta" defaultValue="" />
      </Row>
    </div>
  )
}

/** C: the Date tool's picker as it is, with a Remind me row after the times. */
function DateWithRemind() {
  const days = Array.from({ length: 35 }, (_, i) => i - 1)
  return (
    <div className="space-y-2">
      <Row label="Quick dates">{['Today', 'Tomorrow', 'This weekend', 'Next week'].map((d) => <Option key={d} on={d === 'Tomorrow'}>{d}</Option>)}</Row>
      <div className="grid grid-cols-7 gap-y-0.5 text-center text-meta tabular-nums" aria-hidden="true">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="py-0.5 text-faint">{d}</span>)}
        {days.map((d) => (
          <span key={d} className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full ${d === 19 ? 'bg-accent text-on-accent' : d < 1 || d > 31 ? 'text-faint' : 'text-default'}`}>{d < 1 ? 30 + d : d > 31 ? d - 31 : d}</span>
        ))}
      </div>
      <Row label="Time">
        <Option>No time of day</Option>
        {TIMES.map((tm) => <Option key={tm} on={tm === '17:00'}>{tm}</Option>)}
      </Row>
      <div className="flex items-start gap-2 border-t border-soft pt-2">
        <span className="inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap text-meta text-muted"><Icon name="bell" size={14} />Remind me</span>
        <Row label="Remind me">
          <Option>None</Option>
          {OFFSETS.map((o) => <Option key={o} on={o === '1 hour before'}>{o}</Option>)}
        </Row>
      </div>
    </div>
  )
}

type Variant = 'A' | 'B' | 'C'
const PANEL: Record<Variant, () => ReactNode> = { A: Presets, B: Picker, C: DateWithRemind }

function ToolButton({ icon, label, on }: { icon: IconName; label: string; on?: boolean }) {
  return (
    <button type="button" aria-label={label} aria-expanded={on === undefined ? undefined : on}
      className={`inline-flex h-[2.375rem] w-[2.375rem] items-center justify-center rounded-control hover:bg-hover hover:text-default ${on ? 'bg-selected text-default' : 'text-muted'}`}>
      <Icon name={icon} size={18} />
    </button>
  )
}

/** The phone's quick-add sheet (SheetBar) with the tool open, above a keyboard. */
function PhoneSheet({ v }: { v: Variant }) {
  const Panel = PANEL[v]
  const bell = v !== 'C'
  return (
    <figure className="w-full max-w-[24rem] shrink-0">
      <figcaption className="mb-2 text-meta text-muted">Phone</figcaption>
      <div className="overflow-hidden rounded-[28px] border border-default bg-sunken">
        <div className="h-16" />
        <div className="rounded-t-[20px] border-t border-default bg-surface shadow-lg">
          <div className="mx-auto mt-2 w-9 rounded-full border-t-4 border-strong opacity-40" />
          <Line parts={[TITLE, DUE, REMIND]} />
          <div className="border-t border-default px-3 py-2"><Panel /></div>
          <div className="flex flex-wrap gap-1.5 px-3 pb-3 pt-1" role="group" aria-label="Understood">
            <Chip icon="calendar-days" text="Tomorrow 17:00" />
            <Chip icon="bell" text="1 hour before" />
            <Dashed icon="folder" text="Project" />
            <Dashed icon="tag" text="Label" />
          </div>
          <div className="flex flex-wrap items-center gap-1 border-t border-default px-2.5 py-2" role="toolbar" aria-label="Add details">
            <ToolButton icon="calendar-days" label="When" on={v === 'C'} />
            {bell && <ToolButton icon="bell" label="Reminder" on />}
            <ToolButton icon="flag" label="Priority" />
            <ToolButton icon="tag" label="Label" />
            <ToolButton icon="clock" label="Estimate" />
            <ToolButton icon="folder" label="Project" />
            <ToolButton icon="text-quote" label="Notes" />
            <button type="button" aria-label="Add task" className="ms-auto inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent text-on-accent">
              <Icon name="arrow-up" size={18} />
            </button>
          </div>
        </div>
        <div className="h-24 border-t border-default bg-raised" aria-hidden="true" />
      </div>
    </figure>
  )
}

function LineTool({ icon, label, on, set }: { icon: IconName; label: string; on?: boolean; set?: boolean }) {
  return (
    <button type="button" aria-label={label} aria-expanded={on === undefined ? undefined : on}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-control hover:bg-hover hover:text-default ${on ? 'bg-selected text-default' : set ? 'text-default' : 'text-faint'}`}>
      <Icon name={icon} size={16} />
    </button>
  )
}

/** A list's quick add line (LineTools) with the tool's floating panel under its button. */
function DesktopLine({ v }: { v: Variant }) {
  const Panel = PANEL[v]
  const bell = v !== 'C'
  return (
    <figure className="w-full max-w-[40rem]">
      <figcaption className="mb-2 text-meta text-muted">List quick add</figcaption>
      <div className="rounded-panel border border-default bg-surface p-4">
        <p className="mb-3 text-title font-semibold text-strong">Home renovation</p>
        <div className="flex items-center gap-3 rounded-control border border-input bg-surface px-3 py-2">
          <span className="h-[18px] w-[18px] shrink-0 rounded-full border-[1.5px] border-dashed border-strong" />
          <Line parts={[TITLE, DUE, REMIND]} size="desk" />
          <span className="flex items-center" role="group" aria-label="Add details">
            <LineTool icon="calendar-days" label="Pick a date" set on={v === 'C'} />
            {bell && <LineTool icon="bell" label="Reminder" on />}
            <LineTool icon="flag" label="Priority" />
            <LineTool icon="folder" label="Project" set />
            <LineTool icon="tag" label="Label" />
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Chip icon="calendar-days" text="Tomorrow 17:00" />
          <Chip icon="bell" text="1 hour before" />
        </div>
        <div className="mt-1 flex justify-end">
          <div className={`rounded-panel border border-default bg-raised p-2 shadow-lg ${v === 'C' ? 'w-[23rem]' : 'w-[21rem]'}`}><Panel /></div>
        </div>
        <ul className="mt-3 text-body text-default">
          {['Get three quotes for the kitchen', 'Order the hinges'].map((t) => (
            <li key={t} className="flex items-center gap-3 border-b border-soft py-2"><span className="h-[18px] w-[18px] rounded-full border-[1.5px] border-strong" />{t}</li>
          ))}
        </ul>
      </div>
    </figure>
  )
}

function Both({ v }: { v: Variant }) {
  return (
    <div className="flex flex-wrap items-start gap-8 p-4">
      <PhoneSheet v={v} />
      <DesktopLine v={v} />
    </div>
  )
}

const meta: Meta = { title: 'Proposals/quick-add-reminder', tags: ['no-visual', '!autodocs'], parameters: { layout: 'fullscreen' } }
export default meta
export const APresets: StoryObj = { name: 'A: Bell with presets', render: () => <Both v="A" /> }
export const BPicker: StoryObj = { name: 'B: Bell with a picker', render: () => <Both v="B" /> }
export const CInDate: StoryObj = { name: 'C: Remind me in the Date tool', render: () => <Both v="C" /> }
